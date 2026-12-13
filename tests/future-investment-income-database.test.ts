import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const account = "00000000-0000-0000-0000-000000000011";
const position = "00000000-0000-0000-0000-000000000021";
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create schema auth; create schema private; create role authenticated; create role anon;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create type public.transaction_origin_type as enum ('manual','credit_card_invoice_payment','system','investment');
    create type public.transaction_status as enum ('pending','completed');
    create type public.transaction_kind as enum ('income','expense');
    create type public.investment_cash_flow_type as enum ('contribution','redemption','income');
    create type public.investment_income_type as enum ('interest_on_capital','dividend','bonus','other');
    create type public.investment_class as enum ('stock');
    create table public.accounts (
      id uuid primary key, user_id uuid not null, type text not null,
      archived_at timestamptz, currency text not null, context text not null
    );
    create table public.investment_positions (
      id uuid primary key, user_id uuid not null, institution text not null,
      investment_class public.investment_class not null, asset_name text not null,
      currency text not null, quantity numeric not null default 0,
      accumulated_cost_minor bigint not null default 0,
      current_value_minor bigint not null default 0,
      position_date date not null, context text not null,
      history_is_complete boolean not null default true, notes text,
      is_active boolean not null default true, archived_at timestamptz,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
      investment_type text not null default 'stock'
    );
    create table public.transactions (
      id uuid primary key default gen_random_uuid(), user_id uuid not null,
      account_id uuid not null references public.accounts(id), category_id uuid,
      transaction_type public.transaction_kind not null, description text not null,
      amount_minor bigint not null, transaction_date date not null,
      status public.transaction_status not null, notes text, is_active boolean not null,
      origin_type public.transaction_origin_type not null, origin_id uuid,
      credit_card_invoice_id uuid, recurring_transaction_id uuid,
      constraint transactions_origin_consistency check (true)
    );
    create table public.investment_cash_flows (
      id uuid primary key default gen_random_uuid(), position_id uuid not null references public.investment_positions(id),
      user_id uuid not null, cash_flow_type public.investment_cash_flow_type not null,
      income_type public.investment_income_type, transaction_id uuid references public.transactions(id) on delete cascade,
      amount_minor bigint not null, quantity numeric, cash_flow_date date not null, notes text,
      position_value_delta_minor bigint not null default 0,
      position_cost_delta_minor bigint not null default 0,
      position_quantity_delta numeric not null default 0
    );
    create function private.update_investment_cash_flow(uuid,bigint,numeric,date,text,text)
      returns uuid language sql as $$ select null::uuid $$;
  `);
  await db.exec(readFileSync("supabase/migrations/20261207011941_future_investment_income.sql", "utf8"));
  await db.exec(`
    create trigger investment_cash_flows_validate before insert on public.investment_cash_flows
      for each row execute function public.validate_investment_cash_flow();
    create trigger investment_cash_flows_validate_updated_date before update of cash_flow_date
      on public.investment_cash_flows for each row
      execute function public.validate_investment_cash_flow_date_update();
    alter table public.accounts enable row level security;
    alter table public.investment_positions enable row level security;
    alter table public.transactions enable row level security;
    alter table public.investment_cash_flows enable row level security;
    create policy own_accounts on public.accounts to authenticated using (auth.uid() = user_id);
    create policy own_positions on public.investment_positions to authenticated using (auth.uid() = user_id);
    create policy own_transactions on public.transactions to authenticated using (auth.uid() = user_id);
    create policy own_flows on public.investment_cash_flows to authenticated using (auth.uid() = user_id);
    grant usage on schema public, private, auth to authenticated;
    grant select on all tables in schema public to authenticated;
    grant update on public.transactions to authenticated;
  `);
}, 60_000);

afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec(`begin; set request.jwt.claim.sub='${owner}';
    insert into public.accounts(id,user_id,type,currency,context)
      values('${account}','${owner}','investment','BRL','personal');
    insert into public.investment_positions(id,user_id,institution,investment_class,asset_name,currency,
      current_value_minor,position_date,context)
      values('${position}','${owner}','Corretora','stock','TRBL','BRL',10000,current_date,'personal');`);
});
afterEach(async () => { await db.exec("reset role; rollback;"); });

const create = (date: string, amount = 440, event = "dividend") => db.query<{create_planned_investment_income: string}>(
  "select public.create_planned_investment_income($1,$2,$3,'TRBL', $4,null,$5,null)",
  [account, position, event, amount, date],
);

describe("future investment income", () => {
  it("creates a pending linked income without changing realized return or principal", async () => {
    await db.exec("set role authenticated");
    const id = (await create("2099-12-14")).rows[0].create_planned_investment_income;
    const tx = (await db.query<{status: string; amount_minor: number}>(
      "select status,amount_minor from public.transactions where id=$1", [id],
    )).rows[0];
    expect(tx.status).toBe("pending");
    expect(Number(tx.amount_minor)).toBe(440);
    const flow = (await db.query<{income_type: string; position_value_delta_minor: number}>(
      "select income_type,position_value_delta_minor from public.investment_cash_flows where transaction_id=$1", [id],
    )).rows[0];
    expect(flow.income_type).toBe("dividend");
    expect(Number(flow.position_value_delta_minor)).toBe(0);
    const summary = (await db.query<{income_minor: number; current_value_minor: number}>(
      "select income_minor,current_value_minor from public.investment_position_summary",
    )).rows[0];
    expect(Number(summary.income_minor)).toBe(0);
    expect(Number(summary.current_value_minor)).toBe(10000);
  });

  it("updates the prediction atomically and recognizes it only after confirmation", async () => {
    await db.exec("set role authenticated");
    const id = (await create("2099-12-14")).rows[0].create_planned_investment_income;
    const flow = (await db.query<{id: string}>(
      "select id from public.investment_cash_flows where transaction_id=$1", [id],
    )).rows[0];
    await db.query("select public.update_investment_cash_flow($1,500,null,(now() at time zone 'America/Sao_Paulo')::date,'TRBL ajustado',null)", [flow.id]);
    expect((await db.query<{status: string; amount_minor: number}>(
      "select status,amount_minor from public.transactions where id=$1", [id],
    )).rows[0]).toMatchObject({ status: "pending", amount_minor: 500 });
    expect(Number((await db.query<{income_minor: number}>(
      "select income_minor from public.investment_position_summary",
    )).rows[0].income_minor)).toBe(0);
    await db.query("update public.transactions set status='completed' where id=$1", [id]);
    expect(Number((await db.query<{income_minor: number}>(
      "select income_minor from public.investment_position_summary",
    )).rows[0].income_minor)).toBe(500);
  });

  it("rejects future capital movements and another user's position", async () => {
    await db.exec("set role authenticated; savepoint invalid");
    await expect(create("2099-12-14", 440, "contribution")).rejects.toThrow();
    await db.exec(`rollback to invalid; set request.jwt.claim.sub='${other}'; savepoint other_user`);
    await expect(create("2099-12-14")).rejects.toThrow();
    await db.exec("rollback to other_user");
  });
});
