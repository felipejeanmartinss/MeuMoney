-- Only the earliest unpaid invoice of a card may reserve an account payment.
-- Preserve the original account-selection and amount-sync implementation.
alter function private.sync_credit_card_invoice_forecast(uuid, uuid)
  rename to sync_credit_card_invoice_forecast_unrestricted;

create function private.sync_credit_card_invoice_forecast(
  target_invoice_id uuid,
  account_override uuid default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target public.credit_card_invoices%rowtype;
  blocked boolean;
  paid_in_account boolean;
begin
  select * into target from public.credit_card_invoices where id = target_invoice_id;
  if not found then return null; end if;

  -- Older data can have a completed payment movement while the invoice still
  -- says closed. Never create a second movement for that invoice.
  select exists (
    select 1 from public.transactions payment
    where payment.user_id = target.user_id
      and payment.credit_card_invoice_id = target.id
      and payment.origin_type = 'credit_card_invoice_payment'
      and payment.status = 'completed' and payment.is_active
  ) into paid_in_account;

  select exists (
    select 1 from public.credit_card_invoices earlier
    where earlier.user_id = target.user_id
      and earlier.credit_card_id = target.credit_card_id
      and earlier.id <> target.id
      and earlier.status <> 'paid'
      and earlier.total_amount > 0
      and not exists (
        select 1 from public.transactions payment
        where payment.user_id = earlier.user_id
          and payment.credit_card_invoice_id = earlier.id
          and payment.origin_type = 'credit_card_invoice_payment'
          and payment.status = 'completed' and payment.is_active
      )
      and (earlier.reference_month, earlier.id) < (target.reference_month, target.id)
  ) into blocked;

  if target.status = 'paid' or paid_in_account or blocked then
    update public.transactions t set is_active = false
    where t.user_id = target.user_id
      and t.credit_card_invoice_id = target.id
      and t.origin_type = 'credit_card_invoice_payment'
      and t.status = 'pending' and t.is_active;
    if paid_in_account and account_override is not null then
      raise exception 'forecast_already_paid_in_account' using errcode = '23514';
    end if;
    if blocked and account_override is not null then
      raise exception 'forecast_is_not_next_invoice' using errcode = '23514';
    end if;
    return null;
  end if;

  return private.sync_credit_card_invoice_forecast_unrestricted(
    target_invoice_id, account_override
  );
end;
$$;
revoke all on function private.sync_credit_card_invoice_forecast(uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.sync_credit_card_invoice_forecast_unrestricted(uuid, uuid)
  from public, anon, authenticated;

-- An invoice paid now unlocks exactly the next invoice; its existing trigger
-- already refreshes forecasts when an open invoice amount changes.
create or replace function private.sync_open_invoice_forecast_trigger()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  next_invoice_id uuid;
begin
  if new.status in ('open', 'closed', 'overdue') then
    perform private.sync_credit_card_invoice_forecast(new.id);
  elsif new.status = 'paid' then
    perform private.sync_credit_card_invoice_forecast(new.id);
    select i.id into next_invoice_id
    from public.credit_card_invoices i
    where i.user_id = new.user_id and i.credit_card_id = new.credit_card_id
      and i.status <> 'paid' and i.total_amount > 0
      and not exists (
        select 1 from public.transactions payment
        where payment.user_id = i.user_id
          and payment.credit_card_invoice_id = i.id
          and payment.origin_type = 'credit_card_invoice_payment'
          and payment.status = 'completed' and payment.is_active
      )
    order by i.reference_month, i.id limit 1;
    if next_invoice_id is not null then
      perform private.sync_credit_card_invoice_forecast(next_invoice_id);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_open_invoice_forecast_trigger()
  from public, anon, authenticated;

-- Retire the forecasts created for distant months before this rule existed.
do $$
declare
  item record;
  previous_user_claim text := current_setting('request.jwt.claim.sub', true);
begin
  for item in
    select id, user_id from public.credit_card_invoices
    where status <> 'paid' and total_amount > 0
    order by user_id, credit_card_id, reference_month, id
  loop
    perform set_config('request.jwt.claim.sub', item.user_id::text, true);
    perform private.sync_credit_card_invoice_forecast(item.id);
  end loop;
  perform set_config('request.jwt.claim.sub', coalesce(previous_user_claim, ''), true);
end;
$$;
