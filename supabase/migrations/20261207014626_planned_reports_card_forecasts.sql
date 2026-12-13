-- Include planned and future active entries in the same report and drilldown.
create or replace view public.financial_report_entries_by_source
with (security_invoker = true) as
with raw_entries as (
  select basis.value as basis, t.user_id,
    date_trunc('month', t.transaction_date)::date as reference_month,
    a.currency, t.transaction_type as section,
    case when t.origin_type::text = 'credit_card_invoice_payment'
      then 'expense:card-payments'
      else coalesce(t.category_id::text, t.transaction_type::text || ':uncategorized') end as row_id,
    case when t.origin_type::text = 'credit_card_invoice_payment'
      then null::uuid else t.category_id end as category_id,
    case when t.origin_type::text = 'credit_card_invoice_payment'
      then 'Pagamentos de cartões'::text end as special_group_name,
    case when t.origin_type::text = 'credit_card_invoice_payment'
      then 'Pagamentos de cartões'::text end as special_row_name,
    coalesce(c.context, a.context) as context,
    'account:' || a.id::text as source_key,
    t.amount_minor::numeric(20, 0) as amount_minor
  from public.transactions t
  join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
  left join public.categories c on c.id = t.category_id and c.user_id = t.user_id
  cross join (values ('competence'::text), ('cash'::text)) as basis(value)
  where t.status in ('pending', 'completed') and t.is_active
    and t.origin_type::text <> 'investment'
    and (basis.value = 'cash' or t.origin_type::text <> 'credit_card_invoice_payment')
  union all
  select basis.value, t.user_id, date_trunc('month', t.transaction_date)::date,
    a.currency, 'income'::public.transaction_kind,
    'investment-income:' || coalesce(f.income_type::text, 'other'),
    null::uuid, 'Rendimentos de investimentos'::text,
    case coalesce(f.income_type::text, 'other')
      when 'interest_on_capital' then 'Juros sobre capital'
      when 'dividend' then 'Dividendos'
      when 'bonus' then 'Bonificações em dinheiro'
      else 'Outros rendimentos' end,
    a.context, 'account:' || a.id::text, t.amount_minor::numeric(20, 0)
  from public.investment_cash_flows f
  join public.transactions t on t.id = f.transaction_id and t.user_id = f.user_id
  join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
  cross join (values ('competence'::text), ('cash'::text)) as basis(value)
  where f.cash_flow_type = 'income' and t.transaction_type = 'income'
    and t.status in ('pending', 'completed') and t.is_active
  union all
  select 'competence'::text, i.user_id,
    (date_trunc('month', p.purchase_date)::date
      + make_interval(months => i.installment_number - 1))::date,
    card.currency,
    case when p.entry_kind = 'purchase' then 'expense'::public.transaction_kind
      else 'income'::public.transaction_kind end,
    case when p.entry_kind = 'purchase'
      then coalesce(p.category_id::text, 'expense:uncategorized')
      else 'card-credit:' || p.entry_kind::text end,
    p.category_id,
    case when p.entry_kind = 'purchase' then null else 'Créditos de cartão' end,
    case p.entry_kind when 'refund' then 'Estornos' when 'cashback' then 'Cashback' else null end,
    coalesce(c.context, a.context, 'personal'::public.financial_context),
    'card:' || card.id::text, i.amount::numeric(20, 0)
  from public.credit_card_installments i
  join public.credit_card_purchases p on p.id = i.purchase_id and p.user_id = i.user_id
  join public.credit_cards card on card.id = i.credit_card_id and card.user_id = i.user_id
  left join public.categories c on c.id = p.category_id and c.user_id = i.user_id
  left join public.accounts a on a.id = card.linked_account_id and a.user_id = card.user_id
  where p.status = 'active' and i.status <> 'cancelled'
  union all
  select 'cash'::text, tr.user_id, date_trunc('month', tr.transaction_date)::date,
    tr.currency, 'expense'::public.transaction_kind, 'expense:card-payments',
    null::uuid, 'Pagamentos de cartões'::text, 'Pagamentos de cartões'::text,
    a.context, 'account:' || a.id::text, tr.amount_minor::numeric(20, 0)
  from public.transfers tr
  join public.accounts a on a.id = tr.source_account_id and a.user_id = tr.user_id
  where tr.destination_credit_card_id is not null and tr.status in ('pending', 'completed') and tr.is_active
), classified as (
  select e.*,
    coalesce(e.special_group_name, g.name,
      case when e.section = 'income' then 'Outras receitas' else 'Outras despesas' end) as group_name,
    coalesce(e.special_row_name,
      case when parent.id is not null then parent.name || ' › ' || c.name else c.name end,
      'Sem categoria') as row_name
  from raw_entries e
  left join public.categories c on c.id = e.category_id and c.user_id = e.user_id
  left join public.categories parent on parent.id = c.parent_id and parent.user_id = c.user_id
  left join public.category_groups g on g.id = c.group_id and g.user_id = c.user_id
)
select basis, user_id, reference_month, currency, section, row_id, category_id,
  group_name, row_name, context, source_key,
  sum(amount_minor)::numeric(20, 0) as amount_minor
