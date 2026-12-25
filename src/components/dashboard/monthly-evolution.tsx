import { formatMoney } from "@/domain/money";
import type {
  DashboardMonthlySummary,
} from "@/domain/financial-dashboard";
import type {
  FinancialReportBasis,
  SupportedCurrency,
} from "@/types/database";

function shortMonth(referenceMonth: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  })
    .format(new Date(`${referenceMonth.slice(0, 7)}-01T12:00:00Z`))
    .replace(".", "");
}

export function MonthlyEvolution({
  rows,
  currency,
  locale,
  basis = "competence",
}: {
  rows: DashboardMonthlySummary[];
  currency: SupportedCurrency;
  locale: string;
  basis?: FinancialReportBasis;
}) {
  const peak = Math.max(1, ...rows.flatMap(r => [r.incomeAmountMinor, r.expenseAmountMinor]));
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="px-5 py-4">
        <h3 className="text-lg font-extrabold text-slate-950">
          Evolução em seis meses
        </h3>
      </div>
      <div className="overflow-x-auto px-3 pb-2">
        <div className="grid min-w-[32rem] grid-flow-col auto-cols-fr text-center text-xs tabular-nums">
          {rows.map(r => {
            const expenseShare = r.incomeAmountMinor > 0 ? new Intl.NumberFormat(locale, {style:"percent", maximumFractionDigits:1}).format(r.expenseAmountMinor / r.incomeAmountMinor) : "—";
            const tip = (label: string, value: number) => label + ": " + formatMoney(value, currency, locale);
            return <div key={r.referenceMonth}>
              <span>{shortMonth(r.referenceMonth)}</span>
              <div className="flex h-24 items-end justify-center"><span title={tip("Receitas", r.incomeAmountMinor)} className="block w-1/3 rounded-t bg-emerald-600" style={{height:Math.max(0,r.incomeAmountMinor)/peak*100+"%"}} /></div>
              <strong className="block bg-slate-50 py-1">{formatMoney(r.resultAmountMinor,currency,locale)}</strong>
              <div className="flex h-24 justify-center"><span title={tip(basis === "cash" ? "Saídas de caixa" : "Despesas",r.expenseAmountMinor)} className="block w-1/3 rounded-b bg-rose-700" style={{height:Math.max(0,r.expenseAmountMinor)/peak*100+"%"}} /></div>
              <span>{expenseShare} da receita</span>
            </div>;
          })}
        </div>
      </div>
      <details className="overflow-x-auto"><summary className="cursor-pointer px-4 py-2 text-sm font-medium">Valores por mês</summary>
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr><th className="px-4 py-2 text-left">Mês</th><th className="px-4 py-2 text-right">Receitas</th><th className="px-4 py-2 text-right">Despesas</th><th className="px-4 py-2 text-right">Resultado</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.referenceMonth}>
                <td className="px-4 py-2 font-bold text-slate-800">{shortMonth(row.referenceMonth)}</td>
                <td className="px-4 py-2 text-right text-emerald-700">{formatMoney(row.incomeAmountMinor, currency, locale)}</td>
                <td className="px-4 py-2 text-right text-rose-700">{formatMoney(row.expenseAmountMinor, currency, locale)}</td>
                <td className={`px-4 py-2 text-right font-extrabold ${row.resultAmountMinor < 0 ? "text-rose-700" : "text-emerald-700"}`}>{formatMoney(row.resultAmountMinor, currency, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
