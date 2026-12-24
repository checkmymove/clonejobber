"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { DirectionsLink } from "@/components/app/directions-link";
import { OnMyWay, type OnMyWayContact } from "@/components/app/on-my-way";
import type { AppStop } from "@/lib/app/queries";

const hasAccess = (s: AppStop) => Boolean(s.floor || s.parking || s.bedrooms !== null || s.lift !== null);

/** Collection or Delivery box: address and Directions always shown; a tap opens floor, lift and parking. */
export function StopsBox({
  title,
  stops,
  note,
  onMyWay,
}: {
  title: string;
  stops: AppStop[];
  note?: string;
  /** Who gets the "On My Way" text; without it there is no such button. */
  onMyWay?: OnMyWayContact;
}) {
  const [open, setOpen] = useState(false);
  const expandable = stops.some(hasAccess);

  function onBoxClick(event: React.MouseEvent) {
    if (expandable && !(event.target as HTMLElement).closest("a, button")) setOpen((v) => !v);
  }

  return (
    <section onClick={onBoxClick} className={`rounded-2xl border border-line bg-card p-4 ${expandable ? "cursor-pointer" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">{title}</h2>
        {expandable ? (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} ${title.toLowerCase()} details`}
            className="-m-2 grid h-9 w-9 place-items-center rounded-lg text-ink-soft"
          >
            <ChevronDown size={18} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
          </button>
        ) : null}
      </div>
      {stops.length === 0 ? <p className="mt-2 text-sm text-ink-soft">No address yet.</p> : null}
      <div className="mt-2 space-y-4">
        {stops.map((s, i) => (
          <div key={i}>
            <p className="text-[15px] font-semibold text-ink">
              {stops.length > 1 ? `${i + 1}. ` : ""}
              {s.address}
            </p>
            {open && hasAccess(s) ? (
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 text-sm text-ink">
                <dt className="font-bold">Floor</dt>
                <dd>{s.floor || "—"}</dd>
                <dt className="font-bold">Lift</dt>
                <dd>{s.lift === null ? "—" : s.lift ? "Yes" : "No"}</dd>
                <dt className="font-bold">Parking</dt>
                <dd>{s.parking || "—"}</dd>
                <dt className="font-bold">Bedrooms</dt>
                <dd>{s.bedrooms ?? "—"}</dd>
              </dl>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <DirectionsLink address={s.address} place={s.place} />
              {onMyWay ? <OnMyWay contact={onMyWay} /> : null}
            </div>
          </div>
        ))}
      </div>
      {note ? (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="text-[13px] font-extrabold text-ink-soft">Instructions</h3>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{note}</p>
        </div>
      ) : null}
    </section>
  );
}
