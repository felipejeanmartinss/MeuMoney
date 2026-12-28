import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { ExpenseDistribution } from "@/components/dashboard/expense-distribution";
import { MetricCard } from "@/components/dashboard/metric-card";
import { MonthlyEvolution } from "@/components/dashboard/monthly-evolution";
import { IncomeWaterfall } from "@/components/dashboard/income-waterfall";
import { buildIncomeWaterfall } from "@/domain/income-waterfall";
import { getCurrentUserIncomeExpenseMatrix } from "@/services/reports/financial-reports-service";
import { currentReferenceMonth } from "@/domain/budgets";
import { CURRENCY_LOCALES, SUPPORTED_CURRENCIES } from "@/domain/currencies";
import { formatMoney } from "@/domain/money";
import { RECURRENCE_FREQUENCY_LABELS } from "@/domain/recurring-transactions";
import { getFinancialDashboard } from "@/services/reports/financial-dashboard-service";
import type {
  CreditCardInvoiceStatus,
  FinancialReportBasis,
} from "@/types/database";
import { formatFinancialDate } from "@/utils/financial-formatters";
import { currentIsoDate } from "@/utils/dates";

export const metadata = { title: "Visão financeira" };

const invoiceStatusLabels: Record<CreditCardInvoiceStatus, string> = {
  open: "Aberta",
  closed: "Fechada",
  paid: "Paga",
  overdue: "Vencida",
};

const basisLabels: Record<FinancialReportBasis, string> = {
  competence: "Competência",
  cash: "Caixa",
};

