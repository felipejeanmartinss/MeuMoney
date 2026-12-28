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

describe("logos de contas e cartões", () => {
  it("aceita apenas endereço HTTPS ou campo vazio", () => {
    expect(accountFormSchema.safeParse({ ...account, logoUrl: "https://example.com/logo.png" }).success).toBe(true);
    expect(creditCardFormSchema.safeParse({ ...card, logoUrl: "https://example.com/logo.png" }).success).toBe(true);
    expect(accountFormSchema.safeParse({ ...account, logoUrl: "http://example.com/logo.png" }).success).toBe(false);
    expect(creditCardFormSchema.safeParse({ ...card, logoUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(accountFormSchema.parse({ ...account, logoUrl: "" }).logoUrl).toBeNull();
  });

  it("restringe os endereços persistidos para HTTPS", async () => {
    const db = new PGlite();
    try {
      await db.exec(`create table public.accounts (id integer primary key); create table public.credit_cards (id integer primary key);`);
      await db.exec(readFileSync("supabase/migrations/20261228051533_account_card_logos.sql", "utf8"));
      await db.query(`insert into public.accounts (id, logo_url) values (1, 'https://example.com/logo.png')`);
      await expect(db.query(`insert into public.credit_cards (id, logo_url) values (1, 'http://example.com/logo.png')`)).rejects.toThrow();
    } finally {
      await db.close();
    }
  });
});
