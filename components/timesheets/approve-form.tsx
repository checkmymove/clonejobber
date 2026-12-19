"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { inlineField } from "@/components/inline-edit-card";
import { Avatar } from "@/components/team/team-ui";
import { cn } from "@/lib/cn";
import { addDays } from "@/lib/schedule/dates";
import { approveTimesheetsAction } from "@/lib/team/actions";
import type { ApprovalPerson, DayTotal } from "@/lib/team/timesheets";
import { approvalLimit, defaultApproveTo, formatHoursClock, groupDaysByWeek, secondsUntil } from "@/lib/team/time";

const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const slash = (iso: string) => iso.split("-").reverse().join("/");

function dayCount(from: string, to: string): number {
  return Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);
}

/** Date input plus Jobber's slider, from the oldest day listed to the last one allowed. */
export function DateSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min: string;
  max: string;
  onChange: (iso: string) => void;
}) {
  const span = Math.max(0, dayCount(min, max));
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-sm font-bold text-ink">{label}</span>
        <input
          type="date"
          value={value}
          max={max}
          onClick={openPicker}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className={inlineField}
        />
      </label>
      {span > 0 ? (
        <input
          type="range"
          aria-label={`${label} slider`}
          min={0}
          max={span}
          value={Math.min(span, Math.max(0, dayCount(min, value)))}
          onChange={(e) => onChange(addDays(min, Number(e.target.value)))}
          className="mt-3 w-full accent-[#2f7d3b]"
        />
      ) : null}
      <p className="mt-1 text-xs text-ink-mute">{slash(value)}</p>
    </div>
  );
}

/** Days grouped by week ("Nov 8"), weekday and hours; days after `until` are faded. */
export function DayHoursList({
  days,
  until,
  weekStartDay,
  showStatus = false,
}: {
  days: DayTotal[];
  until: string;
  weekStartDay: number;
  showStatus?: boolean;
}) {
  const weeks = groupDaysByWeek(days, weekStartDay);
  return (
    <table className="w-full text-sm tabular-nums">
      <tbody>
        {weeks.flatMap((w) =>
          w.days.map((d, i) => (
            <tr key={d.day} className={cn("border-t border-line", d.day <= until ? "bg-[#f4f2ec]" : "opacity-50")}>
              <td className="w-[28%] px-3 py-2 font-bold text-ink">{i === 0 ? monthDay.format(at(w.week)) : ""}</td>
              <td className="px-3 py-2 text-ink">
                {weekday.format(at(d.day))}
                {i > 0 || w.week !== d.day ? <span className="ml-1 text-xs text-ink-mute">{monthDay.format(at(d.day))}</span> : null}
              </td>
              <td className="px-3 py-2 text-right text-ink">{formatHoursClock(d.seconds)}</td>
              {showStatus ? (
                <td className="w-10 px-2 py-2 text-right">
                  {d.approved ? (
                    <CheckCircle2 size={18} className="inline text-emerald-600" aria-label="Approved" />
                  ) : (
                    <AlertCircle size={18} className="inline text-orange-500" aria-label="Not approved" />
                  )}
                </td>
              ) : null}
            </tr>
          )),
        )}
      </tbody>
    </table>
  );
}

/** Jobber "Logged hours awaiting approval": approve the ticked people's hours up to a day. */
export function ApproveForm({
  today,
  weekStartDay,
  people,
  idle,
}: {
  today: string;
  weekStartDay: number;
  people: ApprovalPerson[];
  idle: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>(people.map((p) => p.id));
  const oldest = useMemo(
    () => people.filter((p) => picked.includes(p.id)).flatMap((p) => p.days.map((d) => d.day)).sort()[0] ?? null,
    [people, picked],
  );
  const firstDay = people.flatMap((p) => p.days.map((d) => d.day)).sort()[0] ?? today;
  const [until, setUntil] = useState(() => defaultApproveTo(oldest, today));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const tooLong = oldest ? until > approvalLimit(oldest) : false;
  const totalSelected = people.filter((p) => picked.includes(p.id)).reduce((s, p) => s + secondsUntil(p.days, until), 0);

  const approve = async () => {
    setPending(true);
    setMessage(null);
    const result = await approveTimesheetsAction(picked, until);
    setPending(false);
    if (!result.ok) return setMessage({ ok: false, text: result.message ?? "Could not approve." });
    setMessage({ ok: true, text: `Approved ${result.count ?? 0} time ${result.count === 1 ? "entry" : "entries"}.` });
    router.refresh();
  };

  if (people.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-card px-6 py-10 text-center">
        <CheckCircle2 size={28} className="mx-auto text-emerald-600" />
        <p className="mt-2 font-bold text-ink">No logged hours awaiting approval</p>
        <p className="mt-1 text-sm text-ink-soft">New time entries appear here once their clock is stopped.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,640px)_1fr]">
      <div className="space-y-4">
        {tooLong ? (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle size={18} /> You can approve up to 3 months at a time. Select a shorter date range to continue.
          </p>
        ) : null}
        {message ? (
          <p role="status" className={cn("rounded-xl px-4 py-3 text-sm font-semibold", message.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800")}>
            {message.text}
          </p>
        ) : null}

        <div className="rounded-2xl border border-line bg-card p-5">
          <h2 className="mb-3 text-xl font-bold text-ink">Logged hours awaiting approval</h2>
          <DateSlider label="Approve to" value={until} min={firstDay} max={today} onChange={setUntil} />
        </div>

        {people.map((p) => {
          const on = picked.includes(p.id);
          return (
            <div key={p.id} className="overflow-hidden rounded-2xl border border-line bg-card">
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p.id] : s.filter((id) => id !== p.id)))}
                  className="h-4 w-4 accent-[#2f7d3b]"
                />
                <Avatar id={p.id} name={p.name} size={28} />
                <span className="flex-1 text-ink">{p.name}</span>
                <span className="font-bold tabular-nums text-ink">{formatHoursClock(secondsUntil(p.days, until))}</span>
              </label>
              <div className={cn("max-h-80 overflow-y-auto", !on && "opacity-50")}>
                <DayHoursList days={p.days} until={until} weekStartDay={weekStartDay} />
              </div>
            </div>
          );
        })}

        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">
            {picked.length} selected · <span className="font-bold text-ink">{formatHoursClock(totalSelected)}</span> to approve
          </p>
          <button
            type="button"
            onClick={() => void approve()}
            disabled={pending || tooLong || picked.length === 0 || totalSelected === 0}
            className="h-11 rounded-xl bg-accent px-6 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {pending ? "Approving…" : "Approve"}
          </button>
        </div>
      </div>

      {idle.length ? (
        <div>
          <h2 className="text-xl font-bold text-ink">No logged hours awaiting approval for:</h2>
          <ul className="mt-2 space-y-1 text-sm text-ink-soft">
            {idle.map((m) => (
              <li key={m.id}>{m.name}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
