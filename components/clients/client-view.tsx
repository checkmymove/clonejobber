"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startNavigationProgress } from "@/components/navigation-progress";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/cn";

// Building blocks of the client page, modelled on Jobber's client view:
// dialogs opened from icon buttons, pop-over menus and filter chips.

export const JB = {
  ink: "text-[#032b3a]",
  text: "text-[#233d48]",
  soft: "text-[#49646f]",
  line: "border-[#dadfe2]",
  green: "#388523",
};

/** Square 40px outlined button with a green glyph (Jobber's "+" on cards). */
export const iconButton =
  "grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#dadfe2] bg-white text-[#388523] hover:bg-[#f4f6f6]";
/** Same size, no border (pencil, map pin, more). */
export const ghostButton =
  "grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[#233d48] hover:bg-[#eef1f2]";

// ------------------------------------------------------------------ dialog

const CloseCtx = createContext<() => void>(() => {});

/** Lets a form inside a dialog close it once its action succeeds. */
export function useCloseDialog() {
  return useContext(CloseCtx);
}

/** Calls the dialog's close after an action returns ok (not on the initial state). */
export function useCloseOnSuccess(state: { ok: boolean }) {
  const close = useCloseDialog();
  const first = useRef(state);
  useEffect(() => {
    if (state !== first.current && state.ok) close();
  }, [state, close]);
}

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-[#032b3a]/30 p-4 sm:p-10"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "w-full rounded-xl border border-[#dadfe2] bg-white p-6 shadow-[0_8px_32px_rgba(3,43,58,0.18)] sm:p-8",
          wide ? "max-w-5xl" : "max-w-2xl",
        )}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className={cn("text-[26px] font-extrabold leading-tight", JB.ink)}>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className={ghostButton}>
            <X size={22} />
          </button>
        </div>
        <CloseCtx.Provider value={onClose}>{children}</CloseCtx.Provider>
      </div>
    </div>
  );
}

/** A button that opens `children` in a dialog. */
export function DialogButton({
  title,
  label,
  ariaLabel,
  className,
  wide,
  children,
}: {
  title: string;
  label: ReactNode;
  ariaLabel?: string;
  className?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-label={ariaLabel} className={className} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open ? (
        <Modal title={title} wide={wide} onClose={() => setOpen(false)}>
          {children}
        </Modal>
      ) : null}
    </>
  );
}

// -------------------------------------------------------------------- menu

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export interface MenuItem {
  label: string;
  href?: string;
  external?: boolean;
  icon?: ReactNode;
  /** Opens this content in a dialog instead of navigating. */
  dialog?: { title: string; content: ReactNode; wide?: boolean };
  onSelect?: () => void;
  danger?: boolean;
}

