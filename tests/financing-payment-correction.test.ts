import { describe, expect, it } from "vitest";
import { financingPaymentCorrection, scaleInstallment } from "../src/domain/financing-payment-correction";

describe("financing installment correction", () => {
  it("sets actual installment and applies its proportional variation only once", () => {
    const result = financingPaymentCorrection({ totalMinor: 179338, paymentMinor: 180035, extraMinor: 0, fgtsMinor: 0, future: [{ totalMinor: 179329 }] });
    expect(result?.correctedMinor).toBe(180035);
    expect(result?.future[0].after).toBe(180026);
    expect(result?.futureDifferenceMinor).toBe(697);
  });
  it("excludes FGTS and own extra amortizations from the variation", () => {
    const result = financingPaymentCorrection({ totalMinor: 10000, paymentMinor: 15100, extraMinor: 15000, fgtsMinor: 10000, future: [{ totalMinor: 9000 }] });
    expect(result?.correctedMinor).toBe(10100);
    expect(result?.future[0].after).toBe(9090);
  });
  it("supports decreases and rejects zero base/insufficient payment", () => {
    expect(scaleInstallment(101, 50, 100)).toBe(51);
    expect(scaleInstallment(10000, 9000, 10000)).toBe(9000);
    expect(financingPaymentCorrection({ totalMinor: 0, paymentMinor: 100, extraMinor: 0, fgtsMinor: 0, future: [] })).toBeNull();
    expect(financingPaymentCorrection({ totalMinor: 100, paymentMinor: 100, extraMinor: 200, fgtsMinor: 0, future: [] })).toBeNull();
  });
});
