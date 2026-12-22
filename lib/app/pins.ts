import type { DayPin } from "@/components/app/day-map";
import type { AppVisit } from "@/lib/app/queries";
import { formatClock12 } from "@/lib/schedule/dates";

/** Visits with a known postcode, as map pins. Two at the same place are set slightly apart. */
export function visitPins(visits: AppVisit[]): DayPin[] {
  const used = new Map<string, number>();
  return visits.flatMap((v) => {
    if (!v.location) return [];
    const key = `${v.location.lat},${v.location.lng}`;
    const again = used.get(key) ?? 0;
    used.set(key, again + 1);
    const done = v.status === "completed";
    const time = v.window.anytime || !v.window.start ? "Anytime" : formatClock12(v.window.start);
    return [{
      id: v.id, lat: v.location.lat, lng: v.location.lng + again * 0.008,
      label: done ? `✓ ${time}` : time, title: v.clientName || v.title, done,
    }];
  });
}
