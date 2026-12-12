"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, X } from "lucide-react";
import type { FunnelMediaItem, MediaStage } from "@/lib/funnel/media";

const STAGES: { stage: MediaStage; label: string }[] = [
  { stage: "request", label: "Request" },
  { stage: "quote", label: "Quote" },
  { stage: "job", label: "Job" },
];

/**
 * Collapsible right-hand column with the photos from earlier funnel stages
 * (client uploads on the request, images attached when request/quote/job were sent).
 */
export function MediaSidebar({
  media,
  defaultOpen = media.length > 0,
}: {
  media: FunnelMediaItem[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [viewing, setViewing] = useState<number | null>(null);

  return (
    <aside
      className={`h-fit shrink-0 rounded-2xl border border-[#d5dde1] bg-white xl:sticky xl:top-[calc(var(--shell-top,76px)+12px)] ${
        open ? "w-full p-4 lg:w-[300px]" : "w-12 p-1.5"
      }`}
    >
      <div className={`flex items-start gap-3 ${open ? "justify-between" : "flex-col items-center"}`}>
        {open ? (
          <h2 className="text-[20px] font-bold text-[#042b3c]">
            Media <span className="text-base font-semibold text-[#5d6f78]">({media.length})</span>
          </h2>
        ) : null}
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Hide media" : "Show media"}
          onClick={() => setOpen((value) => !value)}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#d5dde1] text-[#042b3c] hover:bg-[#f7f8f8]"
        >
          <ChevronRight size={18} className={open ? "" : "rotate-180"} />
        </button>
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            title="Show media"
            className="flex flex-col items-center gap-1 pb-1 text-[#5d6f78] hover:text-[#042b3c]"
          >
            <ImageIcon size={18} aria-hidden />
            <span className="text-xs font-bold">{media.length}</span>
          </button>
        ) : null}
      </div>

      {open ? (
        media.length === 0 ? (
          <p className="mt-4 text-sm text-[#5d6f78]">No photos from the request, quote or job yet.</p>
        ) : (
          <div className="mt-4 space-y-5">
            {STAGES.map(({ stage, label }) => {
              const items = media
                .map((item, index) => ({ item, index }))
                .filter(({ item }) => item.stage === stage);
              if (items.length === 0) return null;
              return (
                <section key={stage} className="space-y-2 border-t border-[#e6ebed] pt-4 first:border-t-0 first:pt-0">
                  <h3 className="text-sm font-bold text-[#042b3c]">
                    {label} <span className="font-semibold text-[#5d6f78]">· {items.length}</span>
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    {items.map(({ item, index }) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setViewing(index)}
                        title={`${item.name}${item.origin === "sent" ? " (sent by email)" : " (uploaded by client)"}`}
                        className="block overflow-hidden rounded-lg border border-line hover:ring-2 hover:ring-accent/40"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.url}
                          alt={item.name}
                          loading="lazy"
                          className="aspect-square w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : null}

      {viewing !== null && media[viewing] ? (
        <Lightbox media={media} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      ) : null}
    </aside>
  );
}

function Lightbox({
  media,
  index,
  onIndex,
  onClose,
}: {
  media: FunnelMediaItem[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const item = media[index];
  const step = useCallback(
    (delta: number) => onIndex((index + delta + media.length) % media.length),
    [index, media.length, onIndex],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, step]);

  const stageLabel = STAGES.find((s) => s.stage === item.stage)?.label ?? item.stage;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      className="fixed inset-0 z-50 flex flex-col bg-black/85 p-4"
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-3 text-white" onClick={(e) => e.stopPropagation()}>
        <p className="min-w-0 truncate text-sm">
          <span className="font-bold">{stageLabel}</span>
          <span className="text-white/70"> · {item.origin === "sent" ? "sent by email" : "uploaded by client"} · </span>
          {item.name}
          <span className="text-white/70"> · {index + 1}/{media.length}</span>
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10"
            aria-label="Open original"
          >
            <ExternalLink size={18} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center py-4">
        {media.length > 1 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              step(-1);
            }}
            className="absolute left-0 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Previous photo"
          >
            <ChevronLeft size={22} />
          </button>
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={item.url}
          alt={item.name}
          className="max-h-full max-w-full rounded-lg object-contain"
          onClick={(e) => e.stopPropagation()}
        />
        {media.length > 1 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              step(1);
            }}
            className="absolute right-0 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
            aria-label="Next photo"
          >
            <ChevronRight size={22} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
