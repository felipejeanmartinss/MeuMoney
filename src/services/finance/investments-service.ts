import "server-only";
import {
  calculateInvestmentValueFromUnitPrice,
  calculateInvestmentPerformance,
  calculatePreviousMonthInvestmentPerformance,
  summarizeInvestmentPeriodPerformance,
  summarizeInvestmentPerformance,
  type InvestmentPerformanceCashFlow,
  type InvestmentPerformancePosition,
  type InvestmentPerformanceSnapshot,
} from "@/domain/investments";
import { coerceMinorUnits } from "@/domain/money";
import { requireUser } from "@/services/auth/server-auth";
import { currentIsoDate } from "@/utils/dates";
import type {
  FinancialContext,
  InvestmentAccountEventType,
  InvestmentCashFlowType,
  InvestmentIncomeType,
  InvestmentClass,
  InvestmentPositionPerformanceSummary,
  InvestmentType,
  InvestmentTransferCandidate,
  SupportedCurrency,
} from "@/types/database";

export type InvestmentPositionMutationInput = {
  institution: string;
  investmentClass: InvestmentClass;
  investmentType: InvestmentType;
  assetName: string;
  currency: SupportedCurrency;
  quantity: string;
  accumulatedCostMinor: number;
  currentValueMinor: number;
  initialPositionDate: string;
  positionDate: string;
  context: FinancialContext;
  historyIsComplete: boolean;
  taxDeductiblePension: boolean;
  notes: string | null;
};

export type InvestmentCashFlowMutationInput = {
  cashFlowType: InvestmentCashFlowType;
  amountMinor: number;
  quantity: string | null;
  cashFlowDate: string;
  notes: string | null;
};

export type InvestmentAccountEntryMutationInput = {
  accountId: string;
  positionId: string | null;
  eventType: InvestmentAccountEventType;
  description: string;
  amountMinor: number;
  quantity: string | null;
  transactionDate: string;
  notes: string | null;
  newPosition: {
    institution: string;
    investmentClass: InvestmentClass;
    investmentType: InvestmentType;
    assetName: string;
  } | null;
};

export type InvestmentTransferLinkMutationInput = {
  accountId: string;
  transferEntryId: string;
  positionId: string | null;
  eventType: InvestmentAccountEventType;
  quantity: string | null;
  notes: string | null;
  newPosition: {
    institution: string;
    investmentClass: InvestmentClass;
    investmentType: InvestmentType;
    assetName: string;
  } | null;
};

const positionColumns =
  "id, user_id, institution, investment_class, investment_type, asset_name, currency, quantity, accumulated_cost_minor, current_value_minor, position_date, context, history_is_complete, notes, is_active, archived_at, created_at, updated_at";

