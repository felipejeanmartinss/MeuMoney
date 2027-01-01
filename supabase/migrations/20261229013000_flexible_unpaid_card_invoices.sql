-- Keep paid invoice amounts immutable while allowing non-financial corrections.
create function public.update_credit_card_purchase_details(
  target_purchase_id uuid,
  target_category_id uuid,
  target_description text,
  target_notes text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := (select auth.uid());
  entry_kind_value public.credit_card_entry_kind;
begin
  if owner_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(target_description, ''))) not between 1 and 180
    or char_length(coalesce(target_notes, '')) > 1000 then
    raise exception 'invalid_purchase_description' using errcode = '23514';
  end if;
  select purchases.entry_kind into entry_kind_value from public.credit_card_purchases purchases
  where purchases.id = target_purchase_id and purchases.user_id = owner_id and purchases.status = 'active' for update;
  if not found then raise exception 'purchase_not_found' using errcode = 'P0002'; end if;
  if entry_kind_value = 'purchase' and not exists (
    select 1 from public.categories categories where categories.id = target_category_id
      and categories.user_id = owner_id and categories.kind = 'expense' and categories.archived_at is null
  ) then
    raise exception 'invalid_purchase_category' using errcode = '23503';
  end if;
  if entry_kind_value <> 'purchase' and target_category_id is not null then
    raise exception 'invalid_credit_card_credit' using errcode = '23514';
  end if;
  update public.credit_card_purchases
  set category_id = target_category_id, description = trim(target_description),
      notes = nullif(trim(target_notes), '')
  where id = target_purchase_id and user_id = owner_id;
  return true;
end;
$$;

revoke all on function public.update_credit_card_purchase_details(uuid, uuid, text, text) from public, anon;
grant execute on function public.update_credit_card_purchase_details(uuid, uuid, text, text) to authenticated;

