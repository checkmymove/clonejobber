"use client";

import { useCallback, useState } from "react";
import { MessageSquare } from "lucide-react";
import { Sheet, primaryButton } from "@/components/app/ui";
import { ON_MY_WAY_MINUTES, onMyWayMessage, smsHref } from "@/lib/sms/on-my-way";
import { isValidMobile } from "@/lib/sms/phone";

export type OnMyWayContact = { clientName: string; phone: string; companyName: string; companyPhone: string };

/** Tells the customer the crew is coming: pick the minutes, and the phone's messages app opens with the text. */
export function OnMyWay({ contact }: { contact: OnMyWayContact }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState<number>(30);
  const close = useCallback(() => setOpen(false), []);
  const message = onMyWayMessage(contact.companyName, contact.companyPhone, minutes);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-bold text-white"
      >
        <MessageSquare size={16} aria-hidden /> On My Way
      </button>
      {open ? (
        // Taps in the sheet must not reach the address box it sits in.
        <div className="contents" onClick={(e) => e.stopPropagation()}>
          <Sheet title="On My Way" onClose={close}>
            {isValidMobile(contact.phone) ? (
              <>
                <p className="text-sm text-ink-soft">Text to {contact.clientName} · {contact.phone}</p>
                <div role="group" aria-label="Arriving in" className="grid grid-cols-5 gap-2">
                  {ON_MY_WAY_MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={m === minutes}
                      onClick={() => setMinutes(m)}
                      className={`h-12 rounded-xl border text-sm font-bold ${m === minutes ? "border-accent bg-accent-soft text-accent" : "border-line text-ink"}`}
                    >
                      {m}
                      <span className="block text-[11px] font-semibold leading-none">min</span>
                    </button>
                  ))}
                </div>
                <p className="rounded-xl bg-stone-100 p-3 text-[15px] text-ink">{message}</p>
                <a href={smsHref(contact.phone, message)} onClick={close} className={primaryButton}>
                  <MessageSquare size={18} aria-hidden /> Open message to send
                </a>
              </>
            ) : (
              <p className="text-sm text-ink">This client has no valid phone number. Ask the office to add it.</p>
            )}
          </Sheet>
        </div>
      ) : null}
    </>
  );
}
