"use client";

import Link from "next/link";
import { ClickableRow } from "@/components/clickable-row";
import { StatusDot } from "@/components/funnel/list-kit";
import { openExpenseEditor } from "@/components/finance/expense-editor";
import { EXPENSE_TYPES, categoryLabel, methodLabel } from "@/lib/expenses/constants";
import { formatDateNumericLondon, formatPounds } from "@/lib/format";
import { formatHoursMinutes } from "@/lib/team/time";

export type SpendingTableRow = {
  id: string;
  type: "fixed" | "labour" | "others";
  date: string;
  category: string;
  description: string;
  vendor: string;
  method: string | null;
  amount: number;
  job_id: string | null;
  job_number: string | null;
  client_id: string | null;
  client_name: string | null;
  labour: { seconds: number; entries: number; people: string[] } | null;
  member_id?: string | null;
};

/** Monday of the week holding `day`: Timesheets opens on that week (`?week=`). */
function weekOf(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Finance › Expenses list, the Payments list's columns for money going out. An expense row
 * opens its edit dialog; a labour row opens the job (or Timesheets when it has no job).
 */
export function SpendingTable({ rows, sortHeads }: { rows: SpendingTableRow[]; sortHeads: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-card max-md:px-4">
      <table className="w-full fit-table table-fixed text-left text-sm">
        <colgroup>
          <col className="w-[30%]" />
          <col className="w-[13%]" />
          <col className="w-[12%]" />
          <col className="w-[17%]" />
          <col className="w-[14%]" />
          <col className="w-[14%]" />
        </colgroup>
        <thead>{sortHeads}</thead>
        <tbody>
          {rows.map((r) => {
            const type = EXPENSE_TYPES.find((t) => t.key === r.type)!;
            const jobHref = r.job_id ? `/servicos/${r.job_id}` : null;
            const title =
              r.type === "labour"
                ? `${r.labour!.people.join(", ")}`
                : r.description || r.vendor || categoryLabel(r.category);
            const cells = (
              <>
                <td className="px-4 py-3.5">
                  {jobHref ? (
                    <Link href={jobHref} className="font-semibold break-words text-ink hover:underline">
                      {r.client_name ?? "Job"}
                    </Link>
                  ) : (
                    <span className="font-semibold break-words text-ink">{title}</span>
                  )}
                  <p className="text-xs">
                    {jobHref ? (
                      <>
                        <Link href={jobHref} className="text-accent underline">
                          Job {r.job_number}
                        </Link>
                        <span className="text-ink-mute"> · {title}</span>
                      </>
                    ) : r.type === "labour" ? (
                      <span className="text-ink-mute">No job</span>
                    ) : r.vendor && r.description ? (
                      <span className="text-ink-mute">{r.vendor}</span>
                    ) : null}
                  </p>
                </td>
                <td data-label="Date" className="px-4 py-3.5 text-ink-soft">
                  {formatDateNumericLondon(r.date)}
                </td>
                <td className="px-4 py-3.5">
                  <StatusDot dot={type.dot} label={type.label} />
                </td>
                <td data-label="Category" className="px-4 py-3.5 text-ink-soft">
                  {r.type === "labour" ? (
                    <>
                      Labour
                      <span className="block text-xs text-ink-mute">
                        {formatHoursMinutes(r.labour!.seconds)} · {r.labour!.entries}{" "}
                        {r.labour!.entries === 1 ? "entry" : "entries"}
                      </span>
                    </>
                  ) : (
                    categoryLabel(r.category)
                  )}
                </td>
                <td data-label="Method" className="px-4 py-3.5 text-ink-soft">
                  {r.method ? methodLabel(r.method) : <span className="text-ink-mute">Timesheet</span>}
                </td>
                <td className="px-4 py-3.5 text-right font-semibold text-ink">{formatPounds(r.amount / 100)}</td>
              </>
            );
            if (r.type === "labour") {
              return (
                <ClickableRow key={r.id} href={jobHref ?? `/horas?week=${weekOf(r.date)}`}>
                  {cells}
                </ClickableRow>
              );
            }
            return (
              <ClickableRow
                key={r.id}
                onOpen={() =>
                  openExpenseEditor({
                    id: r.id,
                    date: r.date,
                    category: r.category,
                    description: r.description,
                    vendor: r.vendor,
                    method: r.method ?? "card",
                    amount: r.amount,
                    job_id: r.job_id,
                    fixed: r.type === "fixed",
                    member_id: r.member_id,
                  })
                }
              >
                {cells}
              </ClickableRow>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
