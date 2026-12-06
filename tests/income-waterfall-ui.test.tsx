import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { IncomeWaterfall } from "../src/components/dashboard/income-waterfall";
import { buildIncomeWaterfall } from "../src/domain/income-waterfall";

it("renders exact amounts, regime navigation and the selected reporting period", () => {
  const data=buildIncomeWaterfall([
    { section:"income",groupLabel:"Receitas",categoryKey:"salary",categoryLabel:"Salário",totalAmountMinor:100000 },
    { section:"expense",groupLabel:"Pessoal",categoryKey:"home",categoryLabel:"Moradia",totalAmountMinor:120000 },
  ]);
  const html=renderToStaticMarkup(<IncomeWaterfall data={data} currency="BRL" month="2026-11" basis="cash" />);
  expect(html).toContain("Moradia");
  expect(html).toContain("Déficit");
  expect(html).toContain("1.200,00");
  expect(html).toContain("200,00");
  expect(html).toContain("120% da receita total");
  expect(html).toContain("-20% da receita total");
  expect(html).toContain('aria-current="page"');
  expect(html).toContain("basis=competence");
  expect(html).toContain("period=custom");
  expect(html).toContain("startMonth=2026-11");
});
