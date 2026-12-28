type MetricCardProps = {
  label: string;
  value: string;
  helper?: string;
  ranking?: { label: string; value: string }[];
  tone?: "neutral" | "positive" | "negative";
};

const toneClasses = {
  neutral: "text-slate-950",
  positive: "text-emerald-700",
  negative: "text-rose-700",
};

export function MetricCard({
  label,
  value,
  helper,
  ranking,
  tone = "neutral",
}: MetricCardProps) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white px-4 py-3 tabular-nums">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p
        className={`mt-1 break-words text-xl font-extrabold sm:text-2xl ${toneClasses[tone]}`}
      >
        {value}
      </p>
      {helper ? (
        <p className="mt-2 text-xs leading-5 text-slate-500">{helper}</p>
      ) : null}
      {ranking && <><p className="mt-1.5 text-[0.65rem] font-bold uppercase tracking-wide text-slate-500">Top 3</p><dl className="mt-0.5 text-[0.7rem] leading-4 text-slate-600">{ranking.map(item => <div key={item.label} className="flex justify-between gap-2"><dt className="truncate">{item.label}</dt><dd className="whitespace-nowrap">{item.value}</dd></div>)}</dl></>}
    </article>
  );
}
