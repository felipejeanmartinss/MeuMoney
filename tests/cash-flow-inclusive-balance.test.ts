import { expect, it } from "vitest";
import { buildCashFlowForecastTimeline, openingBalanceBeforeRegisteredDay } from "../src/domain/cash-flow-forecast";

it("does not double count today when starting from an inclusive balance", () => {
  const persisted = [
    {id:"today",accountId:"a",date:"2026-11-29",amountMinor:-500,description:"Fatura",kind:"card-invoice" as const},
    {id:"future",accountId:"a",date:"2026-11-30",amountMinor:-300,description:"Aporte",kind:"transfer" as const},
  ];
  const opening = openingBalanceBeforeRegisteredDay(9500,"a","2026-11-29",persisted);
  expect(opening).toBe(10000);
  const result=buildCashFlowForecastTimeline({ baselineDate:"2026-11-29",startDate:"2026-11-29",endDate:"2026-11-30",accounts:[{id:"a",name:"Conta",currentBalanceMinor:opening}],events:persisted });
  expect(result.points[0].balancesByAccount.a).toBe(9500);
  expect(result.closingBalancesByAccount.a).toBe(9200);
});
