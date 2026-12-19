"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Pencil, Trash2, X } from "lucide-react";
import type { PropertyContactInput } from "@/lib/properties/custom-fields";

export const line = "border-[#d5dde1]";
export const ink = "text-[#042b3c]";
export const group = `h-12 w-full border-0 bg-transparent px-3 text-[15px] ${ink} outline-none placeholder:text-[#667880]`;
export const solo = `h-11 w-full rounded-lg border ${line} bg-white px-3 text-[15px] ${ink} outline-none placeholder:text-[#667880] focus:border-[#388623] focus:ring-2 focus:ring-[#388623]/20`;
export const outlineBtn = `h-10 shrink-0 rounded-lg border ${line} bg-white px-4 text-[14px] font-bold text-[#388623] hover:bg-[#f2f8f0]`;

/** Enter saves the dialog it was typed in, never a form around it (quote, job, invoice). */
export function enterSaves(save: () => void, close: () => void) {
  return (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
      save();
    }
    if (e.key === "Escape") close();
  };
}

export function Shell({
  title,
  width,
  z,
  onClose,
  onKeyDown,
  children,
  footer,
}: {
  title: string;
  width: string;
  z: string;
  onClose: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div
      className={`fixed inset-0 ${z} flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={onKeyDown}
    >
      <div className={`w-full ${width} overflow-hidden rounded-2xl bg-white text-left shadow-2xl`}>
        <div className={`flex items-center justify-between border-b ${line} px-6 py-5`}>
          <h2 className={`text-[24px] font-extrabold ${ink}`}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-10 w-10 place-items-center rounded-xl hover:bg-[#f3f5f6]"
          >
            <X size={22} className={ink} />
          </button>
        </div>
        <div className="space-y-4 px-6 py-5">{children}</div>
        <div className={`flex items-center justify-end gap-2 border-t ${line} px-6 py-4`}>{footer}</div>
      </div>
    </div>
  );
}

export function FooterButtons({
  pending,
  label,
  onCancel,
  onSave,
}: {
  pending: boolean;
  label: string;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onCancel}
        className={`h-11 rounded-lg border ${line} bg-white px-4 text-[15px] font-semibold ${ink} hover:bg-[#f7f8f8]`}
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={onSave}
        className="h-11 rounded-lg bg-[#388623] px-4 text-[15px] font-bold text-white hover:bg-[#2f7220] disabled:opacity-60"
      >
        {pending ? "Saving…" : label}
      </button>
    </>
  );
}

export function ErrorText({ msg }: { msg?: string }) {
  return msg ? <p className="mt-1 text-[13px] font-semibold text-[#d34545]">{msg}</p> : null;
}

/** Collapsible grey panel, as Jobber's Property details / Property contacts. */
export function Panel({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl bg-[#f6f5f2]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex w-full items-center justify-between px-4 py-4 text-left text-[15px] font-bold ${ink}`}
      >
        {title}
        {open ? <ChevronUp size={18} className="text-[#388623]" /> : <ChevronDown size={18} className="text-[#388623]" />}
      </button>
      {open ? <div className="space-y-3 px-4 pb-4">{children}</div> : null}
    </div>
  );
}

const TITLES = ["No title", "Mr.", "Ms.", "Mrs.", "Miss.", "Dr."];

export const emptyContact: PropertyContactInput = {
  title: "No title",
  firstName: "",
  lastName: "",
  role: "",
  phone: "",
  email: "",
  isBilling: false,
};

export function contactName(c: PropertyContactInput) {
  return [c.title && c.title !== "No title" ? c.title : "", c.firstName, c.lastName].filter(Boolean).join(" ");
}

/** Jobber's "Add contact" for a property (tenant, concierge…). Also edits one already listed. */
export function ContactModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: PropertyContactInput;
  onClose: () => void;
  onSaved: (c: PropertyContactInput) => void;
}) {
  const [c, setC] = useState<PropertyContactInput>(initial ?? emptyContact);
  const [error, setError] = useState("");
  const patch = (p: Partial<PropertyContactInput>) => setC((prev) => ({ ...prev, ...p }));
  const save = () => {
    if (!c.firstName.trim() && !c.lastName.trim()) return setError("Enter the contact's first or last name");
    if (c.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) return setError("Enter a valid email");
    onSaved(c);
  };
  return (
    <Shell
      title={initial ? "Edit contact" : "Add contact"}
      width="max-w-[560px]"
      z="z-[95]"
      onClose={onClose}
      onKeyDown={enterSaves(save, onClose)}
      footer={<FooterButtons pending={false} label={initial ? "Update Contact" : "Add Contact"} onCancel={onClose} onSave={save} />}
    >
      <p className={`text-[15px] font-bold ${ink}`}>Details</p>
      <div className={`overflow-hidden rounded-xl border ${line}`}>
        <div className={`grid grid-cols-[120px_1fr_1fr] border-b ${line}`}>
          <label className={`flex flex-col justify-center border-r ${line} px-3`}>
            <span className="text-[12px] leading-none text-[#667880]">Title</span>
            <select
              aria-label="Title"
              value={c.title || "No title"}
              onChange={(e) => patch({ title: e.target.value })}
              className={`mt-0.5 bg-transparent text-[14px] outline-none ${ink}`}
            >
              {TITLES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <input
            aria-label="First name"
            placeholder="First name"
            autoFocus
            value={c.firstName}
            onChange={(e) => patch({ firstName: e.target.value })}
            className={`${group} border-r ${line}`}
          />
          <input
            aria-label="Last name"
            placeholder="Last name"
            value={c.lastName}
            onChange={(e) => patch({ lastName: e.target.value })}
            className={group}
          />
        </div>
        <input
          aria-label="Role"
          placeholder="Role (e.g. tenant, concierge)"
          value={c.role}
          onChange={(e) => patch({ role: e.target.value })}
          className={group}
        />
      </div>
      <label className={`flex items-center gap-2 text-[14px] ${ink}`}>
        <input
          type="checkbox"
          checked={c.isBilling}
          onChange={(e) => patch({ isBilling: e.target.checked })}
          className="h-4 w-4 accent-[#388623]"
        />
        Set as billing contact
      </label>
      <p className={`text-[15px] font-bold ${ink}`}>Communication</p>
      <input
        aria-label="Phone number"
        placeholder="Phone number"
        type="tel"
        value={c.phone}
        onChange={(e) => patch({ phone: e.target.value })}
        className={solo}
      />
      <input
        aria-label="Email"
        placeholder="Email"
        type="email"
        value={c.email}
        onChange={(e) => patch({ email: e.target.value })}
        className={solo}
      />
      <ErrorText msg={error} />
    </Shell>
  );
}

/** The Property contacts panel body: the list with edit/remove, and Add Contact. */
export function ContactsEditor({
  contacts,
  onChange,
  errors,
}: {
  contacts: PropertyContactInput[];
  onChange: (next: PropertyContactInput[]) => void;
  errors: Record<string, string>;
}) {
  const [editing, setEditing] = useState<number | "new" | null>(null);
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-[#5d6f78]">For contacts with access limited to this property, e.g., tenants.</p>
        <button type="button" onClick={() => setEditing("new")} className={outlineBtn}>
          Add Contact
        </button>
      </div>
      {contacts.map((c, i) => (
        <div key={i} className={`flex items-start justify-between gap-3 rounded-lg border ${line} bg-white px-3 py-2.5`}>
          <div className="min-w-0 text-[14px]">
            <p className={`font-bold ${ink}`}>
              {contactName(c)}
              {c.role ? <span className="font-normal text-[#5d6f78]"> · {c.role}</span> : null}
              {c.isBilling ? (
                <span className="ml-2 rounded-full bg-[#e7f0e2] px-2 py-0.5 text-[11px] font-semibold text-[#2f5b25]">
                  Billing
                </span>
              ) : null}
            </p>
            <p className="truncate text-[#5d6f78]">{[c.phone, c.email].filter(Boolean).join(" · ") || "No phone or email"}</p>
            {errors[`contacts.${i}`] ? (
              <p className="text-[13px] font-semibold text-[#d34545]">{errors[`contacts.${i}`]}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              aria-label={`Edit ${contactName(c)}`}
              onClick={() => setEditing(i)}
              className="grid h-8 w-8 place-items-center rounded-lg text-[#5d6f78] hover:bg-[#f3f5f6]"
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              aria-label={`Remove ${contactName(c)}`}
              onClick={() => onChange(contacts.filter((_, j) => j !== i))}
              className="grid h-8 w-8 place-items-center rounded-lg text-[#5d6f78] hover:bg-[#f3f5f6]"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      ))}
      {editing !== null ? (
        <ContactModal
          initial={editing === "new" ? undefined : contacts[editing]}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            onChange(editing === "new" ? [...contacts, c] : contacts.map((x, j) => (j === editing ? c : x)));
            setEditing(null);
          }}
        />
      ) : null}
    </>
  );
}
