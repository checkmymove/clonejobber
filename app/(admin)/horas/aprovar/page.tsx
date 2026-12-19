import { ApproveForm } from "@/components/timesheets/approve-form";
import { TimesheetHeader } from "@/components/timesheets/timesheet-header";
import { COMPANY_SLUG } from "@/lib/company";
import { todayLondonInput } from "@/lib/format";
import { getApprovalQueue, getTimesheetSettings } from "@/lib/team/timesheets";

export const dynamic = "force-dynamic";

/** Jobber Timesheets › Approve timesheets. */
export default async function ApproveTimesheetsPage() {
  const [settings, queue] = await Promise.all([getTimesheetSettings(COMPANY_SLUG), getApprovalQueue(COMPANY_SLUG)]);
  return (
    <div>
      <TimesheetHeader tab="approve" settings={settings} />
      <ApproveForm
        today={todayLondonInput()}
        weekStartDay={settings.weekStartDay}
        people={queue.people}
        idle={queue.idle.map((m) => ({ id: m.id, name: m.name }))}
      />
    </div>
  );
}
