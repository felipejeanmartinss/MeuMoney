import { toggleAccountStatus } from "@/app/actions/accounts";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountForm } from "@/components/forms/account-form";
import { ArchivedAccountDeletionForm } from "@/components/forms/archived-account-deletion-form";
import { accountIdSchema } from "@/domain/accounts";
import { minorUnitsToInput } from "@/domain/money";
import { getCurrentUserAccount } from "@/services/finance/accounts-service";

export const metadata = { title: "Editar conta" };

export default async function EditAccountPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const parsedId = accountIdSchema.safeParse((await params).id);
  if (!parsedId.success) notFound();

  const { account, hasError } = await getCurrentUserAccount(parsedId.data);
  if (hasError || !account) notFound();

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <Link
          href="/accounts"
          className="text-sm font-semibold text-blue-700 hover:underline"
        >
          ← Voltar para contas
        </Link>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-950">
          Editar conta
        </h1>
        <p className="mt-2 text-slate-600">
          Atualize os dados estruturais da conta e seu saldo inicial.
        </p>
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <AccountForm
          values={{
            id: account.id,
            name: account.name,
            badgeText: account.badge_text,
            type: account.type,
            context: account.context,
            currency: account.currency,
            openingBalanceMinor: minorUnitsToInput(
              account.opening_balance_minor,
            ),
            openingBalanceDate: account.opening_balance_date,
            taxDeductiblePension: account.tax_deductible_pension ?? false,
          }}
        />
      </section>
      <form action={toggleAccountStatus} className="flex items-center justify-between rounded-xl border bg-white p-4"><span>Situação: {account.archived_at ? "inativa" : "ativa"}</span><input type="hidden" name="id" value={account.id} /><input type="hidden" name="archive" value={account.archived_at ? "false" : "true"} /><button className="rounded border px-3 py-2 text-sm font-semibold">{account.archived_at ? "Reativar conta" : "Inativar conta"}</button></form>
      {account.archived_at ? (
        <section
          id="delete-account"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 sm:p-8"
        >
          <h2 className="text-xl font-extrabold text-red-950">
            Excluir conta definitivamente
          </h2>
          <p className="mt-2 text-sm leading-6 text-red-900">
            Esta ação só está disponível porque a conta está inativa.
          </p>
          <div className="mt-5">
            <ArchivedAccountDeletionForm
              accountId={account.id}
              accountName={account.name}
            />
          </div>
        </section>
      ) : null}
    </main>
  );
}
