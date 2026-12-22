"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui";
import { removeAppLoginAction, saveAppLoginAction, type AccessResult } from "@/lib/team/access-actions";

/** Lets the account owner give a team member a login for the mobile app. */
export function AppAccessCard({
  memberId,
  memberEmail,
  login,
  admin,
  active,
}: {
  memberId: string;
  memberEmail: string;
  login: string | null;
  admin: boolean;
  active: boolean;
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<AccessResult | null>(null);
  const [pending, setPending] = useState(false);

  const run = async (action: () => Promise<AccessResult>) => {
    setPending(true);
    setResult(null);
    try {
      const next = await action();
      setResult(next);
      if (next.ok) {
        setPassword("");
        router.refresh();
      }
    } catch {
      setResult({ ok: false, message: "Could not save. Check your connection and try again." });
    }
    setPending(false);
  };

  return (
    <Card className="mt-4 p-5">
      <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-ink-soft">App access</h2>
      <p className="mt-1 text-sm text-ink-soft">
        {login ? (
          <>
            Signs in to the app with <strong className="text-ink">{login}</strong>.
          </>
        ) : (
          <>No app login yet. They will sign in with {memberEmail || "the email in Personal info"}.</>
        )}{" "}
        {admin
          ? "As an admin they see every job and its prices in the app."
          : "They see only their own jobs, without prices."}
      </p>
      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => saveAppLoginAction(memberId, password));
        }}
      >
        <label className="block text-xs font-semibold text-ink-mute">
          {login ? "New password" : "Password"} (at least 10 characters)
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block h-10 w-64 rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-accent"
          />
        </label>
        <button
          type="submit"
          disabled={pending || !active || password.length < 10}
          className="h-10 rounded-xl bg-ink px-4 text-sm font-bold text-white disabled:opacity-50"
        >
          {login ? "Set new password" : "Create app login"}
        </button>
        {login ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (window.confirm("Remove this person's app access?")) void run(() => removeAppLoginAction(memberId));
            }}
            className="h-10 rounded-xl border border-line bg-card px-4 text-sm font-bold text-rose-700 hover:bg-cream"
          >
            Remove access
          </button>
        ) : null}
      </form>
      {result ? (
        <p className={`mt-2 text-sm font-medium ${result.ok ? "text-accent" : "text-rose-700"}`}>{result.message}</p>
      ) : null}
    </Card>
  );
}
