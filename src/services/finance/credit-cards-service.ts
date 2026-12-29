import "server-only";
import { calculateCreditCardCommitment } from "@/domain/credit-cards";
import { coerceMinorUnits } from "@/domain/money";
import { requireUser } from "@/services/auth/server-auth";
import { currentIsoDate } from "@/utils/dates";
import type {
  CreditCardBrand,
  CreditCardEntryKind,
  CreditCardInstallment,
  CreditCardInvoice,
  CreditCardPurchase,
  CreditCardSummary,
  SupportedCurrency,
} from "@/types/database";
import type { CreditCardTransferDestination } from "@/domain/transfers";

export type CreditCardMutationInput = {
  name: string;
  badgeText: string | null;
  issuer: string;
  brand: CreditCardBrand;
  lastFourDigits: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  currency: SupportedCurrency;
  linkedAccountId: string | null;
};

export type CreditCardPurchaseMutationInput = {
  categoryId: string | null;
  entryKind: CreditCardEntryKind;
  description: string;
  totalAmount: number;
  purchaseDate: string;
  installmentCount: number;
  installmentAmounts: number[];
  isRecurring: boolean;
  notes: string | null;
  targetInvoiceId?: string | null;
};

const cardColumns =
  "id, user_id, name, issuer, brand, last_four_digits, credit_limit, closing_day, due_day, currency, linked_account_id, is_active, created_at, updated_at";
const cardSummaryColumns = `${cardColumns}, used_limit, available_limit, current_balance_minor`;
const purchaseColumns =
  "id, user_id, credit_card_id, category_id, entry_kind, description, total_amount, purchase_date, installment_count, is_recurring, recurring_source_purchase_id, recurring_reference_month, status, notes, created_at, updated_at";
const invoiceColumns =
  "id, user_id, credit_card_id, reference_month, closing_date, due_date, status, total_amount, paid_amount, closed_at, paid_at, payment_account_id, payment_transaction_id, created_at, updated_at";
const installmentColumns =
  "id, user_id, purchase_id, credit_card_id, invoice_id, installment_number, installment_count, amount, competence_date, status, created_at, updated_at";

