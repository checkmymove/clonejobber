"use client";

import { useRef } from "react";

/** The day's cards side by side on Home, opening on the next visit still to do. */
export function DayCarousel({ first, children }: { first: number; children: React.ReactNode[] }) {
  const placed = useRef(false);
  const attach = (el: HTMLUListElement | null) => {
    if (!el || placed.current) return;
    placed.current = true;
    const card = el.children[first] as HTMLElement | undefined;
    if (card) el.scrollLeft = card.offsetLeft - el.offsetLeft;
  };
  return (
    <ul ref={attach} className="-mx-4 mt-3 flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
      {children.map((card, i) => (
        <li key={i} className="w-[86%] max-w-sm shrink-0 snap-center">
          {card}
        </li>
      ))}
    </ul>
  );
}