export async function listCurrentUserInvestmentPositions() {
  const { supabase, user } = await requireUser();
  const referenceDate = currentIsoDate();
  const cashFlowsPromise = (async () => {
    const rows: {
      position_id: string;
      user_id: string;
      cash_flow_type: InvestmentCashFlowType;
      amount_minor: number;
      cash_flow_date: string;
      transaction_id: string | null;
    }[] = [];
    const pageSize = 1_000;
    for (let start = 0; ; start += pageSize) {
      const page = await supabase
        .from("investment_cash_flows")
        .select(
          "position_id, user_id, cash_flow_type, amount_minor, cash_flow_date, transaction_id",
        )
        .eq("user_id", user.id)
        .lte("cash_flow_date", referenceDate)
        .order("cash_flow_date", { ascending: true })
        .order("id", { ascending: true })
        .range(start, start + pageSize - 1);
      if (page.error) return { data: rows, error: page.error };
      rows.push(...(page.data ?? []));
      if ((page.data?.length ?? 0) < pageSize) {
        return { data: rows, error: null };
      }
    }
  })();
  const pendingIncomePromise = (async () => {
    const ids: string[] = [];
    const pageSize = 1_000;
    for (let start = 0; ; start += pageSize) {
      const page = await supabase.from("transactions").select("id")
        .eq("user_id", user.id).eq("origin_type", "investment")
        .eq("status", "pending").order("id").range(start, start + pageSize - 1);
      if (page.error) return { ids, error: page.error };
      ids.push(...(page.data ?? []).map((row) => row.id));
      if ((page.data?.length ?? 0) < pageSize) return { ids, error: null };
    }
  })();
  const snapshotsPromise = (async () => {
    const rows: {
      id: string;
      position_id: string;
      user_id: string;
      current_value_minor: number;
      position_date: string;
    }[] = [];
    const pageSize = 1_000;
    for (let start = 0; ; start += pageSize) {
      const page = await supabase
        .from("investment_position_snapshots")
        .select("id, position_id, user_id, current_value_minor, position_date")
        .eq("user_id", user.id)
        .order("position_date", { ascending: true })
        .order("id", { ascending: true })
        .range(start, start + pageSize - 1);
      if (page.error) return { data: rows, error: page.error };
      rows.push(...(page.data ?? []));
      if ((page.data?.length ?? 0) < pageSize) {
        return { data: rows, error: null };
      }
    }
  })();
  const [positionsResult, cashFlowsResult, snapshotsResult, inceptionResult, pendingIncomeResult] = await Promise.all([
    supabase
      .from("investment_position_summary")
      .select(
        `${positionColumns}, contributions_minor, redemptions_minor, income_minor, unrealized_appreciation_minor, total_result_minor`,
      )
      .eq("user_id", user.id)
      .order("is_active", { ascending: false })
      .order("currency", { ascending: true })
      .order("asset_name", { ascending: true }),
    cashFlowsPromise,
    snapshotsPromise,
    supabase.from("investment_positions").select("id, initial_position_date").eq("user_id", user.id),
    pendingIncomePromise,
  ]);
  const pendingIncomeIds = new Set(pendingIncomeResult.ids);
  const inceptionByPosition = new Map((inceptionResult.data ?? []).map((row) => [row.id, row.initial_position_date]));

  const cashFlows: InvestmentPerformanceCashFlow[] = (
    cashFlowsResult.data ?? []
  ).filter((cashFlow) => !cashFlow.transaction_id || !pendingIncomeIds.has(cashFlow.transaction_id)).map((cashFlow) => ({
    positionId: cashFlow.position_id,
    userId: cashFlow.user_id,
    type: cashFlow.cash_flow_type,
    amountMinor: coerceMinorUnits(cashFlow.amount_minor),
    cashFlowDate: cashFlow.cash_flow_date,
  }));
  const snapshots: InvestmentPerformanceSnapshot[] = (
    snapshotsResult.data ?? []
  ).map((snapshot) => ({
    positionId: snapshot.position_id,
    userId: snapshot.user_id,
    currentValueMinor: coerceMinorUnits(snapshot.current_value_minor),
    positionDate: snapshot.position_date,
  }));
  const firstSnapshotByPosition = new Map<string, string>();
  for (const snapshot of snapshots) {
    const previous = firstSnapshotByPosition.get(snapshot.positionId);
    if (!previous || snapshot.positionDate < previous) firstSnapshotByPosition.set(snapshot.positionId, snapshot.positionDate);
  }
  const performanceInputs = new Map<string, InvestmentPerformancePosition>();
  const cashFlowsByPosition = new Map<
    string,
    InvestmentPerformanceCashFlow[]
  >();
  for (const cashFlow of cashFlows) {
    const rows = cashFlowsByPosition.get(cashFlow.positionId) ?? [];
    rows.push(cashFlow);
    cashFlowsByPosition.set(cashFlow.positionId, rows);
  }
  const positions: InvestmentPositionPerformanceSummary[] = (
    positionsResult.data ?? []
  ).map((position) => {
    const normalized = {
      ...position,
      accumulated_cost_minor: coerceMinorUnits(
        position.accumulated_cost_minor,
      ),
      current_value_minor: coerceMinorUnits(position.current_value_minor),
      contributions_minor: coerceMinorUnits(position.contributions_minor),
      redemptions_minor: coerceMinorUnits(position.redemptions_minor),
      income_minor: coerceMinorUnits(position.income_minor),
      unrealized_appreciation_minor: coerceMinorUnits(
        position.unrealized_appreciation_minor,
      ),
      total_result_minor:
        position.total_result_minor === null
          ? null
          : coerceMinorUnits(position.total_result_minor),
    };
    const performanceInput: InvestmentPerformancePosition = {
      id: normalized.id,
      userId: normalized.user_id,
      currency: normalized.currency,
      accumulatedCostMinor: normalized.accumulated_cost_minor,
      currentValueMinor: normalized.current_value_minor,
      historyIsComplete: normalized.history_is_complete,
      isActive: normalized.is_active,
      positionDate: normalized.position_date,
    };
    performanceInputs.set(normalized.id, performanceInput);
    const performance = calculateInvestmentPerformance(
      performanceInput,
      cashFlowsByPosition.get(normalized.id) ?? [],
    );
    const previousMonthPerformance =
      calculatePreviousMonthInvestmentPerformance(
        performanceInput,
        cashFlowsByPosition.get(normalized.id) ?? [],
        snapshots,
        referenceDate,
      );
    return {
      ...normalized,
      initial_position_date: inceptionByPosition.get(normalized.id) ?? firstSnapshotByPosition.get(normalized.id) ?? normalized.position_date,
      performance_result_minor: performance.resultMinor,
      performance_result_is_estimated: performance.resultIsEstimated,
      realized_gain_loss_minor: performance.realizedGainLossMinor,
      performance_return_basis_minor: performance.returnBasisMinor,
      total_return_basis_points: performance.totalReturnBasisPoints,
      monthly_return_basis_points: performance.monthlyReturnBasisPoints,
      annualized_return_basis_points:
        performance.annualizedReturnBasisPoints,
      previous_month_result_minor:
        previousMonthPerformance?.resultMinor ?? null,
      previous_month_return_basis_minor:
        previousMonthPerformance?.returnBasisMinor ?? null,
      previous_month_return_basis_points:
        previousMonthPerformance?.returnBasisPoints ?? null,
    };
  });
  const portfolioPerformance = [...new Set(positions.map((row) => row.currency))]
    .map((currency) => {
      const currencyPositions = positions.filter(
        (position) => position.is_active && position.currency === currency,
      );
      const inputs = currencyPositions.flatMap((position) => {
        const input = performanceInputs.get(position.id);
        return input ? [input] : [];
      });
      return {
        currency,
        ...summarizeInvestmentPerformance(inputs, cashFlows),
        previousMonthPerformance: summarizeInvestmentPeriodPerformance(
          currencyPositions.map((position) =>
            position.previous_month_result_minor === null ||
            position.previous_month_return_basis_minor === null ||
            position.previous_month_return_basis_points === null
              ? null
              : {
                  resultMinor: position.previous_month_result_minor,
                  returnBasisMinor:
                    position.previous_month_return_basis_minor,
                  returnBasisPoints:
                    position.previous_month_return_basis_points,
                },
          ),
        ),
      };
    });

  return {
    positions,
    cashFlows,
    performanceInputs,
    portfolioPerformance,
    hasError: Boolean(
      positionsResult.error || cashFlowsResult.error || snapshotsResult.error || inceptionResult.error || pendingIncomeResult.error,
    ),
  };
}

