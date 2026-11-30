create or replace view public.account_forecast_balances
with (security_invoker = true)
as
select
  accounts.id,
  accounts.user_id,
  accounts.name,
  accounts.type,
  accounts.context,
  accounts.currency,
  accounts.opening_balance_minor,
  accounts.opening_balance_date,
  accounts.archived_at,
  accounts.created_at,
  accounts.updated_at,
  (
    accounts.opening_balance_minor
    + coalesce(financial_transactions.current_delta, 0)
    + coalesce(transfer_movements.current_delta, 0)
  )::bigint as current_balance_minor,
  (
    accounts.opening_balance_minor
    + coalesce(financial_transactions.projected_delta, 0)
    + coalesce(transfer_movements.projected_delta, 0)
  )::bigint as projected_balance_minor
from public.accounts
left join lateral (
  select
    sum(
      case
        when transactions.transaction_date <= (now() at time zone 'America/Sao_Paulo')::date
          then case
            when transactions.transaction_type = 'income'
              then transactions.amount_minor
            else -transactions.amount_minor
          end
        else 0
      end
    )::bigint as current_delta,
    sum(
      case
        when true
          then case
            when transactions.transaction_type = 'income'
              then transactions.amount_minor
            else -transactions.amount_minor
          end
        else 0
      end
    )::bigint as projected_delta
  from public.transactions
  where transactions.account_id = accounts.id
    and transactions.is_active
) financial_transactions on true
left join lateral (
  select
    sum(
      case
        when transfer_entries.transaction_date <= (now() at time zone 'America/Sao_Paulo')::date
          then case
            when transfer_entries.direction = 'inflow'
              then transfer_entries.amount_minor
            else -transfer_entries.amount_minor
          end
        else 0
      end
    )::bigint as current_delta,
    sum(
      case
        when true
          then case
            when transfer_entries.direction = 'inflow'
              then transfer_entries.amount_minor
            else -transfer_entries.amount_minor
          end
        else 0
      end
    )::bigint as projected_delta
  from public.transfer_entries
  where transfer_entries.account_id = accounts.id
    and transfer_entries.is_active
) transfer_movements on true;

revoke all on table public.account_forecast_balances from anon, authenticated;
grant select on table public.account_forecast_balances to authenticated;

comment on view public.account_forecast_balances is
'Owner-isolated current and projected account balances. Current includes active movements through today in America/Sao_Paulo, including pending. Projection includes all active registered movements.';


create or replace function private.set_account_entry_reconciled(
  target_entry_type text,
  target_entry_id uuid,
  target_reconciled boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  tx public.transactions%rowtype;
  invoice public.credit_card_invoices%rowtype;
  movement public.transfers%rowtype;
  transfer_key uuid;
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  if target_entry_type = 'transaction' and target_reconciled then
    select * into tx from public.transactions where id = target_entry_id
      and user_id = current_user_id and is_active;
    if tx.credit_card_invoice_id is not null and tx.origin_type = 'credit_card_invoice_payment' then
      -- Lock invoice before its transaction, matching the existing payment operation.
      select * into strict invoice from public.credit_card_invoices where id = tx.credit_card_invoice_id
        and user_id = current_user_id for update;
      select * into strict tx from public.transactions where id = target_entry_id
        and user_id = current_user_id and is_active for update;
      if invoice.status <> 'paid' then
        if invoice.total_amount <> tx.amount_minor then
          raise exception 'invoice_forecast_amount_mismatch' using errcode = '23514';
        end if;
        if invoice.status = 'open' then
          perform private.close_credit_card_invoice(invoice.id);
        end if;
        -- Recheck after refresh; never silently overwrite the amount the user reconciles.
        if (select total_amount from public.credit_card_invoices where id = invoice.id) <> tx.amount_minor then
          raise exception 'invoice_forecast_amount_mismatch' using errcode = '23514';
        end if;
        perform private.pay_credit_card_invoice(invoice.id, tx.account_id, tx.transaction_date);
      elsif invoice.payment_transaction_id is distinct from tx.id then
        raise exception 'invoice_already_paid_elsewhere' using errcode = '23514';
      end if;
    end if;
  end if;

  if target_entry_type = 'transaction' then
    if target_reconciled then
      -- Changing the status fires the financial-change trigger, which clears
      -- reconciled_at. Keep the promotion and reconciliation as two atomic
      -- statements so the final state is completed and reconciled.
      update public.transactions
      set status = 'completed'
      where id = target_entry_id
        and user_id = current_user_id
        and is_active
        and status = 'pending';

      update public.transactions
      set reconciled_at = now()
      where id = target_entry_id
        and user_id = current_user_id
        and is_active
        and status = 'completed';
    else
      update public.transactions
      set reconciled_at = null
      where id = target_entry_id
        and user_id = current_user_id
        and is_active
        and status = 'completed';
    end if;
  elsif target_entry_type = 'transfer_entry' then
    select transfer_id into strict transfer_key from public.transfer_entries
      where id = target_entry_id and user_id = current_user_id and is_active;
    select * into strict movement from public.transfers
      where id = transfer_key and user_id = current_user_id and is_active for update;
    if target_reconciled and movement.status = 'pending' then
      if movement.destination_account_id is null then
        raise exception 'unsupported_pending_transfer' using errcode = '23514';
      end if;
      perform private.update_account_transfer(movement.id, movement.source_account_id,
        movement.destination_account_id, movement.amount_minor, movement.destination_amount_minor,
        movement.transaction_date, 'completed', movement.description, movement.notes);
    end if;
    update public.transfer_entries
    set reconciled_at = case when target_reconciled then now() else null end
    where id = target_entry_id
      and user_id = current_user_id
      and is_active
      and status = 'completed';
  else
    raise exception 'invalid_account_entry_type' using errcode = '22023';
  end if;

  if not found then
    raise exception 'account_entry_not_found' using errcode = 'P0002';
  end if;

  return true;
end;
$$;

revoke all on function private.set_account_entry_reconciled(text, uuid, boolean)
from public, anon, authenticated;
grant execute on function private.set_account_entry_reconciled(text, uuid, boolean)
to authenticated;

comment on function public.set_account_entry_reconciled(text, uuid, boolean) is
  'Reconciles an owned active entry. Reconciling a pending transaction atomically promotes it to completed; pending account transfers complete both ledger legs; invoice forecasts close and pay their invoice atomically.';

notify pgrst, 'reload schema';
