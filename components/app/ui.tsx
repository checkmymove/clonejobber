"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, X } from "lucide-react";

export { areaClass, inputClass, outlineButton, primaryButton } from "@/components/app/styles";

export function Box({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">{title}</h2>
        {action}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

export function PageTitle({ title, subtitle, back }: { title: string; subtitle?: string; back: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <Link href={back} aria-label="Back" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-card text-ink">
        <ArrowLeft size={18} />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="text-xl font-extrabold tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="text-sm font-semibold text-ink-soft">{subtitle}</p> : null}
      </div>
    </div>
  );
}

/** Label over a control; a div, because some controls (TimeField) are groups of buttons. */
export function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="text-sm font-bold text-ink">
      <label className="block">
        <span className="mb-1 block">{label}</span>
        {children}
      </label>
      {error ? <p className="mt-1 text-xs font-semibold text-rose-700">{error}</p> : null}
    </div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">
      {children}
    </p>
  ) : null;
}

/** Panel that slides over the page from the bottom, as phone apps do. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] md:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-m-1 grid h-10 w-10 place-items-center rounded-xl text-ink-soft">
            <X size={20} />
          </button>
        </div>
        <div className="space-y-3">{children}</div>
      </div>
    </div>
  );
}

/** Runs an action and turns a lost connection into a message instead of a blank page. */
export async function attempt<T extends { ok: boolean; message?: string }>(
  run: () => Promise<T>,
): Promise<T | { ok: false; message: string }> {
  try {
    return await run();
  } catch {
    return { ok: false, message: "No connection. Nothing was lost: check your signal and try again." };
  }
}
