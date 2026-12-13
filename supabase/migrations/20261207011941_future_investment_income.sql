-- Future dividends and interest on capital are forecasts, not realized returns.
-- Keep the investment position untouched until the account entry is confirmed.
alter table public.transactions drop constraint transactions_origin_consistency;
alter table public.transactions add constraint transactions_origin_consistency check (
  (origin_type::text = 'manual' and origin_id is null and credit_card_invoice_id is null
    and recurring_transaction_id is null and category_id is not null)
  or (origin_type::text = 'credit_card_invoice_payment' and origin_id = credit_card_invoice_id
    and credit_card_invoice_id is not null and recurring_transaction_id is null
    and category_id is null and transaction_type = 'expense' and status in ('pending', 'completed'))
  or (origin_type::text = 'system' and origin_id = recurring_transaction_id
    and recurring_transaction_id is not null and credit_card_invoice_id is null
    and category_id is not null and status in ('pending', 'completed'))
  or (origin_type::text = 'investment' and origin_id is not null
    and credit_card_invoice_id is null and recurring_transaction_id is null
    and category_id is null and (status = 'completed'
      or (status = 'pending' and transaction_type = 'income')))
);

create or replace function public.validate_investment_cash_flow()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null or new.user_id <> current_user_id then
    raise exception 'investment_cash_flow_user_mismatch' using errcode = '42501';
  end if;
  if not exists (select 1 from public.investment_positions position
    where position.id = new.position_id and position.user_id = current_user_id) then
    raise exception 'investment_position_not_owned' using errcode = '42501';
  end if;
  if new.cash_flow_date > (now() at time zone 'America/Sao_Paulo')::date
    and (new.cash_flow_type <> 'income' or new.transaction_id is null) then
    raise exception 'future_investment_cash_flow' using errcode = '22007';
  end if;
  if new.transaction_id is not null and not exists (
    select 1 from public.transactions transaction_row
    where transaction_row.id = new.transaction_id
      and transaction_row.user_id = current_user_id
      and transaction_row.origin_type::text = 'investment'
      and transaction_row.origin_id = new.position_id
      and transaction_row.amount_minor = new.amount_minor
      and transaction_row.transaction_date = new.cash_flow_date
      and (new.cash_flow_date <= (now() at time zone 'America/Sao_Paulo')::date
        or transaction_row.status = 'pending')
      and (transaction_row.status = 'completed'
        or (transaction_row.status = 'pending' and new.cash_flow_type = 'income'))
      and transaction_row.is_active
      and transaction_row.transaction_type = case
        when new.cash_flow_type = 'contribution' then 'expense'::public.transaction_kind
        else 'income'::public.transaction_kind end
  ) then
    raise exception 'invalid_investment_transaction_link' using errcode = '23503';
  end if;
  return new;
end;
$$;

create or replace function public.validate_investment_cash_flow_date_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.cash_flow_date > (now() at time zone 'America/Sao_Paulo')::date
    and not (new.cash_flow_type = 'income' and new.transaction_id is not null
      and exists (select 1 from public.transactions transaction_row
        where transaction_row.id = new.transaction_id and transaction_row.user_id = new.user_id
          and transaction_row.status = 'pending' and transaction_row.is_active)) then
    raise exception 'future_investment_cash_flow' using errcode = '22007';
  end if;
  return new;
end;
$$;

