"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Pencil, X } from "lucide-react";
import { PhotoGrid } from "@/components/app/photo-grid";
import { ErrorText, Sheet, areaClass, attempt, outlineButton, primaryButton } from "@/components/app/ui";
import { addNotePhoto, deleteNote, saveNote } from "@/lib/app/actions";
import type { AppNote } from "@/lib/app/queries";
import { formatDateTimeLondon } from "@/lib/format";
import { compressImages } from "@/lib/images/compress";

const TABS = ["Visit", "Details", "Notes", "Files"] as const;
type Tab = (typeof TABS)[number];

// Small enough for a weak signal, and well under the server's 4.5 MB request limit.
const PHOTO_BUDGET = 900 * 1024;
const MAX_PHOTOS = 50;

type Draft = { id: string | null; content: string; photos: File[]; existing: number; canDelete: boolean };

export function VisitTabs({
  visitId,
  notesReady,
  notes,
  visit,
  details,
  files,
}: {
  visitId: string;
  notesReady: boolean;
  notes: AppNote[];
  visit: React.ReactNode;
  details: React.ReactNode;
  files: React.ReactNode;
}) {
  const [tab, setTab] = useState<Tab>("Visit");
  const [draft, setDraft] = useState<Draft | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const closeEditor = useCallback(() => setDraft(null), []);
  const blank: Draft = { id: null, content: "", photos: [], existing: 0, canDelete: false };

  return (
    <>
      <div role="tablist" aria-label="Job" className="grid grid-cols-4 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`min-h-11 border-b-2 text-sm font-bold ${tab === t ? "border-accent text-accent" : "border-transparent text-ink-soft"}`}
          >
            {t}
          </button>
        ))}
      </div>
      {/* Hidden, not unmounted: a tab change must not lose a signature or a form in progress. */}
      <div role="tabpanel" className="mt-3">
        <div hidden={tab !== "Visit"}>{visit}</div>
        <div hidden={tab !== "Details"}>{details}</div>
        <div hidden={tab !== "Files"}>{files}</div>
        {tab === "Notes" ? (
          <div className="space-y-3">
            {notesReady ? (
              <button type="button" onClick={() => setDraft(blank)} className={outlineButton}>
                <Pencil size={16} aria-hidden /> Add Note
              </button>
            ) : null}
            {notes.length === 0 ? <p className="rounded-2xl border border-line bg-card p-4 text-sm text-ink-soft">This visit has no notes</p> : null}
            {notes.map((n) => (
              <article key={n.id} className="rounded-2xl border border-line bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-ink-soft">
                    <span className="font-bold text-ink">{n.author}</span> · {formatDateTimeLondon(n.at)}
                    {n.edited ? " · edited" : ""}
                  </p>
                  {n.canEdit ? (
                    <button
                      type="button"
                      aria-label="Edit note"
                      onClick={() => setDraft({ id: n.id, content: n.content, photos: [], existing: n.photos.length, canDelete: true })}
                      className="-m-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-ink-soft"
                    >
                      <Pencil size={16} />
                    </button>
                  ) : null}
                </div>
                {n.content ? <p className="mt-2 whitespace-pre-wrap text-[15px] text-ink">{n.content}</p> : null}
                {n.photos.length ? (
                  <div className="mt-2">
                    <PhotoGrid small files={n.photos.map((p) => ({ ...p, image: true }))} />
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : null}
      </div>

      {notesReady ? (
        <>
          <input
            ref={camera}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              const photos = [...(e.target.files ?? [])];
              e.target.value = "";
              if (photos.length) setDraft({ ...blank, photos });
            }}
          />
          <button
            type="button"
            onClick={() => camera.current?.click()}
            aria-label="Take a photo"
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-accent text-white shadow-lg"
          >
            <Camera size={24} />
          </button>
        </>
      ) : null}
      {draft ? <NoteEditor visitId={visitId} initial={draft} onClose={closeEditor} onSaved={() => setTab("Notes")} /> : null}
    </>
  );
}

function NoteEditor({ visitId, initial, onClose, onSaved }: { visitId: string; initial: Draft; onClose: () => void; onSaved: () => void }) {
  const router = useRouter();
  const [noteId, setNoteId] = useState(initial.id);
  const [content, setContent] = useState(initial.content);
  const [photos, setPhotos] = useState(initial.photos);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => photos.map((file) => URL.createObjectURL(file)), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  const room = MAX_PHOTOS - initial.existing;
  const busy = progress !== null;

  // A tap outside must not throw away what was written or photographed.
  const close = useCallback(() => {
    if (busy) return;
    const unsaved = photos.length > 0 || content.trim() !== initial.content.trim();
    if (!unsaved || window.confirm("Discard this note?")) onClose();
  }, [busy, content, initial.content, onClose, photos.length]);

  const add = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = [...(e.target.files ?? [])];
    e.target.value = "";
    setPhotos((now) => [...now, ...picked].slice(0, room));
  };

  const save = async () => {
    setMessage(null);
    setProgress("Saving…");
    const saved = await attempt(() => saveNote(visitId, noteId, content));
    if (!saved.ok || !("noteId" in saved) || !saved.noteId) {
      setProgress(null);
      setMessage(saved.message ?? "Could not save the note.");
      return;
    }
    // From here a retry adds to this same note.
    setNoteId(saved.noteId);
    const failed: File[] = [];
    let reason = "";
    for (const [i, photo] of photos.entries()) {
      setProgress(`Uploading photo ${i + 1} of ${photos.length}…`);
      const [small] = await compressImages([photo], PHOTO_BUDGET);
      const form = new FormData();
      form.set("noteId", saved.noteId);
      form.set("photo", small);
      const sent = await attempt(() => addNotePhoto(form));
      if (!sent.ok) {
        failed.push(photo);
        reason = sent.message ?? "";
      }
    }
    setProgress(null);
    router.refresh();
    onSaved();
    if (failed.length) {
      setPhotos(failed);
      setMessage(`The note is saved, but ${failed.length} ${failed.length === 1 ? "photo" : "photos"} did not upload. ${reason} Tap Save to try again.`);
      return;
    }
    onClose();
  };

  const remove = async () => {
    if (!noteId || !window.confirm("Delete this note and its photos?")) return;
    setProgress("Deleting…");
    const result = await attempt(() => deleteNote(noteId));
    setProgress(null);
    if (!result.ok) {
      setMessage(result.message ?? "Could not delete the note.");
      return;
    }
    router.refresh();
    onClose();
  };

  return (
    <Sheet title={initial.id ? "Edit note" : "New note"} onClose={close}>
      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={5}
        maxLength={5000}
        disabled={busy}
        aria-label="Note"
        placeholder="Write a note to your team"
        className={areaClass}
      />
      {photos.length ? (
        <div className="grid grid-cols-4 gap-2">
          {previews.map((url, i) => (
            <div key={url} className="relative aspect-square overflow-hidden rounded-xl border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
              <button type="button" disabled={busy} aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((now) => now.filter((_, n) => n !== i))} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={add} />
      <input ref={library} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={add} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy || photos.length >= room} onClick={() => camera.current?.click()} className={outlineButton}>
          <Camera size={16} aria-hidden /> {photos.length ? `${initial.existing + photos.length}/${MAX_PHOTOS}` : "Camera"}
        </button>
        <button type="button" disabled={busy || photos.length >= room} onClick={() => library.current?.click()} className={outlineButton}>
          <ImagePlus size={16} aria-hidden /> Photos
        </button>
      </div>
      <ErrorText>{message}</ErrorText>
      <button type="button" disabled={busy || (!content.trim() && photos.length === 0 && initial.existing === 0)} onClick={save} className={primaryButton}>
        {progress ?? "Save"}
      </button>
      {initial.canDelete ? (
        <button type="button" disabled={busy} onClick={remove} className="h-11 w-full text-sm font-bold text-rose-700">
          Delete note
        </button>
      ) : null}
    </Sheet>
  );
}
