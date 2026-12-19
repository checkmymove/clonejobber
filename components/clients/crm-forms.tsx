"use client";

import { openPicker } from "@/components/date-field";
import { TimeField } from "@/components/time-field";
import type React from "react";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  APPOINTMENT_KINDS,
  CHANNELS,
  CLIENT_STATUSES,
  CLIENT_TYPES,
  PAYMENT_TERMS,
  PROPERTY_LABELS,
} from "@/lib/clients/crm-validation";
import type { ActionResult } from "@/lib/clients/crm-actions";
import type { Property } from "@/lib/clients/crm-queries";
import { useCloseDialog, useCloseOnSuccess } from "@/components/clients/client-view";

// Forms of the client page. They open in dialogs (Jobber style) and close
// themselves once the server action returns ok.

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

const inputCls =
  "mt-1 h-11 w-full rounded-lg border border-[#dadfe2] bg-white px-3 text-[15px] font-normal text-[#032b3a] outline-none placeholder:text-[#667880] focus:border-[#388523] focus:ring-2 focus:ring-[#388523]/20";
const labelCls = "block text-sm font-semibold text-[#233d48]";

function Err({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <span className="mt-0.5 block text-xs font-semibold text-rose-700">{msg}</span>;
}

function Actions({ pending, label, extra }: { pending: boolean; label: string; extra?: React.ReactNode }) {
  const close = useCloseDialog();
  return (
    <div className="flex items-center justify-end gap-2 pt-2">
      {extra ? <div className="mr-auto">{extra}</div> : null}
      <button
        type="button"
        onClick={close}
        className="h-11 rounded-lg border border-[#dadfe2] bg-white px-5 text-[15px] font-semibold text-[#032b3a] hover:bg-[#f4f6f6]"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={pending}
        className="h-11 rounded-lg bg-[#388523] px-5 text-[15px] font-semibold text-white hover:bg-[#2f721d] disabled:opacity-60"
      >
        {pending ? "Saving…" : label}
      </button>
    </div>
  );
}

function Message({ state }: { state: ActionResult }) {
  if (!state.message) return null;
  return (
    <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{state.message}</p>
  );
}

// ------------------------------------------------------------------ profile
export interface ProfileDefaults {
  title: string;
  firstName: string;
  lastName: string;
  companyName: string;
  clientType: string;
  status: string;
  email: string;
  phone: string;
  phoneMobile: string;
  paymentTerms: string;
  paymentTermsCustom: string;
  askForReview: boolean;
  leadSourceId: string;
}

export function ProfileForm({
  action,
  defaults,
  leadSources,
}: {
  action: Action;
  defaults: ProfileDefaults;
  leadSources: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  const e = state.errors ?? {};
  const customTerms = defaults.paymentTermsCustom || "Custom";
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[110px_1fr_1fr]">
        <label className={labelCls}>
          Title
          <input name="title" defaultValue={defaults.title} className={inputCls} placeholder="Mr" />
          <Err msg={e.title} />
        </label>
        <label className={labelCls}>
          First name *
          <input name="firstName" defaultValue={defaults.firstName} className={inputCls} />
          <Err msg={e.firstName} />
        </label>
        <label className={labelCls}>
          Last name *
          <input name="lastName" defaultValue={defaults.lastName} className={inputCls} />
          <Err msg={e.lastName} />
        </label>
      </div>
      <label className={labelCls}>
        Company name
        <input name="companyName" defaultValue={defaults.companyName} className={inputCls} />
        <Err msg={e.companyName} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Type
          <select name="clientType" defaultValue={defaults.clientType} className={inputCls}>
            {CLIENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "individual" ? "Individual" : "Company"}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Status
          <select name="status" defaultValue={defaults.status} className={inputCls}>
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Main email *
          <input name="email" type="email" defaultValue={defaults.email} className={inputCls} />
          <Err msg={e.email} />
        </label>
        <label className={labelCls}>
          Main phone *
          <input name="phone" type="tel" defaultValue={defaults.phone} className={inputCls} />
          <Err msg={e.phone} />
        </label>
      </div>
      <label className={labelCls}>
        Mobile phone
        <input name="phoneMobile" type="tel" defaultValue={defaults.phoneMobile} className={inputCls} />
        <Err msg={e.phoneMobile} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Payment terms
          <select name="paymentTerms" defaultValue={defaults.paymentTerms} className={inputCls}>
            {/* Custom terms are written on New client; here they are only kept for clients that have them. */}
            {PAYMENT_TERMS.filter((t) => t !== "custom" || defaults.paymentTerms === "custom").map((t) => (
              <option key={t} value={t}>
                {t === "due_on_receipt" ? "Due upon receipt" : t === "custom" ? customTerms : t.replace("_", " ").toUpperCase()}
              </option>
            ))}
          </select>
          <input type="hidden" name="paymentTermsCustom" value={customTerms} />
        </label>
        <label className={labelCls}>
          Search
          <select name="leadSourceId" defaultValue={defaults.leadSourceId} className={inputCls}>
            <option value="">Not informed</option>
            {leadSources.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <Err msg={e.leadSourceId} />
        </label>
      </div>
      <label className="flex cursor-pointer items-center gap-2.5 text-[15px] text-[#233d48]">
        <input type="checkbox" name="askForReview" defaultChecked={defaults.askForReview} className="h-4 w-4 accent-[#388523]" />
        Ask for a review
      </label>
      <Message state={state} />
      <Actions pending={pending} label="Save client" />
    </form>
  );
}

// ---------------------------------------------------------------- property
export function PropertyForm({
  action,
  defaults,
  deleteAction,
}: {
  action: Action;
  defaults?: Property;
  deleteAction?: () => Promise<void>;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  const e = state.errors ?? {};
  const d = defaults;
  return (
    <form action={formAction} className="space-y-4">
      <label className={labelCls}>
        Property name
        <input name="name" defaultValue={d?.name ?? ""} className={inputCls} placeholder="e.g. Mum's flat, Storage unit" />
      </label>
      <label className={labelCls}>
        Street 1 *
        <input name="addressLine" defaultValue={d?.address_line} className={inputCls} />
        <Err msg={e.addressLine} />
      </label>
      <label className={labelCls}>
        Street 2
        <input name="street2" defaultValue={d?.street_2} className={inputCls} />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          City
          <input name="city" defaultValue={d?.city} className={inputCls} />
        </label>
        <label className={labelCls}>
          County
          <input name="county" defaultValue={d?.county} className={inputCls} />
        </label>
        <label className={labelCls}>
          Postcode *
          <input name="postcode" defaultValue={d?.postcode} className={inputCls} />
          <Err msg={e.postcode} />
        </label>
        <label className={labelCls}>
          Country
          <input name="country" defaultValue={d?.country ?? "United Kingdom"} className={inputCls} />
        </label>
        <label className={labelCls}>
          Label
          <select name="label" defaultValue={d?.label ?? "Other"} className={inputCls}>
            {PROPERTY_LABELS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Tax rate
          <input name="taxRate" defaultValue={d?.tax_rate ?? ""} className={inputCls} placeholder="20% VAT" />
        </label>
      </div>
      <label className={labelCls}>
        Address details / access instructions
        <textarea
          name="instructions"
          rows={3}
          defaultValue={d?.instructions}
          className={`${inputCls} h-auto py-2`}
        />
        <Err msg={e.instructions} />
      </label>
      <div className="flex gap-5 text-[15px] text-[#233d48]">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isPrimary" defaultChecked={d?.is_primary} className="h-4 w-4 accent-[#388523]" />
          Primary
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isBilling" defaultChecked={d?.is_billing} className="h-4 w-4 accent-[#388523]" />
          Billing address
        </label>
      </div>
      <Message state={state} />
      <Actions
        pending={pending}
        label={d?.id ? "Update property" : "Create property"}
        extra={
          deleteAction ? (
            <button
              type="submit"
              formAction={deleteAction}
              formNoValidate
              className="h-11 rounded-lg px-2 text-[15px] font-semibold text-rose-700 hover:underline"
            >
              Delete
            </button>
          ) : null
        }
      />
    </form>
  );
}

// ----------------------------------------------------------------- contact
export function ContactForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="space-y-4">
      <p className="text-base font-bold text-[#032b3a]">Details</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Name *
          <input name="name" className={inputCls} />
          <Err msg={e.name} />
        </label>
        <label className={labelCls}>
          Role
          <input name="role" className={inputCls} placeholder="Owner, manager…" />
        </label>
      </div>
      <p className="text-base font-bold text-[#032b3a]">Communication</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Phone number
          <input name="phone" className={inputCls} />
          <Err msg={e.phone} />
        </label>
        <label className={labelCls}>
          Email
          <input name="email" className={inputCls} />
          <Err msg={e.email} />
        </label>
      </div>
      <Message state={state} />
      <Actions pending={pending} label="Add Contact" />
    </form>
  );
}

function useDoneOnSuccess(state: ActionResult, done: () => void) {
  const first = useRef(state);
  useEffect(() => {
    if (state !== first.current && state.ok) done();
  }, [state, done]);
}

// -------------------------------------------------------------------- note
export function NoteForm({ action, onCancel }: { action: Action; onCancel: () => void }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useDoneOnSuccess(state, onCancel);
  return (
    <form
      action={formAction}
      className="space-y-2"
    >
      <textarea
        name="content"
        rows={4}
        autoFocus
        placeholder="Leave an internal note for yourself or a team member"
        className="w-full rounded-lg border border-[#dadfe2] bg-white px-3 py-2 text-sm text-[#032b3a] outline-none focus:border-[#388523]"
      />
      {state.errors?.content ? <Err msg={state.errors.content} /> : null}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg border border-[#dadfe2] bg-white px-4 text-sm font-semibold text-[#032b3a] hover:bg-[#f4f6f6]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-lg bg-[#388523] px-4 text-sm font-semibold text-white hover:bg-[#2f721d] disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

// --------------------------------------------------------------------- tag
export function TagForm({ action, onCancel }: { action: Action; onCancel: () => void }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useDoneOnSuccess(state, onCancel);
  return (
    <form
      action={formAction}
    >
      <label className="inline-flex h-11 items-center gap-2 rounded-full border border-[#dadfe2] bg-white px-4 focus-within:border-[#388523]">
        <input
          name="name"
          autoFocus
          placeholder="Add tags"
          aria-label="Add tags"
          className="w-28 bg-transparent text-[15px] text-[#032b3a] outline-none placeholder:text-[#233d48]"
        />
        <span className="text-lg leading-none text-[#233d48]">+</span>
      </label>
      {state.errors?.name ? <Err msg={state.errors.name} /> : null}
      <div className="-mx-4 mt-4 flex justify-end gap-2 border-t border-[#dadfe2] px-4 pt-4">
        <button
          type="button"
          onClick={onCancel}
          className="h-10 rounded-lg border border-[#dadfe2] bg-white px-4 text-sm font-semibold text-[#032b3a] hover:bg-[#f4f6f6]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-lg bg-[#388523] px-4 text-sm font-semibold text-white hover:bg-[#2f721d] disabled:opacity-60"
        >
          Save
        </button>
      </div>
    </form>
  );
}

// -------------------------------------------------------------- appointment
export function AppointmentForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  const e = state.errors ?? {};
  const [date, setDate] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  // The browser runs on London time; send instants so the server needs no guess.
  const at = (t: string) => (date && /^\d{2}:\d{2}$/.test(t) ? new Date(`${date}T${t}`).toISOString() : "");
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          Title *
          <input name="title" className={inputCls} placeholder="On-site assessment" />
          <Err msg={e.title} />
        </label>
        <label className={labelCls}>
          Type
          <select name="kind" defaultValue="assessment" className={inputCls}>
            {APPOINTMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {k[0].toUpperCase() + k.slice(1).replace("_", " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className={labelCls}>
          Date *
          <input type="date" value={date} onChange={(ev) => setDate(ev.target.value)} onClick={openPicker} className={inputCls} />
        </label>
        <div className={labelCls}>
          Start time *
          <TimeField value={start} onChange={setStart} className={inputCls} ariaLabel="Start time" />
        </div>
        <div className={labelCls}>
          End time
          <TimeField value={end} onChange={setEnd} className={inputCls} ariaLabel="End time" />
        </div>
      </div>
      <input type="hidden" name="startsAt" value={at(start)} />
      <input type="hidden" name="endsAt" value={at(end)} />
      <Err msg={e.startsAt ?? e.endsAt} />
      <label className={labelCls}>
        Instructions
        <textarea name="notes" rows={3} className={`${inputCls} h-auto py-2`} />
      </label>
      <Message state={state} />
      <Actions pending={pending} label="Save" />
    </form>
  );
}

// ----------------------------------------------------------------- message
export function MessageForm({ action, defaultChannel = "email" }: { action: Action; defaultChannel?: string }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  const e = state.errors ?? {};
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
        <label className={labelCls}>
          Channel
          <select name="channel" defaultValue={defaultChannel} className={inputCls}>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c === "sms" ? "Text" : c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          Subject
          <input name="subject" className={inputCls} placeholder="Subject" />
        </label>
      </div>
      <label className={labelCls}>
        Message *
        <textarea name="body" rows={6} className={`${inputCls} h-auto py-2`} />
        <Err msg={e.body} />
      </label>
      <p className="-mt-2 text-xs text-[#49646f]">Logged in the client&apos;s communication history.</p>
      <Message state={state} />
      <Actions pending={pending} label="Log message" />
    </form>
  );
}

// -------------------------------------------------------------------- file
export function FileUploadForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, { ok: true });
  useCloseOnSuccess(state);
  return (
    <form action={formAction} encType="multipart/form-data" className="space-y-4">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-[#dadfe2] px-4 py-8 text-center text-sm text-[#49646f] hover:border-[#388523]">
        <span className="font-semibold text-[#032b3a]">Choose a file</span>
        JPG, PNG, WEBP or PDF up to 8 MB
        <input
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="mt-2 text-sm"
          aria-label="Upload file"
        />
      </label>
      <Message state={state} />
      <Actions pending={pending} label="Upload" />
    </form>
  );
}
