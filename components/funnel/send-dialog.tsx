"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, FileText, Mail, MessageSquare, Paperclip, X } from "lucide-react";
import { documentEmailHtml, stampImagePath } from "@/lib/email/templates";
import { prepareSend, removeSendAttachment, sendDocument, uploadSendAttachment } from "@/lib/send/actions";
import {
  ATTACHMENT_CHUNK_BYTES,
  ATTACHMENT_FILE_MAX_BYTES,
  ATTACHMENT_LIMIT_BYTES,
  SEND_KIND_LABEL,
  smsSegments,
  type SendAttachment,
  type SendDraft,
  type SendKind,
  type SendOutcome,
} from "@/lib/send/types";

const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(2);

const green = "#388623";
const field =
  "h-11 w-full rounded-lg border border-[#d5dde1] px-3 text-[15px] text-[#042b3c] outline-none focus:border-[#388623]";

type Tab = "email" | "sms";

/** Loads the draft for a saved document and holds it while the dialog is open. */
export function useSendDialog() {
  const [draft, setDraft] = useState<SendDraft | null>(null);
  return {
    draft,
    close: () => setDraft(null),
    open: async (kind: SendKind, id: string): Promise<{ ok: boolean; message?: string }> => {
      const prepared = await prepareSend(kind, id);
      if (!prepared.ok || !prepared.draft) return { ok: false, message: prepared.message || "Could not prepare the message." };
      setDraft(prepared.draft);
      return { ok: true };
    },
    show: setDraft,
  };
}

// Send dialog opened by a form that has just created its document. Saving a job's invoice
// (or a quote's job) makes the "new" page redirect to the edit page, which remounts the
// form: a dialog held by the form would vanish and need a second click. It lives in the shell.
type HostedSend = { draft: SendDraft; doneHref: string };
let hosted: HostedSend | null = null;
const hostListeners = new Set<() => void>();

/** Opens the send dialog over whatever page is showing; after a send it goes to doneHref. */
export function openSendDialog(next: HostedSend | null) {
  hosted = next;
  hostListeners.forEach((listener) => listener());
}

function subscribeHost(listener: () => void) {
  hostListeners.add(listener);
  return () => {
    hostListeners.delete(listener);
  };
}

