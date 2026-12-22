"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ErrorText, attempt } from "@/components/app/ui";
import { outlineButton, primaryButton } from "@/components/app/styles";

type Result = { ok: boolean; message?: string; id?: string };

/** One tap on a record: runs the action, then opens another page or shows this one again. */
export function ActionButton({
  run,
  children,
  confirm,
  goTo,
  primary = false,
}: {
  run: () => Promise<Result>;
  children: React.ReactNode;
  /** Question asked first, for changes that are awkward to undo. */
  confirm?: string;
  /** Page of the record the action returns: its id is added at the end. */
  goTo?: string;
  primary?: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          startTransition(async () => {
            const result = await attempt(run);
            setMessage(result.ok ? null : result.message ?? "Could not save.");
            if (!result.ok) return;
            if (goTo && "id" in result && result.id) router.push(`${goTo}/${result.id}`);
            router.refresh();
          });
        }}
        className={primary ? primaryButton : outlineButton}
      >
        {children}
      </button>
      <ErrorText>{message}</ErrorText>
    </div>
  );
}
