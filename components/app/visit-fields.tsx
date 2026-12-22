"use client";

import { Field, areaClass, inputClass } from "@/components/app/ui";
import { openPicker } from "@/components/date-field";
import { TimeField } from "@/components/time-field";
import { addMinutesToClock } from "@/lib/schedule/dates";

export type VisitValues = { date: string; start: string; end: string; memberIds: string[]; instructions: string };
export const NO_VISIT: VisitValues = { date: "", start: "", end: "", memberIds: [], instructions: "" };

/** Date, times, team and instructions of a visit. */
export function VisitFields({
  value,
  onChange,
  team,
  minutes = 0,
}: {
  value: VisitValues;
  onChange: (value: VisitValues) => void;
  team: { id: string; name: string }[];
  /** Estimated length from the request: fills in the end time. */
  minutes?: number;
}) {
  const set = (patch: Partial<VisitValues>) => onChange({ ...value, ...patch });
  const setStart = (start: string) =>
    set({ start, end: !start ? "" : value.end && value.end > start ? value.end : minutes ? addMinutesToClock(start, minutes) : value.end });
  return (
    <div className="space-y-3">
      <Field label="Date">
        <input type="date" value={value.date} onClick={openPicker} onChange={(e) => set({ date: e.target.value })} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <div className="text-sm font-bold text-ink">
          <span className="mb-1 block">Start time</span>
          <TimeField ariaLabel="Start time" value={value.start} onChange={setStart} placeholder="Anytime" className={inputClass} />
        </div>
        <div className="text-sm font-bold text-ink">
          <span className="mb-1 block">End time</span>
          <TimeField ariaLabel="End time" value={value.end} onChange={(end) => set({ end })} disabled={!value.start} className={inputClass} />
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-bold text-ink">Team</legend>
        {team.map((m) => (
          <label key={m.id} className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
            <input
              type="checkbox"
              checked={value.memberIds.includes(m.id)}
              onChange={(e) => set({ memberIds: e.target.checked ? [...value.memberIds, m.id] : value.memberIds.filter((id) => id !== m.id) })}
              className="h-5 w-5 accent-[#2f7d3b]"
            />
            {m.name}
          </label>
        ))}
      </fieldset>
      <Field label="Instructions for the team">
        <textarea value={value.instructions} onChange={(e) => set({ instructions: e.target.value })} rows={3} maxLength={5000} className={areaClass} />
      </Field>
    </div>
  );
}
