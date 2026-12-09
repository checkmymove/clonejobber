"use client";

import { openPicker } from "@/components/date-field";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Mail, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { ActionButton, MoreMenu, moreItemClass } from "@/components/funnel/more-menu";
import { inlineArea, inlineField } from "@/components/inline-edit-card";
import { saveClientContact } from "@/lib/clients/actions";
import { changePaymentAmount, emailPaymentReceipt, removePayment, updatePayment } from "@/lib/payments/actions";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/payments/constants";
import { formatDateNumericLondon, formatPounds, padMoney } from "@/lib/format";

type Result = { ok: boolean; message?: string; errors?: Record<string, string> };

const firstError = (r: Result) => r.message || Object.values(r.errors ?? {})[0] || "Could not save.";

const saveBtn =
  "inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60";
const cancelBtn =
  "inline-flex h-10 items-center rounded-xl border border-line bg-card px-4 text-sm font-bold text-ink hover:bg-cream";

function PencilButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-10 shrink-0 place-items-center rounded-lg text-ink hover:bg-cream"
    >
      <Pencil size={20} />
    </button>
  );
}

/** Header buttons (Jobber): More with Delete, and Send Receipt. */
export function PaymentHeaderActions({ paymentId }: { paymentId: string }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <MoreMenu
        items={[
          {
            kind: "action",
            label: "Delete",
            icon: <Trash2 size={18} />,
            danger: true,
            confirm: "Delete this payment? The invoice balance goes back up.",
            run: () => removePayment(paymentId),
          },
        ]}
      />
      <ActionButton
        label="Send Receipt"
        icon={<Mail size={16} />}
        run={async () => {
          const result = await emailPaymentReceipt(paymentId);
          if (result.ok) router.refresh();
          return result;
        }}
      />
    </div>
  );
}

