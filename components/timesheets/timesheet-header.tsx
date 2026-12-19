"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EditDialog } from "@/components/edit-dialog";
import { inlineField } from "@/components/inline-edit-card";
import { cn } from "@/lib/cn";
import { saveTimesheetSettingsAction } from "@/lib/team/actions";
import type { DurationFormat } from "@/lib/team/time";

const TABS = [
  { key: "sheets", href: "/horas", label: "Timesheets" },
  { key: "approve", href: "/horas/aprovar", label: "Approve timesheets" },
  { key: "payroll", href: "/horas/payroll", label: "Confirm payroll" },
] as const;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Jobber Timesheets header: title, Settings and the three tabs. */
export function TimesheetHeader({
  tab,
  settings,
}: {
  tab: (typeof TABS)[number]["key"];
  settings: { durationFormat: DurationFormat; weekStartDay: number };
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]">Timesheets</h1>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-accent hover:bg-cream"
        >
          Settings
        </button>
      </div>
      <nav className="mt-3 flex gap-6 overflow-x-auto border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            className={cn(
              "-mb-px whitespace-nowrap border-b-[3px] px-1 pb-2.5 text-[15px] font-semibold",
              t.key === tab ? "border-accent text-ink" : "border-transparent text-ink-soft hover:text-ink",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {open ? <SettingsDialog settings={settings} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

/** Jobber Timesheets › Settings › Display: duration total format and the day the pay period starts. */
function SettingsDialog({
  settings,
  onClose,
}: {
  settings: { durationFormat: DurationFormat; weekStartDay: number };
  onClose: () => void;
}) {
  const router = useRouter();
  const [format, setFormat] = useState<DurationFormat>(settings.durationFormat);
  const [startDay, setStartDay] = useState(settings.weekStartDay);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setPending(true);
    setError(null);
    const result = await saveTimesheetSettingsAction({ durationFormat: format, weekStartDay: startDay });
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Could not save the settings.");
    onClose();
    router.refresh();
  };

  return (
    <EditDialog eyebrow="Settings" title="Display" error={error} pending={pending} onSave={() => void save()} onClose={onClose}>
      <p className="text-sm font-bold text-ink">Duration total format</p>
      <p className="mb-2 text-xs text-ink-mute">This will apply only to duration totals.</p>
      <div className="space-y-1.5">
        {(
          [
            ["hours_minutes", "Hours and minutes (8h 15m)"],
            ["decimal", "Hours (8.25 hrs)"],
          ] as const
        ).map(([value, text]) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="radio" name="duration-format" checked={format === value} onChange={() => setFormat(value)} />
            {text}
          </label>
        ))}
      </div>
      <p className="mt-5 text-sm font-bold text-ink">Pay period</p>
      <p className="mb-2 text-xs text-ink-mute">Select the day your payroll period starts. Weeks in Timesheets start on this day.</p>
      <select value={startDay} onChange={(e) => setStartDay(Number(e.target.value))} className={inlineField}>
        {WEEKDAYS.map((d, i) => (
          <option key={d} value={i}>
            {d}
          </option>
        ))}
      </select>
    </EditDialog>
  );
}
