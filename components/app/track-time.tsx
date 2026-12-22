"use client";

import Link from "next/link";
import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play, Square } from "lucide-react";
import { ErrorText, Sheet, attempt, outlineButton, primaryButton } from "@/components/app/ui";
import { LiveClock } from "@/components/team/team-ui";
import { startGeneralTimer, startVisitTimer, stopTimer } from "@/lib/app/actions";

/** Timesheet › Track Time: Clock In on one of today's visits, or on General time. */
export function TrackTime({
  running,
  now,
  visits,
}: {
  running: { label: string; seconds: number; startedAt: string; visitId: string | null } | null;
  now: string;
  visits: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => setOpen(false), []);
  const run = (action: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const result = await attempt(action);
      setMessage(result.ok ? null : result.message ?? "Could not change the timer.");
      if (!result.ok) return;
      setOpen(false);
      router.refresh();
    });

  return (
    <section className="rounded-2xl border border-line bg-card p-5 text-center">
      {running ? (
        <>
          <LiveClock key={running.startedAt} seconds={running.seconds} runningSince={running.startedAt} serverNow={now} className="text-4xl font-extrabold" />
          <p className="mt-1 text-sm font-semibold text-ink-soft">
            Clocked in on {running.visitId ? <Link href={`/app/visits/${running.visitId}`} className="font-bold text-accent underline">{running.label}</Link> : running.label}
          </p>
          <button type="button" disabled={pending} onClick={() => run(stopTimer)} className={`${outlineButton} mt-4`}>
            <Square size={16} aria-hidden /> Clock Out
          </button>
        </>
      ) : (
        <>
          <p className="text-4xl font-extrabold tabular-nums text-ink">00:00:00</p>
          <p className="mt-1 text-sm font-semibold text-ink-soft">Not clocked in</p>
          <button type="button" disabled={pending} onClick={() => setOpen(true)} className={`${primaryButton} mt-4`}>
            <Play size={16} aria-hidden /> Clock In
          </button>
        </>
      )}
      {open ? null : <div className="mt-3 text-left"><ErrorText>{message}</ErrorText></div>}
      {open ? (
        <Sheet title="Clock In" onClose={close}>
          <p className="text-left text-sm font-extrabold text-ink">Visit</p>
          {visits.length === 0 ? <p className="text-left text-sm text-ink-soft">No visits left today.</p> : null}
          {visits.map((v) => (
            <button key={v.id} type="button" disabled={pending} onClick={() => run(() => startVisitTimer(v.id))} className={outlineButton}>
              <span className="truncate">{v.label}</span>
            </button>
          ))}
          <p className="text-left text-sm font-extrabold text-ink">Not on a visit</p>
          <button type="button" disabled={pending} onClick={() => run(startGeneralTimer)} className={outlineButton}>General</button>
          <ErrorText>{message}</ErrorText>
        </Sheet>
      ) : null}
    </section>
  );
}