from classified
group by basis, user_id, reference_month, currency, section, row_id,
  category_id, group_name, row_name, context, source_key;

create or replace view public.financial_report_entry_details
with (security_invoker = true) as
select basis.value as basis, t.user_id,
  date_trunc('month', t.transaction_date)::date as reference_month,
  t.transaction_date as entry_date, a.currency, t.transaction_type as section,
  case when t.origin_type::text = 'credit_card_invoice_payment'
    then 'expense:card-payments'
    else coalesce(t.category_id::text, t.transaction_type::text || ':uncategorized') end as row_id,
  case when t.origin_type::text = 'credit_card_invoice_payment'
    then null::uuid else t.category_id end as category_id,
  coalesce(c.context, a.context) as context,
  'account:' || a.id::text as source_key,
  'transaction'::text as entry_kind, t.id as entry_id,
  t.description, t.amount_minor::numeric(20,0) as amount_minor
from public.transactions t
join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
left join public.categories c on c.id = t.category_id and c.user_id = t.user_id
cross join (values ('competence'::text), ('cash'::text)) as basis(value)
where t.status in ('pending', 'completed') and t.is_active and t.origin_type::text <> 'investment'
  and (basis.value = 'cash' or t.origin_type::text <> 'credit_card_invoice_payment')
union all
select basis.value, t.user_id, date_trunc('month', t.transaction_date)::date,
  t.transaction_date, a.currency, 'income'::public.transaction_kind,
  'investment-income:' || coalesce(f.income_type::text, 'other'),
  null::uuid, a.context, 'account:' || a.id::text,
  'investment_income'::text, t.id, t.description, t.amount_minor::numeric(20,0)
from public.investment_cash_flows f
join public.transactions t on t.id = f.transaction_id and t.user_id = f.user_id
join public.accounts a on a.id = t.account_id and a.user_id = t.user_id
cross join (values ('competence'::text), ('cash'::text)) as basis(value)
where f.cash_flow_type = 'income' and t.transaction_type = 'income'
  and t.status in ('pending', 'completed') and t.is_active
union all
select 'competence'::text, i.user_id,
  (date_trunc('month', p.purchase_date)::date
    + make_interval(months => i.installment_number - 1))::date,
  p.purchase_date, card.currency,
  case when p.entry_kind = 'purchase' then 'expense'::public.transaction_kind
    else 'income'::public.transaction_kind end,
  case when p.entry_kind = 'purchase'
    then coalesce(p.category_id::text, 'expense:uncategorized')
    else 'card-credit:' || p.entry_kind::text end,
  p.category_id, coalesce(c.context, a.context, 'personal'::public.financial_context),
  'card:' || card.id::text, 'card_installment'::text, i.id,
  p.description, i.amount::numeric(20,0)
