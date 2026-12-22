"use client";

import { useState } from "react";
import { DayMap, type DayPin } from "@/components/app/day-map";

/** Schedule › Map: tapping a pin brings its card up under the map. */
export function ScheduleMap({ pins, cards }: { pins: DayPin[]; cards: { id: string; card: React.ReactNode }[] }) {
  const [active, setActive] = useState<string | null>(null);
  const shown = active ? cards.filter((c) => c.id === active) : cards;
  return (
    <>
      <DayMap pins={pins} active={active} onSelect={setActive} className="h-[45dvh] w-full overflow-hidden rounded-2xl border border-line" />
      {active ? (
        <button type="button" onClick={() => setActive(null)} className="mt-2 min-h-11 text-sm font-bold text-accent">
          Show all visits
        </button>
      ) : null}
      <div className="mt-3 space-y-3">{shown.map((c) => <div key={c.id}>{c.card}</div>)}</div>
    </>
  );
}
