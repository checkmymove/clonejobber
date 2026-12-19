"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/**
 * Pop-up that edits one record of a list (a time entry, an expense): opens from a click on
 * its row, Enter or Save submits, Esc, Cancel or a click outside closes without saving.
 * Only render it after a user action: it portals to document.body.
 */
export function EditDialog({
  eyebrow,
  title,
  error,
  pending,
  onSave,
  onClose,
  footerStart,
  children,
}: {
  /** Left of Cancel/Save, e.g. a Delete button. */
  footerStart?: ReactNode;
  eyebrow: string;
  title: string;
  error: string | null;
  pending: boolean;
  onSave: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const before = document.activeElement;
    panelRef.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || pending) return;
      // An open time picker takes the first Esc for itself.
      if (panelRef.current?.querySelector('[aria-expanded="true"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  return createPortal(
    // The overlay scrolls, not the panel, so a time picker isn't cut at the panel's edge.
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#123035]/45">
      <div
        className="grid min-h-full place-items-center p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !pending) onClose();
        }}
      >
        <form
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${eyebrow}: ${title}`}
          tabIndex={-1}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!pending) onSave();
          }}
          className="w-full max-w-[560px] rounded-2xl bg-white p-5 shadow-2xl outline-none sm:p-6"
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-mute">{eyebrow}</p>
              <h2 className="mt-0.5 truncate text-xl font-extrabold tracking-tight text-ink">{title}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={pending}
              aria-label="Close"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-cream disabled:opacity-50"
            >
              <X size={20} />
            </button>
          </div>

          {children}

          {error ? (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
              {error}
            </p>
          ) : null}
          <div className="mt-5 flex items-center justify-end gap-2">
            {footerStart ? <div className="mr-auto">{footerStart}</div> : null}
            <button
              type="button"
              onClick={onClose}
              disabled={pending}
              className="h-10 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-cream"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="h-10 rounded-xl bg-[#13213d] px-5 text-sm font-semibold text-white hover:bg-[#1e3a5f] disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
