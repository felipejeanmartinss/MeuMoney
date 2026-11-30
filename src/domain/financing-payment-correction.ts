import { assertMinorUnits } from "./money";

export function scaleInstallment(amount: number, numerator: number, denominator: number) {
  [amount, numerator, denominator].forEach(assertMinorUnits);
  if (amount < 0 || numerator <= 0 || denominator <= 0) throw new Error("Prestação inválida para correção.");
  return assertMinorUnits(Number((BigInt(amount) * BigInt(numerator) + BigInt(denominator) / 2n) / BigInt(denominator)));
}

export function financingPaymentCorrection(input: {
  totalMinor: number; extraMinor: number; fgtsMinor: number; paymentMinor: number;
  future: readonly { totalMinor: number }[];
}) {
  const correctedMinor = assertMinorUnits(input.paymentMinor + input.fgtsMinor - input.extraMinor);
  if (correctedMinor <= 0 || input.totalMinor <= 0) return null;
  const future = input.future.map(row => ({ before: row.totalMinor, after: scaleInstallment(row.totalMinor, correctedMinor, input.totalMinor) }));
  return {
    correctedMinor,
    differenceMinor: assertMinorUnits(correctedMinor - input.totalMinor),
    percentage: (correctedMinor / input.totalMinor - 1) * 100,
    future,
    futureDifferenceMinor: future.reduce((sum, row) => assertMinorUnits(sum + row.after - row.before), 0),
  };
}
