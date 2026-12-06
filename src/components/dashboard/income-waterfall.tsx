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
    {data.incomeMinor === 0 && data.expenseMinor === 0 ? <p className="text-sm text-slate-600">Sem movimentações neste mês.</p> : <ol className="grid gap-3">
      {data.steps.map(row => {
        const percentage = incomeSharePercentage(row.amountMinor, data.incomeMinor);
        const percentageLabel = percentage === null ? "—" : `${percentage.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
        return <li key={row.key} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_9rem] ${row.kind === "result" ? "border-t border-slate-200 pt-4 font-bold" : ""}`}>
        <span className="text-sm">{row.label}<span className="sr-only"> · {percentage === null ? "percentual indisponível sem receita" : `${percentageLabel} da receita total`}</span></span>
        <div aria-hidden="true" className="relative col-span-2 row-start-2 h-7 rounded bg-slate-50 sm:col-span-1 sm:col-start-2 sm:row-start-auto">
          <span className="absolute inset-y-0 border-l border-slate-300" style={{left:`${-minimum / width * 100}%`}} />
          <span className={`absolute inset-y-1 min-w-px rounded ${row.kind === "expense" ? (row.amountMinor >= 0 ? "bg-rose-400" : "bg-emerald-400") : row.amountMinor < 0 ? "bg-rose-700" : "bg-emerald-600"}`} style={{left:`${(Math.min(row.fromMinor,row.toMinor)-minimum)/width*100}%`,width:`${Math.abs(row.toMinor-row.fromMinor)/width*100}%`}} />
          <span className="absolute inset-y-1 right-1 flex items-center rounded bg-white/90 px-1 text-xs font-semibold tabular-nums text-slate-800 shadow-sm">{percentageLabel}</span>
        </div>
        <span className="text-right text-sm tabular-nums">{row.kind === "expense" && row.amountMinor > 0 ? "− " : ""}{formatMoney(row.amountMinor,currency)}</span>
      </li>})}
    </ol>}
    <footer className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-slate-600"><span>Verde · receitas e resultado</span><span>Rosa · despesas</span><Link href={`/reports?report=income-expense&period=custom&basis=${basis}&startMonth=${month}&endMonth=${month}`} className="font-semibold text-emerald-700 underline">Abrir relatórios</Link></footer>
  </section>;
}
