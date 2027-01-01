"use client";

import { useActionState, useCallback, useRef, useState } from "react";
import {
  createTransaction,
  updateTransaction,
} from "@/app/actions/transactions";
import type { FinancialFormState } from "@/app/actions/accounts";
import {
  TRANSACTION_STATUSES,
  TRANSACTION_STATUS_LABELS,
  TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from "@/domain/transactions";
import type { CategoryGroupItem } from "@/domain/categories";
import type { CreditCardTransferDestination } from "@/domain/transfers";
import { findSimilarPendingRecurrence, type PendingRecurrenceMatch } from "@/domain/account-register";
import { minorUnitsToInput, parseMoneyInputToMinor } from "@/domain/money";
import { evaluateMoneyExpression } from "@/domain/money-calculator";
import { CategoryCombobox } from "./category-combobox";
import { Field, FormMessage, inputClass, SubmitButton } from "./form-controls";
import {
  QuickCategoryCreate,
  type QuickCreatedCategory,
} from "./quick-category-create";
import type {
  FinancialContext,
  AccountType,
  SupportedCurrency,
  TransactionStatus,
  TransactionType,
} from "@/types/database";

type AccountOption = {
  id: string;
  name: string;
  currency: SupportedCurrency;
  context: FinancialContext;
  type: AccountType;
};

type CategoryOption = {
  id: string;
  group_id: string;
  parent_id: string | null;
  name: string;
  kind: TransactionType;
  context: FinancialContext;
  is_system: boolean;
  archived_at: string | null;
};

type TransactionFormValues = {
  id?: string;
  accountId?: string;
  categoryId?: string;
  transactionType?: TransactionType;
  description?: string;
  amountMinor?: string;
  transactionDate?: string;
  status?: TransactionStatus;
  notes?: string;
  isSubscription?: boolean;
};

const initialState: FinancialFormState = { status: "idle" };

export function TransactionForm({
  accounts,
  categories,
  groups,
  values,
  fixedType,
  transferAccounts,
  transferCreditCards,
  onTransferSelected,
  returnAccountId,
  compact = false,
  pendingRecurrences = [],
}: {
  accounts: AccountOption[];
  categories: CategoryOption[];
  groups?: CategoryGroupItem[];
  values: TransactionFormValues;
  fixedType?: TransactionType;
  transferAccounts?: AccountOption[];
  transferCreditCards?: CreditCardTransferDestination[];
  onTransferSelected?: (destinationTarget: string) => void;
  returnAccountId?: string;
  compact?: boolean;
  pendingRecurrences?: PendingRecurrenceMatch[];
}) {
  const action = values.id ? updateTransaction : createTransaction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const [transactionType, setTransactionType] = useState<TransactionType>(
    fixedType ?? values.transactionType ?? "expense",
  );
  const [accountId, setAccountId] = useState(values.accountId ?? "");
  const [createdCategories, setCreatedCategories] = useState<
    QuickCreatedCategory[]
  >([]);
  const categoryOptions = [
    ...categories,
    ...createdCategories.filter(
      (created) => !categories.some((category) => category.id === created.id),
    ),
  ];
  const [categoryId, setCategoryId] = useState(values.categoryId ?? "");
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const matchInputRef = useRef<HTMLInputElement>(null);
  const ruleMatchInputRef = useRef<HTMLInputElement>(null);
  const confirmationChoice = useRef<"same" | "separate" | null>(null);
  const [pendingMatch, setPendingMatch] = useState<PendingRecurrenceMatch | null>(null);
  const [amountInput, setAmountInput] = useState(values.amountMinor ?? "");
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [calculation, setCalculation] = useState("");
  const [calculatorError, setCalculatorError] = useState("");

  function applyCalculation() {
    try {
      setAmountInput(minorUnitsToInput(evaluateMoneyExpression(calculation)));
      setCalculatorError("");
      setCalculatorOpen(false);
    } catch (error) {
      setCalculatorError(error instanceof Error ? error.message : "Informe uma conta válida.");
    }
  }

  function interceptPotentialDuplicate(event: React.FormEvent<HTMLFormElement>) {
    if (values.id || !pendingRecurrences.length) return;
    if (confirmationChoice.current) {
      if (matchInputRef.current) matchInputRef.current.value = confirmationChoice.current === "same" && pendingMatch?.kind === "forecast" ? pendingMatch.id : "";
      if (ruleMatchInputRef.current) ruleMatchInputRef.current.value = confirmationChoice.current === "same" && pendingMatch?.kind === "rule" ? pendingMatch.id : "";
      confirmationChoice.current = null;
      setPendingMatch(null);
      return;
    }
    const data = new FormData(event.currentTarget);
    if (data.get("status") !== "completed") return;
    let amountMinor: number;
    try {
      amountMinor = parseMoneyInputToMinor(String(data.get("amountMinor") ?? ""));
    } catch { return; }
    const match = findSimilarPendingRecurrence(pendingRecurrences, {
      accountId: String(data.get("accountId") ?? ""),
      categoryId: String(data.get("categoryId") ?? "") || null,
      transactionType: String(data.get("transactionType") ?? "") as TransactionType,
      description: String(data.get("description") ?? ""),
      amountMinor,
      transactionDate: String(data.get("transactionDate") ?? ""),
    });
    if (match) {
      event.preventDefault();
      setPendingMatch(match);
    }
  }

  function confirmPotentialDuplicate(choice: "same" | "separate") {
    confirmationChoice.current = choice;
    formRef.current?.requestSubmit();
  }

  const handleCategoryCreated = useCallback(
    (category: QuickCreatedCategory) => {
      setCreatedCategories((current) => [
        ...current.filter((item) => item.id !== category.id),
        category,
      ]);
      setCategoryId(category.id);
      setQuickCreateOpen(false);
    },
    [setCategoryId, setCreatedCategories, setQuickCreateOpen],
  );

  function changeTransactionType(type: TransactionType) {
    setTransactionType(type);
    const selected = categoryOptions.find(
      (category) => category.id === categoryId,
    );
    if (!selected || selected.kind !== type) setCategoryId("");
  }

  function changeClassification(selection: string) {
    if (selection.startsWith("transfer:")) {
      setCategoryId("");
      onTransferSelected?.(
        `account:${selection.slice("transfer:".length)}`,
      );
      return;
    }
    if (selection.startsWith("credit-card:")) {
      setCategoryId("");
      onTransferSelected?.(selection);
      return;
    }
    setCategoryId(selection);
  }

  const additionalFields = (
    <div className={`grid ${compact ? "gap-2" : "gap-4"}`}>
      <Field label="Observações" error={state.fieldErrors?.notes?.[0]} compact={compact}>
        <textarea
          className={`${inputClass(Boolean(state.fieldErrors?.notes), compact)} ${compact ? "min-h-14 py-2" : "min-h-28 py-3"}`}
          name="notes"
          defaultValue={values.notes}
          maxLength={1000}
          placeholder="Opcional"
          aria-invalid={Boolean(state.fieldErrors?.notes)}
        />
      </Field>
      <div className={`flex flex-wrap ${compact ? "gap-x-5 gap-y-2" : "gap-4"}`}>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" name="isSubscription" value="true" defaultChecked={values.isSubscription} className="size-4 accent-emerald-700" />
          Assinatura
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" name="createRecurring" value="true" className="size-4 accent-emerald-700" />
          {values.id ? "Criar recorrência" : "Tornar recorrente"}
        </label>
      </div>
    </div>
  );

  return (
    <div className={`grid ${compact ? "gap-2" : "gap-5"}`}>
      <form ref={formRef} action={formAction} onSubmit={interceptPotentialDuplicate} className={`grid ${compact ? "gap-2" : "gap-5"}`}>
        <input ref={matchInputRef} type="hidden" name="matchedRecurringTransactionId" defaultValue="" />
        <input ref={ruleMatchInputRef} type="hidden" name="matchedRecurringRuleId" defaultValue="" />
        {values.id ? (
          <input type="hidden" name="id" value={values.id} />
        ) : null}
        {returnAccountId ? (
          <input type="hidden" name="returnAccountId" value={returnAccountId} />
        ) : null}
        {fixedType ? (
          <input type="hidden" name="transactionType" value={fixedType} />
        ) : null}
        {state.message ? <FormMessage>{state.message}</FormMessage> : null}

        {!fixedType ? <Field
          label="Tipo de lançamento"
          error={state.fieldErrors?.transactionType?.[0]}
          compact={compact}
        >
          <select
            className={inputClass(Boolean(state.fieldErrors?.transactionType), compact)}
            name="transactionType"
            value={transactionType}
            onChange={(event) =>
              changeTransactionType(event.target.value as TransactionType)
            }
            required
          >
            {TRANSACTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {TRANSACTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </Field> : null}

      <div className={`grid min-w-0 ${compact ? "gap-2 sm:grid-cols-2" : "gap-5"}`}>
        <Field label="Descrição" error={state.fieldErrors?.description?.[0]} compact={compact}>
          <input
            className={inputClass(Boolean(state.fieldErrors?.description), compact)}
            name="description"
            defaultValue={values.description}
            maxLength={180}
            placeholder={transactionType === "income" ? "Ex.: Salário" : "Ex.: Compra do supermercado"}
            required
            aria-invalid={Boolean(state.fieldErrors?.description)}
          />
        </Field>

      <div className="relative min-w-0">
        <Field label="Categoria" error={state.fieldErrors?.categoryId?.[0]} compact={compact}>
          <div className="grid gap-1">
            <CategoryCombobox
              name="categoryId"
              categories={categoryOptions}
              transactionType={transactionType}
              value={categoryId}
              onValueChange={changeClassification}
              transferAccounts={values.id ? [] : (transferAccounts ?? [])}
              transferCreditCards={
                values.id ? [] : (transferCreditCards ?? [])
              }
              sourceAccountId={accountId}
              invalid={Boolean(state.fieldErrors?.categoryId)}
              compact={compact}
            />
            {!compact && !values.id && accountId && onTransferSelected ? (
              <p className="text-xs text-slate-500">
                Contas e cartões compatíveis aparecem junto às categorias. Ao
                escolher um destino, o formulário muda para Transferência.
              </p>
            ) : null}
            {!compact ? (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="min-h-10 justify-self-start rounded-lg px-2 text-sm font-bold text-blue-700 hover:bg-blue-50"
              >
                + Criar categoria ou subcategoria
              </button>
            ) : null}
          </div>
        </Field>
        {compact ? (
          <button
            type="button"
            onClick={() => setQuickCreateOpen(true)}
            aria-label="Adicionar categoria"
            title="Adicionar categoria"
            className="absolute right-0 top-0 grid size-6 place-items-center rounded text-base font-bold leading-none text-blue-700 hover:bg-blue-50"
          >
            +
          </button>
        ) : null}
        </div>
      </div>

      <div className={`grid ${compact ? "grid-cols-2 gap-2 lg:grid-cols-[minmax(7rem,0.8fr)_minmax(9rem,1fr)_minmax(8rem,0.85fr)_minmax(12rem,1.65fr)]" : "gap-5 sm:grid-cols-4"}`}>
        <Field label="Valor" error={state.fieldErrors?.amountMinor?.[0]} compact={compact}>
          <span className="relative block">
            <input
              className={`${inputClass(Boolean(state.fieldErrors?.amountMinor), compact)} pr-12`}
              name="amountMinor"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              required
              aria-invalid={Boolean(state.fieldErrors?.amountMinor)}
            />
            <button type="button" aria-label="Abrir calculadora do valor" title="Calculadora" onClick={() => { setCalculation(amountInput === "0,00" ? "" : amountInput); setCalculatorError(""); setCalculatorOpen(true); }} className="absolute inset-y-0 right-1 my-auto h-8 w-9 rounded-md text-lg font-bold text-slate-600 hover:bg-slate-100">⌗</button>
          </span>
        </Field>

        <Field label="Data" error={state.fieldErrors?.transactionDate?.[0]} compact={compact}>
          <input
            className={inputClass(
              Boolean(state.fieldErrors?.transactionDate),
              compact,
            )}
            name="transactionDate"
            type="date"
            defaultValue={values.transactionDate}
            required
            aria-invalid={Boolean(state.fieldErrors?.transactionDate)}
          />
        </Field>

        <Field label="Status" error={state.fieldErrors?.status?.[0]} compact={compact}>
          <select
            className={inputClass(Boolean(state.fieldErrors?.status), compact)}
            name="status"
            defaultValue={values.status ?? "completed"}
            required
          >
            {TRANSACTION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {TRANSACTION_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Conta" error={state.fieldErrors?.accountId?.[0]} compact={compact}>
          <select
            className={inputClass(Boolean(state.fieldErrors?.accountId), compact)}
            name="accountId"
            value={accountId}
            onChange={(event) => {
              setAccountId(event.target.value);
              setCategoryId("");
            }}
            required
            aria-invalid={Boolean(state.fieldErrors?.accountId)}
          >
            <option value="" disabled>Selecione</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name} · {account.currency}
              </option>
            ))}
          </select>
        </Field>
      </div>

        {compact ? (
          <details className="rounded-md border border-slate-200 bg-white px-2.5 py-2" open={Boolean(values.notes || values.isSubscription || state.message) || undefined}>
            <summary className="cursor-pointer text-xs font-semibold text-slate-700">Mais opções</summary>
            <div className="mt-2">{additionalFields}</div>
          </details>
        ) : additionalFields}

        <SubmitButton pending={pending} compact={compact}>
          {values.id ? "Salvar alterações" : "Criar lançamento"}
        </SubmitButton>
      </form>
      {pendingMatch ? (
        <div role="dialog" aria-modal="true" aria-labelledby="recurrence-match-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h2 id="recurrence-match-title" className="text-lg font-bold text-slate-950">É a mesma recorrência?</h2>
            <p className="mt-2 text-sm text-slate-700">Encontramos a recorrência “{pendingMatch.description}”, prevista para {pendingMatch.transactionDate}. Confirmar o mesmo lançamento evita duplicidade no extrato.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPendingMatch(null)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600">Cancelar</button>
              <button type="button" onClick={() => confirmPotentialDuplicate("separate")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-800">Não, criar separado</button>
              <button type="button" onClick={() => confirmPotentialDuplicate("same")} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white">Sim, é o mesmo</button>
            </div>
          </div>
        </div>
      ) : null}
      {calculatorOpen ? (
        <div role="dialog" aria-modal="true" aria-label="Calculadora do valor" className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4">
          <div className="grid w-full max-w-sm gap-3 rounded-xl bg-white p-4 shadow-2xl">
            <div className="flex items-center justify-between"><h2 className="font-bold">Calculadora do valor</h2><button type="button" onClick={() => setCalculatorOpen(false)} aria-label="Fechar calculadora" className="rounded-md border px-2 py-1">✕</button></div>
            <input autoFocus value={calculation} onChange={(event) => setCalculation(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyCalculation(); } }} inputMode="decimal" aria-label="Conta" placeholder="Ex.: 120,00 + 35,90" className={inputClass(Boolean(calculatorError), true)} />
            {calculatorError ? <p role="alert" className="text-xs text-red-700">{calculatorError}</p> : <p className="text-xs text-slate-500">Use +, −, × ou ÷. O resultado preencherá o valor.</p>}
            <div className="grid grid-cols-4 gap-1.5">{["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ",", "C", "+"].map((key) => <button key={key} type="button" onClick={() => setCalculation((current) => key === "C" ? "" : current + key)} className="min-h-9 rounded-md border bg-slate-50 font-semibold">{key}</button>)}</div>
            <button type="button" onClick={applyCalculation} className="min-h-9 rounded-md bg-emerald-700 font-semibold text-white">Usar resultado</button>
          </div>
        </div>
      ) : null}
      <QuickCategoryCreate
        key={transactionType}
        open={quickCreateOpen}
        kind={transactionType}
        categories={categoryOptions}
        groups={groups ?? []}
        onCreated={handleCategoryCreated}
        onClose={() => setQuickCreateOpen(false)}
      />
    </div>
  );
}
