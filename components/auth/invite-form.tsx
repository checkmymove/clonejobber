"use client";

import { useActionState } from "react";
import { ErrorText, Field, inputClass, primaryButton } from "@/components/app/ui";
import { acceptInvite } from "@/lib/auth/invite-actions";

export function InviteForm({ token, email, fixedEmail }: { token: string; email: string; fixedEmail: boolean }) {
  const [state, action, pending] = useActionState(acceptInvite.bind(null, token), {});
  return (
    <form action={action} className="mt-5 space-y-4">
      <Field label="Email">
        <input name="email" type="email" autoComplete="username" required defaultValue={email} readOnly={fixedEmail} className={`${inputClass} read-only:bg-stone-100`} />
      </Field>
      <Field label="Password (at least 10 characters)">
        <input name="password" type="password" autoComplete="new-password" required minLength={10} className={inputClass} />
      </Field>
      <Field label="Repeat the password">
        <input name="again" type="password" autoComplete="new-password" required minLength={10} className={inputClass} />
      </Field>
      <ErrorText>{state.message}</ErrorText>
      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? "Saving…" : fixedEmail ? "Save password and sign in" : "Create login"}
      </button>
    </form>
  );
}
