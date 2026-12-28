import Link from "next/link";
import { RegisterDetail } from "./register-detail";
import {
  deleteTransaction,
  toggleAccountEntryReconciliation,
} from "@/app/actions/transactions";
import { deleteInvestmentCashFlow } from "@/app/actions/investments";
import { deleteTransfer } from "@/app/actions/transfers";
import {
  AccountRegisterEntryComposer,
  type AccountRegisterEntryComposerProps,
} from "@/components/accounts/account-register-entry-composer";
import { ConfirmSubmitButton } from "@/components/forms/confirm-submit-button";
import {
  canReconcileAccountEntry,
  filterAccountRegisterEntries,
  type AccountRegisterFilters,
  type AccountRegisterEntry,
} from "@/domain/account-register";
import { formatMoney } from "@/domain/money";
import { TRANSACTION_STATUS_LABELS } from "@/domain/transactions";
import type { AccountType, SupportedCurrency } from "@/types/database";
import { formatFinancialDate } from "@/utils/financial-formatters";

const PAGE_SIZE = 100;

const messages: Record<string, { text: string; error?: boolean }> = {
  "invoice-amount-mismatch": {
    text: "A previsão difere do total da fatura. Abra a fatura e confira os valores antes de confirmar o pagamento.",
    error: true,
  },
  "reconciliation-updated": {
    text: "Conciliação atualizada com sucesso.",
  },
  "reconciliation-error": {
    text: "Não foi possível atualizar a conciliação.",
    error: true,
  },
  "investment-recorded": {
    text: "Movimento de investimento registrado e vinculado à posição.",
  },
  "investment-planned": {
    text: "Rendimento previsto registrado no extrato e vinculado à posição. Confirme-o quando for recebido.",
  },
  "investment-linked": {
    text: "Transferência vinculada à posição de investimento.",
  },
  "transaction-created": {
    text: "Lançamento criado com sucesso.",
  },
  "automatic-date-updated": { text: "Data do lançamento automático atualizada." },
  "recurring-occurrence-updated": { text: "Ocorrência atualizada no extrato; as próximas previsões não foram alteradas." },
  "automatic-date-error": { text: "Não foi possível atualizar a data do lançamento automático.", error: true },
  "transfer-created": {
    text: "Transferência criada com sucesso.",
  },
  "transaction-deleted": {
    text: "Lançamento excluído com sucesso.",
  },
  "transaction-delete-error": {
    text: "Não foi possível excluir o lançamento.",
    error: true,
  },
  "investment-flow-deleted": {
    text: "Movimento de investimento excluído e posição recalculada.",
  },
  "investment-flow-delete-error": {
    text: "Não foi possível excluir o movimento de investimento.",
    error: true,
  },
  "transfer-deleted": { text: "Transferência excluída definitivamente." },
  "transfer-delete-error": {
    text: "Não foi possível excluir a transferência.",
    error: true,
  },
};

function ReconciliationControl({
  accountId,
  entry,
  page,
}: {
  accountId: string;
  entry: AccountRegisterEntry;
  page: number;
}) {
  const canReconcile = canReconcileAccountEntry(entry);
  if (!canReconcile) {
    return (
      <span
        className="text-xs font-bold text-slate-400"
        title="Somente lançamentos e transferências realizadas podem ser conciliados"
      >
        —
      </span>
    );
  }

  const reconciled = Boolean(entry.reconciledAt);
  return (
    <form action={toggleAccountEntryReconciliation}>
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="entryType" value={entry.entryType} />
      <input type="hidden" name="entryId" value={entry.id} />
      <input type="hidden" name="page" value={page} />
      <input
        type="hidden"
        name="reconciled"
        value={reconciled ? "false" : "true"}
      />
      <button
        type="submit"
        aria-label={`${reconciled ? "Desmarcar" : "Marcar"} ${entry.description} como reconciliado`}
        aria-pressed={reconciled}
        className={`inline-flex size-6 items-center justify-center rounded border text-[0.7rem] font-black transition ${
          reconciled
            ? "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800"
            : "border-slate-300 bg-white text-slate-600 hover:border-emerald-600 hover:text-emerald-700"
        }`}
        title={
          reconciled
            ? "Reconciliado"
            : entry.status === "pending"
              ? "Marcar como reconciliado e realizado"
              : "Pendente de conciliação"
        }
      >
        {reconciled ? "R" : "○"}
      </button>
    </form>
  );
}

