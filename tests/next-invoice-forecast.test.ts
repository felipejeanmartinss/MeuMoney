import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261228051654_next_invoice_forecast_only.sql",
  "utf8",
);

describe("previsão da próxima fatura", () => {
  it("retira previsões distantes e libera cada seguinte apenas após o pagamento", async () => {
    const db = new PGlite();
    const user = "00000000-0000-0000-0000-000000000001";
    const card = "00000000-0000-0000-0000-000000000002";
    const invoiceIds = [3, 4, 5].map((last) =>
      `00000000-0000-0000-0000-00000000000${last}`,
    );
    try {
      await db.exec(`
        create role anon; create role authenticated; create schema private;
        create table public.credit_card_invoices (
          id uuid primary key, user_id uuid not null, credit_card_id uuid not null,
          reference_month date not null, due_date date not null,
          total_amount bigint not null, status text not null
        );
        create table public.transactions (
          id uuid primary key, user_id uuid not null, credit_card_invoice_id uuid not null,
          origin_type text not null, status text not null, is_active boolean not null
        );
        create function private.sync_credit_card_invoice_forecast(
          target_invoice_id uuid, account_override uuid default null
        ) returns uuid language plpgsql as $$
        declare result_id uuid;
        begin
          select id into result_id from public.transactions
          where credit_card_invoice_id = target_invoice_id and status = 'pending';
          if result_id is null then
            insert into public.transactions
            select gen_random_uuid(), i.user_id, i.id,
              'credit_card_invoice_payment', 'pending', true
            from public.credit_card_invoices i where i.id = target_invoice_id
            returning id into result_id;
          else
            update public.transactions set is_active = true where id = result_id;
          end if;
          return result_id;
        end;
        $$;
      `);
      await db.query(
        `insert into public.credit_card_invoices values (
          '00000000-0000-0000-0000-000000000006', $1, $2,
          '2025-12-01', '2025-12-22', 10000, 'closed'
        )`,
        [user, card],
      );
      await db.query(
        `insert into public.transactions values (
          '00000000-0000-0000-0000-000000000007', $1,
          '00000000-0000-0000-0000-000000000006',
          'credit_card_invoice_payment', 'completed', true
        )`,
        [user],
      );
      for (const [index, id] of invoiceIds.entries()) {
        await db.query(
          `insert into public.credit_card_invoices values ($1, $2, $3, $4, $5, 10000, 'open')`,
          [id, user, card, `2026-${String(index + 1).padStart(2, "0")}-01`, `2026-${String(index + 1).padStart(2, "0")}-22`],
        );
        await db.query(`select private.sync_credit_card_invoice_forecast($1)`, [id]);
      }

      await db.exec(migration);
      await db.exec(`create trigger credit_card_invoices_sync_open_forecast
        after insert or update of total_amount,due_date,status on public.credit_card_invoices
        for each row execute function private.sync_open_invoice_forecast_trigger();`);

      const active = async () => (await db.query<{ credit_card_invoice_id: string }>(
        `select credit_card_invoice_id from public.transactions where is_active and status = 'pending' order by credit_card_invoice_id`,
      )).rows.map((row) => row.credit_card_invoice_id);

      expect(await active()).toEqual([invoiceIds[0]]);
      await db.query(`update public.credit_card_invoices set status = 'closed' where id = $1`, [invoiceIds[0]]);
      expect(await active()).toEqual([invoiceIds[0]]);
      await db.query(`update public.credit_card_invoices set status = 'paid' where id = $1`, [invoiceIds[0]]);
      expect(await active()).toEqual([invoiceIds[1]]);
      await db.query(`update public.credit_card_invoices set status = 'paid' where id = $1`, [invoiceIds[1]]);
      expect(await active()).toEqual([invoiceIds[2]]);
    } finally {
      await db.close();
    }
  });
});
