import { z } from "zod";
import { parseMoneyInputToMinor } from "./money";
import { SUPPORTED_CURRENCIES } from "./currencies";
import { isValidIsoDate } from "./dates";
import type { AccountType, FinancialContext } from "../types/database";

export const EDITABLE_ACCOUNT_TYPES = [
  "checking",
  "savings",
  "investment",
  "cash",
  "other",
] as const;
export const FINANCIAL_CONTEXTS = ["personal", "professional"] as const;

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  cash: "Dinheiro",
  other: "Outra conta",
  investment: "Investimentos",
  credit_card: "Cartão de crédito",
};

export const CONTEXT_LABELS: Record<FinancialContext, string> = {
  personal: "Pessoal",
  professional: "Profissional",
};

const moneyInput = z.string().trim().transform((value, context) => {
  try {
    return parseMoneyInputToMinor(value);
  } catch (error) {
    context.addIssue({
      code: "custom",
      message: error instanceof Error ? error.message : "Informe um valor válido.",
    });
    return z.NEVER;
  }
});

export const accountFormSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Informe o nome da conta.").max(80, "Use até 80 caracteres."),
  badgeText: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{0,3}$/, "Use até três letras ou números.").default("").transform((value) => value || null),
  type: z.enum(EDITABLE_ACCOUNT_TYPES, { error: "Selecione um tipo de conta." }),
  context: z.enum(FINANCIAL_CONTEXTS, { error: "Selecione o contexto." }),
  currency: z.enum(SUPPORTED_CURRENCIES, { error: "Selecione uma moeda." }),
  openingBalanceMinor: moneyInput,
  openingBalanceDate: z
    .string()
    .refine(isValidIsoDate, "Informe uma data de referência válida."),
  taxDeductiblePension: z.boolean().default(false),
}).superRefine((value, context) => {
  if (value.taxDeductiblePension && value.type !== "investment") {
    context.addIssue({ code: "custom", path: ["taxDeductiblePension"], message: "Marque apenas contas de previdência elegível." });
  }
});

export const accountIdSchema = z.uuid("Conta inválida.");

export const archivedAccountDeletionSchema = z.object({
  id: accountIdSchema,
  confirmation: z.literal("EXCLUIR", {
    error: "Digite EXCLUIR para confirmar.",
  }),
});
