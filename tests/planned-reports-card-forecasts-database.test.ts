import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const accountA = "00000000-0000-0000-0000-000000000011";
const accountB = "00000000-0000-0000-0000-000000000012";
const card = "00000000-0000-0000-0000-000000000021";
const invoice = "00000000-0000-0000-0000-000000000031";
const historicAccount = "00000000-0000-0000-0000-000000000041";
const historicCard = "00000000-0000-0000-0000-000000000042";
const historicInvoice = "00000000-0000-0000-0000-000000000043";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anon; create schema auth; create schema private;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create type public.transaction_kind as enum ('income','expense');
    create type public.financial_context as enum ('personal','business');
    create table public.accounts(
      id uuid primary key,user_id uuid,currency char(3),context public.financial_context,
      archived_at timestamptz
    );
    create table public.category_groups(id uuid primary key,user_id uuid,name text);
    create table public.categories(
      id uuid primary key,user_id uuid,parent_id uuid,group_id uuid,name text,
      kind public.transaction_kind,context public.financial_context
    );
    create table public.transactions(
      id uuid primary key default gen_random_uuid(),user_id uuid,account_id uuid,
      category_id uuid,transaction_type public.transaction_kind,description text,
      amount_minor bigint,transaction_date date,status text,notes text,
      is_active boolean default true,origin_type text default 'manual',origin_id uuid,
      credit_card_invoice_id uuid,created_at timestamptz default now()
    );
    create table public.investment_cash_flows(
      transaction_id uuid,user_id uuid,cash_flow_type text,income_type text
    );
    create table public.credit_cards(
      id uuid primary key,user_id uuid,name text,currency char(3),linked_account_id uuid
    );
    create table public.credit_card_invoices(
      id uuid primary key,user_id uuid,credit_card_id uuid,closing_date date,due_date date,
      status text,total_amount numeric(16,0),paid_amount numeric(16,0) default 0,
      closed_at timestamptz,paid_at timestamptz,payment_account_id uuid,
      payment_transaction_id uuid
    );
    create table public.credit_card_purchases(
      id uuid primary key,user_id uuid,category_id uuid,entry_kind text,purchase_date date,
      status text,description text
    );
    create table public.credit_card_installments(
      id uuid primary key,user_id uuid,purchase_id uuid,credit_card_id uuid,
      invoice_id uuid,installment_number integer,amount numeric(16,0),status text
    );
    create table public.credit_card_payments(
      id uuid primary key default gen_random_uuid(),user_id uuid,credit_card_id uuid,
      source_account_id uuid,payment_date date,created_at timestamptz default now(),
      state text
    );
    create table public.transfers(
      id uuid primary key,user_id uuid,transaction_date date,currency char(3),
      destination_credit_card_id uuid,source_account_id uuid,status text,
      is_active boolean,amount_minor bigint
    );
    create table public.monthly_budgets(
      user_id uuid,reference_month date,currency char(3),
      planned_amount_minor bigint,category_id uuid
    );
    create function private.close_credit_card_invoice(target_invoice_id uuid)
    returns boolean language plpgsql security definer as $$
    begin
      update public.credit_card_invoices set status='closed' where id=target_invoice_id;
      update public.transactions set account_id=(select linked_account_id
        from public.credit_cards where id=(select credit_card_id from public.credit_card_invoices
          where id=target_invoice_id))
        where credit_card_invoice_id=target_invoice_id and status='pending';
      return true;
    end; $$;
    create function public.validate_financial_transaction()
    returns trigger language plpgsql as $$
    begin
      if new.user_id is distinct from auth.uid() then
        raise exception 'transaction_user_mismatch' using errcode='42501';
      end if;
      return new;
    end; $$;
    create trigger validate_financial_transaction before insert or update
      on public.transactions for each row execute function public.validate_financial_transaction();
    grant usage on schema public,private,auth to authenticated;
    grant select on all tables in schema public to authenticated;
  `);
  await db.exec(`insert into public.accounts(id,user_id,currency,context)
      values('${historicAccount}','${owner}','BRL','personal');
    insert into public.credit_cards(id,user_id,name,currency,linked_account_id)
      values('${historicCard}','${owner}','Histórico','BRL','${historicAccount}');
    insert into public.credit_card_invoices(id,user_id,credit_card_id,closing_date,due_date,status,total_amount)
      values('${historicInvoice}','${owner}','${historicCard}','2099-01-15','2099-01-22','open',1234);`);
  await db.exec(readFileSync(
    "supabase/migrations/20261207014626_planned_reports_card_forecasts.sql", "utf8",
  ));
}, 60_000);

afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`begin; set request.jwt.claim.sub='${owner}';
    insert into public.accounts(id,user_id,currency,context) values
      ('${accountA}','${owner}','BRL','personal'),
      ('${accountB}','${owner}','BRL','personal');
    insert into public.credit_cards(id,user_id,name,currency,linked_account_id)
      values('${card}','${owner}','Nubank','BRL','${accountA}');
  `);
});
afterEach(async () => { await db.exec("reset role; rollback;"); });

describe("planned reporting and card forecasts", () => {
  it("backfills existing open invoices under their owner without leaking an auth claim", async () => {
    const rows = (await db.query<{account_id:string;amount_minor:number}>(
      "select account_id,amount_minor from public.transactions where credit_card_invoice_id=$1",
      [historicInvoice],
    )).rows;
    expect(rows).toMatchObject([{account_id:historicAccount,amount_minor:1234}]);
  });
  it("includes future pending income in report, drilldown and dashboard", async () => {
    await db.exec(`insert into public.transactions(user_id,account_id,transaction_type,
      description,amount_minor,transaction_date,status,is_active)
      values('${owner}','${accountA}','income','Receita futura',150000,'2027-01-14',
      'pending',true)`);
    const report = await db.query<{ amount_minor: number }>(
      "select amount_minor from public.financial_report_entries_by_source where basis='competence' and reference_month='2027-01-01'",
    );
    const dashboard = await db.query<{ income_amount_minor: number }>(
      "select income_amount_minor from public.financial_dashboard_monthly_basis where basis='competence' and reference_month='2027-01-01'",
    );
    const details = await db.query(
      "select * from public.financial_report_entry_details where basis='competence' and reference_month='2027-01-01'",
    );
    expect(Number(report.rows[0].amount_minor)).toBe(150000);
    expect(Number(dashboard.rows[0].income_amount_minor)).toBe(150000);
    expect(details.rows).toHaveLength(1);
  });

  it("uses last paid account, adjusts one pending forecast and preserves a manual account on close", async () => {
    await db.exec(`insert into public.credit_card_payments(user_id,credit_card_id,
      source_account_id,payment_date,state)
      values('${owner}','${card}','${accountB}','2026-11-22','active');
      insert into public.credit_card_invoices(id,user_id,credit_card_id,closing_date,due_date,
        status,total_amount) values
      ('${invoice}','${owner}','${card}','2027-01-15','2027-01-22','open',66532);`);
    const forecast = async () => (await db.query<{id:string;account_id:string;amount_minor:number}>(
      "select id,account_id,amount_minor from public.transactions where credit_card_invoice_id=$1 and is_active",
      [invoice],
    )).rows;
    await expect(forecast()).resolves.toMatchObject([{ account_id: accountB, amount_minor: 66532 }]);
    const first = (await forecast())[0].id;
    await db.exec(`update public.credit_card_invoices set total_amount=70000 where id='${invoice}'`);
    expect((await forecast())[0]).toMatchObject({ id: first, account_id: accountB, amount_minor: 70000 });
    await db.exec("set role authenticated");
    await db.query("select public.set_credit_card_invoice_forecast_account($1,$2)", [invoice, accountA]);
    await db.exec("reset role");
    await db.exec(`update public.credit_card_invoices set total_amount=71000 where id='${invoice}'`);
    expect((await forecast())[0]).toMatchObject({ id: first, account_id: accountA, amount_minor: 71000 });
    await db.query("select private.close_credit_card_invoice($1)", [invoice]);
    expect((await forecast())[0]).toMatchObject({ id: first, account_id: accountA, amount_minor: 71000 });
    const cash = await db.query<{ expense_amount_minor: number }>(
      "select expense_amount_minor from public.financial_dashboard_monthly_basis where basis='cash' and reference_month='2027-01-01'",
    );
    expect(Number(cash.rows[0].expense_amount_minor)).toBe(71000);
  });

  it("deactivates zeroed forecasts and rejects cross-user account changes", async () => {
    await db.exec(`insert into public.credit_card_invoices(id,user_id,credit_card_id,
      closing_date,due_date,status,total_amount) values
      ('${invoice}','${owner}','${card}','2027-01-15','2027-01-22','open',50000);
      update public.credit_card_invoices set total_amount=0 where id='${invoice}';`);
    expect((await db.query<{is_active:boolean}>(
      "select is_active from public.transactions where credit_card_invoice_id=$1", [invoice],
    )).rows[0].is_active).toBe(false);
    await db.exec(`set request.jwt.claim.sub='${other}'; set role authenticated; savepoint denied`);
    await expect(db.query(
      "select public.set_credit_card_invoice_forecast_account($1,$2)", [invoice, accountB],
    )).rejects.toThrow("invoice_not_found");
    await db.exec("rollback to denied");
  });
});
