import { notFound } from "next/navigation";
import { PaidForm } from "@/components/timesheets/paid-form";
import { TimesheetHeader } from "@/components/timesheets/timesheet-header";
import { COMPANY_SLUG } from "@/lib/company";
import { todayLondonInput } from "@/lib/format";
import { getPayrollMember, getTimesheetSettings } from "@/lib/team/timesheets";

export const dynamic = "force-dynamic";

/** Jobber Confirm payroll › one person: logged hours and reimbursable expenses, Mark Paid. */
export default async function PayrollMemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [settings, member] = await Promise.all([getTimesheetSettings(COMPANY_SLUG), getPayrollMember(COMPANY_SLUG, id)]);
  if (!member) notFound();
  return (
    <div>
      <TimesheetHeader tab="payroll" settings={settings} />
      <PaidForm member={member} today={todayLondonInput()} weekStartDay={settings.weekStartDay} />
    </div>
  );
}
