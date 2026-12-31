import { assertMinorUnits, parseMoneyInputToMinor } from "./money";

function divideRounded(numerator: bigint, denominator: bigint) {
  if (denominator === 0n) throw new Error("Não é possível dividir por zero.");
  const negative = (numerator < 0n) !== (denominator < 0n);
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;
  const result = (absoluteNumerator + absoluteDenominator / 2n) / absoluteDenominator;
  return negative ? -result : result;
}

/** Decimal operands are evaluated as fixed-point hundredths; no floating-point money. */
export function evaluateMoneyExpression(expression: string): number {
  const normalized = expression.replace(/[×xX]/g, "*").replace(/[÷]/g, "/").replace(/−/g, "-").replace(/\s+/g, "");
  const parts = normalized.match(/(?:^|[+*/-])-?\d+(?:[,.]\d{1,2})?|[+*/-]/g);
  if (!parts || parts.join("") !== normalized) throw new Error("Informe uma conta válida.");
  const tokens = normalized.match(/\d+(?:[,.]\d{1,2})?|[+*/-]/g);
  if (!tokens?.length) throw new Error("Informe uma conta válida.");
  const values: bigint[] = [];
  const operators: string[] = [];
  let expectNumber = true;
  let sign = 1n;
  for (const token of tokens) {
    if (expectNumber && (token === "-" || token === "+")) {
      sign = token === "-" ? -sign : sign;
      continue;
    }
    if (expectNumber) {
      if (!/^\d/.test(token)) throw new Error("Informe uma conta válida.");
      values.push(sign * BigInt(parseMoneyInputToMinor(token)));
      sign = 1n;
      expectNumber = false;
    } else {
      if (!/^[+*/-]$/.test(token)) throw new Error("Informe uma conta válida.");
      operators.push(token);
      expectNumber = true;
    }
  }
  if (expectNumber || values.length !== operators.length + 1) throw new Error("Informe uma conta válida.");
  for (let index = 0; index < operators.length;) {
    const operator = operators[index];
    if (operator !== "*" && operator !== "/") { index++; continue; }
    const value = operator === "*"
      ? divideRounded(values[index] * values[index + 1], 100n)
      : divideRounded(values[index] * 100n, values[index + 1]);
    values.splice(index, 2, value);
    operators.splice(index, 1);
  }
  let result = values[0];
  for (let index = 0; index < operators.length; index++) {
    result = operators[index] === "+" ? result + values[index + 1] : result - values[index + 1];
  }
  return assertMinorUnits(Number(result));
}
