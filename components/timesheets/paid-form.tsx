"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Receipt } from "lucide-react";
import { Avatar } from "@/components/team/team-ui";
import { DateSlider, DayHoursList } from "@/components/timesheets/approve-form";
import { formatDateNumericLondon, formatGBP } from "@/lib/format";
import { markPaidAction } from "@/lib/team/actions";
import type { PayrollMember } from "@/lib/team/timesheets";
import { formatHoursClock, jobRef, secondsUntil } from "@/lib/team/time";

const card = "rounded-2xl border border-line bg-card p-5";

/** Jobber "<Name>'s Expenses": hours and expenses owed, paid up to a chosen day with Mark Paid. */
export function PaidForm({ member, today, weekStartDay }: { member: PayrollMember; today: string; weekStartDay: number }) {
  const router = useRouter();
  const first = member.days[0]?.day ?? member.expenses[0]?.spentOn ?? today;
  const last = [member.days[member.days.length - 1]?.day, member.expenses[member.expenses.length - 1]?.spentOn, today]
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop()!;
  // Jobber opens on the oldest unpaid day, so each pay run is chosen on purpose.
  const [until, setUntil] = useState(first);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const daysPaid = member.days.filter((d) => d.day <= until);
  const seconds = secondsUntil(member.days, until);
  const labour = daysPaid.reduce((s, d) => s + d.labour, 0);
  const expenses = member.expenses.filter((e) => e.spentOn <= until).reduce((s, e) => s + e.amount, 0);
  const unapproved = daysPaid.some((d) => !d.approved);
  const nothing = member.days.length === 0 && member.expenses.length === 0;

  const markPaid = async () => {
    setPending(true);
    setError(null);
    const result = await markPaidAction(member.id, until);
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not mark as paid.");
    router.push("/horas/payroll");
    router.refresh();
  };

  return (
    <div>
      <Link href="/horas/payroll" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink">
        <ChevronLeft size={16} /> Confirm payroll
      </Link>
      <div className="mb-4 flex items-center gap-3">
        <Avatar id={member.id} name={member.name} size={36} />
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-ink">{member.name}&rsquo;s Expenses</h2>
          <p className="text-sm text-ink-soft">
            {member.hourlyRate > 0 ? `${formatGBP(Math.round(member.hourlyRate * 100))} per hour` : "No hourly rate set"}
            {member.lastPaid ? ` · last paid ${formatDateNumericLondon(member.lastPaid)}` : ""}
          </p>
        </div>
      </div>

      {nothing ? (
        <div className={`${card} text-center`}>
          <p className="font-bold text-ink">{member.name} is paid up</p>
          <p className="mt-1 text-sm text-ink-soft">New hours and expenses they pay for will appear here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className={card}>
            <h3 className="mb-3 text-xl font-bold text-ink">Logged hours</h3>
            {member.days.length ? (
              <>
                <DateSlider label="Paid to" value={until} min={first} max={last} onChange={setUntil} />
                <div className="-mx-5 mt-3 max-h-[480px] overflow-y-auto">
                  <DayHoursList days={member.days} until={until} weekStartDay={weekStartDay} showStatus />
                </div>
              </>
            ) : (
              <>
                <DateSlider label="Paid to" value={until} min={first} max={last} onChange={setUntil} />
                <p className="mt-3 text-sm text-ink-soft">No unpaid hours.</p>
              </>
            )}
          </div>

          <div className="space-y-4">
            <div className={card}>
              <h3 className="mb-3 text-xl font-bold text-ink">Reimbursable job expenses</h3>
              {member.expenses.length ? (
                <table className="w-full text-sm tabular-nums">
                  <tbody>
                    {member.expenses.map((e) => (
                      <tr key={e.id} className={`border-t border-line ${e.spentOn <= until ? "" : "opacity-50"}`}>
                        <td className="py-2 pr-3 text-ink-soft">{e.spentOn.split("-").reverse().join("/")}</td>
                        <td className="py-2 pr-3 text-ink">
                          {e.description}
                          {e.jobId ? (
                            <Link href={`/servicos/${e.jobId}`} className="ml-1 text-xs text-[#1d4ed8] hover:underline">
                              {jobRef(e.jobNumber)}
                            </Link>
                          ) : null}
                        </td>
                        <td className="py-2 text-right text-ink">{formatGBP(e.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-cream text-ink-soft">
                    <Receipt size={20} />
                  </span>
                  <div>
                    <p className="font-bold text-ink">{member.name} has no outstanding expenses</p>
                    <p className="text-sm text-ink-soft">Expenses marked as paid by {member.name.split(" ")[0]} will appear here</p>
                  </div>
                </div>
              )}
            </div>

            <div className={card}>
              <h3 className="mb-3 text-xl font-bold text-ink">Payroll summary</h3>
              <dl className="space-y-1.5 text-sm tabular-nums">
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Total hours</dt>
                  <dd className="font-semibold text-ink">{formatHoursClock(seconds)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Labour</dt>
                  <dd className="font-semibold text-ink">{formatGBP(labour)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Expenses</dt>
                  <dd className="font-semibold text-ink">{formatGBP(expenses)}</dd>
                </div>
                <div className="flex justify-between border-t border-line pt-2 text-base">
                  <dt className="font-bold text-ink">To pay</dt>
                  <dd className="font-extrabold text-ink">{formatGBP(labour + expenses)}</dd>
                </div>
              </dl>
              {unapproved ? (
                <p className="mt-3 text-xs text-orange-700">Unapproved hours have been included and will be automatically approved if marked paid.</p>
              ) : null}
              {error ? <p className="mt-3 text-sm font-semibold text-rose-700">{error}</p> : null}
              <div className="mt-4 flex justify-end gap-2">
                <Link href="/horas/payroll" className="flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-cream">
                  Cancel
                </Link>
                <button
                  type="button"
                  onClick={() => void markPaid()}
                  disabled={pending || (seconds === 0 && expenses === 0)}
                  className="h-10 rounded-xl bg-accent px-5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {pending ? "Saving…" : "Mark Paid"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
