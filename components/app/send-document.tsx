"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { ErrorText, Field, Sheet, areaClass, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { SEND_KIND_LABEL, type SendKind } from "@/lib/send/types";
import { sendFromApp } from "@/lib/app/funnel-actions";

/** Send / Resend: the same email the desktop sends. Text stays off until texts are set up. */
export function SendDocument({
  kind,
  id,
  draft,
  sent,
  connected,
}: {
  kind: SendKind;
  id: string;
  draft: { to: string; subject: string; message: string; attachment: string | null; also?: string } | null;
  sent: boolean;
  /** Gmail connected in Settings. */
  connected: boolean;
}) {
  const router = useRouter();
  const noun = SEND_KIND_LABEL[kind];
  const [step, setStep] = useState<"channel" | "email" | "done" | null>(null);
  const [to, setTo] = useState(draft?.to ?? "");
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [text, setText] = useState(draft?.message ?? "");
  const [attachPdf, setAttachPdf] = useState(true);
  const [copyToSender, setCopy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => {
    setStep(null);
    setMessage(null);
  }, []);

  const send = () =>
    startTransition(async () => {
      const result = await attempt(() => sendFromApp(kind, id, { to, subject, message: text, attachPdf, copyToSender }));
      if (!result.ok) {
        setMessage(result.message ?? "Could not send the email.");
        return;
      }
      setMessage(null);
      setStep("done");
      router.refresh();
    });

  return (
    <>
      <button type="button" onClick={() => setStep("channel")} className={outlineButton}>
        <Send size={16} aria-hidden /> {sent ? "Resend" : "Send"}
      </button>
      {step === "channel" ? (
        <Sheet title={`${sent ? "Resend" : "Send"} ${noun}`} onClose={close}>
          <button type="button" disabled={!draft} onClick={() => setStep("email")} className={primaryButton}>Email</button>
          <button type="button" disabled className={outlineButton}>Text (not set up yet)</button>
          {draft ? null : <ErrorText>This {noun} can&apos;t be sent.</ErrorText>}
        </Sheet>
      ) : null}
      {step === "email" ? (
        <Sheet title={`Email ${noun}`} onClose={close}>
          {connected ? null : <ErrorText>Gmail isn&apos;t connected. The owner connects it on the desktop, in Settings › Email.</ErrorText>}
          <Field label="To">
            <input type="email" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Subject">
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Message">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} className={areaClass} />
          </Field>
          {draft?.attachment ? (
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
              <input type="checkbox" checked={attachPdf} onChange={(e) => setAttachPdf(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#2f7d3b]" />
              <span className="min-w-0 break-words">Attach {draft.attachment}</span>
            </label>
          ) : null}
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-ink">
            <input type="checkbox" checked={copyToSender} onChange={(e) => setCopy(e.target.checked)} className="h-5 w-5 accent-[#2f7d3b]" />
            Send me a copy
          </label>
          {draft?.also ? <p className="text-sm text-ink-soft">The {draft.also} confirmation goes in a second email.</p> : null}
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || !connected || !to.trim()} onClick={send} className={primaryButton}>{pending ? "Sending…" : "Send"}</button>
        </Sheet>
      ) : null}
      {step === "done" ? (
        <Sheet title={`${noun[0].toUpperCase()}${noun.slice(1)} sent`} onClose={close}>
          <p className="text-sm text-ink">Emailed to {to}.</p>
          <button type="button" onClick={close} className={primaryButton}>Done</button>
        </Sheet>
      ) : null}
    </>
  );
}