/** Big amount with the pencil; editing opens an Amount field with Save beside it. */
export function PaymentAmount({ paymentId, amount }: { paymentId: string; amount: number }) {
  const router = useRouter();
  const initial = (amount / 100).toFixed(2);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => setValue(initial), [initial]);

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="text-[40px] font-extrabold leading-tight tracking-tight text-ink sm:text-5xl">
          {formatPounds(amount / 100)}
        </p>
        <PencilButton label="Edit payment amount" onClick={() => setEditing(true)} />
      </div>
    );
  }

  async function save() {
    setError("");
    setPending(true);
    const result = await changePaymentAmount(paymentId, value);
    setPending(false);
    if (!result.ok) {
      setError(firstError(result));
      return;
    }
    setEditing(false);
    router.refresh();
  }

  return (
    <form
      className="flex items-start gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <label className="block min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-2 focus-within:border-accent">
        <span className="block text-xs text-ink-soft">Amount</span>
        <span className="flex items-center text-base text-ink">
          £
          <input
            aria-label="Amount"
            autoFocus
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={(e) => setValue(padMoney(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setValue(initial);
                setError("");
                setEditing(false);
              }
            }}
            className="w-full bg-transparent outline-none"
          />
        </span>
        {error ? <span className="mt-1 block text-sm font-semibold text-rose-700">{error}</span> : null}
      </label>
      <button type="submit" disabled={pending} className={`${saveBtn} mt-1.5`}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

/** Client card (Jobber): name with status dot, address, phone, email; "…" with profile and edit. */
export function PaymentClientCard({
  client,
}: {
  client: {
    id: string;
    firstName: string;
    lastName: string;
    companyName: string;
    status: string;
    line1: string;
    line2: string;
    phone: string;
    email: string;
  };
}) {
  const router = useRouter();
  const initial = { firstName: client.firstName, lastName: client.lastName, email: client.email, phone: client.phone };
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  const name = `${client.firstName} ${client.lastName}`.trim();
  const active = client.status === "active";

  async function save() {
    setError("");
    setPending(true);
    const result = await saveClientContact(client.id, { ...draft, companyName: client.companyName });
    setPending(false);
    if (!result.ok) {
      setError(firstError(result));
      return;
    }
    setEditing(false);
    router.refresh();
  }

  const input = (key: keyof typeof draft, label: string) => (
    <label className="block">
      <span className="mb-1 block text-[13px] text-ink-soft">{label}</span>
      <input
        aria-label={label}
        value={draft[key]}
        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
        className={inlineField}
      />
    </label>
  );

  return (
    <div className="rounded-xl border border-line bg-card p-5 sm:px-7 sm:py-6">
      <div className="flex items-start justify-between gap-3">
        <p className="text-lg font-bold text-ink">
          {name}
          <span
            aria-label={active ? "Active" : "Lead"}
            className={`ml-2 inline-block size-2.5 rounded-full align-middle ${active ? "bg-[#3f7d2c]" : "bg-[#4a90d9]"}`}
          />
        </p>
        <div ref={menuRef} className="relative">
          <button
            type="button"
            aria-label="More options"
            aria-expanded={menu}
            onClick={() => setMenu((v) => !v)}
            className="grid size-9 place-items-center rounded-lg text-ink hover:bg-cream"
          >
            <MoreHorizontal size={20} />
          </button>
          {menu ? (
            <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-line bg-white p-1.5 shadow-lg">
              <Link href={`/clientes/${client.id}`} className={moreItemClass} onClick={() => setMenu(false)}>
                <Eye size={18} /> View client profile
              </Link>
              <button
                type="button"
                className={moreItemClass}
                onClick={() => {
                  setMenu(false);
                  setDraft(initial);
                  setEditing(true);
                }}
              >
                <Pencil size={18} /> Edit client details
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {editing ? (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {input("firstName", "First name")}
            {input("lastName", "Last name")}
            {input("phone", "Phone")}
            {input("email", "Email")}
          </div>
          {error ? <p className="text-sm font-semibold text-rose-700">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button type="button" className={cancelBtn} onClick={() => setEditing(false)}>
              Cancel
            </button>
            <button type="button" disabled={pending} className={saveBtn} onClick={() => void save()}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <>
          {client.line1 || client.line2 ? (
            <p className="mt-3 text-[15px] leading-6 text-ink">
              {client.line1}
              {client.line1 && client.line2 ? <br /> : null}
              {client.line2}
            </p>
          ) : null}
          <div className="mt-3 text-[15px] leading-6">
            {client.phone ? (
              <a href={`tel:${client.phone}`} className="block text-accent underline underline-offset-2">
                {client.phone}
              </a>
            ) : null}
            {client.email ? (
              <a href={`mailto:${client.email}`} className="block text-accent underline underline-offset-2">
                {client.email}
              </a>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-[15px] text-ink-soft">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-[15px] text-ink">{children}</dd>
    </div>
  );
}

/** Details section (Jobber): date, method and reference in three columns, then details and applied to. */
export function PaymentDetailsSection({
  paymentId,
  method,
  paidOn,
  reference,
  details,
  appliedTo,
}: {
  paymentId: string;
  method: string;
  paidOn: string;
  reference: string;
  details: string;
  appliedTo: { href: string; label: string }[];
}) {
  const router = useRouter();
  const initial = { method, paidOn, reference, details };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => setDraft({ method, paidOn, reference, details }), [method, paidOn, reference, details]);

  async function save() {
    setError("");
    setPending(true);
    const result = await updatePayment(paymentId, draft);
    setPending(false);
    if (!result.ok) {
      setError(firstError(result));
      return;
    }
    setEditing(false);
    router.refresh();
  }

  const applied = (
    <Item label="Applied to">
      {appliedTo.length
        ? appliedTo.map((a, i) => (
            <span key={a.href}>
              {i ? ", " : null}
              <Link href={a.href} className="text-accent underline underline-offset-2">
                {a.label}
              </Link>
            </span>
          ))
        : "—"}
    </Item>
  );

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[28px] font-extrabold tracking-tight text-ink">Details</h2>
        {editing ? null : <PencilButton label="Edit payment details" onClick={() => setEditing(true)} />}
      </div>

      {editing ? (
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[15px] text-ink-soft">Transaction date</span>
              <input
                type="date"
                onClick={openPicker}
                aria-label="Transaction date"
                className={inlineField}
                value={draft.paidOn}
                onChange={(e) => setDraft({ ...draft, paidOn: e.target.value })}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[15px] text-ink-soft">Method</span>
              <select
                aria-label="Method"
                className={inlineField}
                value={draft.method}
                onChange={(e) => setDraft({ ...draft, method: e.target.value })}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[15px] text-ink-soft">Reference number</span>
              <input
                aria-label="Reference number"
                className={inlineField}
                value={draft.reference}
                onChange={(e) => setDraft({ ...draft, reference: e.target.value })}
              />
            </label>
          </div>
          <label className="block md:w-1/3">
            <span className="mb-1 block text-[15px] text-ink-soft">Details</span>
            <textarea
              aria-label="Details"
              className={inlineArea}
              value={draft.details}
              onChange={(e) => setDraft({ ...draft, details: e.target.value })}
            />
          </label>
          {applied}
          {error ? <p className="text-sm font-semibold text-rose-700">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={cancelBtn}
              onClick={() => {
                setDraft(initial);
                setError("");
                setEditing(false);
              }}
            >
              Cancel
            </button>
            <button type="button" disabled={pending} className={saveBtn} onClick={() => void save()}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <dl className="mt-4 space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <Item label="Transaction date">{formatDateNumericLondon(paidOn)}</Item>
            <Item label="Method">{paymentMethodLabel(method)}</Item>
            <Item label="Reference number">{reference || "—"}</Item>
          </div>
          <Item label="Details">{details || "—"}</Item>
          {applied}
        </dl>
      )}
    </section>
  );
}
