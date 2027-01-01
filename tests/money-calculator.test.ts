import { describe, expect, it } from "vitest";
import { evaluateMoneyExpression } from "../src/domain/money-calculator";
import { formatMinorUnitsPtBr } from "../src/domain/money";

describe("calculadora monetária do cartão", () => {
  it("soma valores em centavos sem perder precisão", () => {
    expect(evaluateMoneyExpression("0,10 + 0,20" )).toBe(30);
    expect(evaluateMoneyExpression("120,00 + 35,90")).toBe(15_590);
  });
  it("respeita multiplicação, divisão e arredonda apenas em centavos", () => {
    expect(evaluateMoneyExpression("10,00 + 2,50 × 3")).toBe(1_750);
    expect(evaluateMoneyExpression("10,00 ÷ 3")).toBe(333);
    expect(evaluateMoneyExpression("10,00 − 3,50")).toBe(650);
  });
  it("rejeita divisão por zero e expressões inválidas", () => {
    expect(() => evaluateMoneyExpression("1,00 / 0")).toThrow();
    expect(() => evaluateMoneyExpression("1,00 +")).toThrow();
  });
});

describe("formatação de orçamento", () => {
  it("mantém separadores de milhar e centavos", () => {
    expect(formatMinorUnitsPtBr(344_501)).toBe("3.445,01");
    expect(formatMinorUnitsPtBr(-324_617)).toBe("-3.246,17");
  });
});
