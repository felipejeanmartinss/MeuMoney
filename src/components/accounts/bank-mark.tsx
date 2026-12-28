export function BankMark({ name, number }: { id?: string; name: string; number?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return <span aria-hidden="true" className="relative mr-2 inline-flex size-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-slate-50 text-[0.6rem] font-bold text-slate-700">
    {initials}
    {number && <small className="absolute -bottom-1 -right-1 rounded bg-slate-700 px-0.5 text-[0.5rem] text-white">{number}</small>}
  </span>;
}
