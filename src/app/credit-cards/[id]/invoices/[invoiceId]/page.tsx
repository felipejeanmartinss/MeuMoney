import Link from "next/link";
import { notFound } from "next/navigation";
import {
  closeCreditCardInvoice,
  reopenCreditCardInvoice,
  openZeroCreditCardInvoice,
  reverseCreditCardInvoicePayment,
  updateCreditCardInstallmentAmount,
  updateCreditCardInvoiceForecastAccount,
} from "@/app/actions/credit-cards";
import { InvoicePaymentForm } from "@/components/forms/invoice-payment-form";
import { CreditCardPurchaseForm } from "@/components/forms/credit-card-purchase-form";
import {
  CREDIT_CARD_ENTRY_KIND_LABELS,
  CREDIT_CARD_INVOICE_STATUS_LABELS,
  canEditUnpaidCreditCardInvoice,
  effectiveInvoiceStatus,
  getInvoiceBillingMonth,
} from "@/domain/credit-cards";
import { formatMoney, minorUnitsToInput } from "@/domain/money";
import { getCurrentUserCreditCardInvoice } from "@/services/finance/credit-cards-service";
import {
  formatIsoDatePtBr,
  formatReferenceMonthPtBr,
  toIsoDate,
} from "@/utils/dates";

const messages: Record<string, string> = {
  "invoice-closed": "Fatura fechada. A previsão de pagamento foi criada na conta preferencial, quando configurada.",
  "invoice-paid": "Pagamento registrado e saldo da conta atualizado.",
  "payment-reversed": "Pagamento estornado com segurança.",
  "installment-updated": "Valor da parcela atualizado.",
  "installment-error": "A parcela só pode ser alterada antes do pagamento da fatura.",
  "invoice-error": "Não foi possível concluir a operação.",
  "entry-created": "Lançamento incluído na fatura.",
  "invoice-opened": "Fatura aberta. Você já pode incluir lançamentos na data correta.",
  "forecast-account-updated": "Conta de pagamento da previsão atualizada.",
  "forecast-account-error": "Não foi possível alterar a conta da previsão.",
};