export function MenuButton({
  label,
  ariaLabel,
  className,
  items,
  align = "right",
  heading,
}: {
  label: ReactNode;
  ariaLabel?: string;
  className?: string;
  items: MenuItem[];
  align?: "left" | "right";
  heading?: string;
}) {
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<MenuItem["dialog"] | null>(null);
  const ref = useOutside(open, () => setOpen(false));
  const itemCls = cn(
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[15px] font-medium hover:bg-[#f4f6f6]",
    JB.ink,
  );
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        className={className}
        onClick={() => setOpen((o) => !o)}
      >
        {label}
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            "absolute top-12 z-50 min-w-[220px] rounded-xl border border-[#dadfe2] bg-white p-2 shadow-[0_8px_24px_rgba(3,43,58,0.16)]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          {heading ? <p className={cn("px-3 pb-1 pt-2 text-sm font-bold", JB.soft)}>{heading}</p> : null}
          {items.map((it) =>
            it.href ? (
              it.external ? (
                <a key={it.label} role="menuitem" href={it.href} target="_blank" rel="noreferrer" className={itemCls}>
                  {it.icon}
                  {it.label}
                </a>
              ) : (
                <Link key={it.label} role="menuitem" href={it.href} className={itemCls} onClick={() => setOpen(false)}>
                  {it.icon}
                  {it.label}
                </Link>
              )
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                className={cn(itemCls, it.danger && "text-rose-700")}
                onClick={() => {
                  setOpen(false);
                  if (it.dialog) setDialog(it.dialog);
                  it.onSelect?.();
                }}
              >
                {it.icon}
                {it.label}
              </button>
            ),
          )}
        </div>
      ) : null}
      {dialog ? (
        <Modal title={dialog.title} wide={dialog.wide} onClose={() => setDialog(null)}>
          {dialog.content}
        </Modal>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------- chips

/** Pill filter ("Status | Active"): filled when it narrows the list. */
export function ChipSelect({
  label,
  value,
  options,
  active,
}: {
  label: string;
  value: string;
  options: { label: string; href: string; selected: boolean }[];
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm",
          JB.ink,
          active ? "border-transparent bg-[#dcdad5]" : "border-[#dadfe2] bg-white hover:bg-[#f4f6f6]",
        )}
      >
        <span className="font-medium">{label}</span>
        <span className="h-4 w-px bg-[#032b3a]" aria-hidden />
        <span>{value}</span>
        <ChevronDown size={16} className="-mr-1 opacity-70" />
      </button>
      {open ? (
        <ul
          role="listbox"
          className="absolute left-0 top-12 z-50 min-w-[200px] rounded-xl border border-[#dadfe2] bg-white p-2 shadow-[0_8px_24px_rgba(3,43,58,0.16)]"
        >
          {options.map((o) => (
            <li key={o.label} role="option" aria-selected={o.selected}>
              <Link
                href={o.href}
                scroll={false}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-[15px] hover:bg-[#f4f6f6]",
                  JB.ink,
                  o.selected && "font-bold",
                )}
              >
                {o.label}
                {o.selected ? <Check size={16} className="text-[#388523]" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Multi-select pill ("Source +"), as Jobber's Files and media filters. */
export function ChipMulti({
  label,
  heading,
  options,
  allHref,
  clearHref,
}: {
  label: string;
  heading: string;
  /** `href` is the URL with this option toggled. */
  options: { value: string; label: string; icon?: ReactNode; selected: boolean; href: string }[];
  allHref: string;
  clearHref: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const selected = options.filter((o) => o.selected);
  const everything = selected.length === options.length;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm",
          JB.ink,
          selected.length ? "border-transparent bg-[#dcdad5]" : "border-[#dadfe2] bg-white hover:bg-[#f4f6f6]",
        )}
      >
        <span className="font-medium">{label}</span>
        {selected.length ? (
          <>
            <span className="h-4 w-px bg-[#032b3a]" aria-hidden />
            <span>{selected.length === 1 ? selected[0].label : `${selected.length} selected`}</span>
          </>
        ) : (
          <span className="text-lg leading-none">+</span>
        )}
      </button>
      {open ? (
        <div className="absolute left-0 top-12 z-50 w-[300px] rounded-xl border border-[#dadfe2] bg-white p-3 shadow-[0_8px_24px_rgba(3,43,58,0.16)]">
          <div className="mb-1 flex items-center justify-between px-2 py-1">
            <p className={cn("text-[15px] font-bold", JB.ink)}>{heading}</p>
            <Link
              href={everything ? clearHref : allHref}
              scroll={false}
              className="text-sm font-semibold text-[#388523] underline underline-offset-4"
            >
              {everything ? "Clear" : "Select all"}
            </Link>
          </div>
          {options.map((o) => (
            <Link
              key={o.value}
              href={o.href}
              scroll={false}
              role="option"
              aria-selected={o.selected}
              className={cn("flex items-center gap-3 rounded-lg px-2 py-2.5 text-[15px] hover:bg-[#f4f6f6]", JB.ink)}
            >
              {o.icon}
              <span className="flex-1">{o.label}</span>
              <span
                className={cn(
                  "grid h-5 w-5 place-items-center rounded border-2",
                  o.selected ? "border-[#388523] bg-[#388523] text-white" : "border-[#dadfe2]",
                )}
              >
                {o.selected ? <Check size={14} strokeWidth={3} /> : null}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// --------------------------------------------------------------- expandable

/** Collapsed text that opens on click (Jobber's "Read more…"). */
export function ReadMore({ text, lines = 3 }: { text: string; lines?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 90;
  return (
    <div className={cn("text-sm", JB.text)}>
      <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere]", !open && long && "line-clamp-3")} style={!open && long ? { WebkitLineClamp: lines } : undefined}>
        {text}
      </p>
      {long ? (
        <button type="button" onClick={() => setOpen((o) => !o)} className="mt-0.5 text-sm font-semibold text-[#388523] hover:underline">
          {open ? "Show less" : "Read more…"}
        </button>
      ) : null}
    </div>
  );
}

/** Native select that navigates ("50 per page"). */
export function LinkSelect({
  value,
  options,
  ariaLabel,
}: {
  value: string;
  options: { value: string; href: string }[];
  ariaLabel: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => {
        const o = options.find((x) => x.value === e.target.value);
        if (!o) return;
        startNavigationProgress(o.href);
        router.push(o.href, { scroll: false });
      }}
      className="h-9 rounded-lg border border-[#dadfe2] bg-white px-3 text-sm text-[#032b3a] outline-none focus:border-[#388523]"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.value}
        </option>
      ))}
    </select>
  );
}