export async function listCurrentUserInvestmentTransferCandidates() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_transfer_candidates")
    .select(
      "entry_id, transfer_id, user_id, account_id, account_name, currency, context, direction, amount_minor, transaction_date, description, cash_flow_id, position_id, position_asset_name",
    )
    .eq("user_id", user.id)
    .order("transaction_date", { ascending: false })
    .order("entry_id", { ascending: false });

  return {
    candidates: (data ?? []) as InvestmentTransferCandidate[],
    hasError: Boolean(error),
  };
}

export async function getCurrentUserInvestmentPosition(id: string) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_positions")
    .select(`${positionColumns}, initial_position_date, tax_deductible_pension`)
    .eq("user_id", user.id)
    .eq("id", id)
    .maybeSingle();

  return { position: data, hasError: Boolean(error) };
}

export async function listCurrentUserInvestmentHistory(positionId: string) {
  const { supabase, user } = await requireUser();
  const [snapshotsResult, cashFlowsResult, pendingResult] = await Promise.all([
    supabase
      .from("investment_position_snapshots")
      .select(
        "id, position_id, user_id, currency, quantity, accumulated_cost_minor, current_value_minor, position_date, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .eq("position_id", positionId)
      .order("position_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("investment_cash_flows")
      .select(
        "id, position_id, user_id, cash_flow_type, income_type, transaction_id, source_transfer_id, source_account_id, amount_minor, quantity, cash_flow_date, notes, position_value_delta_minor, position_cost_delta_minor, position_quantity_delta, created_at",
      )
      .eq("user_id", user.id)
      .eq("position_id", positionId)
      .order("cash_flow_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("transactions").select("id").eq("user_id", user.id)
      .eq("origin_type", "investment").eq("origin_id", positionId)
      .eq("status", "pending").eq("is_active", true),
  ]);
  return {
    snapshots: snapshotsResult.data ?? [],
    cashFlows: cashFlowsResult.data ?? [],
    pendingTransactionIds: (pendingResult.data ?? []).map((row) => row.id),
    hasError: Boolean(snapshotsResult.error || cashFlowsResult.error || pendingResult.error),
  };
}

export async function createCurrentUserInvestmentPosition(
  input: InvestmentPositionMutationInput,
) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_positions")
    .insert({
      user_id: user.id,
      institution: input.institution,
      investment_class: input.investmentClass,
      investment_type: input.investmentType,
      asset_name: input.assetName,
      currency: input.currency,
      quantity: input.quantity,
      accumulated_cost_minor: input.accumulatedCostMinor,
      current_value_minor: input.currentValueMinor,
      initial_position_date: input.initialPositionDate,
      position_date: input.positionDate,
      context: input.context,
      history_is_complete: input.historyIsComplete,
      tax_deductible_pension: input.taxDeductiblePension,
      notes: input.notes,
    })
    .select("id")
    .single();

  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível cadastrar a posição de investimento.",
      }
    : { ok: true as const, id: data.id };
}

export async function updateCurrentUserInvestmentPosition(
  id: string,
  input: InvestmentPositionMutationInput,
) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_positions")
    .update({
      institution: input.institution,
      investment_class: input.investmentClass,
      investment_type: input.investmentType,
      asset_name: input.assetName,
      quantity: input.quantity,
      accumulated_cost_minor: input.accumulatedCostMinor,
      current_value_minor: input.currentValueMinor,
      initial_position_date: input.initialPositionDate,
      position_date: input.positionDate,
      context: input.context,
      history_is_complete: input.historyIsComplete,
      tax_deductible_pension: input.taxDeductiblePension,
      notes: input.notes,
    })
    .eq("user_id", user.id)
    .eq("id", id)
    .eq("currency", input.currency)
    .select("id")
    .maybeSingle();

  return error || !data
    ? {
        ok: false as const,
        message:
          "Não foi possível atualizar a posição. Use uma data igual ou posterior à posição atual.",
      }
    : { ok: true as const };
}

