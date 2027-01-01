import { FinancingPaymentPicker } from "@/components/financing/financing-payment-picker";
import { getFinancingPaymentOptions } from "@/services/finance/financing-payments-service";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FinancingAmortizationSimulator } from "@/components/financing/financing-amortization-simulator";
import { nextFinancingInstallment } from "@/domain/financing-schedule";
import { financingAnnualComposition, financingPaymentReport, financingPaymentsByYear } from "@/domain/financing-payment-report";
import { FinancingNavigation } from "@/components/financing/financing-navigation";
import type { SupportedCurrency } from "@/types/database";
import { formatMoney } from "@/domain/money";
import { getCurrentUserFinancingContract } from "@/services/finance/financing-imports-service";
import { currentIsoDate } from "@/utils/dates";
import { formatFinancialDate } from "@/utils/financial-formatters";

const messages: Record<string, string> = {
  linked: "Pagamento vinculado. Nenhuma movimentação foi criada na conta.",
  "link-error": "Não foi possível vincular. Reabra a parcela e confira se o débito já foi usado ou alterado.",
  imported: "Financiamento criado a partir do PDF revisado.",
  created: "Financiamento e histórico cadastrados.",
  updated: "Financiamento e fluxo de parcelas atualizados.",
};

function formatRate(value: string | null, suffix = "a.a.") {
  return value ? `${String(value).replace(".", ",")}% ${suffix}` : "Não informado";
}

function Breakdown({ payments, currency }: { payments: ReturnType<typeof financingPaymentReport>; currency: SupportedCurrency }) {
  return <table className="mt-2 w-full text-sm"><thead><tr><th className="p-2 text-left">Tipo</th><th className="p-2 text-right">Valor pago</th></tr></thead>
    <tbody>{payments.lines.map(([label, amount]) => <tr className="border-t" key={label}><th scope="row" className="p-2 text-left font-normal">{label}</th><td className="p-2 text-right tabular-nums">{formatMoney(amount, currency)}</td></tr>)}</tbody>
    <tfoot><tr className="border-t font-bold"><th className="p-2 text-left">Total pago</th><td className="p-2 text-right">{formatMoney(payments.total, currency)}</td></tr></tfoot>
  </table>;
}

