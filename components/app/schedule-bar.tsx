"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, SlidersHorizontal } from "lucide-react";
import { openPicker } from "@/components/date-field";
import { VIEWS, scheduleHref, type ScheduleView } from "@/lib/app/schedule-view";
import { Sheet, inputClass, outlineButton, primaryButton } from "@/components/app/ui";

/** Month button that opens the calendar, and View Options: the view and, for managers, whose visits. */
export function ScheduleBar({
  day,
  month,
  view,
  people,
  selected,
}: {
  day: string;
  month: string;
  view: ScheduleView;
  /** Empty for a collaborator: no filter. */
  people: { id: string; name: string }[];
  /** Null: everyone. */
  selected: string[] | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [nextView, setNextView] = useState(view);
  const [chosen, setChosen] = useState<string[]>(selected ?? people.map((p) => p.id));
  const [search, setSearch] = useState("");
  const close = useCallback(() => setOpen(false), []);
  const all = chosen.length === people.length;

  return (
    <div className="flex items-center justify-between gap-2">
      <label className="relative flex min-h-11 items-center gap-2 text-xl font-extrabold text-ink">
        {month} <CalendarDays size={18} className="text-accent" aria-hidden />
        <input
          type="date"
          value={day}
          aria-label="Choose a date"
          onClick={openPicker}
          onChange={(e) => e.target.value && router.push(scheduleHref(e.target.value, view, selected))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <button
        type="button"
        onClick={() => {
          setNextView(view);
          setChosen(selected ?? people.map((p) => p.id));
          setOpen(true);
        }}
        className="flex h-11 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm font-bold text-ink"
      >
        <SlidersHorizontal size={16} aria-hidden /> View{selected ? ` · ${selected.length}` : ""}
      </button>
      {open ? (
        <Sheet title="View Options" onClose={close}>
          <div role="radiogroup" aria-label="View" className="grid grid-cols-3 gap-2">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                role="radio"
                aria-checked={nextView === v.key}
                onClick={() => setNextView(v.key)}
                className={`h-12 rounded-xl border text-[15px] font-bold ${nextView === v.key ? "border-accent bg-accent-soft text-accent" : "border-line text-ink"}`}
              >
                {v.label}
              </button>
            ))}
          </div>
          {people.length ? (
            <fieldset>
              <div className="flex items-center justify-between">
                <legend className="float-left text-sm font-extrabold text-ink">Team Members</legend>
                <button type="button" onClick={() => setChosen(all ? [] : people.map((p) => p.id))} className="min-h-11 text-sm font-bold text-accent">
                  {all ? "Clear all" : "Select all"}
                </button>
              </div>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search team members" className={inputClass} />
              {people
                .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
                .map((p) => (
                  <label key={p.id} className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                    <input
                      type="checkbox"
                      checked={chosen.includes(p.id)}
                      onChange={(e) => setChosen(e.target.checked ? [...chosen, p.id] : chosen.filter((id) => id !== p.id))}
                      className="h-5 w-5 accent-[#2f7d3b]"
                    />
                    {p.name}
                  </label>
                ))}
            </fieldset>
          ) : null}
          <button
            type="button"
            disabled={people.length > 0 && chosen.length === 0}
            onClick={() => {
              setOpen(false);
              router.push(scheduleHref(day, nextView, people.length === 0 || all ? null : chosen));
            }}
            className={primaryButton}
          >
            Apply
          </button>
          <button type="button" onClick={close} className={outlineButton}>Cancel</button>
        </Sheet>
      ) : null}
    </div>
  );
}
