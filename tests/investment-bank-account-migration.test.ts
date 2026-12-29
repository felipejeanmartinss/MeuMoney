import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261229014500_investments_from_bank_accounts.sql", "utf8");

describe("movimentos de investimento em conta corrente", () => {
  it("amplia só a validação do tipo de conta das duas operações", async () => {
    const db = new PGlite();
    try {
      await db.exec(`create schema private;
        create function private.create_investment_account_entry() returns boolean language plpgsql as $$
        begin if exists(select 1 from pg_class where relname = 'accounts' and type = 'investment') then return true; end if; return false; end; $$;
        create function private.create_planned_investment_income() returns boolean language plpgsql as $$
        begin if exists(select 1 from pg_class where relname = 'accounts' and type = 'investment') then return true; end if; return false; end; $$;`);
      await db.exec(migration);
      const result = await db.query<{ name: string; definition: string }>(`select proname as name, pg_get_functiondef(oid) as definition from pg_proc where pronamespace = 'private'::regnamespace order by proname`);
      expect(result.rows).toHaveLength(2);
      for (const row of result.rows) {
        expect(row.definition).toContain("type in ('investment', 'checking', 'savings')");
      }
    } finally { await db.close(); }
  });
});
