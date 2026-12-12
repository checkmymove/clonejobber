"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { EditDialog } from "@/components/edit-dialog";
import { inlineField } from "@/components/inline-edit-card";
import { TimeField } from "@/components/time-field";
import { formatGBP, todayLondonInput } from "@/lib/format";
import { clockFromMinutes, minutesFromClock } from "@/lib/schedule/dates";
import { updateTimeEntryAction } from "@/lib/team/actions";
import type { JobLabour } from "@/lib/team/queries";
import { parseHourlyRate } from "@/lib/team/member";
import { entryPrice, roundDownToHour } from "@/lib/team/time";

const DAY = 24 * 60;
const FULL_CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const label = "mb-1 block text-[13px] text-ink-soft";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Edits what the Labour row shows: employee, date, start and end (or duration) and the rate behind the price. */
export function LabourEntryDialog({
  entry,
  team,
  onClose,
}: {
  entry: JobLabour["entries"][number];
  team: { id: string; name: string; hourly_rate?: number }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const running = !entry.ended_at;
  const total = running ? 0 : Math.round(entry.seconds / 60);
  const [memberId, setMemberId] = useState(entry.member_id);
  const [date, setDate] = useState(() => todayLondonInput(new Date(entry.started_at)));
  const [start, setStartRaw] = useState(() => clock.format(new Date(entry.started_at)));
  const [end, setEndRaw] = useState(() => (entry.ended_at ? clock.format(new Date(entry.ended_at)) : ""));
  const [hours, setHours] = useState(running ? "" : String(Math.floor(total / 60)));
  const [minutes, setMinutes] = useState(running ? "" : String(total % 60));
  const [rate, setRate] = useState(entry.hourly_rate > 0 ? entry.hourly_rate.toFixed(2) : "");
  // Untouched times and rate are left exactly as they were clocked (seconds included).
  const [timeTouched, setTimeTouched] = useState(false);
  const [rateTouched, setRateTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Someone who left the team stays selectable on the entries they logged.
  const people = team.some((m) => m.id === entry.member_id)
    ? team
    : [{ id: entry.member_id, name: entry.member_name, hourly_rate: entry.hourly_rate }, ...team];
  const memberRate = people.find((m) => m.id === memberId)?.hourly_rate ?? 0;

  const durationMinutes = (Number(hours) || 0) * 60 + (Number(minutes) || 0);
  const startMinutes = FULL_CLOCK.test(start) ? minutesFromClock(start) : null;
  const nextDay = end !== "" && startMinutes !== null && durationMinutes > 0 && startMinutes + durationMinutes >= DAY;

  const showDuration = (value: number) => {
    setHours(String(Math.floor(value / 60)));
    setMinutes(String(value % 60));
  };
  /** Start or end changed: the duration follows. An end before the start is the next day. */
  const setTimes = (nextStart: string, nextEnd: string) => {
    setTimeTouched(true);
    setStartRaw(nextStart);
    setEndRaw(nextEnd);
    if (!nextEnd) {
      setHours("");
      setMinutes("");
      return;
    }
    if (!FULL_CLOCK.test(nextStart) || !FULL_CLOCK.test(nextEnd)) return;
    const a = minutesFromClock(nextStart) ?? 0;
    const b = minutesFromClock(nextEnd) ?? 0;
    showDuration((b - a + DAY) % DAY);
  };
  /** Duration changed: the start stays and the end moves. */
  const setDuration = (nextHours: string, nextMinutes: string) => {
    setTimeTouched(true);
    setHours(nextHours);
    setMinutes(nextMinutes);
    const value = (Number(nextHours) || 0) * 60 + (Number(nextMinutes) || 0);
    if (startMinutes !== null) setEndRaw(clockFromMinutes((startMinutes + value) % DAY));
  };
  const chooseMember = (id: string) => {
    setMemberId(id);
    // The price follows the person who did the work.
    const theirs = id === entry.member_id ? entry.hourly_rate : (people.find((m) => m.id === id)?.hourly_rate ?? 0);
    setRate(theirs > 0 ? theirs.toFixed(2) : "");
    setRateTouched(id !== entry.member_id);
  };

  const parsedRate = parseHourlyRate(rate);
  const paidRate = !parsedRate.ok ? 0 : rate.trim() ? parsedRate.rate : memberRate;
  const price = entryPrice(timeTouched ? durationMinutes * 60 : entry.seconds, paidRate);

  const save = async () => {
    setError(null);
    if (timeTouched && !FULL_CLOCK.test(start)) return setError("Enter a start time (HH:MM).");
    if (timeTouched && (end || !running) && !FULL_CLOCK.test(end)) return setError("Enter an end time (HH:MM).");
    setPending(true);
    const result = await updateTimeEntryAction(entry.id, {
      memberId,
      timing: timeTouched ? { date, start, hours, minutes, keepRunning: running && !end } : null,
      hourlyRate: rateTouched ? rate : null,
    });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the entry.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog eyebrow="Edit time entry" title={entry.member_name} error={error} pending={pending} onSave={() => void save()} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className={label}>Employee</span>
          <select value={memberId} onChange={(e) => chooseMember(e.target.value)} className={inlineField}>
            {people.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 block sm:col-span-1">
          <span className={label}>Date</span>
          <input
            type="date"
            value={date}
            onClick={openPicker}
            onChange={(e) => {
              setTimeTouched(true);
              setDate(e.target.value);
            }}
            className={inlineField}
          />
        </label>
        <div>
          <span className={label}>Start time</span>
          <TimeField ariaLabel="Start time" value={start} onChange={(v) => setTimes(v, end)} className={inlineField} />
        </div>
        <div>
          <span className={label}>End time</span>
          <TimeField
            ariaLabel="End time"
            value={end}
            onChange={(v) => setTimes(start, v)}
            placeholder={running ? "Running" : "HH:MM"}
            className={inlineField}
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <span className={label}>Duration</span>
          <div className="flex items-center gap-1.5 text-sm text-ink">
            <input
              aria-label="Hours"
              inputMode="numeric"
              value={hours}
              disabled={!end}
              onChange={(e) => setDuration(e.target.value.replace(/\D/g, "").slice(0, 2), minutes)}
              className={`${inlineField} text-right disabled:bg-stone-100`}
            />
            h
            <input
              aria-label="Minutes"
              inputMode="numeric"
              value={minutes}
              disabled={!end}
              onChange={(e) => setDuration(hours, e.target.value.replace(/\D/g, "").slice(0, 2))}
              className={`${inlineField} text-right disabled:bg-stone-100`}
            />
            m
          </div>
        </div>
        <label className="col-span-2 block sm:col-span-1">
          <span className={label}>Hourly rate (£)</span>
          <input
            inputMode="decimal"
            value={rate}
            placeholder={memberRate > 0 ? memberRate.toFixed(2) : "0.00"}
            onChange={(e) => {
              setRateTouched(true);
              setRate(e.target.value);
            }}
            className={`${inlineField} text-right`}
          />
        </label>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-cream/50 px-4 py-3">
        <div className="text-xs text-ink-mute">
          {running && !end ? (
            <p>The clock is still running. Set an end time to stop it.</p>
          ) : (
            <>
              <p>Price = duration × hourly rate</p>
              {nextDay ? <p className="font-semibold text-amber-700">Ends the next day</p> : null}
              {durationMinutes > 60 && durationMinutes % 60 ? (
                <button
                  type="button"
                  onClick={() => {
                    const value = roundDownToHour(durationMinutes);
                    setDuration(String(Math.floor(value / 60)), String(value % 60));
                  }}
                  className="mt-0.5 font-bold text-accent hover:underline"
                >
                  Round down to full hours
                </button>
              ) : null}
            </>
          )}
        </div>
        <p className="text-xl font-extrabold text-ink">{running && !end ? "—" : formatGBP(price)}</p>
      </div>
    </EditDialog>
  );
}