export async function listCurrentUserMarketPricedInvestmentPositions() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_positions")
    .select(positionColumns)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("investment_type", ["stock", "fii"])
    .order("currency")
    .order("asset_name");
  return {
    positions: (data ?? []).map((position) => ({
      ...position,
      accumulated_cost_minor: coerceMinorUnits(position.accumulated_cost_minor),
      current_value_minor: coerceMinorUnits(position.current_value_minor),
    })),
    hasError: Boolean(error),
  };
}

export async function updateCurrentUserInvestmentUnitPrices(
  rows: { positionId: string; unitPriceMinor: number }[],
) {
  const { supabase, user } = await requireUser();
  const positionIds = [...new Set(rows.map((row) => row.positionId))];
  if (positionIds.length !== rows.length) {
    return { ok: false as const, message: "Existem posições repetidas." };
  }
  const { data: positions, error: readError } = await supabase
    .from("investment_positions")
    .select("id, quantity, investment_type")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("id", positionIds);
  if (readError || (positions?.length ?? 0) !== rows.length) {
    return { ok: false as const, message: "Não foi possível conferir todas as posições." };
  }
  const positionById = new Map((positions ?? []).map((position) => [position.id, position]));
  const positionDate = currentIsoDate();
  const results = await Promise.all(
    rows.map((row) => {
      const position = positionById.get(row.positionId)!;
      if (position.investment_type !== "stock" && position.investment_type !== "fii") {
        return Promise.resolve({ error: { message: "invalid_market_priced_position" } });
      }
      const currentValueMinor = calculateInvestmentValueFromUnitPrice(
        position.quantity,
        row.unitPriceMinor,
      );
      return supabase
        .from("investment_positions")
        .update({ current_value_minor: currentValueMinor, position_date: positionDate })
        .eq("user_id", user.id)
        .eq("id", row.positionId);
    }),
  );
  return results.some((result) => result.error)
    ? { ok: false as const, message: "Não foi possível atualizar todas as cotações." }
    : { ok: true as const };
}

