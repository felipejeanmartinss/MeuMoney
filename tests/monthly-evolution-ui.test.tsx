import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MonthlyEvolution } from "../src/components/dashboard/monthly-evolution";
import { fillMonthlyEvolution } from "../src/domain/financial-dashboard";

it("shows deficits above 100%, keeps exact amounts, and avoids percentages without income", () => {
  const rows = fillMonthlyEvolution("BRL", "2026-12", [{
    currency: "BRL", referenceMonth: "2026-12-01", incomeAmountMinor: 10000,
    expenseAmountMinor: 12000, resultAmountMinor: -2000, plannedAmountMinor: 0, budgetPercentageConsumed: null,
  }]);
  const html = renderToStaticMarkup(<MonthlyEvolution rows={rows} currency="BRL" locale="pt-BR" />);
  expect(html).toContain("120%");
  expect(html).toContain("120,00");
  expect(html).not.toMatch(/NaN|Infinity/);
  expect(html).not.toContain("Valores por mês");
});