-- A manually closed invoice can be reopened until payment is confirmed.
create function public.reopen_credit_card_invoice(target_invoice_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := (select auth.uid());
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  perform 1 from public.credit_card_invoices
  where id = target_invoice_id and user_id = owner_id
    and status in ('closed', 'overdue') and payment_transaction_id is null
  for update;
  if not found then raise exception 'invoice_not_reopenable' using errcode = '23514'; end if;
  update public.credit_card_invoices set status = 'open', closed_at = null
  where id = target_invoice_id and user_id = owner_id;
  update public.credit_card_installments set status = 'pending'
  where invoice_id = target_invoice_id and user_id = owner_id and status = 'invoiced';
  return true;
end;
$$;

revoke all on function public.reopen_credit_card_invoice(uuid) from public, anon;
grant execute on function public.reopen_credit_card_invoice(uuid) to authenticated;

-- Preserve the actual purchase date when an issuer moves a purchase to the next cycle.
create function public.move_credit_card_purchase_to_next_invoice(target_purchase_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := (select auth.uid());
  purchase_row public.credit_card_purchases%rowtype;
  card_row public.credit_cards%rowtype;
  installment_row record;
  source_invoice public.credit_card_invoices%rowtype;
  next_invoice_id uuid;
  next_reference date;
  affected_ids uuid[] := array[]::uuid[];
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  select * into purchase_row from public.credit_card_purchases
  where id = target_purchase_id and user_id = owner_id and status = 'active' for update;
  if not found then raise exception 'purchase_not_found' using errcode = 'P0002'; end if;
  if purchase_row.is_recurring or purchase_row.recurring_source_purchase_id is not null then
    raise exception 'recurring_purchase_cannot_move' using errcode = '23514';
  end if;
  select * into card_row from public.credit_cards
  where id = purchase_row.credit_card_id and user_id = owner_id;
  for installment_row in
    select * from public.credit_card_installments
    where purchase_id = target_purchase_id and user_id = owner_id
    order by installment_number for update
  loop
    select * into source_invoice from public.credit_card_invoices
    where id = installment_row.invoice_id and user_id = owner_id for update;
    if source_invoice.status = 'paid' or source_invoice.payment_transaction_id is not null
      or installment_row.status in ('paid', 'cancelled') then
      raise exception 'purchase_structure_locked' using errcode = '23514';
    end if;
    next_reference := (source_invoice.reference_month + interval '1 month')::date;
    next_invoice_id := public.ensure_credit_card_invoice(
      owner_id, card_row.id, next_reference, card_row.closing_day, card_row.due_day
    );
    perform 1 from public.credit_card_invoices
    where id = next_invoice_id and user_id = owner_id and status = 'open' for update;
    if not found then raise exception 'invoice_not_open' using errcode = '23514'; end if;
    update public.credit_card_installments
    set invoice_id = next_invoice_id, competence_date = next_reference, status = 'pending'
    where id = installment_row.id and user_id = owner_id;
    affected_ids := array_append(affected_ids, source_invoice.id);
    affected_ids := array_append(affected_ids, next_invoice_id);
  end loop;
  if cardinality(affected_ids) = 0 then
    raise exception 'purchase_not_found' using errcode = 'P0002';
  end if;
  for next_invoice_id in select distinct unnest(affected_ids) loop
    perform private.refresh_unpaid_credit_card_invoice_total(next_invoice_id);
  end loop;
  return true;
end;
$$;

revoke all on function public.move_credit_card_purchase_to_next_invoice(uuid) from public, anon;
grant execute on function public.move_credit_card_purchase_to_next_invoice(uuid) to authenticated;

-- Cancellation of a closed, unpaid invoice follows the same temporary-opening
-- pattern as structural purchase edits. Restore its original state atomically.
create function private.cancel_credit_card_purchase_flexible(target_purchase_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid := (select auth.uid());
  invoice_row record;
  closed_ids uuid[] := array[]::uuid[];
  overdue_ids uuid[] := array[]::uuid[];
  result boolean;
begin
  if owner_id is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  perform 1 from public.credit_card_purchases
  where id = target_purchase_id and user_id = owner_id and status = 'active' for update;
  if not found then raise exception 'purchase_not_found' using errcode = 'P0002'; end if;
  for invoice_row in
    select distinct i.id, i.status from public.credit_card_invoices i
    join public.credit_card_installments ci on ci.invoice_id = i.id
    where ci.purchase_id = target_purchase_id and ci.user_id = owner_id
    order by i.id
  loop
    perform 1 from public.credit_card_invoices where id = invoice_row.id for update;
    if invoice_row.status = 'paid' or exists (
      select 1 from public.credit_card_installments
      where purchase_id = target_purchase_id and user_id = owner_id and status = 'paid'
    ) then raise exception 'purchase_cancellation_locked' using errcode = '23514'; end if;
    if invoice_row.status = 'closed' then closed_ids := array_append(closed_ids, invoice_row.id); end if;
    if invoice_row.status = 'overdue' then overdue_ids := array_append(overdue_ids, invoice_row.id); end if;
  end loop;
  update public.credit_card_invoices set status = 'open'
  where id = any(closed_ids || overdue_ids) and user_id = owner_id
    and payment_transaction_id is null;
  if exists (select 1 from public.credit_card_invoices
    where id = any(closed_ids || overdue_ids) and user_id = owner_id and status <> 'open') then
    raise exception 'purchase_cancellation_locked' using errcode = '23514';
  end if;
  result := private.cancel_credit_card_purchase(target_purchase_id);
  update public.credit_card_invoices set status = 'closed'
  where id = any(closed_ids) and user_id = owner_id;
  update public.credit_card_invoices set status = 'overdue'
  where id = any(overdue_ids) and user_id = owner_id;
  update public.credit_card_installments set status = 'invoiced'
  where invoice_id = any(closed_ids || overdue_ids) and user_id = owner_id and status = 'pending';
  for invoice_row in select distinct unnest(closed_ids || overdue_ids) as id loop
    perform private.refresh_unpaid_credit_card_invoice_total(invoice_row.id);
  end loop;
  return result;
end;
$$;

revoke all on function private.cancel_credit_card_purchase_flexible(uuid) from public, anon;
grant execute on function private.cancel_credit_card_purchase_flexible(uuid) to authenticated;

create or replace function public.cancel_credit_card_purchase(target_purchase_id uuid)
returns boolean language sql security invoker set search_path = ''
as $$ select private.cancel_credit_card_purchase_flexible(target_purchase_id); $$;

notify pgrst, 'reload schema';