export async function setCurrentUserInvestmentPositionArchived(
  id: string,
  archived: boolean,
) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("investment_positions")
    .update({
      is_active: !archived,
      archived_at: archived ? new Date().toISOString() : null,
    })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível alterar o estado da posição.",
      }
    : { ok: true as const };
}

export async function createCurrentUserInvestmentCashFlow(
  positionId: string,
  input: InvestmentCashFlowMutationInput,
) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("create_investment_cash_flow", {
    target_position_id: positionId,
    target_cash_flow_type: input.cashFlowType,
    target_amount_minor: input.amountMinor,
    target_quantity: input.quantity,
    target_cash_flow_date: input.cashFlowDate,
    target_notes: input.notes,
  });

  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_redemption_exceeds_position")) {
    return {
      ok: false as const,
      message: "O resgate não pode superar o valor atual da posição.",
    };
  }
  if (message.includes("investment_redemption_exceeds_quantity")) {
    return {
      ok: false as const,
      message: "A quantidade resgatada não pode superar a posição atual.",
    };
  }

  return error || !data
    ? {
        ok: false as const,
        message:
          "Não foi possível registrar o aporte, resgate ou renda desta posição.",
      }
    : { ok: true as const, id: data };
}

export async function listCurrentUserCompatibleInvestmentAccounts(positionId: string) {
  const { supabase, user } = await requireUser();
  const position = await supabase.from("investment_positions")
    .select("currency,context").eq("user_id", user.id).eq("id", positionId)
    .eq("is_active", true).maybeSingle();
  if (position.error || !position.data) return { accounts: [], hasError: true };
  const result = await supabase.from("accounts")
    .select("id,name,currency").eq("user_id", user.id)
    .in("type", ["investment", "checking", "savings"]).eq("currency", position.data.currency)
    .eq("context", position.data.context).is("archived_at", null)
    .order("name");
  return { accounts: result.data ?? [], hasError: Boolean(result.error) };
}

export async function listCurrentUserBankIncomeCandidates(positionId: string) {
  const { supabase, user } = await requireUser();
  const positionResult = await supabase.from("investment_positions")
    .select("id, currency, context").eq("user_id", user.id)
    .eq("id", positionId).eq("is_active", true).maybeSingle();
  if (positionResult.error || !positionResult.data) return { candidates: [], hasError: true };
  const accountsResult = await supabase.from("accounts")
    .select("id, name").eq("user_id", user.id)
    .eq("currency", positionResult.data.currency)
    .eq("context", positionResult.data.context)
    .neq("type", "credit_card").is("archived_at", null);
  if (accountsResult.error) return { candidates: [], hasError: true };
  const accounts = accountsResult.data ?? [];
  if (!accounts.length) return { candidates: [], hasError: false };
  const [transactionsResult, linksResult] = await Promise.all([
    supabase.from("transactions")
      .select("id, account_id, description, amount_minor, transaction_date")
      .eq("user_id", user.id).eq("origin_type", "manual")
      .eq("transaction_type", "income").eq("status", "completed")
      .eq("is_active", true).lte("transaction_date", currentIsoDate())
      .in("account_id", accounts.map((account) => account.id))
      .order("transaction_date", { ascending: false }).limit(500),
    supabase.from("investment_cash_flows")
      .select("source_transaction_id").eq("user_id", user.id)
      .not("source_transaction_id", "is", null),
  ]);
  if (transactionsResult.error || linksResult.error) return { candidates: [], hasError: true };
  const linked = new Set((linksResult.data ?? []).map((flow) => flow.source_transaction_id));
  const accountById = new Map(accounts.map((account) => [account.id, account.name]));
  return {
    candidates: (transactionsResult.data ?? []).filter((transaction) => !linked.has(transaction.id))
      .map((transaction) => ({ ...transaction, accountName: accountById.get(transaction.account_id) ?? "Conta" })),
    hasError: false,
  };
}