from public.credit_card_installments i
join public.credit_card_purchases p on p.id = i.purchase_id and p.user_id = i.user_id
join public.credit_cards card on card.id = i.credit_card_id and card.user_id = i.user_id
left join public.categories c on c.id = p.category_id and c.user_id = i.user_id
left join public.accounts a on a.id = card.linked_account_id and a.user_id = card.user_id
where p.status = 'active' and i.status <> 'cancelled'
union all
select 'cash'::text, tr.user_id, date_trunc('month', tr.transaction_date)::date,
  tr.transaction_date, tr.currency, 'expense'::public.transaction_kind,
  'expense:card-payments'::text, null::uuid, a.context,
  'account:' || a.id::text, 'card_payment'::text, tr.id,
  'Pagamento de cartão'::text, tr.amount_minor::numeric(20,0)
from public.transfers tr
join public.accounts a on a.id = tr.source_account_id and a.user_id = tr.user_id
where tr.destination_credit_card_id is not null and tr.status in ('pending', 'completed') and tr.is_active;

revoke all on public.financial_report_entries_by_source from public, anon;
grant select on public.financial_report_entries_by_source to authenticated;
revoke all on public.financial_report_entry_details from public, anon;
grant select on public.financial_report_entry_details to authenticated;

-- The dashboard uses the report's source rows so its monthly totals and
-- category breakdown agree with the drilldown, including planned entries.
create or replace view public.financial_dashboard_monthly_basis
with (security_invoker = true) as
with totals as (
  select basis, user_id, reference_month, currency,
    coalesce(sum(amount_minor) filter (where section = 'income'), 0)::numeric(20,0) as income_amount_minor,
    coalesce(sum(amount_minor) filter (where section = 'expense'), 0)::numeric(20,0) as expense_amount_minor
  from public.financial_report_entries_by_source
  group by basis, user_id, reference_month, currency
), plans as (
  select b.user_id, b.reference_month, b.currency,
    sum(b.planned_amount_minor)::numeric(20,0) as planned_amount_minor
  from public.monthly_budgets b
  join public.categories c on c.id = b.category_id
    and c.user_id = b.user_id and c.kind = 'expense'
  group by b.user_id, b.reference_month, b.currency
), dimensions as (
  select basis, user_id, reference_month, currency from totals
  union
  select 'competence'::text, user_id, reference_month, currency from plans
)
select d.basis, d.user_id, d.reference_month, d.currency,
  coalesce(t.income_amount_minor,0)::numeric(20,0) as income_amount_minor,
  coalesce(t.expense_amount_minor,0)::numeric(20,0) as expense_amount_minor,
  (coalesce(t.income_amount_minor,0)-coalesce(t.expense_amount_minor,0))::numeric(20,0) as result_amount_minor,
  case when d.basis = 'competence' then coalesce(p.planned_amount_minor,0)
    else 0 end::numeric(20,0) as planned_amount_minor,
  case when d.basis = 'competence' and coalesce(p.planned_amount_minor,0)>0
    then round(coalesce(t.expense_amount_minor,0)*100.0/p.planned_amount_minor,2)
    else null::numeric end as budget_percentage_consumed
from dimensions d
left join totals t on t.basis=d.basis and t.user_id=d.user_id
  and t.reference_month=d.reference_month and t.currency=d.currency
left join plans p on p.user_id=d.user_id
  and p.reference_month=d.reference_month and p.currency=d.currency;

create or replace view public.financial_dashboard_expense_categories_basis
with (security_invoker = true) as
select e.basis, e.user_id, e.reference_month, e.currency, e.category_id,
  coalesce(c.name, e.row_name) as category_name, e.context,
  sum(e.amount_minor)::numeric(20,0) as expense_amount_minor
