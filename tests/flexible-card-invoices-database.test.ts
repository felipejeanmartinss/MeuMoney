import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261229013000_flexible_unpaid_card_invoices.sql", "utf8");
const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
const card = "00000000-0000-0000-0000-000000000003";
const purchase = "00000000-0000-0000-0000-000000000004";
const category = "00000000-0000-0000-0000-000000000005";
const invoice = "00000000-0000-0000-0000-000000000006";

describe("correções de faturas não pagas", () => {
  it("preserva data da compra ao mover ciclo, permite reabrir e corrigir metadados", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        create schema auth; create schema private; create role anon; create role authenticated;
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        create type public.credit_card_entry_kind as enum ('purchase','refund','cashback');
        create type public.credit_card_invoice_status as enum ('open','closed','overdue','paid');
        create table public.categories (id uuid primary key, user_id uuid, kind text, archived_at timestamptz);
        create table public.credit_cards (id uuid primary key, user_id uuid, closing_day int, due_day int);
        create table public.credit_card_purchases (id uuid primary key, user_id uuid, credit_card_id uuid, status text, entry_kind public.credit_card_entry_kind, is_recurring boolean, recurring_source_purchase_id uuid, category_id uuid, description text, notes text, purchase_date date);
        create table public.credit_card_invoices (id uuid primary key default gen_random_uuid(), user_id uuid, credit_card_id uuid, reference_month date, status public.credit_card_invoice_status, payment_transaction_id uuid, closed_at timestamptz, total_amount bigint default 0);
        create table public.credit_card_installments (id uuid primary key default gen_random_uuid(), user_id uuid, purchase_id uuid, invoice_id uuid, installment_number int, status text, amount bigint, competence_date date);
        create function public.ensure_credit_card_invoice(target_user uuid, target_card uuid, target_month date, closing_day int, due_day int)
          returns uuid language plpgsql as $$ declare result uuid; begin
            select id into result from public.credit_card_invoices where credit_card_id=target_card and reference_month=target_month;
            if result is null then insert into public.credit_card_invoices (user_id,credit_card_id,reference_month,status) values (target_user,target_card,target_month,'open') returning id into result; end if;
            return result; end; $$;
        create function private.refresh_unpaid_credit_card_invoice_total(target_invoice_id uuid) returns void language plpgsql as $$ begin
          update public.credit_card_invoices set total_amount=(select coalesce(sum(amount),0) from public.credit_card_installments where invoice_id=target_invoice_id and status <> 'cancelled') where id=target_invoice_id;
        end; $$;
        create function private.cancel_credit_card_purchase(target_purchase_id uuid) returns boolean language plpgsql as $$ begin
          if exists(select 1 from public.credit_card_installments ci join public.credit_card_invoices i on i.id=ci.invoice_id where ci.purchase_id=target_purchase_id and i.status <> 'open') then raise exception 'locked'; end if;
          update public.credit_card_purchases set status='cancelled' where id=target_purchase_id;
          update public.credit_card_installments set status='cancelled' where purchase_id=target_purchase_id;
          return true; end; $$;
        create function public.cancel_credit_card_purchase(target_purchase_id uuid) returns boolean language sql as $$ select private.cancel_credit_card_purchase(target_purchase_id); $$;
      `);
      await db.exec(migration);
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [owner]);
      await db.query("insert into public.categories values ($1,$2,'expense',null)", [category, owner]);
      await db.query("insert into public.credit_cards values ($1,$2,2,7)", [card, owner]);
      await db.query("insert into public.credit_card_purchases values ($1,$2,$3,'active','purchase',false,null,$4,'Compra','', '2026-12-28')", [purchase, owner, card, category]);
      await db.query("insert into public.credit_card_invoices (id,user_id,credit_card_id,reference_month,status,closed_at,total_amount) values ($1,$2,$3,'2027-01-01','closed',now(),39989)", [invoice, owner, card]);
      await db.query("insert into public.credit_card_installments (user_id,purchase_id,invoice_id,installment_number,status,amount,competence_date) values ($1,$2,$3,1,'invoiced',39989,'2027-01-01')", [owner, purchase, invoice]);

      await expect(db.query("select public.update_credit_card_purchase_details($1,$2,'Seguro automotivo',null)", [purchase, category])).resolves.toBeDefined();
      await db.query("update public.credit_card_invoices set status='paid' where id=$1", [invoice]);
      await expect(db.query("select public.move_credit_card_purchase_to_next_invoice($1)", [purchase])).rejects.toThrow("purchase_structure_locked");
      await db.query("update public.credit_card_invoices set status='closed' where id=$1", [invoice]);
      await db.query("select public.move_credit_card_purchase_to_next_invoice($1)", [purchase]);
      const moved = await db.query<{ purchase_date: string; reference_month: string }>("select p.purchase_date, i.reference_month from public.credit_card_purchases p join public.credit_card_installments ci on ci.purchase_id=p.id join public.credit_card_invoices i on i.id=ci.invoice_id where p.id=$1", [purchase]);
      expect(new Date(moved.rows[0].purchase_date).toISOString().slice(0, 10)).toBe("2026-12-28");
      expect(new Date(moved.rows[0].reference_month).toISOString().slice(0, 10)).toBe("2027-02-01");
      await db.query("select public.reopen_credit_card_invoice($1)", [invoice]);
      expect((await db.query<{ status: string }>("select status from public.credit_card_invoices where id=$1", [invoice])).rows[0].status).toBe("open");
      await db.query("update public.credit_card_invoices set status='closed' where reference_month='2027-02-01' and credit_card_id=$1", [card]);
      await db.query("select public.cancel_credit_card_purchase($1)", [purchase]);
      expect((await db.query<{ status: string }>("select status from public.credit_card_invoices where reference_month='2027-02-01' and credit_card_id=$1", [card])).rows[0].status).toBe("closed");
      expect((await db.query<{ total_amount: number }>("select total_amount from public.credit_card_invoices where reference_month='2027-02-01' and credit_card_id=$1", [card])).rows[0].total_amount).toBe(0);
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [other]);
      await expect(db.query("select public.update_credit_card_purchase_details($1,$2,'Alteração indevida',null)", [purchase, category])).rejects.toThrow();
    } finally { await db.close(); }
  });
});