function lastVisibleSubscriptionMonth() {
  const currentMonth = currentIsoDate().slice(0, 7);
  const nextMonth = new Date(`${currentMonth}-01T12:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  return nextMonth.toISOString().slice(0, 7);
}

function withCalculatedCommitment(
  card: CreditCardSummary,
  purchases: readonly CreditCardPurchase[],
  installments: readonly CreditCardInstallment[],
  invoices: readonly CreditCardInvoice[],
): CreditCardSummary {
  const commitment = calculateCreditCardCommitment({
    creditLimitMinor: coerceMinorUnits(card.credit_limit),
    closingDay: card.closing_day,
    invoices: invoices
      .filter((invoice) => invoice.credit_card_id === card.id && invoice.reference_month.slice(0, 7) <= lastVisibleSubscriptionMonth())
      .map((invoice) => ({ referenceMonth: invoice.reference_month })),
    purchases: purchases
      .filter((purchase) => purchase.credit_card_id === card.id && (!purchase.recurring_reference_month || purchase.recurring_reference_month.slice(0, 7) <= lastVisibleSubscriptionMonth()))
      .map((purchase) => ({
        id: purchase.id,
        totalAmountMinor: coerceMinorUnits(purchase.total_amount),
        purchaseDate: purchase.purchase_date,
        isRecurring: purchase.is_recurring,
        entryKind: purchase.entry_kind,
        recurringSourcePurchaseId: purchase.recurring_source_purchase_id,
        recurringReferenceMonth: purchase.recurring_reference_month,
        status: purchase.status,
      })),
    installments: installments
      .filter((installment) => installment.credit_card_id === card.id)
      .map((installment) => ({
        purchaseId: installment.purchase_id,
        amountMinor: coerceMinorUnits(installment.amount),
        competenceDate: installment.competence_date,
        status: installment.status,
      })),
  });

  return {
    ...card,
    used_limit: commitment.committedMinor,
    available_limit: commitment.availableMinor,
  };
}

function mutationErrorMessage(error: { message?: string } | null) {
  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("invalid_purchase_category")) {
    return "Selecione uma categoria de despesa ativa.";
  }
  if (message.includes("invalid_credit_card_entry_kind")) {
    return "Selecione compra, estorno ou cashback.";
  }
  if (message.includes("invalid_credit_card_credit")) {
    return "Estornos e cashback devem ser lançamentos únicos, sem categoria.";
  }
  if (message.includes("invalid_credit_card")) {
    return "O cartão não está disponível.";
  }
  if (message.includes("purchase_structure_locked")) {
    return "Valor, data e parcelas não podem mudar depois que a fatura foi paga.";
  }
  if (message.includes("invalid_installment_distribution")) {
    return "A soma e a quantidade das parcelas devem corresponder à compra.";
  }
  if (message.includes("installment_not_editable")) {
    return "A parcela só pode ser editada antes do pagamento da fatura.";
  }
  if (message.includes("invalid_installment_amount")) {
    return "Informe um valor de parcela maior que zero.";
  }
  if (message.includes("purchase_cancellation_locked")) {
    return "A compra não pode ser excluída depois que alguma parcela foi paga.";
  }
  if (message.includes("invoice_not_reopenable")) {
    return "Esta fatura já foi paga e não pode ser reaberta.";
  }
  if (message.includes("recurring_purchase_cannot_move")) {
    return "Uma cobrança recorrente precisa ser ajustada pela recorrência de origem.";
  }
  if (message.includes("invoice_not_payable")) {
    return "A fatura precisa estar fechada e possuir valor para ser paga.";
  }
  if (message.includes("invalid_payment_account")) {
    return "A conta deve estar ativa e usar a mesma moeda do cartão.";
  }
  if (message.includes("invoice_payment_inconsistent")) {
    return "O pagamento não pode ser revertido com segurança.";
  }
  if (message.includes("invoice_not_open")) {
    return "Esta fatura não está mais aberta.";
  }
  if (message.includes("invoice_not_editable")) {
    return "A fatura já foi paga ou não está disponível para edição.";
  }
  if (message.includes("invoice_reopen_protected")) {
    return "Esta fatura possui valor ou histórico de pagamento e não pode ser reaberta como zerada.";
  }
  return "Não foi possível concluir a operação.";
}

async function ensureSubscriptionInvoices(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  cardId: string | null = null,
) {
  const result = await supabase.rpc("ensure_card_subscription_horizon", {
    target_card_id: cardId,
  });
  return Boolean(result.error);
}

export async function listCurrentUserTransferCreditCardDestinations() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("credit_card_summaries")
    .select("id, name, currency, current_balance_minor")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .order("name");
  const destinations: CreditCardTransferDestination[] = (data ?? []).map(
    (card) => ({
      id: card.id,
      cardName: card.name,
      currency: card.currency,
      currentBalanceMinor: coerceMinorUnits(card.current_balance_minor),
    }),
  );

  return {
    destinations,
    hasError: Boolean(error),
  };
}

export async function listCurrentUserCreditCards() {
  const { supabase, user } = await requireUser();
  const subscriptionError = await ensureSubscriptionInvoices(supabase);

  async function allInvoices() {
    const rows: CreditCardInvoice[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await supabase.from("credit_card_invoices")
        .select(invoiceColumns).eq("user_id", user.id)
        .order("id").range(from, from + 999);
      if (result.error) return { data: [] as CreditCardInvoice[], error: result.error };
      rows.push(...(result.data ?? []));
      if (!result.data || result.data.length < 1000) return { data: rows, error: null };
    }
  }

  async function allPurchases() {
    const rows: CreditCardPurchase[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await supabase.from("credit_card_purchases")
        .select(purchaseColumns).eq("user_id", user.id)
        .order("id").range(from, from + 999);
      if (result.error) return { data: [] as CreditCardPurchase[], error: result.error };
      rows.push(...(result.data ?? []));
      if (!result.data || result.data.length < 1000) return { data: rows, error: null };
    }
  }

  async function allInstallments() {
    const rows: CreditCardInstallment[] = [];
    for (let from = 0; ; from += 1000) {
      const result = await supabase.from("credit_card_installments")
        .select(installmentColumns).eq("user_id", user.id)
        .order("id").range(from, from + 999);
      if (result.error) return { data: [] as CreditCardInstallment[], error: result.error };
      rows.push(...(result.data ?? []));
      if (!result.data || result.data.length < 1000) return { data: rows, error: null };
    }
  }

  const [cardsResult, invoicesResult, purchasesResult, installmentsResult] =
    await Promise.all([
      supabase
        .from("credit_card_summaries")
        .select(cardSummaryColumns)
        .eq("user_id", user.id)
        .order("is_active", { ascending: false })
        .order("name"),
      allInvoices(),
      allPurchases(),
      allInstallments(),
    ]);

  if (cardsResult.error || invoicesResult.error || purchasesResult.error || installmentsResult.error) {
    return { cards: [] as CreditCardSummary[], invoices: [] as CreditCardInvoice[], hasError: true };
  }

  const invoices = invoicesResult.data ?? [];
  const purchases = purchasesResult.data ?? [];
  const installments = installmentsResult.data ?? [];
  const badges = await supabase.from("credit_cards").select("id, badge_text").eq("user_id", user.id);
  const badgeById = new Map((badges.data ?? []).map((row) => [row.id, row.badge_text]));
  const cards = (cardsResult.data ?? []).map((card) =>
    withCalculatedCommitment({ ...card, badge_text: badgeById.get(card.id) ?? null }, purchases, installments, invoices),
  );

  return {
    cards,
    invoices: invoices.filter((invoice) => invoice.status !== "paid"),
    hasError: Boolean(
      subscriptionError || cardsResult.error ||
        invoicesResult.error ||
        purchasesResult.error ||
        installmentsResult.error,
    ),
  };
}

export async function getCurrentUserCreditCard(id: string) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("credit_card_summaries")
    .select(cardSummaryColumns)
    .eq("user_id", user.id)
    .eq("id", id)
    .maybeSingle();

  const badge = await supabase.from("credit_cards").select("badge_text").eq("user_id", user.id).eq("id", id).maybeSingle();
  return { card: data ? { ...data, badge_text: badge.data?.badge_text ?? null } : null, hasError: Boolean(error) };
}

export async function getCreditCardFormOptions(includeAccountId?: string) {
  const { supabase, user } = await requireUser();
  let query = supabase
    .from("accounts")
    .select("id, name, currency, archived_at")
    .eq("user_id", user.id);
  query = includeAccountId
    ? query.or(`archived_at.is.null,id.eq.${includeAccountId}`)
    : query.is("archived_at", null);
  const { data, error } = await query.order("name");
  return { accounts: data ?? [], hasError: Boolean(error) };
}

export async function createCurrentUserCreditCard(
  input: CreditCardMutationInput,
) {
  const { supabase, user } = await requireUser();
  const cardValues = {
    user_id: user.id,
    name: input.name,
    issuer: input.issuer,
    brand: input.brand,
    last_four_digits: input.lastFourDigits,
    credit_limit: input.creditLimit,
    closing_day: input.closingDay,
    due_day: input.dueDay,
    currency: input.currency,
    linked_account_id: input.linkedAccountId,
  };
  let { error } = await supabase.from("credit_cards").insert({ ...cardValues, badge_text: input.badgeText });
  if (input.badgeText === null && error?.message.includes("badge_text") && ["42703", "PGRST204"].includes(error.code)) {
    ({ error } = await supabase.from("credit_cards").insert(cardValues));
  }
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function updateCurrentUserCreditCard(
  id: string,
  input: CreditCardMutationInput,
) {
  const { supabase, user } = await requireUser();
  const cardValues = {
      name: input.name,
      issuer: input.issuer,
      brand: input.brand,
      last_four_digits: input.lastFourDigits,
      credit_limit: input.creditLimit,
      closing_day: input.closingDay,
      due_day: input.dueDay,
      currency: input.currency,
      linked_account_id: input.linkedAccountId,
  };
  let { data, error } = await supabase
    .from("credit_cards")
    .update({ ...cardValues, badge_text: input.badgeText })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (input.badgeText === null && error?.message.includes("badge_text") && ["42703", "PGRST204"].includes(error.code)) {
    ({ data, error } = await supabase.from("credit_cards").update(cardValues)
      .eq("user_id", user.id).eq("id", id).select("id").maybeSingle());
  }
  return error || !data
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function setCurrentUserCreditCardActive(
  id: string,
  active: boolean,
) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("credit_cards")
    .update({ is_active: active })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  return error || !data
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function getCreditCardPurchaseFormOptions(cardId: string) {
  const { supabase, user } = await requireUser();
  const [cardResult, categoriesResult] = await Promise.all([
    supabase
      .from("credit_card_summaries")
      .select(cardSummaryColumns)
      .eq("user_id", user.id)
      .eq("id", cardId)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("id, parent_id, name, kind, context")
      .eq("user_id", user.id)
      .is("archived_at", null)
      .order("name"),
  ]);
  return {
    card: cardResult.data,
    categories: categoriesResult.data ?? [],
    hasError: Boolean(cardResult.error || categoriesResult.error),
  };
}

export async function getCurrentUserCreditCardDetails(cardId: string) {
  const { supabase, user } = await requireUser();
  const subscriptionError = await ensureSubscriptionInvoices(supabase, cardId);
  const [
    cardResult,
    purchasesResult,
    installmentsResult,
    invoicesResult,
    categoriesResult,
  ] = await Promise.all([
      supabase
        .from("credit_card_summaries")
        .select(cardSummaryColumns)
        .eq("user_id", user.id)
        .eq("id", cardId)
        .maybeSingle(),
      supabase
        .from("credit_card_purchases")
        .select(purchaseColumns)
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .order("purchase_date", { ascending: false }),
      supabase
        .from("credit_card_installments")
        .select(installmentColumns)
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .order("competence_date"),
      supabase
        .from("credit_card_invoices")
        .select(invoiceColumns)
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .order("reference_month"),
      supabase
      .from("categories")
        .select("id, parent_id, name, kind, context")
        .eq("user_id", user.id),
    ]);
  const purchases = purchasesResult.data ?? [];
  const installments = installmentsResult.data ?? [];
  const invoices = invoicesResult.data ?? [];
  const horizon = lastVisibleSubscriptionMonth();
  const badge = await supabase.from("credit_cards").select("badge_text").eq("user_id", user.id).eq("id", cardId).maybeSingle();
  return {
    card: cardResult.data
      ? withCalculatedCommitment(
          { ...cardResult.data, badge_text: badge.data?.badge_text ?? null },
          purchases,
          installments,
          invoices,
        )
      : null,
    purchases: purchases.filter((purchase) =>
      purchase.status === "active" &&
      (!purchase.recurring_reference_month || purchase.recurring_reference_month.slice(0, 7) <= horizon)),
    installments,
    invoices,
    categories: categoriesResult.data ?? [],
    hasError: Boolean(
      subscriptionError || cardResult.error ||
        purchasesResult.error ||
        installmentsResult.error ||
        invoicesResult.error ||
        categoriesResult.error,
    ),
  };
}

export async function getCurrentUserCreditCardPurchase(
  cardId: string,
  purchaseId: string,
) {
  const { supabase, user } = await requireUser();
  const [purchaseResult, installmentsResult] = await Promise.all([
    supabase
      .from("credit_card_purchases")
      .select(purchaseColumns)
      .eq("user_id", user.id)
      .eq("credit_card_id", cardId)
      .eq("id", purchaseId)
      .maybeSingle(),
    supabase
      .from("credit_card_installments")
      .select(installmentColumns)
      .eq("user_id", user.id)
      .eq("credit_card_id", cardId)
      .eq("purchase_id", purchaseId)
      .order("installment_number"),
  ]);
  return {
    purchase: purchaseResult.data,
    installments: installmentsResult.data ?? [],
    hasError: Boolean(purchaseResult.error || installmentsResult.error),
  };
}

export async function createCurrentUserCreditCardPurchase(
  cardId: string,
  input: CreditCardPurchaseMutationInput,
) {
  const { supabase } = await requireUser();
  if (input.targetInvoiceId) {
    const { error } = await supabase.rpc("create_credit_card_invoice_entry", {
      target_invoice_id: input.targetInvoiceId,
      target_category_id: input.categoryId,
      target_entry_kind: input.entryKind,
      target_description: input.description,
      target_amount_minor: input.totalAmount,
      target_entry_date: input.purchaseDate,
      target_notes: input.notes,
    });
    return error
      ? { ok: false as const, message: mutationErrorMessage(error) }
      : { ok: true as const };
  }
  const { error } = await supabase.rpc("create_credit_card_purchase_custom", {
    target_credit_card_id: cardId,
    target_category_id: input.categoryId,
    purchase_description: input.description,
    purchase_total_amount: input.totalAmount,
    target_purchase_date: input.purchaseDate,
    target_installment_count: input.installmentCount,
    target_installment_amounts: input.installmentAmounts,
    purchase_is_recurring: input.isRecurring,
    purchase_notes: input.notes,
    purchase_entry_kind: input.entryKind,
    target_invoice_id: input.targetInvoiceId ?? null,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function updateCurrentUserCreditCardPurchase(
  purchaseId: string,
  input: CreditCardPurchaseMutationInput,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("update_credit_card_purchase_custom", {
    target_purchase_id: purchaseId,
    target_category_id: input.categoryId,
    purchase_description: input.description,
    purchase_total_amount: input.totalAmount,
    target_purchase_date: input.purchaseDate,
    target_installment_count: input.installmentCount,
    target_installment_amounts: input.installmentAmounts,
    purchase_is_recurring: input.isRecurring,
    purchase_notes: input.notes,
    purchase_entry_kind: input.entryKind,
    target_invoice_id: input.targetInvoiceId ?? null,
  });
  if (!error) return { ok: true as const };
  if (!error.message?.toLowerCase().includes("purchase_structure_locked")) {
    return { ok: false as const, message: mutationErrorMessage(error) };
  }
  // Paid invoices preserve every financial field. A metadata-only correction
  // may still change the description, notes and expense classification.
  const { supabase: reader, user } = await requireUser();
  const [purchaseResult, installmentsResult] = await Promise.all([
    reader.from("credit_card_purchases").select(purchaseColumns)
      .eq("user_id", user.id).eq("id", purchaseId).maybeSingle(),
    reader.from("credit_card_installments").select(installmentColumns)
      .eq("user_id", user.id).eq("purchase_id", purchaseId)
      .order("installment_number"),
  ]);
  const purchase = purchaseResult.data;
  const installments = installmentsResult.data ?? [];
  const financialsUnchanged = Boolean(purchase && !purchaseResult.error && !installmentsResult.error
    && coerceMinorUnits(purchase.total_amount) === input.totalAmount
    && purchase.purchase_date === input.purchaseDate
    && purchase.installment_count === input.installmentCount
    && purchase.entry_kind === input.entryKind
    && purchase.is_recurring === input.isRecurring
    && installments.length === input.installmentAmounts.length
    && installments.every((row, index) => coerceMinorUnits(row.amount) === input.installmentAmounts[index])
    && (input.targetInvoiceId === null || input.targetInvoiceId === undefined || installments[0]?.invoice_id === input.targetInvoiceId));
  if (!financialsUnchanged) return { ok: false as const, message: mutationErrorMessage(error) };
  const details = await reader.rpc("update_credit_card_purchase_details", {
    target_purchase_id: purchaseId,
    target_category_id: input.categoryId,
    target_description: input.description,
    target_notes: input.notes,
  });
  return details.error
    ? { ok: false as const, message: mutationErrorMessage(details.error) }
    : { ok: true as const };
}

export async function moveCurrentUserCreditCardPurchaseToNextInvoice(purchaseId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("move_credit_card_purchase_to_next_invoice", {
    target_purchase_id: purchaseId,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function reopenCurrentUserCreditCardInvoice(invoiceId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("reopen_credit_card_invoice", {
    target_invoice_id: invoiceId,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function cancelCurrentUserCreditCardPurchase(purchaseId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("cancel_credit_card_purchase", {
    target_purchase_id: purchaseId,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function updateCurrentUserCreditCardInstallmentAmount(
  installmentId: string,
  amountMinor: number,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc(
    "update_credit_card_installment_amount",
    {
      target_installment_id: installmentId,
      target_amount_minor: amountMinor,
    },
  );
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function listCurrentUserCreditCardInvoices(cardId: string) {
  const { supabase, user } = await requireUser();
  const subscriptionError = await ensureSubscriptionInvoices(supabase, cardId);
  const [cardResult, invoicesResult] = await Promise.all([
    supabase
      .from("credit_card_summaries")
      .select(cardSummaryColumns)
      .eq("user_id", user.id)
      .eq("id", cardId)
      .maybeSingle(),
    supabase
      .from("credit_card_invoices")
      .select(invoiceColumns)
      .eq("user_id", user.id)
      .eq("credit_card_id", cardId)
      .order("reference_month", { ascending: false }),
  ]);
  return {
    card: cardResult.data,
    invoices: invoicesResult.data ?? [],
    hasError: Boolean(subscriptionError || cardResult.error || invoicesResult.error),
  };
}

export async function getCurrentUserCreditCardInvoice(
  cardId: string,
  invoiceId: string,
) {
  const { supabase, user } = await requireUser();
  const subscriptionError = await ensureSubscriptionInvoices(supabase, cardId);
  const [
    cardResult,
    invoiceResult,
    installmentsResult,
    purchasesResult,
    accountsResult,
    categoriesResult,
    forecastResult,
  ] =
    await Promise.all([
      supabase
        .from("credit_card_summaries")
        .select(cardSummaryColumns)
        .eq("user_id", user.id)
        .eq("id", cardId)
        .maybeSingle(),
      supabase
        .from("credit_card_invoices")
        .select(invoiceColumns)
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .eq("id", invoiceId)
        .maybeSingle(),
      supabase
        .from("credit_card_installments")
        .select(installmentColumns)
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .eq("invoice_id", invoiceId)
        .neq("status", "cancelled")
        .order("installment_number"),
      supabase
        .from("credit_card_purchases")
        .select("id, description, category_id, entry_kind, purchase_date, is_recurring")
        .eq("user_id", user.id)
        .eq("credit_card_id", cardId)
        .eq("status", "active"),
      supabase
        .from("accounts")
        .select("id, name, currency")
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("name"),
      supabase
        .from("categories")
        .select("id, parent_id, name, kind, context")
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("name"),
      supabase
        .from("transactions")
        .select("account_id, amount_minor")
        .eq("user_id", user.id)
        .eq("credit_card_invoice_id", invoiceId)
        .eq("origin_type", "credit_card_invoice_payment")
        .eq("status", "pending")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
  return {
    card: cardResult.data,
    invoice: invoiceResult.data,
    installments: installmentsResult.data ?? [],
    purchases: purchasesResult.data ?? [],
    accounts: accountsResult.data ?? [],
    categories: categoriesResult.data ?? [],
    forecast: forecastResult.data,
    hasError: Boolean(
      subscriptionError || cardResult.error ||
        invoiceResult.error ||
        installmentsResult.error ||
        purchasesResult.error ||
        accountsResult.error ||
        categoriesResult.error ||
        forecastResult.error,
    ),
  };
}

export async function setCurrentUserCreditCardInvoiceForecastAccount(
  invoiceId: string,
  accountId: string,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_credit_card_invoice_forecast_account", {
    target_invoice_id: invoiceId,
    target_account_id: accountId,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function closeCurrentUserCreditCardInvoice(invoiceId: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("close_credit_card_invoice", {
    target_invoice_id: invoiceId,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function openCurrentUserZeroCreditCardInvoice(
  cardId: string,
  referenceMonth: string,
) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("open_zero_credit_card_invoice", {
    target_card_id: cardId,
    target_reference_month: referenceMonth,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const, invoiceId: data };
}

export async function payCurrentUserCreditCardInvoice(
  invoiceId: string,
  accountId: string,
  paymentDate: string,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("pay_credit_card_invoice", {
    target_invoice_id: invoiceId,
    target_account_id: accountId,
    target_payment_date: paymentDate,
  });
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}

export async function reverseCurrentUserCreditCardInvoicePayment(
  invoiceId: string,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc(
    "reverse_credit_card_invoice_payment",
    { target_invoice_id: invoiceId },
  );
  return error
    ? { ok: false as const, message: mutationErrorMessage(error) }
    : { ok: true as const };
}
