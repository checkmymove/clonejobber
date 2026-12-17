"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { startNavigationProgress } from "@/components/navigation-progress";
import { rangeLabel } from "@/lib/finance/ranges";

type Params = Record<string, string | undefined>;

export function hrefWith(base: string, params: Params, patch: Params): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...patch })) if (v) next.set(k, v);
  const qs = next.toString();
  return qs ? `${base}?${qs}` : base;
}

export const filterPill =
  "inline-flex h-10 items-center gap-2 rounded-full bg-[#e9ecea] pl-4 pr-3 text-sm font-semibold text-ink";
const field = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent";

/**
 * Date pill of Jobber's Payouts filters: a pop-over whose "Date range" select picks a preset,
 * or a Custom range with Start date, End date and Apply. Writes range (and from/to) to the
 * URL and drops the keys in `clears` (e.g. Timesheets' week).
 */
export function DateRangePill({
  base,
  params,
  presets,
  emptyLabel = "All",
  currentLabel,
  clears = [],
}: {
  base: string;
  params: Params;
  presets: readonly { value: string; label: string }[];
  /** The first option, meaning no range. */
  emptyLabel?: string;
  /** What the pill shows when no range is chosen (defaults to emptyLabel). */
  currentLabel?: string;
  clears?: string[];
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
    const cleared = Object.fromEntries(clears.map((k) => [k, undefined]));
    const href = hrefWith(base, params, { ...cleared, ...patch });
    startNavigationProgress(href);
    router.push(href);
  }

  function pick(value: string) {
    setRange(value);
    if (value === "custom") return;
    setOpen(false);
    go({ range: value || undefined, from: undefined, to: undefined });
  }

  const label = params.range ? rangeLabel(params.range, { from: params.from, to: params.to }) : (currentLabel ?? emptyLabel);

  return (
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
        className={filterPill}
      >
        Date
        <span className="h-4 w-px bg-ink-mute/40" />
        <span className="text-ink-soft">{label}</span>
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
            <select value={range} onChange={(e) => pick(e.target.value)} className={field}>
              <option value="">{emptyLabel}</option>
              {presets.map((p) => (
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
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onClick={openPicker}
                  onChange={(e) => setTo(e.target.value)}
                  className={field}
                />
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
  );
}