function formatReferenceMonth(referenceMonth: string) {
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${referenceMonth}-01T12:00:00Z`));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ basis?: string }>;
}) {
  const params = await searchParams;
  const referenceMonth = currentReferenceMonth();
  const basis: FinancialReportBasis =
    params.basis === "cash" ? "cash" : "competence";
  const data = await getFinancialDashboard(referenceMonth, basis);
  const preferredSection = data.currencies[0];
  const matrices = await Promise.all(data.currencies.map(section => getCurrentUserIncomeExpenseMatrix({ startMonth: referenceMonth, endMonth: referenceMonth, currency: section.currency, basis, context: "all", sourceCurrencies: [...SUPPORTED_CURRENCIES] })));
  const today = currentIsoDate();
  const monthEnd = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
  monthEnd.setUTCDate(0);
  const includeNextMonth = referenceMonth === today.slice(0, 7) && Number(today.slice(8, 10)) >= monthEnd.getUTCDate() - 6;
  const nextMonth = new Date(`${referenceMonth}-01T12:00:00Z`); nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const attentionMonths = new Set([referenceMonth, ...(includeNextMonth ? [nextMonth.toISOString().slice(0, 7)] : [])]);
  const attentionItems = preferredSection
    ? [
        ...preferredSection.invoices
          .filter((invoice) => attentionMonths.has(invoice.due_date.slice(0, 7)) && invoice.effective_status === "overdue")
          .slice(0, 2)
          .map((invoice) => ({
            label: `${invoice.credit_card_name}: fatura vencida`,
            subtitle: `Venceu em ${formatFinancialDate(invoice.due_date)}`,
            complement: formatMoney(invoice.outstanding_amount_minor, invoice.currency, CURRENCY_LOCALES[invoice.currency]),
            href: `/credit-cards/${invoice.credit_card_id}/invoices/${invoice.id}`,
            tone: "negative" as const,
          })),
        ...preferredSection.spendingTracker
          .filter((row) => row.percentage_consumed !== null && row.percentage_consumed >= 80)
          .slice(0, 2)
          .map((row) => ({
            label: `${row.category_name}: orçamento em ${Math.round(row.percentage_consumed ?? 0)}%`,
            subtitle: "Limite perto de ser atingido",
            complement: "Revisar realizado e planejamento",
            href: "/budgets",
            tone: "warning" as const,
          })),
        ...preferredSection.accounts
          .filter((account) => account.projected_balance_minor < 0)
          .slice(0, 1)
          .map((account) => ({
            label: `${account.name}: saldo projetado negativo`,
            subtitle: "Previsão abaixo de zero",
            complement: formatMoney(account.projected_balance_minor, account.currency, CURRENCY_LOCALES[account.currency]),
            href: `/accounts/${account.id}`,
            tone: "negative" as const,
          })),
        ...preferredSection.invoices
          .filter((invoice) => attentionMonths.has(invoice.due_date.slice(0, 7)) && (invoice.effective_status === "open" || invoice.effective_status === "closed") && invoice.outstanding_amount_minor > 0)
          .slice(0, 2)
          .map((invoice) => ({
            label: `${invoice.credit_card_name}: fatura a pagar`,
            subtitle: `Vence em ${formatFinancialDate(invoice.due_date)}`,
            complement: formatMoney(invoice.outstanding_amount_minor, invoice.currency, CURRENCY_LOCALES[invoice.currency]),
            href: `/credit-cards/${invoice.credit_card_id}/invoices/${invoice.id}`,
            tone: "warning" as const,
          })),
        ...preferredSection.recurrences.filter((recurrence) => attentionMonths.has(recurrence.next_occurrence.slice(0, 7))).slice(0, 1).map((recurrence) => ({
          label: `Próxima recorrência: ${recurrence.description}`,
          subtitle: formatFinancialDate(recurrence.next_occurrence),
          complement: formatMoney(recurrence.amount_minor, recurrence.currency, CURRENCY_LOCALES[recurrence.currency]),
          href: "/recurring-transactions",
          tone: "info" as const,
        })),
      ].slice(0, 5)
    : [];

  return (
    <main className="app-page">
      <PageHeader title="Início" description={formatReferenceMonth(referenceMonth)} actions={
        <nav aria-label="Regime da visão inicial" className="flex rounded-xl bg-slate-100 p-1">
          {(["competence", "cash"] as const).map((value) => (
            <Link key={value} href={value === "cash" ? "/dashboard?basis=cash" : "/dashboard"} aria-current={basis === value ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${basis === value ? "bg-emerald-700 text-white" : "text-slate-700 hover:bg-white"}`}>
              {basisLabels[value]}
            </Link>
          ))}
        </nav>
      } />

      {data.hasError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          Parte dos indicadores não pôde ser carregada. Tente novamente antes de tomar decisões.
        </p>
      ) : null}
      {data.missingCurrencies.length ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Sem taxa de conversão para {data.missingCurrencies.join(", ")}; esses
          valores não entraram no consolidado.
        </p>
      ) : null}


      {data.currencies.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-xl font-extrabold text-slate-950">Sua visão financeira começará aqui</h2>
          <p className="mx-auto mt-2 max-w-xl text-slate-600">Cadastre uma conta para acompanhar os indicadores mensais.</p>
          <Link href="/accounts" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-4 font-semibold text-white">Cadastrar conta</Link>
        </section>
      ) : null}

      {data.currencies.map((section, index) => {
        const locale = CURRENCY_LOCALES[section.currency];
        const report = matrices[index];
        const waterfall = buildIncomeWaterfall(report.matrix);
        const ranking = (sectionType: "income" | "expense") => {
          const totals = new Map<string, number>();
          for (const row of report.matrix) if (row.section === sectionType) totals.set(row.categoryLabel, (totals.get(row.categoryLabel) ?? 0) + row.totalAmountMinor);
          return [...totals].filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, value]) => ({ label, value: formatMoney(value, section.currency, locale) }));
        };
        return (
          <section key={section.currency} aria-labelledby="consolidated-dashboard" className="grid gap-4">
            <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <h2 id="consolidated-dashboard" className="text-xl font-black text-slate-950">Resumo consolidado</h2>
            </header>

            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard label="Receitas" value={report.hasError ? "—" : formatMoney(waterfall.incomeMinor, section.currency, locale)} ranking={report.hasError ? [] : ranking("income")} tone="positive" />
              <MetricCard label={basis === "cash" ? "Saídas de caixa" : "Despesas de consumo"} value={report.hasError ? "—" : formatMoney(waterfall.expenseMinor, section.currency, locale)} ranking={report.hasError ? [] : ranking("expense")} tone="negative" />
              <MetricCard label="Resultado" value={report.hasError ? "—" : formatMoney(waterfall.resultMinor, section.currency, locale)} helper={`${basisLabels[basis]} do mês`} tone={waterfall.resultMinor < 0 ? "negative" : "positive"} />
            </div>

            {section === preferredSection ? (
      <section aria-labelledby="attention-title" className="rounded-xl border border-slate-200 bg-white p-3">
        <h2 id="attention-title" className="text-base font-semibold text-slate-950">Atenção · {formatReferenceMonth(referenceMonth)}{includeNextMonth ? " e próximo mês" : ""}</h2>
        {attentionItems.length ? (
          <ol className="mt-2 flex gap-3 overflow-x-auto pb-1">
            {attentionItems.map((item) => (
              <li key={`${item.href}:${item.label}`} className="relative min-w-[13rem] flex-1 after:absolute after:-right-3 after:top-1/2 after:w-3 after:border-t-2 after:border-slate-300 last:after:hidden">
                <Link href={item.href} className={`block h-full min-h-[5.25rem] rounded-md border px-3 py-2 transition hover:border-slate-400 ${item.tone === "negative" ? "border-rose-200 bg-rose-50" : item.tone === "warning" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
                  <strong className="block text-xs leading-4 text-slate-950">{item.label}</strong>
                  <span className="mt-1 block text-[0.7rem] leading-4 text-slate-700">{item.subtitle}</span>
                  <span className="block text-[0.65rem] leading-4 text-slate-500">{item.complement} →</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">Nenhuma ação identificada nos dados disponíveis.</p>}
      </section>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
              <MonthlyEvolution rows={section.evolution} currency={section.currency} locale={locale} basis={basis} />
              <ExpenseDistribution rows={section.categories} currency={section.currency} locale={locale} basis={basis} />
            </div>

            <div className="grid gap-4">


              <section className="grid gap-4 lg:grid-cols-2">
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3"><h3 className="font-black text-slate-950">Próximas recorrências</h3><Link href="/recurring-transactions" className="text-sm font-bold text-emerald-700">Ver todas</Link></div>
                  {section.recurrences.length ? <div className="mt-3 divide-y divide-slate-100">{section.recurrences.slice(0, 3).map((row) => <div key={row.id} className="flex justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{row.description}</p><p className="text-xs text-slate-500">{formatFinancialDate(row.next_occurrence)} · {RECURRENCE_FREQUENCY_LABELS[row.frequency]}</p></div><p className={`shrink-0 text-sm font-bold ${row.transaction_type === "income" ? "text-emerald-700" : "text-rose-700"}`}>{row.transaction_type === "income" ? "+" : "−"}{formatMoney(row.amount_minor, section.currency, locale)}</p></div>)}</div> : <p className="mt-3 text-sm text-slate-600">Nenhuma recorrência próxima.</p>}
                </article>
                <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-3"><h3 className="font-black text-slate-950">Faturas pendentes</h3><Link href="/credit-cards" className="text-sm font-bold text-emerald-700">Ver cartões</Link></div>
                  {section.invoices.length ? <div className="mt-3 divide-y divide-slate-100">{section.invoices.slice(0, 3).map((invoice) => <Link key={invoice.id} href={`/credit-cards/${invoice.credit_card_id}/invoices/${invoice.id}`} className="flex justify-between gap-3 py-2.5"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{invoice.credit_card_name}</p><p className={`text-xs ${invoice.effective_status === "overdue" ? "text-rose-700" : "text-slate-500"}`}>{invoiceStatusLabels[invoice.effective_status]} · {formatFinancialDate(invoice.due_date)}</p></div><p className="shrink-0 text-sm font-bold text-slate-950">{formatMoney(invoice.outstanding_amount_minor, section.currency, locale)}</p></Link>)}</div> : <p className="mt-3 text-sm text-slate-600">Nenhuma fatura pendente.</p>}
                </article>
              </section>
            </div>

              {report.hasError ? <p role="alert">Não foi possível carregar o fluxo das receitas. Tente novamente.</p> : <div><IncomeWaterfall data={waterfall} currency={section.currency} month={referenceMonth} basis={basis} />{report.missingCurrencies.length > 0 && <p className="mt-2 text-sm text-amber-800">Valores sem conversão não incluídos: {report.missingCurrencies.join(", ")}.</p>}</div>}
          </section>
        );
      })}
    </main>
  );
}
