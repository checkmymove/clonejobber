"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startNavigationProgress } from "@/components/navigation-progress";
import { DateRangePill, filterPill, hrefWith } from "@/components/date-range-pill";
import { DATE_RANGE_PRESETS } from "@/lib/finance/ranges";

type Params = Record<string, string | undefined>;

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
  const filtering = Boolean(params.method || params.range);

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <label className={filterPill}>
        Method
        <span className="h-4 w-px bg-ink-mute/40" />
        <select
          key={params.method ?? ""}
          aria-label="Method"
          defaultValue={params.method ?? ""}
          onChange={(e) => {
            const href = hrefWith(base, params, { method: e.target.value || undefined });
            startNavigationProgress(href);
            router.push(href);
          }}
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

      <DateRangePill base={base} params={params} presets={DATE_RANGE_PRESETS} />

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
