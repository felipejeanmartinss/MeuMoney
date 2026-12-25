"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import type { AccountRegisterEntry } from "@/domain/account-register";
import { formatMoney } from "@/domain/money";
import { formatFinancialDate } from "@/utils/financial-formatters";
import { TRANSACTION_STATUS_LABELS } from "@/domain/transactions";
import type { SupportedCurrency } from "@/types/database";

export function RegisterDetail({ entry, currency }: { entry: AccountRegisterEntry; currency: SupportedCurrency }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  const edit = entry.investmentPositionId && entry.investmentCashFlowId
    ? `/investments/${entry.investmentPositionId}/history/${entry.investmentCashFlowId}/edit` : entry.editHref;
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="text-left hover:underline after:absolute after:inset-0">{entry.description}</button>
    {open && createPortal(<dialog ref={dialog} aria-labelledby={title} onClose={() => setOpen(false)} className="fixed inset-0 m-auto w-[min(92vw,24rem)] rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xl backdrop:bg-slate-950/35">
      <div className="flex items-start justify-between gap-3"><h2 id={title} className="whitespace-normal font-bold">{entry.description}</h2><button onClick={() => dialog.current?.close()} type="button" className="text-sm text-slate-600 underline">Fechar</button></div>
      <p className="my-3 text-xl font-semibold tabular-nums">{formatMoney(entry.signedAmountMinor, currency)}</p>
      <p className="whitespace-normal text-sm">{entry.detail}</p>
      <p className="text-sm">{formatFinancialDate(entry.transactionDate)} · {TRANSACTION_STATUS_LABELS[entry.status]}</p>
      {edit && <Link className="mt-4 inline-block text-sm font-bold text-emerald-700 underline" href={edit}>{entry.automaticDateOnly ? "Editar data" : "Editar lançamento"}</Link>}
    </dialog>, document.body)}
  </>;
}