from public.financial_report_entries_by_source e
left join public.categories c on c.id=e.category_id and c.user_id=e.user_id
where e.section='expense'
group by e.basis,e.user_id,e.reference_month,e.currency,e.category_id,
  coalesce(c.name,e.row_name),e.context;

revoke all on public.financial_dashboard_monthly_basis from public, anon;
grant select on public.financial_dashboard_monthly_basis to authenticated;
revoke all on public.financial_dashboard_expense_categories_basis from public, anon;
grant select on public.financial_dashboard_expense_categories_basis to authenticated;

-- An open invoice has a live, single pending expense in its paying account.
-- Updates to its total are applied to the same transaction before closing.
create or replace function private.sync_credit_card_invoice_forecast(
  target_invoice_id uuid,
  account_override uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invoice_record public.credit_card_invoices%rowtype;
  card_record public.credit_cards%rowtype;
  forecast_record public.transactions%rowtype;
  preferred_account_id uuid;
begin
  select * into invoice_record from public.credit_card_invoices
    where id=target_invoice_id for update;
  if not found then return null; end if;

  select * into card_record from public.credit_cards
    where id=invoice_record.credit_card_id and user_id=invoice_record.user_id;

  select * into forecast_record from public.transactions
    where user_id=invoice_record.user_id
      and credit_card_invoice_id=invoice_record.id
      and origin_type='credit_card_invoice_payment'
      and status='pending'
    order by is_active desc, created_at desc
    limit 1 for update;

  if invoice_record.status='paid' then
    return null;
  end if;

  if invoice_record.total_amount <= 0 then
    if forecast_record.id is not null and forecast_record.is_active then
      update public.transactions set is_active=false
        where id=forecast_record.id and user_id=invoice_record.user_id;
    end if;
    return null;
  end if;

  if account_override is not null then
    select id into preferred_account_id from public.accounts
      where id=account_override and user_id=invoice_record.user_id
        and archived_at is null and currency=card_record.currency;
    if preferred_account_id is null then
      raise exception 'invalid_forecast_account' using errcode='23514';
    end if;
  elsif forecast_record.id is not null then
    select id into preferred_account_id from public.accounts
      where id=forecast_record.account_id and user_id=invoice_record.user_id
        and archived_at is null and currency=card_record.currency;
  end if;

  if preferred_account_id is null then
    select a.id into preferred_account_id
    from public.credit_card_payments p
    join public.accounts a on a.id=p.source_account_id
      and a.user_id=p.user_id and a.archived_at is null
      and a.currency=card_record.currency
    where p.user_id=invoice_record.user_id
      and p.credit_card_id=invoice_record.credit_card_id
      and p.state='active'
    order by p.payment_date desc,p.created_at desc
    limit 1;
  end if;
  if preferred_account_id is null then
    select id into preferred_account_id from public.accounts
      where id=card_record.linked_account_id and user_id=invoice_record.user_id
        and archived_at is null and currency=card_record.currency;
  end if;
  if preferred_account_id is null then return null; end if;

  if forecast_record.id is null then
    insert into public.transactions (
      user_id,account_id,category_id,transaction_type,description,amount_minor,
      transaction_date,status,notes,is_active,origin_type,origin_id,credit_card_invoice_id
    ) values (
      invoice_record.user_id,preferred_account_id,null,'expense',
      'Previsão de pagamento de fatura · '||card_record.name,
      invoice_record.total_amount::bigint,invoice_record.due_date,'pending',
      'Valor previsto; atualizado com os lançamentos até o fechamento.',
      true,'credit_card_invoice_payment',invoice_record.id,invoice_record.id
    ) returning id into forecast_record.id;
  else
    update public.transactions
      set account_id=preferred_account_id,
          amount_minor=invoice_record.total_amount::bigint,
          transaction_date=invoice_record.due_date,
          description='Previsão de pagamento de fatura · '||card_record.name,
          notes='Valor previsto; atualizado com os lançamentos até o fechamento.',
          is_active=true
      where id=forecast_record.id and user_id=invoice_record.user_id;
  end if;
  return forecast_record.id;
end;
$$;
revoke all on function private.sync_credit_card_invoice_forecast(uuid,uuid)
  from public,anon,authenticated;

create or replace function private.sync_open_invoice_forecast_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='open' then
    perform private.sync_credit_card_invoice_forecast(new.id);
  end if;
  return new;
end;
$$;
revoke all on function private.sync_open_invoice_forecast_trigger()
  from public,anon,authenticated;

create trigger credit_card_invoices_sync_open_forecast
after insert or update of total_amount,due_date,status
on public.credit_card_invoices
for each row execute function private.sync_open_invoice_forecast_trigger();

-- Keep the existing close/payment behavior, then restore an explicit paying
-- account selected while the invoice was open (the old close function used
-- to overwrite it with the card's linked account).
alter function private.close_credit_card_invoice(uuid)
  rename to close_credit_card_invoice_before_open_forecast;

create function private.close_credit_card_invoice(target_invoice_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  previous_account_id uuid;
  completed boolean;
begin
  select t.account_id into previous_account_id
  from public.transactions t
  where t.credit_card_invoice_id=target_invoice_id
    and t.origin_type='credit_card_invoice_payment'
    and t.status='pending' and t.is_active
  order by t.created_at desc limit 1;

  completed := private.close_credit_card_invoice_before_open_forecast(target_invoice_id);
  if completed and exists (
    select 1 from public.credit_card_invoices i
      where i.id=target_invoice_id and i.status='closed'
  ) then
    perform private.sync_credit_card_invoice_forecast(target_invoice_id,previous_account_id);
  end if;
  return completed;
end;
$$;
revoke all on function private.close_credit_card_invoice(uuid)
  from public,anon,authenticated;
revoke all on function private.close_credit_card_invoice_before_open_forecast(uuid)
  from public,anon,authenticated;

-- The client changes only the paying account; the invoice amount is always
-- derived from the card entries and stays synchronized by the trigger.
create or replace function public.set_credit_card_invoice_forecast_account(
  target_invoice_id uuid,
  target_account_id uuid
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := (select auth.uid());
  invoice_record public.credit_card_invoices%rowtype;
begin
  if owner_id is null then
    raise exception 'authentication_required' using errcode='42501';
  end if;
  select * into invoice_record from public.credit_card_invoices
    where id=target_invoice_id and user_id=owner_id for update;
  if not found then
    raise exception 'invoice_not_found' using errcode='P0002';
  end if;
  if invoice_record.status='paid' then
    raise exception 'invoice_already_paid' using errcode='23514';
  end if;
  return private.sync_credit_card_invoice_forecast(target_invoice_id,target_account_id);
end;
$$;

notify pgrst, 'reload schema';
revoke all on function public.set_credit_card_invoice_forecast_account(uuid,uuid)
  from public,anon;
grant execute on function public.set_credit_card_invoice_forecast_account(uuid,uuid)
  to authenticated;

-- Existing open future invoices acquire a pending forecast immediately.
do $$
declare
  item record;
  previous_user_claim text := current_setting('request.jwt.claim.sub', true);
begin
  for item in select id,user_id from public.credit_card_invoices
    where status='open'
      and due_date >= (now() at time zone 'America/Sao_Paulo')::date
      and total_amount>0
  loop
    -- The existing transaction validator requires the owner's auth claim.
    -- This is confined to the migration transaction and restored afterward.
    perform set_config('request.jwt.claim.sub',item.user_id::text,true);
    perform private.sync_credit_card_invoice_forecast(item.id);
  end loop;
  perform set_config('request.jwt.claim.sub',coalesce(previous_user_claim,''),true);
end;
$$;
