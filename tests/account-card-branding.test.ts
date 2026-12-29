import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { accountFormSchema } from "../src/domain/accounts";
import { creditCardFormSchema } from "../src/domain/credit-cards";

const account = {
  name: "Conta principal", type: "checking", context: "personal",
  currency: "BRL", openingBalanceMinor: "0,00",
  openingBalanceDate: "2026-12-01", taxDeductiblePension: false,
};
const card = {
  name: "Cartão", issuer: "Banco", brand: "visa",
  lastFourDigits: "1234", creditLimit: "100,00",
  closingDay: 15, dueDay: 22, currency: "BRL", linkedAccountId: null,
};

describe("siglas de contas e cartões", () => {
  it("aceita até três letras ou números e mantém vazio como padrão", () => {
    expect(accountFormSchema.parse({ ...account, badgeText: " btg " }).badgeText).toBe("BTG");
    expect(creditCardFormSchema.parse({ ...card, badgeText: "nu" }).badgeText).toBe("NU");
    expect(accountFormSchema.safeParse({ ...account, badgeText: "LONGA" }).success).toBe(false);
    expect(creditCardFormSchema.safeParse({ ...card, badgeText: "<b>" }).success).toBe(false);
    expect(accountFormSchema.parse({ ...account, badgeText: "" }).badgeText).toBeNull();
  });

  it("restringe as siglas persistidas", async () => {
    const db = new PGlite();
    try {
      await db.exec(`create table public.accounts (id integer primary key); create table public.credit_cards (id integer primary key);`);
      await db.exec(readFileSync("supabase/migrations/20261228221522_account_card_badges.sql", "utf8"));
      await db.query(`insert into public.accounts (id, badge_text) values (1, 'BTG')`);
      await expect(db.query(`insert into public.credit_cards (id, badge_text) values (1, 'LONG')`)).rejects.toThrow();
    } finally {
      await db.close();
    }
  }, 15000);

  it("permite gravar sigla e previdência sem abrir outras colunas", async () => {
    const db = new PGlite();
    try {
      await db.exec(`create role authenticated;
        create table public.accounts (id integer primary key, badge_text text, tax_deductible_pension boolean, protected_value text);
        create table public.credit_cards (id integer primary key, badge_text text, protected_value text);
        grant select on public.accounts, public.credit_cards to authenticated;`);
      await db.exec(readFileSync("supabase/migrations/20261229002908_allow_account_card_badge_edits.sql", "utf8"));
      const result = await db.query<{ account_badge: boolean; account_pension: boolean; card_badge: boolean; protected_value: boolean }>(`
        select
          has_column_privilege('authenticated', 'public.accounts', 'badge_text', 'UPDATE') as account_badge,
          has_column_privilege('authenticated', 'public.accounts', 'tax_deductible_pension', 'UPDATE') as account_pension,
          has_column_privilege('authenticated', 'public.credit_cards', 'badge_text', 'UPDATE') as card_badge,
          has_column_privilege('authenticated', 'public.accounts', 'protected_value', 'UPDATE') as protected_value`);
      expect(result.rows[0]).toEqual({ account_badge: true, account_pension: true, card_badge: true, protected_value: false });
    } finally {
      await db.close();
    }
  }, 15000);
});
