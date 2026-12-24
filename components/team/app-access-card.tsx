"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { InviteLink } from "@/components/team/invite-link";
import { Card } from "@/components/ui";
import { removeAppLoginAction, type AccessResult } from "@/lib/team/access-actions";

/** The person's login: invite them, send a new password link or take the access away. */
export function AppAccessCard({
  memberId,
  name,
  phone,
  login,
  admin,
  active,
  canManage,
}: {
  memberId: string;
  name: string;
  phone: string;
  login: string | null;
  admin: boolean;
  active: boolean;
  /** An admin manages users; only the owner manages admins. */
  canManage: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = useState<AccessResult | null>(null);
  const [pending, setPending] = useState(false);

  const remove = async () => {
    if (!window.confirm("Remove this person's access?")) return;
    setPending(true);
    try {
      const next = await removeAppLoginAction(memberId);
      setResult(next);
      if (next.ok) router.refresh();
    } catch {
      setResult({ ok: false, message: "Could not save. Check your connection and try again." });
    }
    setPending(false);
  };

  return (
    <Card className="mt-4 p-5">
      <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">App access</h2>
      <p className="mt-1 text-sm text-ink-soft">
        {login ? <>Signs in with <strong className="text-ink">{login}</strong>. </> : "No login yet. "}
        {admin
          ? "As an administrator they open everything, on the phone and on the computer."
          : "They see only their own jobs in the phone app, without prices."}
      </p>
      {!canManage ? (
        <p className="mt-3 text-sm font-semibold text-ink">Only the owner can change an administrator&apos;s access.</p>
      ) : !active ? (
        <p className="mt-3 text-sm font-semibold text-ink">Reactivate this person to invite them.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <InviteLink key={login ?? "none"} memberId={memberId} name={name} phone={phone} hasLogin={Boolean(login)} />
          {login ? (
            <button type="button" disabled={pending} onClick={remove} className="h-11 rounded-xl border border-line bg-card px-4 text-sm font-bold text-rose-700 hover:bg-cream">
              Remove access
            </button>
          ) : null}
        </div>
      )}
      {result ? <p className={`mt-2 text-sm font-medium ${result.ok ? "text-accent" : "text-rose-700"}`}>{result.message}</p> : null}
    </Card>
  );
}
