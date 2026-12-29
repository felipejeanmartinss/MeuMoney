import type { FinancingScheduleEntry, FinancingExtraAmortization } from "../types/database";
import { assertMinorUnits } from "./money";

type Entry = Pick<FinancingScheduleEntry, "payment_status" | "paid_amount_minor" | "principal_minor" | "interest_minor" | "extra_amortization_minor" | "extra_fgts_minor" | "insurance_mip_minor" | "insurance_dfi_minor" | "service_fee_minor" | "penalty_minor" | "late_interest_minor">;
type Extra = Pick<FinancingExtraAmortization, "cash_amount_minor" | "fgts_amount_minor">;

export function financingPaymentReport(schedule: readonly Entry[], extras: readonly Extra[]) {
  const paid = schedule.filter(e => e.payment_status === "paid");
  const sum = <T,>(rows: readonly T[], value: (e: T) => number) =>
    rows.reduce((total, e) => assertMinorUnits(total + value(e)), 0);
  const extraCash = sum(extras, e => e.cash_amount_minor);
  const extraFgts = sum(extras, e => e.fgts_amount_minor);
  const total = assertMinorUnits(sum(paid, e => e.paid_amount_minor) + extraCash + extraFgts);
  const lines: [string, number][] = [
    ["Amortização das parcelas", sum(paid, e => e.principal_minor)],
    ["Amortização extra · recursos próprios", assertMinorUnits(extraCash + sum(paid, e => (e.extra_amortization_minor ?? 0) - (e.extra_fgts_minor ?? 0)))],
    ["Amortização extra · FGTS", assertMinorUnits(extraFgts + sum(paid, e => e.extra_fgts_minor ?? 0))],
    ["Juros contratuais", sum(paid, e => e.interest_minor)],
    ["Seguros (MIP e DFI)", sum(paid, e => e.insurance_mip_minor + e.insurance_dfi_minor)],
    ["Taxas de serviço", sum(paid, e => e.service_fee_minor)],
    ["Multas e juros de mora", sum(paid, e => e.penalty_minor + e.late_interest_minor)],
  ];
  const difference = assertMinorUnits(total - sum(lines, line => line[1]));
  if (difference !== 0) lines.push(["Diferença entre pagamentos e composição registrada", difference]);
  return { total, lines, paidCount: paid.length };
}

type DatedEntry = Entry & Pick<FinancingScheduleEntry, "payment_date">;
type DatedExtra = Extra & Pick<FinancingExtraAmortization, "event_date">;

export function financingPaymentsByYear(schedule: readonly DatedEntry[], extras: readonly DatedExtra[]) {
  const groups = new Map<string, { entries: Entry[]; extras: Extra[] }>();
  function group(date: string | null) {
    const year = date?.slice(0, 4) ?? "";
    const existing = groups.get(year);
    if (existing) return existing;
    const created = { entries: [] as Entry[], extras: [] as Extra[] };
    groups.set(year, created);
    return created;
  }
  for (const entry of schedule) if (entry.payment_status === "paid") group(entry.payment_date).entries.push(entry);
  for (const extra of extras) group(extra.event_date).extras.push(extra);
  return [...groups].sort(([a], [b]) => b.localeCompare(a)).map(([year, rows]) => ({
    year: year || "Sem data de pagamento", report: financingPaymentReport(rows.entries, rows.extras),
  }));
}

export function financingAnnualComposition(schedule: readonly DatedEntry[], extras: readonly DatedExtra[]) {
  return financingPaymentsByYear(schedule, extras)
    .filter(({ year }) => /^\d{4}$/.test(year))
    .reverse()
    .map(({ year, report }) => {
      const amortization = assertMinorUnits(report.lines.slice(0, 3).reduce((sum, [, amount]) => sum + amount, 0));
      const interest = report.lines[3]?.[1] ?? 0;
      const other = assertMinorUnits(report.total - amortization - interest);
      return { year, amortization, interest, other, total: report.total };
    });
}