export default async function FinancingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ message?: string; aba?: string; periodo?: string; parcela?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { contract, schedule, extraAmortizations, hasError } =
    await getCurrentUserFinancingContract(id);
  if (!contract) notFound();
  const nextInstallment = nextFinancingInstallment(
    schedule.map((row) => ({ ...row, dueDate: row.due_date, paymentStatus: row.payment_status })),
    contract.balance_date,
    currentIsoDate(),
  );
  const today = currentIsoDate();
  const base = "/investments/financings/" + id;
  const simulation = query.aba === "simular";
  const report = query.aba === "relatorio";
  const installmentsTab = !simulation && !report;
  const payments = report && !hasError ? financingPaymentReport(schedule, extraAmortizations) : null;
  const annualPayments = report && !hasError ? financingPaymentsByYear(schedule, extraAmortizations) : [];
  const annualChart = report && !hasError ? financingAnnualComposition(schedule, extraAmortizations) : [];
  const chartMaximum = Math.max(1, ...annualChart.map((row) => Math.max(0, row.amortization) + Math.max(0, row.interest) + Math.max(0, row.other)));
  const all = query.periodo === "todas";
  const visible = schedule.filter(e => all || e.due_date >= today.slice(0,7) + "-01").sort((a,b) => a.due_date.localeCompare(b.due_date));
  const selected = installmentsTab && !hasError ? schedule.find(e => e.id === query.parcela) : undefined;
  const options = selected ? await getFinancingPaymentOptions(contract.currency, selected.linked_transaction_id) : null;
  const simulationMethod = contract.amortization_system?.toLowerCase();

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:py-10">
      <header>
        <Link href="/investments?tab=financing" className="text-sm font-bold text-emerald-700 hover:underline">
          ← Voltar para financiamentos
        </Link>
        <p className="mt-5 text-sm font-extrabold uppercase tracking-[0.18em] text-emerald-700">
          Fluxo financeiro do contrato
        </p>
        <h1 className="mt-2 text-3xl font-black text-slate-950 sm:text-4xl">{contract.name}</h1>
        <p className="mt-2 text-slate-600">
          {contract.institution} · {contract.amortization_system ?? "Sistema não informado"} · saldo em {formatFinancialDate(contract.balance_date)}
        </p>
      </header>

      {query.message && messages[query.message] ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{messages[query.message]}</p>
      ) : null}
      {hasError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">Parte dos detalhes não pôde ser carregada.</p>
      ) : null}

      <FinancingNavigation base={base} active={simulation ? "simulation" : report ? "summary" : "general"} />
      {installmentsTab && nextInstallment && <section className="rounded-xl bg-emerald-50 p-4">
        <h2 className="font-bold">Próxima parcela · nº {nextInstallment.next.installment_number}</h2>
        <p>{formatFinancialDate(nextInstallment.next.dueDate)} · {formatMoney(nextInstallment.next.total_amount_minor,contract.currency)}</p>
        {!nextInstallment.next.linked_transaction_id && <Link href={base + "?parcela=" + nextInstallment.next.id + "#vinculo"} className="text-emerald-800 underline">Vincular pagamento</Link>}
      </section>}
      {selected && options && <div id="vinculo">{options.hasError ? <p role="alert">Não foi possível carregar os débitos.</p> : <FinancingPaymentPicker key={selected.id} contractId={id} entryId={selected.id} version={contract.updated_at}
        number={selected.installment_number} expected={(selected.payment_status === "paid" ? selected.paid_amount_minor : selected.total_amount_minor + (selected.extra_amortization_minor ?? 0)) - (selected.extra_fgts_minor ?? 0)}
        totalMinor={selected.total_amount_minor} extraMinor={selected.extra_amortization_minor ?? 0} fgtsMinor={selected.extra_fgts_minor ?? 0} linkedTransactionId={selected.linked_transaction_id}
        future={schedule.filter(e => e.installment_number > selected.installment_number && e.due_date > selected.due_date && e.payment_status !== "paid" && !e.linked_transaction_id).sort((a,b) => a.installment_number-b.installment_number).map(e => ({ totalMinor: e.total_amount_minor }))}
        currency={contract.currency} options={options.transactions} />}</div>}
      {report && <section className="grid gap-4" aria-label="Relatório do contrato">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Saldo devedor", contract.current_balance_minor],
          ["Total pago registrado", contract.total_paid_minor],
          ["Valor original", contract.original_principal_minor],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-bold text-slate-500">{label}</p>
            <p className="mt-2 text-xl font-black text-slate-950">{formatMoney(Number(value), contract.currency)}</p>
          </article>
        ))}
      </section>

      {payments && <section className="rounded-2xl border bg-white p-5">
        <h2 className="font-bold">Composição dos pagamentos</h2>
        <p className="mt-1 text-sm text-slate-600">{payments.paidCount} parcela(s) paga(s) no histórico, com ou sem vínculo bancário. Inclui amortizações extraordinárias registradas à parte.</p>
        <p className="my-3 text-sm text-slate-600">Abra um ano para conferir os valores pela data do pagamento, não pelo vencimento.</p>
        {annualPayments.map(({ year, report: period }) =>
          <details key={year} className="border-t py-2">
            <summary className="cursor-pointer p-1 font-semibold">{year} · {formatMoney(period.total, contract.currency)}</summary>
            <Breakdown payments={period} currency={contract.currency} />
          </details>)}
        <details className="border-t py-2"><summary className="cursor-pointer p-1 font-bold">Histórico completo · {formatMoney(payments.total, contract.currency)}</summary>
          <Breakdown payments={payments} currency={contract.currency} />
        </details>
      </section>}
      {annualChart.length > 0 && <section className="rounded-2xl border bg-white p-5" aria-label="Composição anual dos pagamentos">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Pagamentos por ano</h2>
          <div className="flex flex-wrap gap-3 text-xs text-slate-600"><span><span className="mr-1 inline-block size-2 rounded-sm bg-emerald-700" />Amortização</span><span><span className="mr-1 inline-block size-2 rounded-sm bg-amber-500" />Juros</span><span><span className="mr-1 inline-block size-2 rounded-sm bg-slate-400" />Outros</span></div>
        </div>
        <p className="mt-1 text-xs text-slate-500">Seguros, taxas, encargos e diferenças entram em Outros. Valores pela data do pagamento.</p>
        <div className="mt-4 flex gap-2" role="img" aria-label="Gráfico de colunas por ano com amortização, juros e outros pagamentos">
          <div className="flex h-48 flex-col justify-between pb-4 text-[10px] tabular-nums text-slate-500"><span>{formatMoney(chartMaximum, contract.currency)}</span><span>{formatMoney(Math.floor(chartMaximum / 2), contract.currency)}</span><span>{formatMoney(0, contract.currency)}</span></div>
          <div className="flex h-48 flex-1 items-end gap-2 overflow-x-auto border-b border-slate-200 pb-1 sm:gap-4">
          {annualChart.map((row) => <div key={row.year} className="flex h-full min-w-16 flex-1 flex-col justify-end text-center" title={`${row.year} · Amortização ${formatMoney(row.amortization, contract.currency)} · Juros ${formatMoney(row.interest, contract.currency)} · Outros ${formatMoney(row.other, contract.currency)}`}>
            <div className="mx-auto flex w-9 flex-col-reverse overflow-hidden rounded-t-sm sm:w-12" style={{ height: `${Math.max(2, (Math.max(0, row.amortization) + Math.max(0, row.interest) + Math.max(0, row.other)) * 100 / chartMaximum)}%` }}>
              <div className="bg-emerald-700" style={{ flex: Math.max(0, row.amortization) }} />
              <div className="bg-amber-500" style={{ flex: Math.max(0, row.interest) }} />
              <div className="bg-slate-400" style={{ flex: Math.max(0, row.other) }} />
            </div>
            <span className="mt-1 text-xs font-semibold tabular-nums">{row.year}</span>
            {row.other < 0 ? <span className="text-[10px] text-rose-700" title="Ajuste negativo não compõe a coluna">Outros: {formatMoney(row.other, contract.currency)}</span> : null}
          </div>)}
          </div>
        </div>
      </section>}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-black text-slate-950">Condições do contrato</h2>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-slate-500">Taxa nominal</dt>
            <dd className="font-bold text-slate-950">{formatRate(contract.nominal_annual_rate)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Taxa efetiva</dt>
            <dd className="font-bold text-slate-950">{formatRate(contract.effective_annual_rate)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">CET</dt>
            <dd className="font-bold text-slate-950">{formatRate(contract.cet_annual_rate)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">CESH</dt>
            <dd className="font-bold text-slate-950">{formatRate(contract.cesh_annual_rate)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Saldo inicial</dt>
            <dd className="font-bold text-slate-950">{formatMoney(contract.original_principal_minor, contract.currency)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Saldo atual</dt>
            <dd className="font-bold text-slate-950">{formatMoney(contract.current_balance_minor, contract.currency)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Prazo original</dt>
            <dd className="font-bold text-slate-950">{contract.original_term_months ? `${contract.original_term_months} meses` : "Não informado"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Indexador</dt>
            <dd className="font-bold text-slate-950">{contract.indexer ?? "Não informado"}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Sistema de amortização</dt>
            <dd className="font-bold text-slate-950">{contract.amortization_system ?? "Não informado"}</dd>
          </div>
        </dl>
      </section>

      </section>}
      {simulation && (nextInstallment && contract.nominal_annual_rate && (simulationMethod === "sac" || simulationMethod === "price") && contract.current_balance_minor > 0 ? (
        <FinancingAmortizationSimulator
          currency={contract.currency}
          principalMinor={contract.current_balance_minor}
          balanceDate={contract.balance_date}
          annualRate={contract.nominal_annual_rate}
          termMonths={nextInstallment.remainingMonths}
          method={simulationMethod}
          nextDueDate={nextInstallment.next.dueDate}
          nextPrincipalMinor={nextInstallment.next.principal_minor}
          nextInterestMinor={nextInstallment.next.interest_minor}
          nextTotalMinor={nextInstallment.next.total_amount_minor}
        />
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
          <h2 className="font-bold text-slate-950">Simular amortização</h2>
          <p className="mt-1">Para simular, mantenha saldo positivo, taxa nominal, sistema SAC ou PRICE e uma próxima parcela em aberto no fluxo.</p>
        </section>
      ))}

      {report && extraAmortizations.length ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-black text-slate-950">Amortizações extraordinárias</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {extraAmortizations.map((entry) => (
              <article key={entry.id} className="rounded-xl bg-slate-50 p-4">
                <p className="font-bold text-slate-950">{formatFinancialDate(entry.event_date)}</p>
                <p className="mt-1 text-sm text-slate-600">{entry.reduction_type === "term" ? "Redução do prazo" : "Redução da prestação"}</p>
                <p className="mt-2 font-extrabold text-emerald-800">{formatMoney(entry.cash_amount_minor + entry.fgts_amount_minor, contract.currency)}</p>
                <p className="mt-1 text-xs text-slate-600">FGTS: {formatMoney(entry.fgts_amount_minor, contract.currency)} · Recursos próprios: {formatMoney(entry.cash_amount_minor, contract.currency)}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {installmentsTab && <section className="overflow-auto rounded-2xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Parcelas · {all ? "histórico completo" : "desde o mês atual"}</h2>
          <Link href={all ? base : base + "?periodo=todas"} className="text-emerald-700 underline">{all ? "Voltar ao mês atual" : "Mostrar todas desde o início"}</Link>
        </div>
        <table className="mt-3 w-full text-left text-sm"><thead><tr>{["Parcela","Vencimento","Prestação","Situação","Pagamento"].map(label => <th key={label} className="p-2">{label}</th>)}</tr></thead>
          <tbody>{visible.map(entry => <tr key={entry.id} className="border-t">
            <th className="p-2">{entry.installment_number}</th><td>{formatFinancialDate(entry.due_date)}</td><td>{formatMoney(entry.total_amount_minor,contract.currency)}</td>
            <td>{entry.payment_status === "paid" ? (entry.linked_transaction_id ? "Paga · vinculada" : "Paga · sem vínculo") : (entry.due_date < today ? "Vencida" : "A vencer")}</td>
            <td className="p-2">{entry.payment_status === "paid" && <p>{entry.payment_date && formatFinancialDate(entry.payment_date)} · {formatMoney(entry.paid_amount_minor,contract.currency)}</p>}
            <Link className="text-emerald-700 underline" href={base + "?parcela=" + entry.id + (all ? "&periodo=todas" : "") + "#vinculo"}>{entry.linked_transaction_id ? "Atualizar prestação pelo pagamento" : "Vincular pagamento"}</Link></td>
          </tr>)}</tbody></table>
        {!visible.length && <p className="p-3">Nenhuma parcela neste período.</p>}
      </section>}
    </main>
  );
}
