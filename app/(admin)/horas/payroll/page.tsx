import { AlertCircle, Check } from "lucide-react";
import { ClickableRow } from "@/components/clickable-row";
import { Avatar } from "@/components/team/team-ui";
import { TimesheetHeader } from "@/components/timesheets/timesheet-header";
import { COMPANY_SLUG } from "@/lib/company";
import { formatGBP } from "@/lib/format";
import { getPayroll, getTimesheetSettings } from "@/lib/team/timesheets";
import { formatHoursClock } from "@/lib/team/time";

export const dynamic = "force-dynamic";

/** Jobber Timesheets › Confirm payroll: what each person is still owed. */
export default async function PayrollPage() {
  const [settings, rows] = await Promise.all([getTimesheetSettings(COMPANY_SLUG), getPayroll(COMPANY_SLUG)]);
  const owed = rows.reduce((s, r) => s + r.labour + r.expenses, 0);
  return (
    <div>
      <TimesheetHeader tab="payroll" settings={settings} />
      <p className="mb-4 text-sm text-ink-soft">
        Keep tabs on your payroll by updating the status of submitted timesheets and reimbursable expenses.
      </p>
      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <div className="flex items-center justify-between border-b border-line bg-[#f7f6f3] px-5 py-3">
          <h2 className="text-lg font-bold text-ink">Team</h2>
          <p className="text-sm text-ink-soft">
            Owed in total: <span className="font-bold text-ink">{formatGBP(owed)}</span>
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-xs font-semibold text-ink-soft">
                <th className="px-5 py-2.5">Name</th>
                <th className="px-3 py-2.5 text-right">Expenses</th>
                <th className="px-3 py-2.5 text-right">Hours</th>
                <th className="px-3 py-2.5 text-right">Labour</th>
                <th className="px-5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const awaiting = r.seconds > 0 || r.expenses > 0;
                return (
                  <ClickableRow key={r.id} href={`/horas/payroll/${r.id}`}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2.5">
                        <Avatar id={r.id} name={r.name} size={30} />
                        <span className="font-medium text-ink">{r.name}</span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-ink">{formatGBP(r.expenses)}</td>
                    <td className="px-3 py-3 text-right text-ink">{formatHoursClock(r.seconds)}</td>
                    <td className="px-3 py-3 text-right text-ink">{formatGBP(r.labour)}</td>
                    <td className="px-5 py-3">
                      {awaiting ? (
                        <span className="inline-flex items-center gap-1.5 text-orange-600">
                          <AlertCircle size={17} /> Awaiting payment
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700">
                          <Check size={17} /> Paid
                        </span>
                      )}
                    </td>
                  </ClickableRow>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
