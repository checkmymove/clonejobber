"use client";

import { Avatar } from "@/components/team/team-ui";
import type { EntryEvent } from "@/lib/team/actions";
import { formatDuration } from "@/lib/team/time";

const when = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const LABELS: Record<string, string> = {
  duration: "Duration",
  start: "Start time",
  employee: "Employee",
  job: "Job",
  visit: "Visit",
  notes: "Notes",
  rate: "Hourly rate",
};

function show(field: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (field === "duration") return formatDuration(Number(value));
  if (field === "start") return clock.format(new Date(String(value)));
  if (field === "rate") return `£${Number(value).toFixed(2)}`;
  return String(value);
}

function headline(e: EntryEvent): string {
  switch (e.type) {
    case "start":
      return `${e.actor} started the timer`;
    case "stop":
      return `${e.actor} stopped the timer`;
    case "create":
      return `${e.actor} added the entry`;
    case "approve":
      return `${e.actor} approved the hours`;
    case "paid":
      return `${e.actor} marked the hours paid`;
    default:
      return `${e.actor} edited`;
  }
}

/** Jobber "Timesheet history": who started, stopped and edited the entry, with old → new values. */
export function EntryHistory({ events }: { events: EntryEvent[] | null }) {
  return (
    <div className="mt-4 border-t border-line pt-3">
      <p className="text-sm font-bold text-ink">Timesheet history</p>
      {events === null ? (
        <p className="mt-2 text-xs text-ink-mute">Loading…</p>
      ) : events.length === 0 ? (
        <p className="mt-2 text-xs text-ink-mute">No history recorded for this entry.</p>
      ) : (
        <ul className="mt-2 max-h-56 space-y-3 overflow-y-auto pr-1">
          {events.map((e) => {
            const fields = Object.entries(e.changes ?? {});
            return (
              <li key={e.id} className="flex gap-2.5">
                <Avatar id={e.actor} name={e.actor || "?"} size={24} />
                <div className="min-w-0 flex-1 text-xs">
                  <p className="font-semibold text-ink">{headline(e)}</p>
                  <p className="text-ink-mute">
                    {when.format(new Date(e.at))}
                    {e.type === "update" && fields.length ? ` · ${fields.length} change${fields.length === 1 ? "" : "s"}` : ""}
                  </p>
                  {fields.map(([field, pair]) =>
                    e.type === "update" ? (
                      <p key={field} className="mt-0.5 text-ink-soft">
                        {LABELS[field] ?? field}: <span className="line-through decoration-ink-mute/60">{show(field, pair?.[0])}</span>{" "}
                        → <span className="font-semibold text-ink">{show(field, pair?.[1])}</span>
                      </p>
                    ) : (
                      <p key={field} className="mt-0.5 text-ink-soft">
                        {LABELS[field] ?? field}: <span className="font-semibold text-ink">{show(field, pair?.[1])}</span>
                      </p>
                    ),
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
