"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { startNavigationProgress } from "@/components/navigation-progress";
import { DATE_RANGE_PRESETS, rangeLabel } from "@/lib/finance/ranges";

type Params = Record<string, string | undefined>;

function hrefWith(base: string, params: Params, patch: Params): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...patch })) if (v) next.set(k, v);
  const qs = next.toString();
  return qs ? `${base}?${qs}` : base;
}

const pill = "inline-flex h-10 items-center gap-2 rounded-full bg-[#e9ecea] pl-4 pr-3 text-sm font-semibold text-ink";
const field = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent";

/**
 * Filters of Jobber's Payouts tab: a Method pill and a Date pill whose pop-over picks a preset
 * (All, Last week, Last 30 days, Last month, This month, This year, Last 12 months) or a
 * Custom range with Start date, End date and Apply. Everything lives in the URL.
 */
export function FinanceFilters({
  base,
  params,
  methods,
}: {
  base: string;
  params: Params;
  methods: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(params.range ?? "");
  const [from, setFrom] = useState(params.from ?? "");
  const [to, setTo] = useState(params.to ?? "");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && boxRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function go(patch: Params) {
    const href = hrefWith(base, params, patch);
    startNavigationProgress(href);
    router.push(href);
  }

  function pickRange(value: string) {
    setRange(value);
    if (value === "custom") return;
    setOpen(false);
    go({ range: value || undefined, from: undefined, to: undefined });
  }

  const filtering = Boolean(params.method || params.range);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <label className={pill}>
        Method
        <span className="h-4 w-px bg-ink-mute/40" />
        <select
          key={params.method ?? ""}
          aria-label="Method"
          defaultValue={params.method ?? ""}
          onChange={(e) => go({ method: e.target.value || undefined })}
          className="h-8 cursor-pointer rounded-full bg-transparent pr-1 text-sm font-semibold text-ink-soft outline-none"
        >
          <option value="">All</option>
          {methods.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </label>

      <div ref={boxRef} className="relative">
        <button
          type="button"
          aria-label="Select Date Range"
          aria-expanded={open}
          onClick={() => {
            setRange(params.range ?? "");
            setFrom(params.from ?? "");
            setTo(params.to ?? "");
            setOpen((v) => !v);
          }}
          className={pill}
        >
          Date
          <span className="h-4 w-px bg-ink-mute/40" />
          <span className="text-ink-soft">{rangeLabel(params.range, { from: params.from, to: params.to })}</span>
          <ChevronDown size={16} className="text-ink-soft" aria-hidden />
        </button>
        {open ? (
          <div
            role="dialog"
            aria-label="Date range"
            className="absolute left-0 top-12 z-40 w-[320px] rounded-xl border border-line bg-white p-4 shadow-xl"
          >
            <label className="block">
              <span className="mb-1 block text-[13px] text-ink-soft">Date range</span>
              <select value={range} onChange={(e) => pickRange(e.target.value)} className={field}>
                <option value="">All</option>
                {DATE_RANGE_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">Custom range</option>
              </select>
            </label>
            {range === "custom" ? (
              <form
                className="mt-3 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!from && !to) return;
                  setOpen(false);
                  go({ range: "custom", from: from || undefined, to: to || undefined });
                }}
              >
                <label className="block">
                  <span className="mb-1 block text-[13px] text-ink-soft">Start date</span>
                  <input type="date" value={from} onClick={openPicker} onChange={(e) => setFrom(e.target.value)} className={field} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[13px] text-ink-soft">End date</span>
                  <input type="date" value={to} min={from || undefined} onClick={openPicker} onChange={(e) => setTo(e.target.value)} className={field} />
                </label>
                <button
                  type="submit"
                  disabled={!from && !to}
                  className="h-10 w-full rounded-lg bg-accent text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  Apply
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>

      {filtering ? (
        <Link
          href={hrefWith(base, params, { method: undefined, range: undefined, from: undefined, to: undefined })}
          className="text-sm font-semibold text-ink underline hover:text-accent"
        >
          Clear filters
        </Link>
      ) : null}
    </div>
  );
}
