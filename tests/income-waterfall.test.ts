import { expect, it } from "vitest";
import { buildIncomeWaterfall, incomeSharePercentage } from "../src/domain/income-waterfall";

it("uses the initial revenue as the percentage base for every step", () => {
  expect(incomeSharePercentage(10000, 10000)).toBe(100);
  expect(incomeSharePercentage(2500, 10000)).toBe(25);
  expect(incomeSharePercentage(-1000, 10000)).toBe(-10);
  expect(incomeSharePercentage(500, 0)).toBeNull();
});

it("groups expense leaves and preserves report totals including a deficit", () => {
  const base = { groupLabel: "Pessoal", categoryKey: "home", categoryLabel: "Moradia" };
  const result = buildIncomeWaterfall([
    { ...base, section: "income", totalAmountMinor: 10000 },
    { ...base, section: "expense", totalAmountMinor: 8000 },
    { ...base, section: "expense", totalAmountMinor: 3000 },
  ]);
  expect(result.steps).toHaveLength(3);
  expect(result.steps[1]).toMatchObject({ fromMinor: 10000, toMinor: -1000, amountMinor: 11000 });
  expect(result.resultMinor).toBe(-1000);
});
it("handles empty data and negative expense adjustments without clamping", () => {
  expect(buildIncomeWaterfall([]).resultMinor).toBe(0);
  expect(buildIncomeWaterfall([{ groupLabel: "Cartão", categoryKey: "adjustment", categoryLabel: "Ajuste", section: "expense", totalAmountMinor: -1200 }]).resultMinor).toBe(1200);
});
