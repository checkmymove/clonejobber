"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { createInviteAction } from "@/lib/team/access-actions";

const button = "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-60";

/** Makes the link the person uses to choose their own password, ready for WhatsApp or to copy. */
export function InviteLink({ memberId, name, phone, hasLogin }: { memberId: string; name: string; phone: string; hasLogin: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const create = async () => {
    setPending(true);
    setMessage(null);
    try {
      const result = await createInviteAction(memberId);
      if (result.link) setLink(result.link);
      else setMessage(result.message);
    } catch {
      setMessage("Could not create the link. Check your connection and try again.");
    }
    setPending(false);
  };

  if (!link) {
    return (
      <div>
        <button type="button" disabled={pending} onClick={create} className={`${button} border border-line bg-card text-accent`}>
          {pending ? "Creating…" : hasLogin ? "New password link" : "Invite to the app"}
        </button>
        {message ? <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{message}</p> : null}
      </div>
    );
  }
  // The link comes last, alone on its line: anything after it can end up as part of the address.
  const text = `Hi ${name.split(" ")[0]}, ${hasLogin ? "choose a new password for Job To Go" : "create your Job To Go login"} with the link below. It works once, for 7 days.\n\n${link}`;
  // WhatsApp only takes international numbers; without one, it asks who to send to.
  const digits = phone.replace(/[^+\d]/g, "").replace(/^0(?=7\d{9}$)/, "+44");
  return (
    <div className="space-y-2">
      <p className="break-all rounded-xl bg-stone-100 p-3 text-xs text-ink">{link}</p>
      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/${digits.startsWith("+") ? digits.slice(1) : ""}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={`${button} bg-accent text-white`}
        >
          <MessageCircle size={16} aria-hidden /> Send by WhatsApp
        </a>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            } catch {
              setMessage("Could not copy. Press and hold the link above to copy it.");
            }
          }}
          className={`${button} border border-line bg-card text-ink`}
        >
          {copied ? <><Check size={16} aria-hidden /> Copied</> : <><Copy size={16} aria-hidden /> Copy link</>}
        </button>
      </div>
      <p className="text-xs text-ink-soft">Works once, for 7 days. Send it only to {name.split(" ")[0]}.</p>
      {message ? <p role="alert" className="text-sm font-semibold text-rose-700">{message}</p> : null}
    </div>
  );
}
