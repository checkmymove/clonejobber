"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { EditDialog } from "@/components/edit-dialog";
import { inlineArea, inlineField } from "@/components/inline-edit-card";
import { EntryHistory } from "@/components/timesheets/entry-history";
import { EntryTargetFields, targetFromKey, targetKey } from "@/components/timesheets/entry-target";
import { TimeField } from "@/components/time-field";
import { formatGBP, todayLondonInput } from "@/lib/format";
import { clockFromMinutes, minutesFromClock } from "@/lib/schedule/dates";
import { deleteTimeEntryAction, getEntryHistoryAction, updateTimeEntryAction, type EntryEvent } from "@/lib/team/actions";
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

/** What the dialog needs of an entry: a job page Labour row or a Timesheets row. */
export type EditableEntry = {
  id: string;
  member_id: string;
  member_name: string;
  job_id: string | null;
  visit_id: string | null;
  category?: string;
  notes: string;
  started_at: string;
  ended_at: string | null;
  seconds: number;
  hourly_rate: number;
};

/**
 * Jobber "Edit time entry": employee, job or category and visit, date, start and end (or
 * duration), notes, the rate behind the price, the entry's history and Delete.
 */
export function LabourEntryDialog({
  entry,
  team,
  jobLabel,
  onClose,
}: {
  entry: EditableEntry;
  team: { id: string; name: string; hourly_rate?: number }[];
  /** Label of the entry's job, shown even when that job is finished. */
  jobLabel?: string;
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
  const [target, setTarget] = useState(() => targetKey(entry.job_id, entry.category));
  const [visitId, setVisitId] = useState(entry.visit_id);
  const [targetTouched, setTargetTouched] = useState(false);
  const [notes, setNotes] = useState(entry.notes ?? "");
  const [history, setHistory] = useState<EntryEvent[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getEntryHistoryAction(entry.id).then((h) => live && setHistory(h));
    return () => {
      live = false;
    };
  }, [entry.id]);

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
      target: targetTouched ? targetFromKey(target, visitId) : null,
      notes: notes !== (entry.notes ?? "") ? notes : null,
    });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the entry.");
    onClose();
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm("Delete this time entry?")) return;
    setPending(true);
    const result = await deleteTimeEntryAction(entry.id);
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not delete the entry.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog
      eyebrow="Edit time entry"
      title={entry.member_name}
      error={error}
      pending={pending}
      onSave={() => void save()}
      onClose={onClose}
      footerStart={
        <button
          type="button"
          onClick={() => void remove()}
          disabled={pending}
          className="h-10 rounded-xl px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
        >
          Delete
        </button>
      }
    >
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
        <EntryTargetFields
          memberId={memberId}
          date={date}
          value={target}
          visitId={visitId}
          currentJob={entry.job_id ? { id: entry.job_id, label: jobLabel ?? "Current job" } : null}
          onChange={(key) => {
            setTargetTouched(true);
            setTarget(key);
          }}
          onVisitChange={(id) => {
            setTargetTouched(true);
            setVisitId(id);
          }}
        />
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

      <label className="mt-3 block">
        <span className={label}>Notes</span>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inlineArea} />
      </label>

      <EntryHistory events={history} />
    </EditDialog>
  );
}
