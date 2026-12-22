"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Pencil } from "lucide-react";
import { LinesEditor, fromLines, toLines, type Amounts, type CatalogChoice } from "@/components/app/lines-editor";
import { Box, ErrorText, Sheet, areaClass, attempt, outlineButton, primaryButton } from "@/components/app/ui";
import { NO_VISIT, VisitFields, type VisitValues } from "@/components/app/visit-fields";
import { saveLinesFromApp, saveNotesFromApp, saveVisitFromApp } from "@/lib/app/funnel-actions";

function useSave() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const close = useCallback(() => {
    setOpen(false);
    setMessage(null);
  }, []);
  const save = (run: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      const result = await attempt(run);
      if (!result.ok) {
        setMessage(result.message ?? "Could not save.");
        return;
      }
      close();
      router.refresh();
    });
  return { open, setOpen, close, message, pending, save };
}

const pencil = "grid h-10 w-10 place-items-center rounded-xl text-accent";

/** Pencil of the Products & services box of a job or invoice. */
export function EditLines({
  kind,
  id,
  lines: saved,
  amounts: savedAmounts,
  catalog,
}: {
  kind: "job" | "invoice";
  id: string;
  lines: { name: string; qty: string; unitPrice: string; description: string }[];
  amounts: Amounts;
  catalog: CatalogChoice[];
}) {
  const s = useSave();
  const [lines, setLines] = useState(() => toLines(saved));
  const [amounts, setAmounts] = useState(savedAmounts);
  return (
    <>
      <button
        type="button"
        aria-label="Edit products & services"
        onClick={() => {
          setLines(toLines(saved));
          setAmounts(savedAmounts);
          s.setOpen(true);
        }}
        className={pencil}
      >
        <Pencil size={17} />
      </button>
      {s.open ? (
        <Sheet title="Edit items" onClose={s.close}>
          <LinesEditor lines={lines} onLines={setLines} amounts={amounts} onAmounts={setAmounts} catalog={catalog} />
          <ErrorText>{s.message}</ErrorText>
          <button type="button" disabled={s.pending} onClick={() => s.save(() => saveLinesFromApp(kind, id, fromLines(lines), amounts))} className={primaryButton}>
            {s.pending ? "Saving…" : "Save items"}
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

/** Adds a visit to a job, or changes one. */
export function EditVisit({
  jobId,
  visit,
  title,
  label = "Schedule visit",
  minutes,
  team,
}: {
  jobId: string;
  visit?: VisitValues & { id: string };
  /** Kind of a new visit ("Packing service"), when the job tells them apart. */
  title?: string;
  label?: string;
  minutes?: number;
  team: { id: string; name: string }[];
}) {
  const s = useSave();
  const [values, setValues] = useState<VisitValues>(visit ?? NO_VISIT);
  const show = () => {
    setValues(visit ?? NO_VISIT);
    s.setOpen(true);
  };
  return (
    <>
      {visit ? (
        <button type="button" aria-label="Edit visit" onClick={show} className={pencil}><Pencil size={17} /></button>
      ) : (
        <button type="button" onClick={show} className={outlineButton}><CalendarPlus size={18} aria-hidden /> {label}</button>
      )}
      {s.open ? (
        <Sheet title={visit ? "Edit visit" : label} onClose={s.close}>
          <VisitFields value={values} onChange={setValues} team={team} minutes={minutes} />
          <ErrorText>{s.message}</ErrorText>
          <button
            type="button"
            disabled={s.pending || !values.date}
            onClick={() =>
              s.save(() =>
                saveVisitFromApp(jobId, {
                  visitId: visit?.id ?? null, title: visit ? undefined : title,
                  date: values.date, start: values.start, end: values.end, memberIds: values.memberIds, instructions: values.instructions,
                }),
              )
            }
            className={primaryButton}
          >
            {s.pending ? "Saving…" : "Save visit"}
          </button>
        </Sheet>
      ) : null}
    </>
  );
}

/** Internal notes of a quote, job or invoice: the same ones as on the desktop. */
export function NotesBox({ kind, id, notes }: { kind: "quote" | "job" | "invoice"; id: string; notes: string }) {
  const s = useSave();
  const [text, setText] = useState(notes);
  return (
    <Box
      title="Internal notes"
      action={
        <button type="button" aria-label="Edit internal notes" onClick={() => { setText(notes); s.setOpen(true); }} className={pencil}>
          <Pencil size={17} />
        </button>
      }
    >
      <p className="whitespace-pre-wrap text-sm text-ink">{notes.trim() || "No notes yet."}</p>
      {s.open ? (
        <Sheet title="Internal notes" onClose={s.close}>
          <textarea aria-label="Internal notes" value={text} onChange={(e) => setText(e.target.value)} rows={8} className={areaClass} />
          <p className="text-xs text-ink-soft">Only the office sees these. The client and the crew don&apos;t.</p>
          <ErrorText>{s.message}</ErrorText>
          <button type="button" disabled={s.pending} onClick={() => s.save(() => saveNotesFromApp(kind, id, text))} className={primaryButton}>
            {s.pending ? "Saving…" : "Save notes"}
          </button>
        </Sheet>
      ) : null}
    </Box>
  );
}
