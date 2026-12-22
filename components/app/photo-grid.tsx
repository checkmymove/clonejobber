"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText, X } from "lucide-react";

export type AppFile = { href: string; name: string; image: boolean };

/** Thumbnails that open full screen; documents open in their own tab. */
export function PhotoGrid({ files, small = false }: { files: AppFile[]; small?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const images = files.filter((f) => f.image);
  const documents = files.filter((f) => !f.image);
  const move = (by: number) => setOpen((i) => (i === null ? i : (i + by + images.length) % images.length));
  return (
    <>
      <div className={`grid gap-2 ${small ? "grid-cols-4 md:grid-cols-6" : "grid-cols-3 md:grid-cols-5"}`}>
        {images.map((f, i) => (
          <button key={f.href} type="button" onClick={() => setOpen(i)} aria-label={`Open ${f.name}`} className="aspect-square overflow-hidden rounded-xl border border-line bg-stone-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.href} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {documents.length ? (
        <ul className="mt-2 space-y-2">
          {documents.map((f) => (
            <li key={f.href}>
              <a href={f.href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink">
                <FileText size={16} aria-hidden /> <span className="truncate">{f.name}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {open !== null && images[open] ? (
        <div role="dialog" aria-modal="true" aria-label={images[open].name} className="fixed inset-0 z-[60] flex items-center justify-center bg-black" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[open].href} alt={images[open].name} className="max-h-full max-w-full object-contain" />
          <button type="button" aria-label="Close" className="absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] grid h-11 w-11 place-items-center rounded-full bg-black/60 text-white">
            <X size={22} />
          </button>
          {images.length > 1 ? (
            <>
              <button type="button" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); move(-1); }} className="absolute left-3 grid h-11 w-11 place-items-center rounded-full bg-black/60 text-white">
                <ChevronLeft size={22} />
              </button>
              <button type="button" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); move(1); }} className="absolute right-3 grid h-11 w-11 place-items-center rounded-full bg-black/60 text-white">
                <ChevronRight size={22} />
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
