import { describe, expect, it } from "vitest";
import { upcomingRecurrenceAmount } from "../src/domain/recurrence-summary";

describe("resumo de recorrências", () => {
  const base = {
    startDate: "2026-01-15",
    endDate: null,
    frequency: "monthly" as const,
    amountMinor: 10000,
    from: "2026-12-31",
    until: "2027-01-30",
  };

  it("conta apenas vencimentos dentro dos próximos 30 dias", () => {
    expect(upcomingRecurrenceAmount({ ...base, nextOccurrence: "2027-01-15" })).toBe(10000);
    expect(upcomingRecurrenceAmount({ ...base, nextOccurrence: "2027-03-15" })).toBe(0);
  });

  it("conta todas as ocorrências semanais no período", () => {
    expect(upcomingRecurrenceAmount({ ...base, startDate: "2027-01-02", nextOccurrence: "2027-01-02", frequency: "weekly" })).toBe(50000);
  });
});