/** Mounted once in the app shell. */
export function SendDialogHost() {
  const router = useRouter();
  const current = useSyncExternalStore(subscribeHost, () => hosted, () => null);
  useEffect(() => {
    // Browser back/forward leaves the document behind, so the dialog goes too.
    const close = () => openSendDialog(null);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);
  if (!current) return null;
  return (
    <SendDialog
      key={`${current.draft.kind}-${current.draft.id}`}
      draft={current.draft}
      onClose={() => openSendDialog(null)}
      onDone={() => {
        openSendDialog(null);
        router.push(current.doneHref);
      }}
    />
  );
}

/**
 * "Send email & text": one dialog, one click. The Email tab composes the email and
 * previews it as the client receives it (with the PDF attached); the Text message tab
 * holds a short SMS version with a phone preview.
 */
export function SendDialog({
  draft,
  onClose,
  onDone,
}: {
  draft: SendDraft;
  onClose: () => void;
  /** After a send that reached the client: close and refresh or navigate. */
  onDone: () => void;
}) {
  const [tab, setTab] = useState<Tab>("email");
  const [useEmail, setUseEmail] = useState(Boolean(draft.email.to));
  const [useSms, setUseSms] = useState(Boolean(draft.sms.to));
  const [to, setTo] = useState(draft.email.to);
  const [subject, setSubject] = useState(draft.email.subject);
  const [message, setMessage] = useState(draft.email.message);
  const [attachPdf, setAttachPdf] = useState(Boolean(draft.attachment));
  const [copy, setCopy] = useState(false);
  const [phone, setPhone] = useState(draft.sms.to);
  const [text, setText] = useState(draft.sms.message);
  // Job with packing: two messages (packing + removal confirmation), sent together.
  const second = draft.secondary;
  const [which, setWhich] = useState<"primary" | "secondary">("primary");
  const [secSubject, setSecSubject] = useState(second?.email.subject ?? "");
  const [secMessage, setSecMessage] = useState(second?.email.message ?? "");
  const [secText, setSecText] = useState(second?.sms.message ?? "");
  const onSecond = Boolean(second) && which === "secondary";
  const cur = onSecond
    ? { subject: secSubject, setSubject: setSecSubject, message: secMessage, setMessage: setSecMessage, text: secText, setText: setSecText, card: second!.card }
    : { subject, setSubject, message, setMessage, text, setText, card: draft.card };
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<SendOutcome | null>(null);
  const [files, setFiles] = useState<SendAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const attachedBytes = files.reduce((sum, f) => sum + f.size, 0);

  async function addFiles(list: FileList | File[]) {
    setFileError(null);
    setUploading(true);
    let total = attachedBytes;
    for (const file of Array.from(list)) {
      if (file.size > ATTACHMENT_FILE_MAX_BYTES) {
        setFileError(`${file.name} is larger than ${mb(ATTACHMENT_FILE_MAX_BYTES)} MB.`);
        continue;
      }
      if (total + file.size > ATTACHMENT_LIMIT_BYTES) {
        setFileError(`Attachments can't be over the ${mb(ATTACHMENT_LIMIT_BYTES)} MB limit.`);
        break;
      }
      // Sent in 3 MB pieces: one request can't carry more than 4.5 MB on Vercel.
      let result: Awaited<ReturnType<typeof uploadSendAttachment>> = { ok: false };
      for (let offset = 0; offset < file.size; offset += ATTACHMENT_CHUNK_BYTES) {
        const fd = new FormData();
        fd.set("chunk", file.slice(offset, offset + ATTACHMENT_CHUNK_BYTES), file.name);
        if (result.attachment) {
          fd.set("attachmentId", result.attachment.id);
        } else {
          fd.set("kind", draft.kind);
          fd.set("id", draft.id);
          fd.set("name", file.name);
          fd.set("type", file.type);
          fd.set("size", String(file.size));
        }
        result = await uploadSendAttachment(fd);
        if (!result.ok) break;
      }
      if (result.ok && result.attachment) {
        total += result.attachment.size;
        const added = result.attachment;
        setFiles((rows) => [...rows, added]);
      } else {
        setFileError(result.message ?? `Could not attach ${file.name}.`);
      }
    }
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  const html = useMemo(
    () =>
      documentEmailHtml({
        companyName: draft.companyName,
        logoUrl: draft.logoUrl,
        ...cur.card,
        buttonUrl: draft.viewUrl ?? "#",
        message: cur.message,
        stampUrl: draft.stamp ? `${window.location.origin}${stampImagePath(draft.stamp)}` : null,
      }),
    [draft, cur.card, cur.message],
  );
  const segments = smsSegments(cur.text);
  const kind = SEND_KIND_LABEL[draft.kind];
  const sendLabel = second
    ? useEmail && useSms
      ? "Send both emails & texts"
      : useEmail
        ? "Send both emails"
        : useSms
          ? "Send both texts"
          : "Send"
    : useEmail && useSms
      ? "Send email & text"
      : useEmail
        ? "Send email"
        : useSms
          ? "Send text"
          : "Send";

  async function send() {
    setPending(true);
    setOutcome(null);
    const result = await sendDocument({
      kind: draft.kind,
      id: draft.id,
      email: useEmail
        ? { to, subject, message, copyToSender: copy, attachPdf, attachmentIds: files.map((f) => f.id) }
        : null,
      sms: useSms ? { to: phone, message: text } : null,
      secondary: second
        ? {
            email: useEmail ? { subject: secSubject, message: secMessage } : null,
            sms: useSms ? { message: secText } : null,
          }
        : null,
    });
    setPending(false);
    setOutcome(result);
    // Sent: the dialog closes by itself. A text that isn't connected yet is only logged,
    // so it doesn't hold the dialog open once the email went out.
    if (result.ok && (!result.email || result.email.ok) && (!result.secondaryEmail || result.secondaryEmail.ok)) onDone();
  }

  const tabButton = (value: Tab, label: string, icon: React.ReactNode, on: boolean, setOn: (v: boolean) => void) => (
    <div
      className={`flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-2 ${
        tab === value ? "border-[#388623] bg-[#f2f8f0]" : "border-transparent hover:bg-[#f7f8f8]"
      }`}
    >
      <input
        type="checkbox"
        aria-label={`Include ${label.toLowerCase()}`}
        checked={on}
        onChange={(event) => setOn(event.target.checked)}
        className="size-4 accent-[#388623]"
      />
      <button
        type="button"
        role="tab"
        aria-selected={tab === value}
        onClick={() => setTab(value)}
        className="inline-flex items-center gap-2 text-[15px] font-semibold text-[#042b3c]"
      >
        {icon}
        {label}
      </button>
    </div>
  );

  // Portalled to <body>: the dialog can open from the top bar, whose blur would trap a fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-[#123035]/45 p-4"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-dialog-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-[1040px] overflow-y-auto rounded-2xl bg-white px-6 py-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="send-dialog-title" className="text-[22px] font-bold tracking-tight text-[#042b3c]">
            Send {kind}{draft.number ? ` ${draft.number}` : ""} to {draft.clientName}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-lg text-[#5d6f78] hover:bg-[#f4f6f7]"
          >
            <X size={20} />
          </button>
        </div>

        <div role="tablist" className="mt-4 flex gap-1 border-b border-[#e6ebed]">
          {tabButton("email", "Email", <Mail size={17} />, useEmail, setUseEmail)}
          {tabButton("sms", "Text message", <MessageSquare size={17} />, useSms, setUseSms)}
        </div>

        {second ? (
          <div className="mt-4 rounded-lg bg-sky-50 px-3 py-2.5">
            <p className="mb-2 text-[13px] text-sky-900">
              This job has packing: both messages go out together, each with its own date, time and team.
            </p>
            <div role="tablist" aria-label="Message" className="flex flex-wrap gap-2">
              {(["primary", "secondary"] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={which === key}
                  onClick={() => setWhich(key)}
                  className={`h-9 rounded-full border px-4 text-sm font-semibold ${
                    which === key ? "border-[#388623] bg-white text-[#042b3c]" : "border-transparent text-[#5d6f78] hover:bg-white/60"
                  }`}
                >
                  {key === "primary" ? `1 · ${second.primaryLabel}` : `2 · ${second.label}`}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "email" ? (
          <div className={`mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] ${useEmail ? "" : "opacity-50"}`}>
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#5d6f78]">To</span>
                <input aria-label="Email to" value={to} onChange={(e) => setTo(e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#5d6f78]">Subject</span>
                <input aria-label="Subject" value={cur.subject} onChange={(e) => cur.setSubject(e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#5d6f78]">Message</span>
                <textarea
                  aria-label="Message"
                  value={cur.message}
                  onChange={(e) => cur.setMessage(e.target.value)}
                  className="min-h-[260px] w-full resize-y rounded-lg border border-[#d5dde1] px-3 py-2 text-[15px] leading-6 text-[#042b3c] outline-none focus:border-[#388623]"
                />
              </label>
              {draft.attachment ? (
                <label className="flex items-center gap-3 rounded-lg border border-[#d5dde1] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={attachPdf}
                    onChange={(e) => setAttachPdf(e.target.checked)}
                    className="size-4 accent-[#388623]"
                  />
                  <span className="grid h-9 w-9 place-items-center rounded-md bg-rose-50 text-rose-700">
                    <FileText size={18} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold text-[#042b3c]">{draft.attachment}</span>
                    <span className="block text-[12px] text-[#8aa0a8]">Attach PDF</span>
                  </span>
                </label>
              ) : null}
              <div>
                <p className="mb-2 text-[17px] font-bold text-[#042b3c]">Attachments</p>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
                  }}
                  className={`rounded-lg border-2 border-dashed px-4 py-5 text-center ${
                    dragging ? "border-[#388623] bg-[#f2f8f0]" : "border-[#d5dde1]"
                  }`}
                >
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInput.current?.click()}
                    className="h-9 rounded-lg border border-[#d5dde1] bg-white px-4 text-sm font-semibold disabled:opacity-60"
                    style={{ color: green }}
                  >
                    {uploading ? "Uploading…" : "Select"}
                  </button>
                  <p className="mt-2 text-[13px] text-[#5d6f78]">Select or drag files here to upload</p>
                  <input
                    ref={fileInput}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
                    className="hidden"
                    onChange={(e) => e.target.files && void addFiles(e.target.files)}
                  />
                </div>
                {files.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {files.map((f) => (
                      <li key={f.id} className="flex items-center gap-2 rounded-lg border border-[#d5dde1] px-3 py-2 text-sm">
                        <Paperclip size={14} className="shrink-0 text-[#5d6f78]" />
                        <span className="min-w-0 flex-1 truncate text-[#042b3c]">{f.name}</span>
                        <span className="shrink-0 text-[12px] text-[#8aa0a8]">{mb(f.size)} MB</span>
                        <button
                          type="button"
                          aria-label={`Remove ${f.name}`}
                          onClick={() => {
                            setFiles((rows) => rows.filter((r) => r.id !== f.id));
                            void removeSendAttachment(f.id);
                          }}
                          className="grid h-6 w-6 place-items-center rounded text-[#5d6f78] hover:bg-[#f4f6f7]"
                        >
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-2 text-[13px] text-[#5d6f78]">
                  You&apos;ve attached {mb(attachedBytes)} MB of the {mb(ATTACHMENT_LIMIT_BYTES)} MB limit.
                </p>
                {fileError ? <p className="mt-1 text-[13px] font-semibold text-rose-700">{fileError}</p> : null}
              </div>
              <label className="flex items-center gap-2 text-sm text-[#042b3c]">
                <input type="checkbox" checked={copy} onChange={(e) => setCopy(e.target.checked)} className="size-4 accent-[#388623]" />
                Send me a copy
              </label>
            </div>
            {/* Stretches to the height of the form beside it. */}
            <div className="flex min-h-[460px] flex-col rounded-xl bg-[#f4f6f7] p-3">
              <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-[#5d6f78]">Email preview</p>
              <iframe
                title="Email preview"
                srcDoc={html}
                sandbox=""
                className="min-h-[460px] w-full flex-1 rounded-lg border border-[#d5dde1] bg-white"
              />
            </div>
          </div>
        ) : (
          <div className={`mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] ${useSms ? "" : "opacity-50"}`}>
            <div className="space-y-3">
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#5d6f78]">To</span>
                <input aria-label="Text to" value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
              </label>
              <label className="block">
                <span className="mb-1 flex justify-between text-[13px] text-[#5d6f78]">
                  <span>Message</span>
                  <span>
                    {segments.length} characters · {segments.segments} SMS
                  </span>
                </span>
                <textarea
                  aria-label="Text message"
                  value={cur.text}
                  onChange={(e) => cur.setText(e.target.value)}
                  className="min-h-[180px] w-full resize-y rounded-lg border border-[#d5dde1] px-3 py-2 text-[15px] leading-6 text-[#042b3c] outline-none focus:border-[#388623]"
                />
              </label>
              <p className="text-[13px] text-[#8aa0a8]">
                A short version of the email, sent to the client&apos;s mobile.
              </p>
              {!draft.smsReady ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                  Text messages aren&apos;t connected yet. The text is saved to the client&apos;s history and the
                  email still goes out.
                </p>
              ) : null}
            </div>
            <div className="mx-auto w-full max-w-[300px] rounded-[36px] border-[10px] border-[#1f2a30] bg-[#f4f6f7] p-3 shadow-inner">
              <p className="pb-2 text-center text-[12px] font-semibold text-[#5d6f78]">{draft.companyName}</p>
              <div className="min-h-[320px]">
                <div className="max-w-[90%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-sm bg-white px-3 py-2 text-[14px] leading-5 text-[#1f2a30] shadow-sm">
                  {cur.text || "…"}
                </div>
              </div>
            </div>
          </div>
        )}

        {outcome ? (
          <div className="mt-5 space-y-1 rounded-lg border border-[#d5dde1] px-4 py-3 text-sm">
            {outcome.email ? (
              <p className={outcome.email.ok ? "text-emerald-700" : "text-rose-700"}>
                {outcome.email.ok ? <Check size={14} className="mr-1 inline" /> : <X size={14} className="mr-1 inline" />}
                {second ? `${second.primaryLabel} email` : "Email"}: {outcome.email.ok ? "sent" : outcome.email.message}
              </p>
            ) : null}
            {outcome.sms ? (
              <p className={outcome.sms.ok ? "text-emerald-700" : "text-amber-800"}>
                {outcome.sms.ok ? <Check size={14} className="mr-1 inline" /> : <X size={14} className="mr-1 inline" />}
                {second ? `${second.primaryLabel} text` : "Text"}: {outcome.sms.ok ? "sent" : outcome.sms.message}
              </p>
            ) : null}
            {second && outcome.secondaryEmail ? (
              <p className={outcome.secondaryEmail.ok ? "text-emerald-700" : "text-rose-700"}>
                {outcome.secondaryEmail.ok ? <Check size={14} className="mr-1 inline" /> : <X size={14} className="mr-1 inline" />}
                {second.label} email: {outcome.secondaryEmail.ok ? "sent" : outcome.secondaryEmail.message}
              </p>
            ) : null}
            {second && outcome.secondarySms ? (
              <p className={outcome.secondarySms.ok ? "text-emerald-700" : "text-amber-800"}>
                {outcome.secondarySms.ok ? <Check size={14} className="mr-1 inline" /> : <X size={14} className="mr-1 inline" />}
                {second.label} text: {outcome.secondarySms.ok ? "sent" : outcome.secondarySms.message}
              </p>
            ) : null}
            {!outcome.email && !outcome.sms && outcome.message ? (
              <p className="text-rose-700">{outcome.message}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {outcome?.ok ? (
            <button
              type="button"
              onClick={onDone}
              className="h-10 rounded-lg px-4 text-sm font-semibold text-white"
              style={{ background: green }}
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={pending}
                className="h-10 rounded-lg border border-[#d5dde1] bg-white px-4 text-sm font-semibold text-[#042b3c]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || uploading || (!useEmail && !useSms)}
                onClick={() => void send()}
                className="h-10 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-60"
                style={{ background: green }}
              >
                {pending ? "Sending…" : sendLabel}
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
