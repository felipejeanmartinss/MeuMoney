import { collectDueRecurrenceDates } from "./recurring-transactions";
import type { RecurrenceFrequency } from "@/types/database";

export function upcomingRecurrenceAmount({
  startDate,
  nextOccurrence,
  endDate,
  frequency,
  amountMinor,
  from,
  until,
}: {
  startDate: string;
  nextOccurrence: string;
  endDate: string | null;
  frequency: RecurrenceFrequency;
  amountMinor: number;
  from: string;
  until: string;
}) {
  if (nextOccurrence > until) return 0;
  const occurrences = collectDueRecurrenceDates({
    startDate,
    nextOccurrence,
    endDate,
    frequency,
    targetDate: until,
  }).dueDates.filter((date) => date >= from);
  return occurrences.length * amountMinor;
}