function Pagination({
  accountId,
  page,
  pageCount,
  filterQuery,
}: {
  accountId: string;
  page: number;
  pageCount: number;
  filterQuery: string;
}) {
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label="Páginas do extrato"
      className="flex items-center justify-end gap-1.5 border-t border-slate-200 px-2 py-1.5"
    >
      {page > 1 ? (
        <Link
          href={`/accounts/${accountId}?page=${page - 1}${filterQuery}#account-register`}
          className="inline-flex min-h-8 items-center rounded-md border border-slate-300 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          ← Anterior
        </Link>
      ) : null}
      <span className="px-1 text-xs font-semibold text-slate-500">
        Página {page} de {pageCount}
      </span>
      {page < pageCount ? (
        <Link
          href={`/accounts/${accountId}?page=${page + 1}${filterQuery}#account-register`}
          className="inline-flex min-h-8 items-center rounded-md border border-slate-300 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Próxima →
        </Link>
      ) : null}
    </nav>
  );
}

export function AccountRegister({
  accountId,
  accountType,
  currency,
  entries,
  asOfDate,
  requestedPage,
  message,
  filters = {},
  entryComposer,
}: {
  accountId: string;
  accountType: AccountType;
  currency: SupportedCurrency;
  entries: AccountRegisterEntry[];
  asOfDate: string;
  requestedPage?: string;
  message?: string;
  filters?: AccountRegisterFilters;
  entryComposer?: AccountRegisterEntryComposerProps;
}) {
  const filteredEntries = filterAccountRegisterEntries(entries, filters);
  const filterParams = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value?.trim()) filterParams.set(key, value);
  }
  const filterQuery = filterParams.size ? `&${filterParams.toString()}` : "";
  const hasFilters = filterParams.size > 0;
  const pageCount = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const parsedPage = Number.parseInt(requestedPage ?? "1", 10);
  const page = Number.isFinite(parsedPage)
    ? Math.min(Math.max(parsedPage, 1), pageCount)
    : 1;
  const pageStart = (page - 1) * PAGE_SIZE;
  const pageEntries = filteredEntries.slice(pageStart, page * PAGE_SIZE);
  const firstCurrentEntryIndex = filteredEntries.findIndex(
    (entry) => entry.transactionDate <= asOfDate,
  );
  const feedback = message ? messages[message] : undefined;

  return (
    <section id="account-register" className="scroll-mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-slate-200 px-3 py-2">
        <h2 className="text-sm font-extrabold text-slate-950">
          Extrato da conta
        </h2>
        {entryComposer ? (
          <AccountRegisterEntryComposer {...entryComposer} />
        ) : null}
      </div>

      <details className="border-b border-slate-200 bg-slate-50/60" open={hasFilters || undefined}>
        <summary className="cursor-pointer px-3 py-1.5 text-xs font-semibold text-slate-600">Filtros{hasFilters ? " · ativos" : ""}</summary>
        <form method="get" action={`/accounts/${accountId}#account-register`} className="grid gap-2 px-3 pb-2 sm:grid-cols-2 lg:grid-cols-6">
          <input type="date" name="dateFrom" aria-label="Data inicial" title="Data inicial" defaultValue={filters.dateFrom} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <input type="date" name="dateTo" aria-label="Data final" title="Data final" defaultValue={filters.dateTo} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <input name="description" aria-label="Descrição" placeholder="Descrição" defaultValue={filters.description} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <input name="category" aria-label="Categoria ou subcategoria" placeholder="Categoria / subcategoria" defaultValue={filters.category} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <input name="income" aria-label="Valor de entrada" placeholder="Entrada R$" inputMode="decimal" defaultValue={filters.income} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <input name="expense" aria-label="Valor de saída" placeholder="Saída R$" inputMode="decimal" defaultValue={filters.expense} className="min-h-8 rounded-md border border-slate-300 px-2 text-xs" />
          <div className="flex gap-2 lg:col-span-6 lg:justify-end">
            <Link href={`/accounts/${accountId}#account-register`} className="inline-flex min-h-8 items-center px-2 text-xs font-semibold text-slate-600">Limpar</Link>
            <button className="min-h-8 rounded-md bg-emerald-700 px-3 text-xs font-bold text-white">Aplicar</button>
          </div>
        </form>
      </details>

      {feedback ? (
        <p
          role={feedback.error ? "alert" : "status"}
          className={`m-4 rounded-xl border px-4 py-3 text-sm ${
            feedback.error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </p>
      ) : null}

      {filteredEntries.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-bold text-slate-700">
            {hasFilters ? "Nenhuma movimentação corresponde aos filtros." : "Nenhuma movimentação nesta conta."}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            O saldo inicial continua sendo o ponto de partida.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table data-sortable="false" className="w-full min-w-[1080px] table-fixed border-collapse text-[0.8rem] tabular-nums [&_td]:py-0.5 [&_th]:py-1 [&_tbody_tr:nth-child(even)]:bg-slate-50/60">
              <caption className="sr-only">
                Movimentações da conta, das mais recentes para as mais antigas
              </caption>
              <thead className="border-b border-slate-300 bg-slate-100 text-left text-[0.68rem] uppercase tracking-wide text-slate-600">
                <tr>
                  <th scope="col" className="w-24 px-2 py-1.5">
                    Data
                  </th>
                  <th scope="col" className="w-[27%] px-2 py-1.5">
                    Descrição
                  </th>
                  <th scope="col" className="w-[27%] px-2 py-1.5">
                    Categoria / origem
                  </th>
                  <th scope="col" className="w-12 px-1 py-1.5 text-center">
                    C
                  </th>
                  <th scope="col" className="w-28 px-2 py-1.5 text-right">
                    Saída
                  </th>
                  <th scope="col" className="w-28 px-2 py-1.5 text-right">
                    Entrada
                  </th>
                  <th scope="col" className="w-28 px-2 py-1.5 text-right">
                    Saldo
                  </th>
                  <th scope="col" className="w-36 px-2 py-1.5 text-right">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageEntries.map((entry, index) => {
                  const isIncome = entry.signedAmountMinor > 0;
                  const startsCurrentPeriod =
                    firstCurrentEntryIndex > 0 &&
                    pageStart + index === firstCurrentEntryIndex;
                  return (
                    <tr
                      key={`${entry.entryType}-${entry.id}`}
                      className={`relative [&_a]:relative [&_form]:relative [&_button:not([aria-haspopup])]:relative ${entry.isActive ? "" : "opacity-55"} ${startsCurrentPeriod ? "border-t-4 border-t-slate-700" : "border-t border-t-slate-200"} hover:bg-emerald-50/40`}
                    >
                      <td className="whitespace-nowrap px-2 py-1.5 font-medium text-slate-700">
                        {startsCurrentPeriod ? (
                          <span className="sr-only">
                            Lançamentos até {formatFinancialDate(asOfDate)}, inclusive previstos
                          </span>
                        ) : null}
                        {formatFinancialDate(entry.transactionDate)}
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <p className="truncate font-semibold text-slate-950">
                            <RegisterDetail entry={entry} currency={currency} />
                          </p>
                          {entry.status !== "completed" ? (
                            <span className="shrink-0 text-[0.65rem] font-bold uppercase text-amber-700">
                              {TRANSACTION_STATUS_LABELS[entry.status]}
                            </span>
                          ) : null}
                          {!entry.isActive ? (
                            <span className="shrink-0 text-[0.65rem] font-bold uppercase text-slate-500">
                              Inativo
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-slate-600">
                        <p className="truncate">{entry.detail}</p>
                      </td>
                      <td className="px-1 py-1.5 text-center">
                        <ReconciliationControl
                          accountId={accountId}
                          entry={entry}
                          page={page}
                        />
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold text-rose-700">
                        {!isIncome
                          ? formatMoney(entry.amountMinor, currency)
                          : "—"}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right font-bold text-emerald-700">
                        {isIncome
                          ? formatMoney(entry.amountMinor, currency)
                          : "—"}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-1.5 text-right font-extrabold ${
                          entry.runningBalanceMinor < 0
                            ? "text-rose-700"
                            : "text-slate-950"
                        }`}
                      >
                        {formatMoney(entry.runningBalanceMinor, currency)}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {entry.investmentPositionId ? (
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={`/investments/${entry.investmentPositionId}/history`}
                              className="text-sm font-bold text-emerald-700 hover:underline"
                            >
                              Posição
                            </Link>
                            {entry.investmentCashFlowId ? <Link
                              href={`/investments/${entry.investmentPositionId}/history/${entry.investmentCashFlowId}/edit`}
                              className="text-sm font-bold text-blue-700 hover:underline"
                            >Editar</Link> : entry.editHref ? <Link href={entry.editHref} className="text-sm font-bold text-blue-700 hover:underline">Editar</Link> : null}
                            {entry.investmentCashFlowId ? (
                              <form action={deleteInvestmentCashFlow}>
                                <input type="hidden" name="cashFlowId" value={entry.investmentCashFlowId} />
                                <input type="hidden" name="positionId" value={entry.investmentPositionId} />
                                <input type="hidden" name="accountId" value={accountId} />
                                <input type="hidden" name="page" value={page} />
                                <ConfirmSubmitButton
                                  confirmation={`Excluir o vínculo de investimento de “${entry.description}” e reverter seu efeito na posição?`}
                                  className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                                >
                                  Excluir vínculo
                                </ConfirmSubmitButton>
                              </form>
                            ) : null}
                          </div>
                        ) : accountType === "investment" &&
                          entry.entryType === "transfer_entry" &&
                          entry.isActive &&
                          entry.status === "completed" ? (
                          <Link
                            href={`/investments/movements?accountId=${accountId}&entryId=${entry.id}&returnAccountId=${accountId}&returnPage=${page}`}
                            className="text-sm font-bold text-emerald-700 hover:underline"
                          >
                            Vincular
                          </Link>
                        ) : entry.editHref ? (
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              href={entry.editHref}
                              className="text-sm font-bold text-blue-700 hover:underline"
                            >
                              {entry.automaticDateOnly ? "Editar data" : "Editar"}
                            </Link>
                            {entry.entryType === "transaction" ? (
                              <form action={deleteTransaction}>
                                <input type="hidden" name="id" value={entry.id} />
                                <input type="hidden" name="accountId" value={accountId} />
                                <input type="hidden" name="page" value={page} />
                                <ConfirmSubmitButton
                                  confirmation={`Excluir definitivamente “${entry.description}”?`}
                                  className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                                >
                                  Excluir
                                </ConfirmSubmitButton>
                              </form>
                            ) : entry.transferId ? (
                              <form action={deleteTransfer}>
                                <input type="hidden" name="id" value={entry.transferId} />
                                <input type="hidden" name="accountId" value={accountId} />
                                <input type="hidden" name="page" value={page} />
                                <ConfirmSubmitButton
                                  confirmation={`Excluir definitivamente a transferência “${entry.description}”?`}
                                  className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                                >
                                  Excluir
                                </ConfirmSubmitButton>
                              </form>
                            ) : null}
                          </div>
                        ) : entry.entryType === "transaction" && entry.canDelete ? (
                          <form action={deleteTransaction} className="flex items-center justify-end gap-2">
                            <span className="text-xs text-slate-400">Automático</span>
                            <input type="hidden" name="id" value={entry.id} />
                            <input type="hidden" name="accountId" value={accountId} />
                            <input type="hidden" name="page" value={page} />
                            <ConfirmSubmitButton
                              confirmation={`Excluir definitivamente “${entry.description}”?`}
                              className="text-sm font-bold text-red-700 hover:underline disabled:opacity-50"
                            >
                              Excluir
                            </ConfirmSubmitButton>
                          </form>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Automático
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden">
            {pageEntries.map((entry, index) => {
              const isIncome = entry.signedAmountMinor > 0;
              const startsCurrentPeriod =
                firstCurrentEntryIndex > 0 &&
                pageStart + index === firstCurrentEntryIndex;
              return (
                <article
                  key={`${entry.entryType}-${entry.id}`}
                  className={`relative grid gap-2 border-t px-3 py-2 [&_a]:relative [&_form]:relative [&_button:not([aria-haspopup])]:relative ${startsCurrentPeriod ? "border-t-4 border-t-slate-700" : "border-t-slate-100"} ${entry.isActive ? "" : "opacity-55"}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        {formatFinancialDate(entry.transactionDate)}
                      </p>
                      <h3 className="mt-1 truncate font-extrabold text-slate-950">
                        <RegisterDetail entry={entry} currency={currency} />
                      </h3>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {entry.detail}
                      </p>
                    </div>
                    <p
                      className={`shrink-0 font-black ${
                        isIncome ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {isIncome ? "+" : "−"}
                      {formatMoney(entry.amountMinor, currency)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                    <div>
                      <p className="text-xs text-slate-500">Saldo após item</p>
                      <p className="font-extrabold text-slate-950">
                        {formatMoney(entry.runningBalanceMinor, currency)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {entry.status !== "completed" ? (
                        <span className="text-xs font-bold text-amber-700">
                          {TRANSACTION_STATUS_LABELS[entry.status]}
                        </span>
                      ) : entry.entryType === "transaction" && entry.canDelete ? (
                        <form action={deleteTransaction} className="flex items-center gap-2">
                          <span className="text-xs text-slate-400">Automático</span>
                          <input type="hidden" name="id" value={entry.id} />
                          <input type="hidden" name="accountId" value={accountId} />
                          <input type="hidden" name="page" value={page} />
                          <ConfirmSubmitButton
                            confirmation={`Excluir definitivamente “${entry.description}”?`}
                            className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-red-700 disabled:opacity-50"
                          >
                            Excluir
                          </ConfirmSubmitButton>
                        </form>
                      ) : null}
                      <ReconciliationControl
                        accountId={accountId}
                        entry={entry}
                        page={page}
                      />
                      {entry.investmentPositionId ? (
                        <>
                          <Link
                            href={`/investments/${entry.investmentPositionId}/history`}
                            className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-emerald-700"
                          >
                            Posição
                          </Link>
                          {entry.investmentCashFlowId ? <Link
                            href={`/investments/${entry.investmentPositionId}/history/${entry.investmentCashFlowId}/edit`}
                            className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-blue-700"
                          >Editar</Link> : entry.editHref ? <Link href={entry.editHref} className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-blue-700">Editar</Link> : null}
                          {entry.investmentCashFlowId ? (
                            <form action={deleteInvestmentCashFlow}>
                              <input type="hidden" name="cashFlowId" value={entry.investmentCashFlowId} />
                              <input type="hidden" name="positionId" value={entry.investmentPositionId} />
                              <input type="hidden" name="accountId" value={accountId} />
                              <input type="hidden" name="page" value={page} />
                              <ConfirmSubmitButton
                                confirmation={`Excluir o vínculo de investimento de “${entry.description}” e reverter seu efeito na posição?`}
                                className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-red-700 disabled:opacity-50"
                              >
                                Excluir vínculo
                              </ConfirmSubmitButton>
                            </form>
                          ) : null}
                        </>
                      ) : accountType === "investment" &&
                        entry.entryType === "transfer_entry" &&
                        entry.isActive &&
                        entry.status === "completed" ? (
                        <Link
                          href={`/investments/movements?accountId=${accountId}&entryId=${entry.id}&returnAccountId=${accountId}&returnPage=${page}`}
                          className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-emerald-700"
                        >
                          Vincular
                        </Link>
                      ) : entry.editHref ? (
                        <>
                          <Link
                            href={entry.editHref}
                            className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-blue-700"
                          >
                            {entry.automaticDateOnly ? "Editar data" : "Editar"}
                          </Link>
                          {entry.entryType === "transaction" ? (
                            <form action={deleteTransaction}>
                              <input type="hidden" name="id" value={entry.id} />
                              <input type="hidden" name="accountId" value={accountId} />
                              <input type="hidden" name="page" value={page} />
                              <ConfirmSubmitButton
                                confirmation={`Excluir definitivamente “${entry.description}”?`}
                                className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-red-700 disabled:opacity-50"
                              >
                                Excluir
                              </ConfirmSubmitButton>
                            </form>
                          ) : entry.transferId ? (
                            <form action={deleteTransfer}>
                              <input type="hidden" name="id" value={entry.transferId} />
                              <input type="hidden" name="accountId" value={accountId} />
                              <input type="hidden" name="page" value={page} />
                              <ConfirmSubmitButton
                                confirmation={`Excluir definitivamente a transferência “${entry.description}”?`}
                                className="inline-flex min-h-9 items-center rounded-lg px-2 text-sm font-bold text-red-700 disabled:opacity-50"
                              >
                                Excluir
                              </ConfirmSubmitButton>
                            </form>
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <Pagination accountId={accountId} page={page} pageCount={pageCount} filterQuery={filterQuery} />
    </section>
  );
}
