"use client";

import { createContext, useCallback, useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, PenLine, Play, Square } from "lucide-react";
import { SignaturePad } from "@/components/app/signature-pad";
import { Box, ErrorText, Field, Sheet, areaClass, attempt, inputClass, outlineButton, primaryButton } from "@/components/app/ui";
import { LiveClock } from "@/components/team/team-ui";
import { TimeField } from "@/components/time-field";
import { openPicker } from "@/components/date-field";
import { completeVisitFromApp, saveSignature, startCrewTimer, startVisitTimer, stopCrewTimer, stopTimer, type CompleteInput } from "@/lib/app/actions";
import { CHECKLIST_STATEMENT } from "@/lib/app/checklist";
import type { AppChecklist, CrewClock } from "@/lib/app/queries";
import { formatDateTimeLondon } from "@/lib/format";

type Timer = { seconds: number; running: boolean; elsewhere: string | null; now: string } | null;
// Two labels side by side on one line, on the narrowest phones too.
const tight = "px-1! text-sm!";
type Step = "missing" | "sign" | "signed" | "skip" | "confirm" | "options" | "visit" | "start" | "stop";

const OpenChecklist = createContext<() => void>(() => {});

/** The Checklist box of the Visit tab; the signing itself opens over the page from VisitWork. */
export function ChecklistBox({ checklist }: { checklist: AppChecklist | null }) {
  const open = useContext(OpenChecklist);
  return (
    <Box title="Checklist">
      {checklist?.signed ? (
        <>
          <p className="text-sm font-bold text-accent">✓ Signed by the customer</p>
          <p className="text-sm text-ink-soft">
            {formatDateTimeLondon(checklist.at)} · collected by {checklist.by}
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/app/files/signature/${checklist.id}?v=${encodeURIComponent(checklist.at)}`} alt="Customer signature" className="mt-2 h-28 w-full rounded-xl border border-line bg-white object-contain" />
        </>
      ) : (
        <>
          <p className="text-sm text-ink">
            {checklist ? `Completed without a signature: ${checklist.skipReason}` : "The customer confirms the delivery and signs."}
          </p>
          <button type="button" onClick={open} className={`${outlineButton} mt-3`}>
            <PenLine size={16} aria-hidden /> Collect Signature
          </button>
        </>
      )}
    </Box>
  );
}

/**
 * Start / Stop, Complete Service and the customer's checklist.
 * The crew's Complete goes back to Home; a manager finishing the job's last visit is asked what comes next.
 */
export function VisitWork({
  visitId,
  done,
  last,
  timer,
  crew,
  me,
  ready,
  checklist,
  manager,
  team,
  today,
  children,
}: {
  visitId: string;
  done: boolean;
  last: boolean;
  /** A collaborator's own clock. */
  timer: Timer;
  /** Managers: the clocks of everyone on the visit. */
  crew: { people: CrewClock[]; now: string } | null;
  me: string | null;
  /** False until the database has the checklist tables: completing then asks for nothing. */
  ready: boolean;
  checklist: AppChecklist | null;
  manager: { hasInvoice: boolean } | null;
  team: { id: string; name: string }[];
  today: string;
  /** The tabs, under the buttons. */
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step | null>(null);
  /** The checklist was opened by Complete Service, so signing goes on to complete. */
  const [completing, setCompleting] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [visit, setVisit] = useState({ date: "", start: "", end: "", memberIds: [] as string[] });
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const signed = Boolean(checklist?.signed);
  const running = crew ? crew.people.some((p) => p.running) : Boolean(timer?.running);
  const onClock = crew?.people.filter((p) => p.running) ?? [];
  const offClock = crew?.people.filter((p) => !p.running) ?? [];
  // Who a manager may start: the visit's crew and themselves, or the whole team when nobody is on it yet.
  const starters = crew?.people.length ? [...offClock, ...team.filter((m) => m.id === me && !crew.people.some((p) => p.id === me))] : team;
  const choices = step === "stop" ? onClock : starters;
  const [picked, setPicked] = useState<string[]>([]);

  const close = useCallback(() => {
    setStep(null);
    setCompleting(false);
    setMessage(null);
  }, []);

  const openChecklist = useCallback(() => {
    setMessage(null);
    setSignature(null);
    setStep("sign");
  }, []);

  const clock = (run: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const result = await attempt(run);
      setMessage(result.ok ? null : result.message ?? "Could not change the timer.");
      if (!result.ok) return;
      setStep(null);
      router.refresh();
    });

  const start = () => {
    if (!crew) return clock(() => startVisitTimer(visitId));
    setMessage(null);
    setPicked(offClock.map((p) => p.id));
    setStep("start");
  };

  const stop = () => {
    if (!crew) return clock(stopTimer);
    const ids = onClock.map((p) => p.id);
    if (ids.length === 1) return clock(() => stopCrewTimer(visitId, ids));
    setMessage(null);
    setPicked(ids);
    setStep("stop");
  };

  const complete = (input: CompleteInput) =>
    startTransition(async () => {
      const result = await attempt(() => completeVisitFromApp(visitId, { skipReason: reason, ...input }));
      if (!result.ok) {
        setMessage(result.message ?? "Could not complete the visit.");
        return;
      }
      const invoiceId = "invoiceId" in result ? result.invoiceId : undefined;
      router.push(manager && invoiceId ? `/app/invoices/${invoiceId}` : "/app");
      router.refresh();
    });

  /** Signature settled: ask a manager about the job, or complete straight away. */
  const next = () => {
    setMessage(null);
    if (manager && last) setStep("options");
    else complete({});
  };

  const onComplete = () => {
    setMessage(null);
    setCompleting(true);
    if (ready && !signed) setStep("missing");
    else if (manager && last) setStep("options");
    else setStep("confirm");
  };

  const markComplete = () =>
    startTransition(async () => {
      if (!signature) return;
      const result = await attempt(() => saveSignature(visitId, signature));
      if (!result.ok) {
        setMessage(result.message ?? "Could not save the signature.");
        return;
      }
      setMessage(null);
      setStep("signed");
      router.refresh();
    });

  return (
    <div className="space-y-3">
      {timer && (timer.running || timer.seconds > 0) ? (
        <p className="flex items-center justify-between rounded-2xl border border-line bg-card px-4 py-3 text-sm font-bold text-ink">
          Time on visit
          <LiveClock seconds={timer.seconds} runningSince={timer.running ? timer.now : null} serverNow={timer.now} className="text-lg" />
        </p>
      ) : null}
      {crew?.people.some((p) => p.running || p.seconds > 0) ? (
        <div className="rounded-2xl border border-line bg-card px-4 py-3 text-sm text-ink">
          <p className="font-bold">Time on visit</p>
          <ul>
            {crew.people.filter((p) => p.running || p.seconds > 0).map((p) => (
              <li key={p.id} className="mt-1 flex items-center justify-between gap-3">
                {p.name}
                <LiveClock seconds={p.seconds} runningSince={p.running ? crew.now : null} serverNow={crew.now} className="text-lg font-bold" />
              </li>
            ))}
          </ul>
          {!done && running && starters.length ? (
            <button type="button" disabled={pending} onClick={start} className="mt-1 min-h-11 text-sm font-bold text-accent">Start someone else</button>
          ) : null}
        </div>
      ) : null}
      {done ? (
        <p className="flex items-center gap-2 rounded-2xl bg-accent-soft p-4 text-sm font-extrabold text-accent">
          <CircleCheck size={18} aria-hidden /> Visit complete
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {running ? (
            <button type="button" disabled={pending} onClick={stop} className={`${outlineButton} ${tight}`}>
              <Square size={16} aria-hidden /> Stop Timer
            </button>
          ) : (
            <button type="button" disabled={pending || (!timer && !crew)} onClick={start} className={`${primaryButton} ${tight}`}>
              <Play size={16} aria-hidden /> Start Time
            </button>
          )}
          <button type="button" disabled={pending} onClick={onComplete} className={`${running ? primaryButton : outlineButton} ${tight}`}>
            <CircleCheck size={16} aria-hidden /> Complete Service
          </button>
        </div>
      )}
      {!done && timer?.elsewhere && !timer.running ? (
        <p className="text-sm font-semibold text-amber-800">
          Your timer is running on {timer.elsewhere}. Starting here stops it there.
        </p>
      ) : null}
      {!done && !timer && !crew ? (
        <p className="text-sm text-ink-soft">To use the timer, add your login email to your own record in Team.</p>
      ) : null}
      {step === null ? <ErrorText>{message}</ErrorText> : null}

      <OpenChecklist.Provider value={openChecklist}>{children}</OpenChecklist.Provider>

      {step === "start" || step === "stop" ? (
        <Sheet title={step === "start" ? "Who is starting?" : "Who is stopping?"} onClose={close}>
          {step === "start" ? <p className="text-sm text-ink-soft">A timer running on another job stops there.</p> : null}
          <fieldset>
            <legend className="sr-only">Team</legend>
            {choices.map((m) => (
              <label key={m.id} className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                <input
                  type="checkbox"
                  checked={picked.includes(m.id)}
                  onChange={(e) => setPicked((now) => (e.target.checked ? [...now, m.id] : now.filter((id) => id !== m.id)))}
                  className="h-5 w-5 accent-[#2f7d3b]"
                />
                {m.name}
              </label>
            ))}
          </fieldset>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || !picked.length} onClick={() => clock(() => (step === "start" ? startCrewTimer : stopCrewTimer)(visitId, picked))} className={primaryButton}>
            {step === "start" ? <><Play size={16} aria-hidden /> Start Time</> : <><Square size={16} aria-hidden /> Stop Timer</>}
          </button>
        </Sheet>
      ) : null}

      {step === "missing" ? (
        <Sheet title="A checklist isn't filled out" onClose={close}>
          <p className="text-sm text-ink-soft">Ask the customer to sign before completing the visit.</p>
          <button type="button" onClick={openChecklist} className={primaryButton}>Fill Out Checklist</button>
          <button type="button" onClick={() => setStep("skip")} className={outlineButton}>Complete without signature</button>
        </Sheet>
      ) : null}

      {step === "skip" ? (
        <Sheet title="Complete without signature" onClose={close}>
          <Field label="Why didn't the customer sign?">
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} className={areaClass} />
          </Field>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || !reason.trim()} onClick={next} className={primaryButton}>Complete Service</button>
        </Sheet>
      ) : null}

      {step === "sign" ? (
        <Sheet title="Checklist" onClose={close}>
          <p className="text-[15px] leading-relaxed text-ink">{CHECKLIST_STATEMENT}</p>
          <SignaturePad onChange={setSignature} />
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || !signature} onClick={markComplete} className={primaryButton}>
            {pending ? "Saving…" : "Mark Checklist Complete"}
          </button>
        </Sheet>
      ) : null}

      {step === "signed" ? (
        <Sheet title="Checklist completed" onClose={close}>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending} onClick={() => (completing ? next() : close())} className={primaryButton}>
            {completing ? "Done, complete service" : "Done"}
          </button>
          <button type="button" disabled={pending} onClick={openChecklist} className={outlineButton}>Keep Editing</button>
        </Sheet>
      ) : null}

      {step === "confirm" ? (
        <Sheet title="Complete this visit?" onClose={close}>
          <p className="text-sm text-ink-soft">Every timer running on it stops.</p>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending} onClick={() => complete({})} className={primaryButton}>Complete Service</button>
          <button type="button" onClick={close} className={outlineButton}>Cancel</button>
        </Sheet>
      ) : null}

      {step === "options" ? (
        <Sheet title="Complete final visit and..." onClose={close}>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending} onClick={() => complete({ choice: "invoice_now" })} className={primaryButton}>
            {manager?.hasInvoice ? "Close job and open its invoice" : "Close job and invoice now"}
          </button>
          {manager?.hasInvoice ? null : (
            <button type="button" disabled={pending} onClick={() => complete({ choice: "invoice_later" })} className={outlineButton}>Close job and invoice later</button>
          )}
          <button type="button" disabled={pending} onClick={() => { setMessage(null); setStep("visit"); }} className={outlineButton}>Schedule new visit</button>
          <button type="button" disabled={pending} onClick={() => complete({ choice: "keep" })} className={outlineButton}>Keep current status</button>
          <button type="button" onClick={close} className="h-11 w-full text-sm font-bold text-ink-soft">Cancel</button>
        </Sheet>
      ) : null}

      {step === "visit" ? (
        <Sheet title="Schedule new visit" onClose={close}>
          <Field label="Date">
            <input type="date" min={today} value={visit.date} onClick={openPicker} onChange={(e) => setVisit({ ...visit, date: e.target.value })} className={inputClass} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <div className="text-sm font-bold text-ink">
              <span className="mb-1 block">Start time</span>
              <TimeField ariaLabel="Start time" value={visit.start} onChange={(start) => setVisit((v) => ({ ...v, start }))} className={inputClass} />
            </div>
            <div className="text-sm font-bold text-ink">
              <span className="mb-1 block">End time</span>
              <TimeField ariaLabel="End time" value={visit.end} onChange={(end) => setVisit((v) => ({ ...v, end }))} className={inputClass} />
            </div>
          </div>
          <fieldset>
            <legend className="text-sm font-bold text-ink">Team</legend>
            {team.map((m) => (
              <label key={m.id} className="flex min-h-11 items-center gap-3 text-[15px] text-ink">
                <input
                  type="checkbox"
                  checked={visit.memberIds.includes(m.id)}
                  onChange={(e) =>
                    setVisit({ ...visit, memberIds: e.target.checked ? [...visit.memberIds, m.id] : visit.memberIds.filter((id) => id !== m.id) })
                  }
                  className="h-5 w-5 accent-[#2f7d3b]"
                />
                {m.name}
              </label>
            ))}
          </fieldset>
          <ErrorText>{message}</ErrorText>
          <button type="button" disabled={pending || !visit.date} onClick={() => complete({ choice: "new_visit", newVisit: visit })} className={primaryButton}>
            Save and complete this visit
          </button>
        </Sheet>
      ) : null}
    </div>
  );
}
