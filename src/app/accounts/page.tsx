import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";
import { BankMark } from "@/components/accounts/bank-mark";
import { ACCOUNT_TYPE_LABELS, CONTEXT_LABELS } from "@/domain/accounts";
import { summarizeNextCreditCardInvoices } from "@/domain/credit-cards";
import { formatMoney } from "@/domain/money";
import { listCurrentUserAccounts } from "@/services/finance/accounts-service";
import { listCurrentUserCreditCards } from "@/services/finance/credit-cards-service";
import type {
  AccountBalance,
  CreditCardInvoice,
  CreditCardSummary,
  SupportedCurrency,
} from "@/types/database";

export const metadata = { title: "Contas" };

const messages: Record<string, string> = {
  created: "Conta cadastrada com sucesso.",
  updated: "Conta atualizada com sucesso.",
  "status-updated": "Status da conta atualizado com sucesso.",
  "status-error": "Não foi possível alterar o status da conta.",
  deleted: "Conta inativa e seu histórico foram excluídos definitivamente.",
};

function OverviewColumns({ showAll }: { showAll: boolean }) {
  const widths = showAll ? [23, 14, 12, 22, 22, 7] : [24, 16, 12, 24, 24];
  return <colgroup>{widths.map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(
    new Date(value),
  );
}

function totalsByCurrency(
  rows: Array<{ currency: SupportedCurrency; value: number }>,
) {
  const totals = new Map<SupportedCurrency, number>();
  for (const row of rows) {
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.value);
  }
  return [...totals.entries()];
}

function CurrencyTotals({
  totals,
  emptyLabel,
}: {
  totals: Array<[SupportedCurrency, number]>;
  emptyLabel: string;
}) {
  if (totals.length === 0) {
    return <span className="text-sm text-slate-500">{emptyLabel}</span>;
  }
  return (
    <div className="flex flex-nowrap justify-end gap-2 whitespace-nowrap">
      {totals.map(([currency, value]) => (
        <span
          key={currency}
          className="text-right tabular-nums text-xs font-semibold text-slate-800 xl:text-sm"
        >
          {formatMoney(value, currency)}
        </span>
      ))}
    </div>
  );
}

function AccountBalanceTotals({ accounts }: { accounts: AccountBalance[] }) {
  const activeAccounts = accounts.filter((account) => !account.archived_at);
  const current = totalsByCurrency(
    activeAccounts.map((account) => ({
      currency: account.currency,
      value: account.current_balance_minor,
    })),
  );
  const projected = totalsByCurrency(
    activeAccounts.map((account) => ({
      currency: account.currency,
      value: account.projected_balance_minor,
    })),
  );

  return (
    <div className="contents">
      <div className="px-3 text-right">
        <p className="mb-1 text-[0.62rem] font-black uppercase tracking-wide text-slate-400">
          Atual
        </p>
        <CurrencyTotals totals={current} emptyLabel="Nenhuma conta" />
      </div>
      <div className="px-3 text-right">
        <p className="mb-1 text-[0.62rem] font-black uppercase tracking-wide text-slate-400">
          Projetado
        </p>
        <CurrencyTotals totals={projected} emptyLabel="Nenhuma projeção" />
      </div>
    </div>
  );
}

