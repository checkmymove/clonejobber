import type { MapPoint } from "@/components/live/team-map";
import { formatClock12 } from "@/lib/schedule/dates";
import type { Appointment } from "@/lib/team/queries";

/** The day's visits as pins, with their crew, and how many people are clocked in on them. */
export function appointmentPoints(appointments: Appointment[], hrefOf = (a: Appointment) => a.href): { points: MapPoint[]; onSite: number } {
  const points = appointments
    .filter((a) => a.location)
    .map((a) => ({
      id: a.id,
      lat: a.location!.lat,
      lng: a.location!.lng,
      time: a.window.anytime ? "Anytime" : formatClock12(a.window.start),
      title: a.clientName || a.title,
      address: a.address,
      href: hrefOf(a),
      done: a.status === "completed",
      people: a.people.map((p) => ({ id: p.id, name: p.name, running: Boolean(p.runningSince) })),
    }));
  const onSite = new Set(appointments.flatMap((a) => a.people.filter((p) => p.runningSince).map((p) => p.id))).size;
  return { points, onSite };
}
