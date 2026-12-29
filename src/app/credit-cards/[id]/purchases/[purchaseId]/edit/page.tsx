import Link from "next/link";
import { notFound } from "next/navigation";
import { CreditCardPurchaseForm } from "@/components/forms/credit-card-purchase-form";
import { moveCreditCardPurchaseToNextInvoice } from "@/app/actions/credit-cards";
import { minorUnitsToInput } from "@/domain/money";
import {
  getCreditCardPurchaseFormOptions,
  getCurrentUserCreditCardPurchase,
} from "@/services/finance/credit-cards-service";

export const metadata = { title: "Editar compra" };

export default async function EditCreditCardPurchasePage({
  params,
}: {
  params: Promise<{ id: string; purchaseId: string }>;
}) {
  const { id, purchaseId } = await params;
  const [{ card, categories }, { purchase, installments }] = await Promise.all([
    getCreditCardPurchaseFormOptions(id),
    getCurrentUserCreditCardPurchase(id, purchaseId),
  ]);
  if (!card || !purchase || purchase.status !== "active") notFound();
  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <Link href={`/credit-cards/${id}`} className="text-sm font-semibold text-blue-700">
          ← Voltar para {card.name}
        </Link>
        <h1 className="mt-4 text-3xl font-extrabold text-slate-950">
          Editar lançamento
        </h1>
        <p className="mt-2 text-slate-600">
          Valor, data e parcelas de faturas pagas ficam protegidos. Você ainda
          pode corrigir a descrição, categoria e observações. Em faturas não
          pagas, a data pode ser corrigida sem perder o histórico da compra.
        </p>
      </div>
      <section className="rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
        <CreditCardPurchaseForm
          cardId={card.id}
          closingDay={card.closing_day}
          dueDay={card.due_day}
          currency={card.currency}
          categories={categories}
          values={{
            purchaseId: purchase.id,
            entryKind: purchase.entry_kind,
            categoryId: purchase.category_id,
            description: purchase.description,
            totalAmount: minorUnitsToInput(purchase.total_amount),
            purchaseDate: purchase.purchase_date,
            installmentCount: purchase.installment_count,
            installmentAmounts: installments.map((installment) =>
              minorUnitsToInput(installment.amount),
            ),
            isRecurring: purchase.is_recurring,
            isGeneratedRecurrence: Boolean(purchase.recurring_source_purchase_id),
            notes: purchase.notes,
          }}
          targetInvoiceId={
            purchase.entry_kind === "purchase"
              ? null
              : installments[0]?.invoice_id ?? null
          }
          entryKinds={
            purchase.entry_kind === "purchase"
              ? ["purchase", "refund", "cashback"]
              : ["refund", "cashback"]
          }
        />
      </section>
      {purchase.entry_kind === "purchase" && !purchase.is_recurring && !purchase.recurring_source_purchase_id && installments.length > 0 && installments.every((item) => item.status !== "paid") ? (
        <form action={moveCreditCardPurchaseToNextInvoice} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
          <input type="hidden" name="cardId" value={card.id} />
          <input type="hidden" name="purchaseId" value={purchase.id} />
          <p className="text-sm text-slate-600">O emissor lançou esta compra na fatura seguinte? Mova todas as parcelas, preservando a data real da compra.</p>
          <button className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800">Mover para a fatura seguinte</button>
        </form>
      ) : null}
    </main>
  );
}