function AccountGroup({
  title,
  description,
  accounts,
  showAll,
}: {
  title: string;
  description: string;
  accounts: AccountBalance[];
  showAll: boolean;
}) {
  return (
    <details
      open
      className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <summary className={`relative grid cursor-pointer list-none grid-cols-[1fr_1fr] gap-1 border-b border-slate-200 px-3 py-1.5 marker:hidden md:items-center md:px-0 ${showAll ? "md:grid-cols-[49%_22%_22%_7%]" : "md:grid-cols-[52%_24%_24%]"}`}>
        <div className="col-span-2 md:col-span-1 md:pl-3">
          <h2 className="text-base font-semibold text-slate-950">{title}</h2>
          <p className="sr-only">{description}</p>
        </div>
        <AccountBalanceTotals accounts={accounts} />
      </summary>

      {accounts.length === 0 ? (
        <p className="px-3 py-5 text-sm text-slate-500">
          Nenhuma conta neste grupo.
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="[&_td]:py-1 [&_th]:py-1 min-w-[50rem] w-full table-fixed border-collapse text-left text-sm tabular-nums [overflow-wrap:anywhere] [&_td]:px-3">
              <OverviewColumns showAll={showAll} />
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-bold">Conta</th>
                  <th className="px-3 py-2 font-bold">Tipo</th>
                  <th className="px-3 py-2 font-bold">Atualização</th>
                  <th className="px-3 py-2 text-right font-bold">Saldo atual</th>
                  <th className="px-3 py-2 text-right font-bold">Projetado</th>
                  {showAll && <th className="px-3 py-2 text-right font-bold">Situação</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((account) => (
                  <tr key={account.id} className="hover:bg-emerald-50/40">
                    <td className="px-3 py-2">
                      <Link
                        href={`/accounts/${account.id}`}
                        className="font-bold text-slate-950 hover:text-emerald-700"
                      >
                        <BankMark id={account.id} name={account.name} badgeText={account.badge_text} />{account.name}
                      </Link>

                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {ACCOUNT_TYPE_LABELS[account.type]}
                    </td>
                    <td className="px-3 py-2 text-slate-600">
                      {formatDate(account.updated_at)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        account.current_balance_minor < 0
                          ? "text-rose-700"
                          : "text-slate-950"
                      }`}
                    >
                      {formatMoney(
                        account.current_balance_minor,
                        account.currency,
                      )}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        account.projected_balance_minor < 0
                          ? "text-rose-700"
                          : "text-slate-950"
                      }`}
                    >
                      {formatMoney(
                        account.projected_balance_minor,
                        account.currency,
                      )}
                    </td>
                    {showAll && <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        {account.archived_at && <span className="rounded bg-slate-100 px-2 text-xs text-slate-600">Inativa</span>}

                      </div>
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid divide-y divide-slate-100 md:hidden">
            {accounts.map((account) => (
              <article key={account.id} className="grid gap-1.5 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/accounts/${account.id}`}
                      className="font-extrabold text-slate-950"
                    >
                      <BankMark id={account.id} name={account.name} badgeText={account.badge_text} />{account.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {ACCOUNT_TYPE_LABELS[account.type]} ·{" "}
                      {CONTEXT_LABELS[account.context]}
                    </p>
                  </div>
                  {account.archived_at && <span className="text-xs text-slate-600">Inativa</span>}
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-xs font-bold text-slate-500">Atual</dt>
                    <dd
                      className={`text-base font-semibold ${
                        account.current_balance_minor < 0
                          ? "text-rose-700"
                          : "text-slate-950"
                      }`}
                    >
                      {formatMoney(account.current_balance_minor, account.currency)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-bold text-slate-500">Projetado</dt>
                    <dd
                      className={`text-base font-semibold ${
                        account.projected_balance_minor < 0
                          ? "text-rose-700"
                          : "text-slate-950"
                      }`}
                    >
                      {formatMoney(account.projected_balance_minor, account.currency)}
                    </dd>
                  </div>
                </dl>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    Atualizada em {formatDate(account.updated_at)}
                  </span>

                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </details>
  );
}

function CardsGroup({
  cards,
  invoices,
  showAll,
}: {
  cards: CreditCardSummary[];
  invoices: CreditCardInvoice[];
  showAll: boolean;
}) {
  const totals = totalsByCurrency(
    cards
      .map((card) => ({
        currency: card.currency,
        value: card.used_limit,
      })),
  );
  const nextInvoiceAmounts = summarizeNextCreditCardInvoices(cards, invoices);
  const nextInvoiceByCard = new Map(nextInvoiceAmounts.map((row) => [row.cardId, row.amountMinor]));
  const nextInvoiceTotals = totalsByCurrency(
    nextInvoiceAmounts.map((row) => ({ currency: row.currency, value: row.amountMinor })),
  );

  return (
    <details open className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <summary className={`relative grid cursor-pointer list-none grid-cols-[1fr_1fr] gap-1 border-b border-slate-200 px-3 py-1.5 marker:hidden md:items-center md:px-0 ${showAll ? "md:grid-cols-[49%_22%_22%_7%]" : "md:grid-cols-[52%_24%_24%]"}`}>
        <div className="col-span-2 md:col-span-1 md:pl-3">
          <h2 className="text-base font-semibold text-slate-950">
            Cartões de crédito
          </h2>
          <p className="sr-only">Faturas a pagar e parcelas futuras ainda não pagas.</p>
        </div>
        <div className="contents">
      <div className="px-3 text-right">
            <p title="Soma da próxima fatura exibida para cada cartão." className="mb-1 text-[0.62rem] font-black uppercase tracking-wide text-slate-400">
              Próximas faturas
            </p>
            <CurrencyTotals totals={nextInvoiceTotals} emptyLabel="Sem faturas" />
          </div>
      <div className="px-3 text-right">
            <p title="Soma de todas as parcelas pendentes ou faturadas, inclusive em meses ainda sem fatura. Créditos e estornos são descontados." className="mb-1 text-[0.62rem] font-black uppercase tracking-wide text-slate-400">
              Comprometido
            </p>
            <CurrencyTotals totals={totals} emptyLabel="Nenhum cartão" />
          </div>
        </div>
      </summary>
      {cards.length === 0 ? (
        <p className="px-5 py-8 text-sm text-slate-500">
          Nenhum cartão cadastrado.
        </p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="[&_td]:py-1 [&_th]:py-1 min-w-[50rem] w-full table-fixed border-collapse text-left text-sm tabular-nums [overflow-wrap:anywhere]">
              <OverviewColumns showAll={showAll} />
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-2">Cartão</th><th className="px-3 py-2">Emissor</th><th className="px-3 py-2">Vencimento</th><th className="px-3 py-2 text-right">Próxima fatura</th><th className="px-3 py-2 text-right">Comprometido</th>{showAll && <th className="px-3 py-2 text-right">Situação</th>}</tr></thead>
              <tbody className="divide-y divide-slate-100">{cards.map((card) => <tr key={card.id} className="hover:bg-emerald-50/40"><td className="px-3 py-2"><Link href={`/credit-cards/${card.id}`} className="font-bold text-slate-950 hover:text-emerald-700"><BankMark id={card.id} name={card.issuer} badgeText={card.badge_text} />{card.name} <span className="font-normal text-xs text-slate-500">· {card.last_four_digits}</span></Link></td><td className="px-3 py-2 text-slate-600">{card.issuer}</td><td className="px-3 text-slate-600">Dia {card.due_day}</td><td className="px-3 py-2 text-right font-semibold text-rose-700">{formatMoney(nextInvoiceByCard.get(card.id) ?? 0, card.currency)}</td><td className="px-3 py-2 text-right font-semibold">{formatMoney(card.used_limit, card.currency)}</td>{showAll && <td className="px-3 py-2 text-right">{!card.is_active && <span className="rounded bg-slate-100 px-2 text-xs">Inativo</span>}</td>}</tr>)}</tbody>
            </table>
          </div>
          <div className="divide-y divide-slate-100 md:hidden">{cards.map((card) => <Link key={card.id} href={`/credit-cards/${card.id}`} className="block p-3 hover:bg-emerald-50/40"><div className="flex items-start justify-between gap-2"><div><p className="font-bold text-slate-950"><BankMark id={card.id} name={card.issuer} badgeText={card.badge_text} />{card.name}</p><p className="text-xs text-slate-500">{card.issuer} · final {card.last_four_digits} · vence dia {card.due_day}</p></div>{!card.is_active && <span className="text-xs text-slate-600">Inativo</span>}</div><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs"><span>Próxima <strong className="text-rose-700">{formatMoney(nextInvoiceByCard.get(card.id) ?? 0, card.currency)}</strong></span><span>Comprometido <strong>{formatMoney(card.used_limit, card.currency)}</strong></span></div></Link>)}</div>
        </>
      )}
    </details>
  );
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; status?: string }>;
}) {
  const [accountResult, cardResult, params] = await Promise.all([
    listCurrentUserAccounts(),
    listCurrentUserCreditCards(),
    searchParams,
  ]);
  const feedback = params.message ? messages[params.message] : undefined;
  const showAll = params.status === "all";
  const visibleAccounts = accountResult.accounts.filter(
    (account) => showAll || !account.archived_at,
  );
  const visibleCards = cardResult.cards.filter(
    (card) => showAll || card.is_active,
  );
  const banking = visibleAccounts.filter((account) =>
    ["checking", "savings"].includes(account.type),
  );
  const investmentAccounts = visibleAccounts.filter(
    (account) => account.type === "investment",
  );
  const cashAndOther = visibleAccounts.filter((account) =>
    ["cash", "other"].includes(account.type),
  );
  const hasError = accountResult.hasError || cardResult.hasError;

  return (
    <main className="app-page">
      <PageHeader title="Contas"  actions={
        <div className="flex flex-wrap items-center gap-2">
      <nav
        aria-label="Filtro de situação das contas"
        className="flex w-fit rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
      >
        <Link
          href="/accounts"
          aria-current={!showAll ? "page" : undefined}
          className={`rounded-lg px-3 py-1 text-sm font-semibold ${
            !showAll
              ? "bg-slate-950 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Somente ativas
        </Link>
        <Link
          href="/accounts?status=all"
          aria-current={showAll ? "page" : undefined}
          className={`rounded-lg px-3 py-1 text-sm font-semibold ${
            showAll
              ? "bg-slate-950 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Todas
        </Link>
      </nav>
          <Link
            href="/credit-cards/new"
            className="inline-flex min-h-8 items-center rounded-lg border border-slate-300 bg-white px-4 font-bold text-slate-800 hover:bg-slate-50"
          >
            Novo cartão
          </Link>
          <Link
            href="/accounts/new"
            className="inline-flex min-h-8 items-center rounded-lg bg-emerald-700 px-4 font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            Nova conta
          </Link>
        </div>
      } />

      {feedback ? (
        <p
          role={params.message === "status-error" ? "alert" : "status"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            params.message === "status-error"
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback}
        </p>
      ) : null}

      {hasError ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800"
        >
          Não foi possível carregar toda a central de contas. Tente novamente.
        </p>
      ) : null}



      <div className="grid gap-3">
        <AccountGroup
          title="Contas correntes e poupança"
          description="Uso diário e reservas."
          accounts={banking}
          showAll={showAll}
        />
        <AccountGroup
          title="Contas de investimento"
          description="Aportes, resgates e liquidação."
          accounts={investmentAccounts}
          showAll={showAll}
        />
        {cashAndOther.length ? <AccountGroup title="Dinheiro e outras contas" description="Caixa físico e demais saldos transacionais." accounts={cashAndOther} showAll={showAll} /> : null}
        <CardsGroup cards={visibleCards} invoices={cardResult.invoices} showAll={showAll} />
      </div>
    </main>
  );
}
