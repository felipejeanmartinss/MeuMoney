import Link from "next/link";
import { incomeSharePercentage, type buildIncomeWaterfall } from "@/domain/income-waterfall";
import { formatMoney } from "@/domain/money";

export function IncomeWaterfall({ data, currency, month, basis }: {
  data: ReturnType<typeof buildIncomeWaterfall>; currency: string; month: string; basis: "cash" | "competence";
}) {
  const minimum = Math.min(0,...data.steps.flatMap(row => [row.fromMinor,row.toMinor]));
  const maximum = Math.max(1,...data.steps.flatMap(row => [row.fromMinor,row.toMinor]));
  const width = maximum - minimum;
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="Destino das receitas">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-black">Para onde vai sua receita</h2>
      <nav aria-label="Regime do infográfico" className="inline-flex rounded-full bg-slate-100 p-1">
        {(["competence","cash"] as const).map(value => <Link key={value} href={`/dashboard?month=${month}&basis=${value}`} aria-current={basis === value ? "page" : undefined} className={`rounded-full px-4 py-2 text-sm font-semibold ${basis === value ? "bg-emerald-700 text-white" : "text-slate-700"}`}>{value === "cash" ? "Caixa" : "Competência"}</Link>)}
      </nav>
    </header>
    {data.incomeMinor === 0 && data.expenseMinor === 0 ? <p className="text-sm text-slate-600">Sem movimentações neste mês.</p> : <ol className="grid auto-cols-[minmax(7rem,1fr)] grid-flow-col overflow-x-auto pb-2 text-center">
      {data.steps.map(row => {
        const share = incomeSharePercentage(row.amountMinor, data.incomeMinor);
        const label = share === null ? "Sem receita no período" : share.toLocaleString("pt-BR",{maximumFractionDigits:2})+"% da receita total";
        const value = (row.kind === "expense" && row.amountMinor > 0 ? "− " : "") + formatMoney(row.amountMinor,currency);
        return <li key={row.key} className="min-w-0">
          <div className="relative h-32">
            <span aria-hidden="true" className="absolute inset-x-0 border-t border-slate-300" style={{bottom:(-minimum/width*100)+"%"}} />
            <span tabIndex={0} aria-label={row.label+": "+value+" · "+label} title={label} className={`absolute inset-x-[20%] rounded-sm ${row.kind==="expense" && row.amountMinor>0 || row.kind!=="expense" && row.amountMinor<0 ? "bg-rose-700":"bg-emerald-600"}`} style={{bottom:((Math.min(row.fromMinor,row.toMinor)-minimum)/width*100)+"%",height:(Math.abs(row.toMinor-row.fromMinor)/width*100)+"%",minHeight:row.amountMinor!==0?2:0}} />
          </div>
          <span className="mt-1 block truncate px-1 text-xs" title={row.label}>{row.label}</span><strong className="text-xs tabular-nums">{value}</strong>
        </li>
      })}
    </ol>}
    <footer className="mt-2 text-right text-xs"><Link href={`/reports?report=income-expense&period=custom&basis=${basis}&startMonth=${month}&endMonth=${month}`} className="font-semibold text-emerald-700 underline">Abrir relatórios</Link></footer>
  </section>;
}
