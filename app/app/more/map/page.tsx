import { PageTitle } from "@/components/app/ui";
import { TeamMap } from "@/components/live/team-map";
import { requireManager } from "@/lib/auth/member";
import { appointmentPoints } from "@/lib/location/points";
import { getTodaysAppointments } from "@/lib/team/queries";

export const dynamic = "force-dynamic";

export default async function AppLiveMap() {
  const member = await requireManager();
  const day = await getTodaysAppointments(member.companySlug);
  const { points } = appointmentPoints(day.appointments, (a) => (a.kind === "visit" && a.jobId ? `/app/visits/${a.id}` : "/app/schedule"));
  return (
    <>
      <PageTitle title="Live map" subtitle="Who is sharing their location now, and today's visits" back="/app/more" />
      <TeamMap points={points} live className="h-[calc(100dvh-15rem)] min-h-80 rounded-2xl border border-line" />
    </>
  );
}
