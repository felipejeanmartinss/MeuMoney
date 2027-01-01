"use client";

import { Fragment, useActionState, useState } from "react";
import { saveMonthlyBudgets, type BudgetFormState } from "@/app/actions/budgets";
import { buildBudgetGroups, type BudgetGroup, type BudgetGroupCategory } from "@/domain/budget-groups";
import { assertMinorUnits, formatMinorUnitsPtBr, parseMoneyInputToMinor } from "@/domain/money";
import type { CategoryKind, FinancialContext, MonthlyBudgetProgress, SupportedCurrency } from "@/types/database";
import { FormMessage, SubmitButton } from "./form-controls";

type BudgetCategory = BudgetGroupCategory;
type Group = BudgetGroup;
const initialState: BudgetFormState = { status: "idle" };

export function MonthlyBudgetForm({ referenceMonth, context, currency, categories, incomeBaseMinor, progress }: {
  referenceMonth: string; context: FinancialContext; currency: SupportedCurrency;
  categories: BudgetCategory[]; incomeBaseMinor: number; progress: MonthlyBudgetProgress[];
}) {
  const [state, formAction, pending] = useActionState(saveMonthlyBudgets, initialState);
  const incomeGroups = buildBudgetGroups(categories, "income");
  const expenseGroups = buildBudgetGroups(categories, "expense");
  const groups = [...incomeGroups, ...expenseGroups];
  const rootIds = new Set(groups.map((group) => group.root.id));
  const [amounts, setAmounts] = useState<Record<string, string>>(() => Object.fromEntries(groups.map((group) => [group.root.id, formatMinorUnitsPtBr(group.planned)])));
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const actualById = new Map(progress.map((row) => [row.category_id, row.realized_amount_minor]));
  const plannedFor = (id: string) => { try { return Math.max(0, parseMoneyInputToMinor(amounts[id] ?? "0")); } catch { return 0; } };
  const actualFor = (group: Group) => [group.root, ...group.children].reduce((sum, row) => assertMinorUnits(sum + (actualById.get(row.id) ?? 0)), 0);
  const plannedIncome = incomeGroups.reduce((sum, group) => assertMinorUnits(sum + plannedFor(group.root.id)), 0);
  const referenceIncome = plannedIncome || incomeBaseMinor;
  const plannedExpenses = expenseGroups.reduce((sum, group) => assertMinorUnits(sum + plannedFor(group.root.id)), 0);
  const allocatedPercent = referenceIncome > 0 ? Number((BigInt(plannedExpenses) * 100n + BigInt(referenceIncome) / 2n) / BigInt(referenceIncome)) : 0;
  const setAmount = (id: string, value: string) => setAmounts((current) => ({ ...current, [id]: value }));
  const toggle = (id: string) => setExpanded((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const setPercent = (id: string, value: string) => {
    const percent = Number(value);
    if (!Number.isInteger(percent) || percent < 0 || percent > 1000 || referenceIncome <= 0) return;
    setAmount(id, formatMinorUnitsPtBr(assertMinorUnits(Number((BigInt(referenceIncome) * BigInt(percent) + 50n) / 100n))));
  };

  function table(rows: Group[], kind: CategoryKind) {
    const income = kind === "income";
    const plannedTotal = rows.reduce((sum, group) => assertMinorUnits(sum + plannedFor(group.root.id)), 0);
    const actualTotal = rows.reduce((sum, group) => assertMinorUnits(sum + actualFor(group)), 0);
    return <section className="overflow-hidden rounded-xl border border-slate-200" aria-label={income ? "Receitas planejadas" : "Despesas planejadas"}>
      <div className="flex justify-between bg-slate-800 px-3 py-2 text-xs font-black uppercase tracking-[0.12em] text-white"><h3>{income ? "Receitas" : "Despesas"}</h3>{!income ? <span className={allocatedPercent > 100 ? "text-rose-200" : "text-emerald-200"}>{allocatedPercent}% alocado</span> : null}</div>
      <div className="overflow-x-auto"><table className="w-full min-w-[34rem] border-collapse text-xs tabular-nums">
        <thead className="bg-slate-50 text-slate-600"><tr><th className="px-2 py-2 text-left">Grupo / categoria</th>{!income ? <th className="w-16 px-1 py-2 text-right">% receita</th> : null}<th className="w-28 px-2 py-2 text-right">Planejado</th><th className="w-24 px-2 py-2 text-right">Realizado</th><th className="w-24 px-2 py-2 text-right">Diferença</th></tr></thead>
        <tbody>{rows.map((group) => {
          const id = group.root.id;
          const planned = plannedFor(id);
          const actual = actualFor(group);
          const difference = income ? actual - planned : planned - actual;
          const percent = referenceIncome > 0 ? Number((BigInt(planned) * 100n + BigInt(referenceIncome) / 2n) / BigInt(referenceIncome)) : 0;
          const open = expanded.has(id);
          return <Fragment key={id}><tr className="border-t border-slate-100 hover:bg-slate-50">
            <th scope="row" className="px-2 py-1.5 text-left font-semibold text-slate-800"><button type="button" onClick={() => toggle(id)} aria-expanded={open} className="text-left"><span aria-hidden="true" className="mr-1 text-slate-400">{open ? "▾" : "▸"}</span>{group.root.name}</button></th>
            {!income ? <td className="px-1 py-1 text-right"><input type="number" min="0" max="1000" step="1" value={percent} onChange={(event) => setPercent(id, event.target.value)} disabled={referenceIncome <= 0} aria-label={`Percentual da receita para ${group.root.name}`} className="w-14 rounded border border-slate-300 px-1 py-1 text-right" /></td> : null}
            <td className="px-1 py-1 text-right"><input inputMode="decimal" value={amounts[id] ?? "0,00"} onChange={(event) => setAmount(id, event.target.value)} onBlur={() => { try { setAmount(id, formatMinorUnitsPtBr(parseMoneyInputToMinor(amounts[id] ?? "0"))); } catch { /* Invalid text is validated on save. */ } }} aria-label={`Planejado para ${group.root.name}`} className="w-24 rounded border border-slate-300 px-1 py-1 text-right" /></td>
            <td className="px-2 py-1 text-right">{formatMinorUnitsPtBr(actual)}</td><td className={`px-2 py-1 text-right ${difference < 0 ? "text-rose-700" : "text-emerald-700"}`}>{formatMinorUnitsPtBr(difference)}</td>
          </tr>{open ? group.children.map((child) => <tr key={child.id} className="border-t border-slate-100 bg-slate-50/60 text-slate-600"><th className="py-1 pl-7 pr-2 text-left font-normal">{child.name}</th>{!income ? <td /> : null}<td className="px-2 text-right">—</td><td className="px-2 text-right">{formatMinorUnitsPtBr(actualById.get(child.id) ?? 0)}</td><td /></tr>) : null}</Fragment>;
        })}</tbody>
        <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold"><tr><th className="px-2 py-2 text-left">Total</th>{!income ? <td /> : null}<td className="px-2 py-2 text-right">{formatMinorUnitsPtBr(plannedTotal)}</td><td className="px-2 py-2 text-right">{formatMinorUnitsPtBr(actualTotal)}</td><td className="px-2 py-2 text-right">{formatMinorUnitsPtBr(income ? actualTotal - plannedTotal : plannedTotal - actualTotal)}</td></tr></tfoot>
      </table></div>
    </section>;
  }

  return <form action={formAction} className="grid gap-3">
    <input type="hidden" name="referenceMonth" value={referenceMonth} /><input type="hidden" name="context" value={context} /><input type="hidden" name="currency" value={currency} />
    {categories.map((category) => <Fragment key={category.id}><input type="hidden" name="categoryId" value={category.id} /><input type="hidden" name="plannedAmountMinor" value={rootIds.has(category.id) ? amounts[category.id] ?? "0,00" : "0,00"} /></Fragment>)}
    {state.status === "error" && state.message ? <FormMessage>{state.message}</FormMessage> : null}
    <p className="text-xs text-slate-600">Planeje por grupo. Abra uma linha para conferir o realizado por subcategoria, sem metas individuais.</p>
    <div className="grid items-start gap-3 xl:grid-cols-2">{table(incomeGroups, "income")}{table(expenseGroups, "expense")}</div>
    <div className="flex justify-end"><SubmitButton pending={pending}>Salvar orçamento</SubmitButton></div>
  </form>;
}
