-- Isolated PostgreSQL fixture: never connects to the shared Supabase database.
create role anon;
create role authenticated;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.accounts(
 id uuid primary key,user_id uuid,name text,type text,context text,currency text,
 opening_balance_minor bigint default 0,opening_balance_date date,archived_at timestamptz,
 created_at timestamptz default now(),updated_at timestamptz default now()
);
create table public.transactions(
 id uuid primary key default gen_random_uuid(),user_id uuid,account_id uuid,category_id uuid,
 transaction_type text,description text,amount_minor bigint,transaction_date date,status text,
 notes text,is_active boolean default true,origin_type text default 'manual',origin_id uuid,
 credit_card_invoice_id uuid,reconciled_at timestamptz
);
create table public.transfers(
 id uuid primary key,user_id uuid,source_account_id uuid,destination_account_id uuid,
 amount_minor bigint,destination_amount_minor bigint,transaction_date date,status text,
 description text,notes text,is_active boolean default true
);
create table public.transfer_entries(
 id uuid primary key,user_id uuid,transfer_id uuid,account_id uuid,direction text,
 amount_minor bigint,transaction_date date,status text,is_active boolean default true,reconciled_at timestamptz
);
create table public.credit_cards(id uuid primary key,user_id uuid,name text,currency text);
create table public.credit_card_invoices(
 id uuid primary key,user_id uuid,credit_card_id uuid,reference_month date,status text,
 total_amount numeric,paid_amount numeric default 0,paid_at timestamptz,closed_at timestamptz,
 payment_account_id uuid,payment_transaction_id uuid
);
create table public.credit_card_installments(id uuid primary key,user_id uuid,invoice_id uuid,status text);
create table public.credit_card_payments(
 id uuid primary key default gen_random_uuid(),user_id uuid,credit_card_id uuid,invoice_id uuid unique,
 source_account_id uuid,payment_transaction_id uuid,amount_minor bigint,payment_date date
);
create table public.financing_contracts(
 id uuid primary key,user_id uuid,currency text,updated_at timestamptz default now(),unique(id,user_id)
);
create table public.financing_schedule_entries(
 id uuid primary key,user_id uuid,contract_id uuid,installment_number integer,due_date date,
 total_amount_minor bigint,extra_amortization_minor bigint default 0,payment_status text default 'scheduled',
 payment_date date,paid_amount_minor bigint default 0,linked_transaction_id uuid unique
);
create table public.financing_amortization_sources(contract_id uuid,installment_number integer,fgts_amount_minor bigint);
-- The pre-existing close/transfer implementations are collaborators; these two
-- fixture adapters model only their status transition. Payment and link functions
-- themselves are loaded verbatim from the repository migrations.
create function private.close_credit_card_invoice(target uuid) returns void language sql as $$
 update public.credit_card_invoices set status='closed',closed_at=now() where id=target and user_id=auth.uid()
$$;
create function private.update_account_transfer(target uuid,src uuid,dst uuid,amount bigint,dst_amount bigint,date_in date,status_in text,description_in text,notes_in text)
 returns void language plpgsql as $$ begin
 update public.transfers set status=status_in where id=target and user_id=auth.uid();
 update public.transfer_entries set status=status_in where transfer_id=target and user_id=auth.uid();
 end; $$;
create function public.set_account_entry_reconciled(target_entry_type text,target_entry_id uuid,target_reconciled boolean)
 returns boolean language sql as $$ select true $$;
grant usage on schema public,private,auth to authenticated;
grant select on public.accounts,public.transactions,public.transfer_entries to authenticated;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.transfer_entries enable row level security;
create policy own_accounts on public.accounts for select to authenticated using(user_id=auth.uid());
create policy own_transactions on public.transactions for select to authenticated using(user_id=auth.uid());
create policy own_transfer_entries on public.transfer_entries for select to authenticated using(user_id=auth.uid());
