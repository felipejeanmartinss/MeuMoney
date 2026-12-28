import { InvestmentUnitPriceForm } from "@/components/forms/investment-unit-price-form";
import { listCurrentUserMarketPricedInvestmentPositions } from "@/services/finance/investments-service";
import { PageHeader } from "@/components/layout/page-header";
import Link from "next/link";

export const metadata = { title: "Cotações" };

export default async function InvestmentPricesPage() {
  const { positions, hasError } =
    await listCurrentUserMarketPricedInvestmentPositions();

  return (
    <main className="app-page max-w-[1760px]">
      <PageHeader title="Investimentos" />
      <nav aria-label="Seções de investimentos" className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        <Link href="/investments" className="min-h-9 rounded-lg px-4 py-2 text-sm font-extrabold text-slate-600 hover:bg-slate-100">Posições</Link>
        <Link href="/investments/prices" aria-current="page" className="min-h-9 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-extrabold text-white">Cotações</Link>
        <Link href="/investments?tab=financing" className="min-h-9 rounded-lg px-4 py-2 text-sm font-extrabold text-slate-600 hover:bg-slate-100">Financiamentos e empréstimos</Link>
      </nav>
      <p className="text-sm text-slate-600">O valor atual será recalculado pela quantidade multiplicada pelo valor unitário.</p>
      {hasError ? (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800">
          Não foi possível carregar as posições.
        </p>
      ) : positions.length ? (
        <InvestmentUnitPriceForm positions={positions} />
      ) : (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          Nenhuma ação ou fundo imobiliário ativo para atualizar.
        </section>
      )}
    </main>
  );
}
