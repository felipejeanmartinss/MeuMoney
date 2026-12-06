import type { MonthlyReportMatrixRow } from "./financial-reports";
import { assertMinorUnits } from "./money";

/** Percentual de uma etapa sobre a receita que inicia a cascata. */
export function incomeSharePercentage(amountMinor: number, incomeMinor: number) {
  assertMinorUnits(amountMinor);
  assertMinorUnits(incomeMinor);
  return incomeMinor > 0 ? amountMinor / incomeMinor * 100 : null;
}

export function buildIncomeWaterfall(rows: readonly Pick<MonthlyReportMatrixRow, "section" | "groupLabel" | "categoryKey" | "categoryLabel" | "totalAmountMinor">[]) {
  let incomeMinor = 0;
  const categories = new Map<string, { key: string; label: string; amountMinor: number }>();
  for (const row of rows) {
    const amount = assertMinorUnits(row.totalAmountMinor);
    if (row.section === "income") { incomeMinor = assertMinorUnits(incomeMinor + amount); continue; }
    const key = `${row.groupLabel}:${row.categoryKey}`;
    const current = categories.get(key) ?? { key, label: row.categoryLabel, amountMinor: 0 };
    current.amountMinor = assertMinorUnits(current.amountMinor + amount);
    categories.set(key, current);
  }
  let remaining = incomeMinor;
  const expenses = [...categories.values()].filter(row => row.amountMinor !== 0)
    .sort((a,b) => b.amountMinor - a.amountMinor).map(row => {
      const fromMinor = remaining;
      remaining = assertMinorUnits(remaining - row.amountMinor);
      return { ...row, fromMinor, toMinor: remaining, kind: "expense" as const };
    });
  return {
    incomeMinor, expenseMinor: assertMinorUnits(incomeMinor - remaining), resultMinor: remaining,
    steps: [
      { key: "income", label: "Receitas", amountMinor: incomeMinor, fromMinor: 0, toMinor: incomeMinor, kind: "income" as const },
      ...expenses,
      { key: "result", label: remaining < 0 ? "Déficit" : "Resultado", amountMinor: remaining, fromMinor: 0, toMinor: remaining, kind: "result" as const },
    ],
  };
}
