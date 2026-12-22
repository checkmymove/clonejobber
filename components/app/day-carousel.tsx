"use client";

import { useRef, useState } from "react";
import { DayMap, type DayPin } from "@/components/app/day-map";

/** Home's map with the day's cards side by side: moving to a card takes the map to its visit. */
export function DayCarousel({
  pins,
  first,
  ids,
  children,
}: {
  pins: DayPin[];
  /** Card shown first: the next visit still to do. */
  first: string | null;
  ids: string[];
  children: React.ReactNode[];
}) {
  const row = useRef<HTMLUListElement | null>(null);
  const [active, setActive] = useState(first);

  const attach = (el: HTMLUListElement | null) => {
    if (el && !row.current && first) {
      const card = el.children[ids.indexOf(first)] as HTMLElement | undefined;
      if (card) el.scrollLeft = card.offsetLeft - el.offsetLeft;
    }
    row.current = el;
  };

  const onScroll = () => {
    const el = row.current;
    if (!el) return;
    const middle = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let gap = Infinity;
    [...el.children].slice(0, ids.length).forEach((child, i) => {
      const card = child as HTMLElement;
      const distance = Math.abs(card.offsetLeft - el.offsetLeft + card.offsetWidth / 2 - middle);
      if (distance < gap) [gap, best] = [distance, i];
    });
    if (ids[best] && ids[best] !== active) setActive(ids[best]);
  };

  const select = (id: string) => {
    setActive(id);
    (row.current?.children[ids.indexOf(id)] as HTMLElement | undefined)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };

  return (
    <>
      {pins.length ? (
        <DayMap pins={pins} active={active} onSelect={select} className="mt-3 h-64 w-full overflow-hidden rounded-2xl border border-line md:h-80" />
      ) : null}
      <ul ref={attach} onScroll={onScroll} className="-mx-4 mt-3 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {children.map((card, i) => (
          <li key={ids[i] ?? `extra-${i}`} className="w-[86%] max-w-sm shrink-0 snap-center">
            {card}
          </li>
        ))}
      </ul>
    </>
  );
}
