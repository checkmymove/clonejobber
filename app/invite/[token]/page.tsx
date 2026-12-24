import type { Metadata } from "next";
import { InviteForm } from "@/components/auth/invite-form";
import { openInvite } from "@/lib/auth/invite";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Job To Go – your login",
  robots: { index: false, follow: false },
  // The address is the permission: it must not travel to other sites.
  referrer: "no-referrer",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await openInvite(token);
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6">
        {invite ? (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Hi {invite.member.name.split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-ink-soft">
              {invite.login ? "Choose a new password for Job To Go." : `Create your Job To Go login for ${invite.member.company}.`}
            </p>
            <InviteForm token={token} email={invite.login?.email ?? invite.member.email} fixedEmail={Boolean(invite.login)} />
          </>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">This link no longer works</h1>
            <p className="mt-2 text-sm text-ink-soft">It has expired or was already used. Ask your manager for a new one.</p>
            <a href="/login?next=/app" className="mt-4 inline-block py-2 text-sm font-bold text-accent">I already have a login</a>
          </>
        )}
      </div>
    </main>
  );
}