export default async function CreditCardInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; invoiceId: string }>;
  searchParams: Promise<{ message?: string }>;
}) {
  const [{ id, invoiceId }, query] = await Promise.all([params, searchParams]);
  const {
    card,
    invoice,
    installments,
    purchases,
    accounts,
    forecast,
    categories,
    hasError,
  } =
    await getCurrentUserCreditCardInvoice(id, invoiceId);
  if (!card || !invoice) notFound();
  const today = toIsoDate(new Date());
  const status = effectiveInvoiceStatus(invoice.status, invoice.due_date, today);
  const canEditInvoice = canEditUnpaidCreditCardInvoice(invoice.status);
  const purchaseById = new Map(
    purchases.map((purchase) => [purchase.id, purchase]),
  );
  const paymentAccounts = accounts.filter(
    (account) => account.currency === card.currency,
  );

  return (
    <main className="mx-auto grid max-w-[1500px] gap-4 px-3 py-5 sm:px-5 lg:px-6">
      <Link
        href={`/credit-cards/${id}/invoices`}
        className="w-fit text-sm font-semibold text-emerald-700"
      >
        ← Voltar para faturas
      </Link>

      <header className="rounded-3xl bg-slate-950 px-6 py-6 text-white shadow-sm lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-300">
              {card.name}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold">
              Fatura {formatReferenceMonthPtBr(getInvoiceBillingMonth(invoice.due_date))}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Fecha {formatIsoDatePtBr(invoice.closing_date)} · vence{" "}
              {formatIsoDatePtBr(invoice.due_date)}
            </p>
            {invoice.closed_at && invoice.closed_at.slice(0, 10) < invoice.closing_date ? (
              <p className="mt-1 text-xs text-amber-200">Fechada antecipadamente em {formatIsoDatePtBr(invoice.closed_at.slice(0, 10))}</p>
            ) : null}
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs font-bold uppercase text-slate-400">
              Total da fatura
            </p>
            <p className="mt-1 text-3xl font-extrabold">
              {formatMoney(invoice.total_amount, card.currency)}
            </p>
            <span className="mt-2 inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
              {CREDIT_CARD_INVOICE_STATUS_LABELS[status]}
            </span>
          </div>
        </div>
      </header>

      {query.message && messages[query.message] ? (
        <p className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-blue-900">
          {messages[query.message]}
        </p>
      ) : null}
      {hasError ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-red-800">
          Parte dos dados da fatura não pôde ser carregada.
        </p>
      ) : null}

      {canEditInvoice && invoice.total_amount > 0 ? (
        <section className="rounded-2xl border bg-white p-4 shadow-sm" aria-label="Pagamento previsto da fatura">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-950">Pagamento previsto</h2>
              <p className="text-sm text-slate-600">
                {formatMoney(invoice.total_amount, card.currency)} em {formatIsoDatePtBr(invoice.due_date)}.
                {" "}O valor acompanha os lançamentos até o fechamento.
              </p>
            </div>
            <form action={updateCreditCardInvoiceForecastAccount} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="cardId" value={card.id} />
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <label className="grid gap-1 text-xs font-semibold text-slate-600">
                Conta de pagamento
                <select
                  name="accountId"
                  required
                  defaultValue={forecast?.account_id ?? card.linked_account_id ?? ""}
                  className="min-h-10 min-w-48 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900"
                >
                  <option value="" disabled>Selecione uma conta</option>
                  {paymentAccounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name}</option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={paymentAccounts.length === 0}
                className="min-h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                Salvar conta
              </button>
            </form>
          </div>
          {!forecast ? <p className="mt-2 text-xs text-amber-700">
            Selecione a conta para incluir esta previsão no extrato.
          </p> : null}
        </section>
      ) : null}

      {canEditInvoice ? (
        <details className="group overflow-hidden rounded-2xl border bg-white shadow-sm">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 marker:hidden">
            <span className="font-extrabold text-slate-950">
              Novo lançamento na fatura
            </span>
            <span className="rounded-lg border px-3 py-2 text-sm font-bold text-emerald-700 group-open:text-slate-700">
              <span className="group-open:hidden">Adicionar compra ou crédito</span>
              <span className="hidden group-open:inline">Fechar</span>
            </span>
          </summary>
          <div className="border-t bg-slate-50/60 p-3 sm:p-4">
            <p className="mb-3 text-sm text-slate-600">
              Informe a data real do lançamento. O valor desta fatura será atualizado; pagamentos já registrados não serão alterados.
            </p>
            <CreditCardPurchaseForm
              cardId={card.id}
              closingDay={card.closing_day}
              dueDay={card.due_day}
              currency={card.currency}
              categories={categories}
              compact
              targetInvoiceId={invoice.id}
              entryKinds={["purchase", "refund", "cashback"]}
              values={{
                entryKind: invoice.status === "open" ? "purchase" : "cashback",
                purchaseDate: today,
                installmentCount: 1,
              }}
            />
          </div>
        </details>
      ) : null}

      {(invoice.status === "closed" || invoice.status === "overdue") && !invoice.payment_transaction_id ? (
        <form action={reopenCreditCardInvoice} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <input type="hidden" name="cardId" value={card.id} />
          <input type="hidden" name="invoiceId" value={invoice.id} />
          <p className="text-sm text-amber-950">Fechou antes de concluir os lançamentos? Reabra esta fatura enquanto ela não foi paga.</p>
          <button className="rounded-lg border border-amber-600 px-3 py-2 text-sm font-semibold text-amber-950">Reabrir fatura</button>
        </form>
      ) : null}

      <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div>
            <h2 className="font-extrabold text-slate-950">Extrato da fatura</h2>
            {canEditInvoice ? (
              <p className="text-xs text-slate-500">
                Valores podem ser ajustados até o pagamento da fatura.
              </p>
            ) : null}
          </div>
          {invoice.status === "open" ? (
            <form action={closeCreditCardInvoice}>
              <input type="hidden" name="cardId" value={card.id} />
              <input type="hidden" name="invoiceId" value={invoice.id} />
              <button className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">
                Fechar fatura agora
              </button>
            </form>
          ) : null}
        </div>

        <div className="overflow-x-auto">
          <table data-sortable="false" className="w-full min-w-[900px] border-collapse text-sm">
            <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2">Data</th>
                <th className="px-4 py-2">Descrição</th>
                <th className="px-4 py-2">Tipo</th>
                <th className="px-4 py-2 text-center">Parcela</th>
                <th className="px-4 py-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {installments.map((installment) => {
                const purchase = purchaseById.get(installment.purchase_id);
                return (
                  <tr key={installment.id} className="border-t">
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {purchase
                        ? formatIsoDatePtBr(purchase.purchase_date)
                        : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-950">
                      {purchase?.description ?? "Compra"}
                      {purchase?.is_recurring ? (
                        <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800">
                          Assinatura
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {purchase
                        ? CREDIT_CARD_ENTRY_KIND_LABELS[purchase.entry_kind]
                        : "Compra"}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {installment.installment_number}/
                      {installment.installment_count}
                    </td>
                    <td className="whitespace-nowrap px-4 py-1.5 text-right">
                      {canEditInvoice &&
                      (installment.status === "pending" ||
                        installment.status === "invoiced") ? (
                        <form
                          action={updateCreditCardInstallmentAmount}
                          className="flex items-center justify-end gap-2"
                        >
                          <input type="hidden" name="cardId" value={card.id} />
                          <input
                            type="hidden"
                            name="invoiceId"
                            value={invoice.id}
                          />
                          <input
                            type="hidden"
                            name="installmentId"
                            value={installment.id}
                          />
                          <input
                            aria-label={`Valor da parcela ${installment.installment_number}`}
                            className="h-9 w-32 rounded-lg border border-slate-300 px-3 text-right font-bold outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                            name="amount"
                            defaultValue={minorUnitsToInput(installment.amount)}
                            inputMode="decimal"
                            required
                          />
                          <button className="h-9 rounded-lg border px-3 text-xs font-bold text-emerald-700">
                            Salvar
                          </button>
                        </form>
                      ) : (
                        <strong
                          className={
                            purchase?.entry_kind === "purchase"
                              ? undefined
                              : "text-emerald-700"
                          }
                        >
                          {purchase?.entry_kind === "purchase" ? "" : "− "}
                          {formatMoney(installment.amount, card.currency)}
                        </strong>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!installments.length ? (
          <p className="p-8 text-center text-slate-600">
            Nenhuma parcela nesta fatura.
          </p>
        ) : null}
      </section>

      {invoice.status === "paid" && invoice.payment_transaction_id ? (
        <form
          action={reverseCreditCardInvoicePayment}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-white p-4"
        >
          <input type="hidden" name="cardId" value={card.id} />
          <input type="hidden" name="invoiceId" value={invoice.id} />
          <label className="flex items-center gap-2 text-sm text-rose-900">
            <input type="checkbox" name="confirmation" value="yes" required />
            Confirmo o estorno deste pagamento.
          </label>
          <button className="min-h-10 rounded-xl border border-rose-300 px-4 text-sm font-semibold text-rose-700">
            Estornar pagamento
          </button>
        </form>
      ) : null}

      {invoice.status === "paid" &&
      invoice.total_amount === 0 &&
      !invoice.payment_transaction_id &&
      !invoice.payment_account_id ? (
        <form action={openZeroCreditCardInvoice} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <input type="hidden" name="cardId" value={card.id} />
          <input type="hidden" name="referenceMonth" value={invoice.reference_month} />
          <span className="text-sm font-semibold text-emerald-900">
            Esta fatura zerada foi encerrada sem pagamento.
          </span>
          <button className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white">
            Reabrir fatura
          </button>
        </form>
      ) : null}

      {(invoice.status === "closed" || invoice.status === "overdue") &&
      invoice.total_amount > 0 ? (
        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="font-extrabold text-slate-950">Pagar fatura</h2>
          <div className="mt-4">
            <InvoicePaymentForm
              cardId={card.id}
              invoiceId={invoice.id}
              paymentDate={today}
              linkedAccountId={card.linked_account_id}
              accounts={paymentAccounts}
            />
          </div>
        </section>
      ) : null}

      {(invoice.status === "closed" || invoice.status === "overdue") &&
      invoice.total_amount === 0 ? (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-900">
          Fatura encerrada sem saldo. Nenhum lançamento foi criado na conta.
        </p>
      ) : null}
    </main>
  );
}
