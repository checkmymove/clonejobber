"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { ErrorText, Field, Sheet, areaClass, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { TimeField } from "@/components/time-field";
import type { LogEntry } from "@/lib/app/queries";
import { formatClock12 } from "@/lib/schedule/dates";
import { addTimeEntryAction, deleteTimeEntryAction, updateTimeEntryAction } from "@/lib/team/actions";
import { TIME_CATEGORIES, formatHoursMinutes } from "@/lib/team/time";

const london = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const clock = (iso: string) => london.format(new Date(iso));

type Form = {
  entry: LogEntry | null;
  memberId: string;
  /** "job:<id>" or a category. New entries only: an edit keeps where the time was logged. */
  target: string;
  date: string;
  start: string;
  hours: string;
  minutes: string;
  notes: string;
};

/** One day's hours. Managers correct, add and delete entries; the crew reads its own. */
export function TimeLog({
  day,
  entries,
  people,
  me,
  jobs,
  canEdit,
  adding,
}: {
  day: string;
  entries: LogEntry[];
  people: { id: string; name: string }[];
  me: string | null;
  jobs: { id: string; label: string }[];
  canEdit: boolean;
  /** Opened from "+ › Time". */
  adding: boolean;
}) {
  const router = useRouter();
  const fresh = (memberId: string): Form => ({ entry: null, memberId, target: "general", date: day, start: "", hours: "", minutes: "", notes: "" });
  const [form, setForm] = useState<Form | null>(adding && canEdit ? fresh(me ?? people[0]?.id ?? "") : null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => {
    setForm(null);
    setMessage(null);
  }, []);
  const set = (patch: Partial<Form>) => setForm((now) => (now ? { ...now, ...patch } : now));
  const total = (list: LogEntry[]) => formatHoursMinutes(list.reduce((s, e) => s + e.seconds, 0));

  const run = (action: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const result = await attempt(action);
      if (!result.ok) {
        setMessage(result.message ?? "Could not save the entry.");
        return;
      }
      close();
      router.refresh();
    });

  const save = () => {
    if (!form) return;
    const { entry } = form;
    run(() =>
      entry
        ? updateTimeEntryAction(entry.id, {
            memberId: form.memberId,
            timing: { date: form.date, start: form.start, hours: form.hours, minutes: form.minutes, keepRunning: !entry.endedAt },
            hourlyRate: null,
            notes: form.notes,
          })
        : addTimeEntryAction({
            memberId: form.memberId,
            jobId: form.target.startsWith("job:") ? form.target.slice(4) : null,
            visitId: null,
            category: form.target.startsWith("job:") ? "general" : form.target,
            date: form.date, start: form.start, end: "", hours: form.hours, minutes: form.minutes, notes: form.notes,
          }),
    );
  };

  const edit = (entry: LogEntry) => {
    const minutes = Math.round(entry.seconds / 60);
    setMessage(null);
    setForm({
      entry, memberId: entry.memberId, target: "", date: day, start: clock(entry.startedAt),
      hours: String(Math.floor(minutes / 60)), minutes: String(minutes % 60), notes: entry.notes,
    });
  };

  const list = (rows: LogEntry[]) => (
    <ul className="divide-y divide-line">
      {rows.map((e) => (
        <li key={e.id} className="flex min-h-12 items-center gap-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold text-ink">{e.label}</p>
            <p className="text-sm text-ink-soft">
              {formatClock12(clock(e.startedAt))} – {e.endedAt ? formatClock12(clock(e.endedAt)) : "running"}
              {e.locked ? " · approved" : ""}
            </p>
            {e.notes ? <p className="whitespace-pre-wrap text-sm text-ink-soft">{e.notes}</p> : null}
          </div>
          <span className="text-sm font-extrabold text-ink">{formatHoursMinutes(e.seconds)}</span>
          {canEdit && !e.locked ? (
            <button type="button" onClick={() => edit(e)} aria-label={`Edit ${e.label}`} className="grid h-11 w-9 place-items-center text-ink-soft">
              <Pencil size={16} />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );

  const mine = entries.filter((e) => e.memberId === me);
  const others = people.filter((p) => p.id !== me).map((p) => ({ ...p, rows: entries.filter((e) => e.memberId === p.id) }));

  return (
    <div className="space-y-3">
      {canEdit ? (
        <button type="button" onClick={() => { setMessage(null); setForm(fresh(me ?? people[0]?.id ?? "")); }} className={outlineButton}>
          <Plus size={16} aria-hidden /> Add time
        </button>
      ) : null}
      {me || !canEdit ? (
        <section className="rounded-2xl border border-line bg-card p-4">
          <h2 className="flex justify-between text-sm font-extrabold text-ink">{canEdit ? "Me" : "Total"} <span>{total(mine)}</span></h2>
          {mine.length ? list(mine) : <p className="mt-1 text-sm text-ink-soft">No time on this day.</p>}
        </section>
      ) : null}
      {canEdit ? (
        <section className="rounded-2xl border border-line bg-card p-4">
          <h2 className="text-sm font-extrabold text-ink">{me ? "Others" : "Team"}</h2>
          {others.map((p) => (
            <details key={p.id} className="border-t border-line first-of-type:border-0">
              <summary className="flex min-h-12 cursor-pointer items-center justify-between text-[15px] font-bold text-ink">
                {p.name} <span className={p.rows.length ? "" : "text-ink-mute"}>{total(p.rows)}</span>
              </summary>
              {p.rows.length ? list(p.rows) : <p className="pb-3 text-sm text-ink-soft">No time on this day.</p>}
            </details>
          ))}
        </section>
      ) : null}

      {form ? (
        <Sheet title={form.entry ? "Edit time" : "New time entry"} onClose={close}>
          <Field label="Team member">
            <select value={form.memberId} onChange={(e) => set({ memberId: e.target.value })} className={inputClass}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          {form.entry ? null : (
            <Field label="Job or category">
              <select value={form.target} onChange={(e) => set({ target: e.target.value })} className={inputClass}>
                {TIME_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                {jobs.map((j) => <option key={j.id} value={`job:${j.id}`}>{j.label}</option>)}
              </select>
            </Field>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Date">
              <input type="date" value={form.date} onClick={openPicker} onChange={(e) => set({ date: e.target.value })} className={inputClass} />
            </Field>
            <div className="text-sm font-bold text-ink">
              <span className="mb-1 block">Start time</span>
              <TimeField ariaLabel="Start time" value={form.start} onChange={(start) => set({ start })} className={inputClass} />
            </div>
          </div>
          {form.entry && !form.entry.endedAt ? (
            <p className="text-sm text-ink-soft">This timer is still running.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Hours">
                <input type="number" inputMode="numeric" min={0} max={24} value={form.hours} onChange={(e) => set({ hours: e.target.value })} className={inputClass} />
              </Field>
              <Field label="Minutes">
                <input type="number" inputMode="numeric" min={0} max={59} value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} className={inputClass} />
              </Field>
            </div>
          )}
          <Field label="Notes">
            <textarea value={form.notes} onChange={(e) => set({ notes: e.target.value })} rows={2} maxLength={2000} className={areaClass} />
          </Field>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending} onClick={save} className={primaryButton}>{pending ? "Saving…" : "Save"}</button>
          {form.entry ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                const id = form.entry?.id;
                if (id && window.confirm("Delete this time entry?")) run(() => deleteTimeEntryAction(id));
              }}
              className="h-11 w-full text-sm font-bold text-rose-700"
            >
              Delete
            </button>
          ) : null}
        </Sheet>
      ) : null}
    </div>
  );
}