export async function linkCurrentUserBankIncome(
  positionId: string,
  transactionId: string,
  incomeType: InvestmentIncomeType,
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("link_investment_bank_income", {
    target_position_id: positionId,
    target_transaction_id: transactionId,
    target_income_type: incomeType,
    target_notes: null,
  });
  return error
    ? { ok: false as const, message: "Não foi possível vincular esta receita à posição. Confira se ela ainda está disponível." }
    : { ok: true as const };
}

export async function deleteCurrentUserInvestmentCashFlow(id: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("delete_investment_cash_flow", {
    target_cash_flow_id: id,
  });
  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_cash_flow_reversal_conflict")) {
    return {
      ok: false as const,
      message:
        "Não é possível desfazer este movimento antes de excluir os movimentos posteriores que dependem dele.",
    };
  }
  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível excluir o movimento de investimento.",
      }
    : { ok: true as const, positionId: data };
}

export async function getCurrentUserInvestmentCashFlow(id: string) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.from("investment_cash_flows")
    .select("id,position_id,cash_flow_type,income_type,amount_minor,quantity,cash_flow_date,notes,transaction_id,source_transaction_id,source_transfer_id")
    .eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error || !data) return { cashFlow: data, sourceDescription: null, isPlannedIncome: false, hasError: Boolean(error) };
  const sourceId = data.transaction_id ?? data.source_transaction_id;
  const source = sourceId ? await supabase.from("transactions")
    .select("description,status").eq("id", sourceId).eq("user_id", user.id).maybeSingle() : null;
  return {
    cashFlow: data,
    sourceDescription: source?.data?.description ?? null,
    isPlannedIncome: data.cash_flow_type === "income" && source?.data?.status === "pending",
    hasError: Boolean(source?.error || (sourceId && !source?.data)),
  };
}

export async function updateCurrentUserInvestmentCashFlow(id: string, input: InvestmentCashFlowMutationInput & { description: string | null }) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("update_investment_cash_flow", {
    target_cash_flow_id: id,
    target_amount_minor: input.amountMinor,
    target_quantity: input.quantity,
    target_cash_flow_date: input.cashFlowDate,
    target_description: input.description,
    target_notes: input.notes,
  });
  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_cash_flow_reversal_conflict")) {
    return { ok: false as const, message: "Este valor depende de movimentos posteriores. Revise-os antes de alterar este lançamento." };
  }
  return error || !data
    ? { ok: false as const, message: "Não foi possível atualizar o movimento e seu vínculo financeiro." }
    : { ok: true as const, positionId: data };
}

export async function deleteCurrentUserInvestmentPositionSnapshot(id: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc(
    "delete_investment_position_snapshot",
    { target_snapshot_id: id },
  );
  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_initial_snapshot_cannot_be_deleted")) {
    return {
      ok: false as const,
      message: "A posição inicial não pode ser excluída.",
    };
  }
  if (message.includes("investment_snapshot_has_later_cash_flows")) {
    return {
      ok: false as const,
      message:
        "Exclua primeiro os aportes, resgates ou rendas posteriores a esta atualização.",
    };
  }
  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível excluir a atualização da posição.",
      }
    : { ok: true as const, positionId: data };
}

export async function deleteCurrentUserInvestmentPosition(id: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("delete_investment_position", {
    target_position_id: id,
  });
  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível excluir a posição de investimento.",
      }
    : { ok: true as const };
}

