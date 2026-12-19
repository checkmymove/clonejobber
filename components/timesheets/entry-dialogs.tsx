"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { openPicker } from "@/components/date-field";
import { EditDialog } from "@/components/edit-dialog";
import { inlineArea, inlineField } from "@/components/inline-edit-card";
import { TimeField } from "@/components/time-field";
import { EntryTargetFields, targetFromKey } from "@/components/timesheets/entry-target";
import { clockFromMinutes, minutesFromClock } from "@/lib/schedule/dates";
import { addTimeEntryAction, clockInOnAction } from "@/lib/team/actions";

const DAY = 24 * 60;
const FULL_CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const label = "mb-1 block text-[13px] text-ink-soft";

type Person = { id: string; name: string };

/** Jobber "New time entry": employee, job or category (and visit), start date and time, end or duration, notes. */
export function AddEntryDialog({
  team,
  memberId: initialMember,
  date: initialDate,
  visit,
  onClose,
}: {
  team: Person[];
  memberId: string;
  date: string;
  /** From a scheduled visit: its job, the visit and its window. */
  visit?: { jobId: string; visitId: string; start: string; end: string } | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const window0 = (() => {
    const a = visit && FULL_CLOCK.test(visit.start) ? visit.start : "09:00";
    const b = visit && FULL_CLOCK.test(visit.end) ? visit.end : visit && FULL_CLOCK.test(visit.start) ? "" : "17:00";
    const diff = b ? ((minutesFromClock(b) ?? 0) - (minutesFromClock(a) ?? 0) + DAY) % DAY : 8 * 60;
    return { start: a, end: b || clockFromMinutes(((minutesFromClock(a) ?? 0) + diff) % DAY), diff };
  })();
  const [memberId, setMemberId] = useState(initialMember);
  const [target, setTarget] = useState(visit ? `job:${visit.jobId}` : "cat:general");
  const [visitId, setVisitId] = useState<string | null>(visit?.visitId ?? null);
  const [date, setDate] = useState(initialDate);
  const [start, setStart] = useState(window0.start);
  const [end, setEnd] = useState(window0.end);
  const [hours, setHours] = useState(String(Math.floor(window0.diff / 60)));
  const [minutes, setMinutes] = useState(String(window0.diff % 60));
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setTimes = (nextStart: string, nextEnd: string) => {
    setStart(nextStart);
    setEnd(nextEnd);
    if (!FULL_CLOCK.test(nextStart) || !FULL_CLOCK.test(nextEnd)) return;
    const diff = ((minutesFromClock(nextEnd) ?? 0) - (minutesFromClock(nextStart) ?? 0) + DAY) % DAY;
    setHours(String(Math.floor(diff / 60)));
    setMinutes(String(diff % 60));
  };
  const setDuration = (h: string, m: string) => {
    setHours(h);
    setMinutes(m);
    const value = (Number(h) || 0) * 60 + (Number(m) || 0);
    const s = minutesFromClock(start);
    if (s !== null && FULL_CLOCK.test(start)) setEnd(clockFromMinutes((s + value) % DAY));
  };

  const save = async () => {
    setError(null);
    if (!FULL_CLOCK.test(start)) return setError("Enter a start time (HH:MM).");
    setPending(true);
    const t = targetFromKey(target, visitId);
    // The duration decides, so an entry past midnight keeps its length.
    const result = await addTimeEntryAction({
      memberId,
      jobId: t.jobId,
      visitId: t.visitId,
      category: t.category,
      date,
      start,
      end: "",
      hours,
      minutes,
      notes,
    });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the entry.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog eyebrow="New time entry" title={team.find((m) => m.id === memberId)?.name ?? "Time entry"} error={error} pending={pending} onSave={() => void save()} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block">
          <span className={label}>Employee</span>
          <select value={memberId} onChange={(e) => setMemberId(e.target.value)} className={inlineField}>
            {team.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <EntryTargetFields
          memberId={memberId}
          date={date}
          value={target}
          visitId={visitId}
          onChange={setTarget}
          onVisitChange={setVisitId}
        />
        <label className="col-span-2 block">
          <span className={label}>Start date</span>
          <input type="date" value={date} onClick={openPicker} onChange={(e) => setDate(e.target.value)} className={inlineField} />
        </label>
        <div>
          <span className={label}>Start time</span>
          <TimeField ariaLabel="Start time" value={start} onChange={(v) => setTimes(v, end)} className={inlineField} />
        </div>
        <div>
          <span className={label}>End time</span>
          <TimeField ariaLabel="End time" value={end} onChange={(v) => setTimes(start, v)} className={inlineField} />
        </div>
        <label className="block">
          <span className={label}>Hours</span>
          <input
            inputMode="numeric"
            value={hours}
            onChange={(e) => setDuration(e.target.value.replace(/\D/g, "").slice(0, 2), minutes)}
            className={`${inlineField} text-right`}
          />
        </label>
        <label className="block">
          <span className={label}>Minutes</span>
          <input
            inputMode="numeric"
            value={minutes}
            onChange={(e) => setDuration(hours, e.target.value.replace(/\D/g, "").slice(0, 2))}
            className={`${inlineField} text-right`}
          />
        </label>
        <label className="col-span-2 block">
          <span className={label}>Notes</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inlineArea} />
        </label>
      </div>
    </EditDialog>
  );
}

/** Timesheets "Clock in": what the person is working on (their visit today, another job, or General). */
export function ClockInDialog({
  member,
  date,
  onClose,
}: {
  member: Person;
  date: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [target, setTarget] = useState("cat:general");
  const [visitId, setVisitId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setPending(true);
    setError(null);
    const result = await clockInOnAction(member.id, targetFromKey(target, visitId));
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not clock in.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog eyebrow="Clock in" title={member.name} error={error} pending={pending} onSave={() => void save()} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <EntryTargetFields
          memberId={member.id}
          date={date}
          value={target}
          visitId={visitId}
          onChange={setTarget}
          onVisitChange={setVisitId}
        />
      </div>
      <p className="mt-3 text-xs text-ink-mute">
        The clock starts now. If {member.name.split(" ")[0]} has another clock running, it stops first.
      </p>
    </EditDialog>
  );
}