create or replace function private.create_planned_investment_income(
  target_account_id uuid, target_position_id uuid, target_event_type text,
  target_description text, target_amount_minor bigint, target_quantity numeric,
  target_transaction_date date, target_notes text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := (select auth.uid());
  account_record public.accounts%rowtype;
  position_record public.investment_positions%rowtype;
  new_transaction_id uuid;
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if target_event_type not in ('interest_on_capital', 'dividend', 'bonus', 'other')
    or target_transaction_date <= (now() at time zone 'America/Sao_Paulo')::date
    or target_amount_minor not between 1 and 9007199254740991
    or char_length(trim(coalesce(target_description, ''))) not between 1 and 180
    or char_length(coalesce(target_notes, '')) > 1000
    or (target_quantity is not null and target_quantity <= 0) then
    raise exception 'invalid_planned_investment_income' using errcode = '23514';
  end if;
  select * into account_record from public.accounts
    where id = target_account_id and user_id = current_user_id
      and type = 'investment' and archived_at is null for update;
  if not found then
    raise exception 'invalid_investment_account' using errcode = '23503';
  end if;
  select * into position_record from public.investment_positions
    where id = target_position_id and user_id = current_user_id and is_active for update;
  if not found then
    raise exception 'invalid_investment_position' using errcode = '23503';
  end if;
  if position_record.currency <> account_record.currency
    or position_record.context <> account_record.context then
    raise exception 'investment_account_mismatch' using errcode = '23514';
  end if;
  insert into public.transactions (
    user_id, account_id, category_id, transaction_type, description, amount_minor,
    transaction_date, status, notes, is_active, origin_type, origin_id
  ) values (
    current_user_id, target_account_id, null, 'income', trim(target_description),
    target_amount_minor, target_transaction_date, 'pending',
    nullif(trim(target_notes), ''), true,
    'investment'::text::public.transaction_origin_type, position_record.id
  ) returning id into new_transaction_id;
  insert into public.investment_cash_flows (
    position_id, user_id, cash_flow_type, income_type, transaction_id,
    amount_minor, quantity, cash_flow_date, notes,
    position_value_delta_minor, position_cost_delta_minor, position_quantity_delta
  ) values (
    position_record.id, current_user_id, 'income', target_event_type::public.investment_income_type,
    new_transaction_id, target_amount_minor, target_quantity, target_transaction_date,
    nullif(trim(target_notes), ''), 0, 0, 0
  );
  return new_transaction_id;
end;
$$;

revoke all on function private.create_planned_investment_income(uuid,uuid,text,text,bigint,numeric,date,text)
from public, anon, authenticated;
grant execute on function private.create_planned_investment_income(uuid,uuid,text,text,bigint,numeric,date,text)
to authenticated;

create or replace function public.create_planned_investment_income(
  target_account_id uuid, target_position_id uuid, target_event_type text,
  target_description text, target_amount_minor bigint, target_quantity numeric,
  target_transaction_date date, target_notes text default null
) returns uuid language sql security invoker set search_path = '' as $$
  select private.create_planned_investment_income(target_account_id, target_position_id,
    target_event_type, target_description, target_amount_minor, target_quantity,
    target_transaction_date, target_notes);
$$;
revoke all on function public.create_planned_investment_income(uuid,uuid,text,text,bigint,numeric,date,text)
from public, anon;
grant execute on function public.create_planned_investment_income(uuid,uuid,text,text,bigint,numeric,date,text)
to authenticated;

create or replace function private.update_planned_investment_income(
  target_cash_flow_id uuid, target_amount_minor bigint, target_quantity numeric,
  target_cash_flow_date date, target_description text, target_notes text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := (select auth.uid());
  flow_record public.investment_cash_flows%rowtype;
begin
  if current_user_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;
  if target_amount_minor not between 1 and 9007199254740991
    or target_cash_flow_date is null
    or (target_quantity is not null and target_quantity <= 0)
    or char_length(trim(coalesce(target_description, ''))) not between 1 and 180
    or char_length(coalesce(target_notes, '')) > 1000 then
    raise exception 'invalid_planned_investment_income' using errcode = '23514';
  end if;
  select flow.* into flow_record from public.investment_cash_flows flow
    join public.transactions transaction_row on transaction_row.id = flow.transaction_id
    where flow.id = target_cash_flow_id and flow.user_id = current_user_id
      and flow.cash_flow_type = 'income' and transaction_row.user_id = current_user_id
      and transaction_row.status = 'pending' and transaction_row.origin_type::text = 'investment'
      and transaction_row.is_active for update of flow, transaction_row;
  if not found then
    raise exception 'planned_investment_income_not_found' using errcode = 'P0002';
  end if;
  update public.transactions set description = trim(target_description),
    amount_minor = target_amount_minor, transaction_date = target_cash_flow_date,
    notes = nullif(trim(target_notes), '')
    where id = flow_record.transaction_id and user_id = current_user_id;
  update public.investment_cash_flows set amount_minor = target_amount_minor,
    quantity = target_quantity, cash_flow_date = target_cash_flow_date,
    notes = nullif(trim(target_notes), '')
    where id = flow_record.id and user_id = current_user_id;
  return flow_record.position_id;
end;
$$;
revoke all on function private.update_planned_investment_income(uuid,bigint,numeric,date,text,text)
from public, anon, authenticated;
grant execute on function private.update_planned_investment_income(uuid,bigint,numeric,date,text,text)
to authenticated;

create or replace function public.update_investment_cash_flow(
  target_cash_flow_id uuid, target_amount_minor bigint, target_quantity numeric,
  target_cash_flow_date date, target_description text, target_notes text
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from public.investment_cash_flows flow
    join public.transactions transaction_row on transaction_row.id = flow.transaction_id
    where flow.id = target_cash_flow_id and flow.user_id = (select auth.uid())
      and flow.cash_flow_type = 'income' and transaction_row.status = 'pending'
      and transaction_row.user_id = (select auth.uid()) and transaction_row.is_active) then
    return private.update_planned_investment_income(target_cash_flow_id,
      target_amount_minor, target_quantity, target_cash_flow_date,
      target_description, target_notes);
  end if;
  return private.update_investment_cash_flow(target_cash_flow_id,
    target_amount_minor, target_quantity, target_cash_flow_date,
    target_description, target_notes);
end;
$$;

create or replace view public.investment_position_summary
with (security_invoker = true) as
select
  position.id, position.user_id, position.institution, position.investment_class,
  position.asset_name, position.currency, position.quantity,
  position.accumulated_cost_minor, position.current_value_minor,
  position.position_date, position.context, position.history_is_complete,
  position.notes, position.is_active, position.archived_at,
  position.created_at, position.updated_at,
  coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'contribution'), 0)::numeric(20, 0) as contributions_minor,
  coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'redemption'), 0)::numeric(20, 0) as redemptions_minor,
  coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'income'), 0)::numeric(20, 0) as income_minor,
  (position.current_value_minor - position.accumulated_cost_minor)::numeric(20, 0) as unrealized_appreciation_minor,
  case when position.history_is_complete then (
    position.current_value_minor
    + coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'redemption'), 0)
    + coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'income'), 0)
    - coalesce(sum(flow.amount_minor) filter (where flow.cash_flow_type = 'contribution'), 0)
  )::numeric(20, 0) else null end as total_result_minor,
  position.investment_type
from public.investment_positions as position
left join public.investment_cash_flows as flow
  on flow.position_id = position.id and flow.user_id = position.user_id
  and flow.cash_flow_date <= (now() at time zone 'America/Sao_Paulo')::date
  and (flow.transaction_id is null or exists (
    select 1 from public.transactions transaction_row
    where transaction_row.id = flow.transaction_id
      and transaction_row.user_id = position.user_id
      and transaction_row.status = 'completed' and transaction_row.is_active))
group by position.id;

comment on function public.create_planned_investment_income(uuid,uuid,text,text,bigint,numeric,date,text)
is 'Schedules an owned investment income in a compatible investment account without realizing portfolio income early.';
notify pgrst, 'reload schema';