export async function createCurrentUserInvestmentAccountEntry(
  input: InvestmentAccountEntryMutationInput,
) {
  const { supabase } = await requireUser();
  const isPlannedIncome = input.transactionDate > currentIsoDate();
  if (isPlannedIncome && (input.newPosition || !input.positionId ||
    input.eventType === "contribution" || input.eventType === "redemption")) {
    return { ok: false as const, message: "Para uma data futura, selecione um rendimento e uma posição existente." };
  }
  const { data, error } = isPlannedIncome
    ? await supabase.rpc("create_planned_investment_income", {
        target_account_id: input.accountId,
        target_position_id: input.positionId!,
        target_event_type: input.eventType as InvestmentIncomeType,
        target_description: input.description,
        target_amount_minor: input.amountMinor,
        target_quantity: input.quantity,
        target_transaction_date: input.transactionDate,
        target_notes: input.notes,
      })
    : await supabase.rpc("create_investment_account_entry",
    {
      target_account_id: input.accountId,
      target_position_id: input.positionId,
      target_event_type: input.eventType,
      target_description: input.description,
      target_amount_minor: input.amountMinor,
      target_quantity: input.quantity,
      target_transaction_date: input.transactionDate,
      target_notes: input.notes,
      target_create_position: input.newPosition !== null,
      target_new_institution: input.newPosition?.institution ?? null,
      target_new_investment_class:
        input.newPosition?.investmentClass ?? null,
      target_new_investment_type: input.newPosition?.investmentType ?? null,
      target_new_asset_name: input.newPosition?.assetName ?? null,
    });

  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_account_mismatch")) {
    return {
      ok: false as const,
      message: "A conta e a posição devem ter a mesma moeda e contexto.",
    };
  }
  if (message.includes("invalid_investment_account")) {
    return {
      ok: false as const,
      message: "Selecione uma conta corrente, poupança ou de investimento ativa.",
    };
  }
  if (message.includes("invalid_new_investment_position")) {
    return {
      ok: false as const,
      message: "Revise os dados da nova posição e do aporte inicial.",
    };
  }
  if (message.includes("investment_redemption_exceeds_position")) {
    return {
      ok: false as const,
      message: "O resgate não pode superar o valor atual da posição.",
    };
  }
  if (message.includes("investment_redemption_exceeds_quantity")) {
    return {
      ok: false as const,
      message: "A quantidade resgatada não pode superar a posição atual.",
    };
  }

  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível registrar este movimento de investimento.",
      }
    : { ok: true as const, transactionId: data };
}

export async function linkCurrentUserInvestmentTransferEntry(
  input: InvestmentTransferLinkMutationInput,
) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc(
    "link_investment_transfer_entry",
    {
      target_account_id: input.accountId,
      target_transfer_entry_id: input.transferEntryId,
      target_position_id: input.positionId,
      target_event_type: input.eventType,
      target_quantity: input.quantity,
      target_notes: input.notes,
      target_create_position: input.newPosition !== null,
      target_new_institution: input.newPosition?.institution ?? null,
      target_new_investment_class:
        input.newPosition?.investmentClass ?? null,
      target_new_investment_type: input.newPosition?.investmentType ?? null,
      target_new_asset_name: input.newPosition?.assetName ?? null,
    },
  );

  const message = error?.message?.toLowerCase() ?? "";
  if (message.includes("investment_transfer_already_linked")) {
    return {
      ok: false as const,
      message: "Esta transferência já está vinculada a uma posição.",
    };
  }
  if (message.includes("investment_transfer_direction_mismatch")) {
    return {
      ok: false as const,
      message:
        "Entradas aceitam aplicações; saídas aceitam resgates e rendimentos.",
    };
  }
  if (message.includes("invalid_investment_transfer_entry")) {
    return {
      ok: false as const,
      message: "A transferência não está disponível para vínculo.",
    };
  }
  if (message.includes("investment_account_mismatch")) {
    return {
      ok: false as const,
      message: "A conta e a posição devem ter a mesma moeda e contexto.",
    };
  }
  if (message.includes("investment_redemption_exceeds_position")) {
    return {
      ok: false as const,
      message: "O resgate não pode superar o valor atual da posição.",
    };
  }
  if (message.includes("investment_redemption_exceeds_quantity")) {
    return {
      ok: false as const,
      message: "A quantidade resgatada não pode superar a posição atual.",
    };
  }

  return error || !data
    ? {
        ok: false as const,
        message: "Não foi possível vincular a transferência à posição.",
      }
    : { ok: true as const, transactionId: data };
}
