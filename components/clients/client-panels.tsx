"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, ExternalLink, FileText, Mail, MessageSquare, NotebookPen, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/lib/clients/crm-actions";
import { JB, Modal, ghostButton, iconButton } from "@/components/clients/client-view";
import { NoteForm, TagForm } from "@/components/clients/crm-forms";

type Action = (prev: ActionResult, fd: FormData) => Promise<ActionResult>;

const panel = "rounded-lg border border-[#dadfe2] bg-white";
const h3 = cn("text-xl font-bold", JB.ink);

// --------------------------------------------------------------------- tags

export function TagsCard({
  tags,
  addTag,
}: {
  tags: { id: string; name: string; remove: () => Promise<void> }[];
  addTag: Action;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <section className={panel}>
      <div className="flex items-center justify-between p-4 pb-2">
        <h3 className={h3}>Tags</h3>
        {!adding ? (
          <button type="button" aria-label="Add tag" className={iconButton} onClick={() => setAdding(true)}>
            <Plus size={22} />
          </button>
        ) : null}
      </div>
      <div className="px-4 pb-4">
        {tags.length ? (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <span
                key={t.id}
                className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadfe2] pl-3 pr-1.5 text-sm", JB.ink)}
              >
                {t.name}
                <form action={t.remove} className="inline-flex">
                  <button type="submit" aria-label={`Remove tag ${t.name}`} className="grid h-5 w-5 place-items-center rounded-full hover:bg-[#eef1f2]">
                    <X size={13} />
                  </button>
                </form>
              </span>
            ))}
          </div>
        ) : !adding ? (
          <p className={cn("text-sm", JB.soft)}>This client has no tags</p>
        ) : null}
        {adding ? <TagForm action={addTag} onCancel={() => setAdding(false)} /> : null}
      </div>
    </section>
  );
}

// -------------------------------------------------------------------- notes

export function NotesCard({
  notes,
  addNote,
}: {
  notes: { id: string; author: string; content: string; date: string; remove: () => Promise<void> }[];
  addNote: Action;
}) {
  const [writing, setWriting] = useState(false);
  return (
    <section className={panel}>
      <div className="p-4">
        <h3 className={h3}>Notes</h3>
      </div>
      <div className="space-y-3 px-4 pb-4">
        {writing ? (
          <NoteForm action={addNote} onCancel={() => setWriting(false)} />
        ) : (
          <button
            type="button"
            onClick={() => setWriting(true)}
            className={cn(
              "flex w-full flex-col items-center gap-3 rounded-lg border-2 border-dashed border-[#dadfe2] px-4 text-center hover:border-[#388523]",
              notes.length ? "py-5" : "py-14",
            )}
          >
            <span className="grid h-14 w-14 place-items-center rounded-full bg-[#f9f8f6] text-[#233d48]">
              <NotebookPen size={22} />
            </span>
            <span className={cn("text-sm", JB.text)}>Leave an internal note for yourself or a team member</span>
          </button>
        )}
        {notes.map((n) => (
          <div key={n.id} className="rounded-lg bg-[#f9f8f6] p-3 text-sm">
            <p className={cn("whitespace-pre-wrap [overflow-wrap:anywhere]", JB.text)}>{n.content}</p>
            <div className={cn("mt-1.5 flex items-center justify-between text-xs", JB.soft)}>
              <span>
                {n.author} · {n.date}
              </span>
              <form action={n.remove}>
                <button type="submit" aria-label="Delete note" className="grid h-6 w-6 place-items-center rounded hover:bg-[#eef1f2] hover:text-rose-700">
                  <Trash2 size={14} />
                </button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ------------------------------------------------------------ communication

export interface CommRow {
  id: string;
  channel: string;
  to: string;
  toAddress: string;
  date: string;
  sentOn: string;
  subject: string;
  text: string;
  status: string;
  dialogTitle: string;
  link: { href: string; label: string } | null;
}

const STATUS_LABEL: Record<string, string> = {
  logged: "Logged",
  sent: "Sent",
  delivered: "Delivered",
  opened: "Opened",
  clicked: "Clicked",
  bounced: "Bounced",
  failed: "Failed",
};

function StatusTag({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-4 items-center rounded px-2 text-[10px]",
        status === "failed" || status === "bounced" ? "bg-[#faecea] text-[#7a0c00]" : "bg-[#eef1f2] text-[#032b3a]",
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function CommunicationList({
  rows,
  companyName,
  emptyText = "No communications with this client yet.",
}: {
  rows: CommRow[];
  companyName: string;
  emptyText?: string;
}) {
  const [open, setOpen] = useState<CommRow | null>(null);
  if (rows.length === 0) {
    return (
      <div className={cn(panel, "px-4 py-10 text-center text-sm", JB.soft)}>
        {emptyText}
      </div>
    );
  }
  return (
    <>
      <section className={cn(panel, "overflow-hidden")} data-testid="client-communication">
        {rows.map((m) => (
          <div
            key={m.id}
            role="button"
            tabIndex={0}
            onClick={() => setOpen(m)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(m))}
            className="block cursor-pointer border-b border-[#dadfe2] px-4 py-4 last:border-0 hover:bg-[#f7f8f8]"
          >
            <div className="flex items-start justify-between gap-3">
              <p className={cn("flex min-w-0 items-center gap-2 text-sm font-medium", JB.text)}>
                {m.channel === "email" ? <Mail size={16} className="shrink-0" /> : <MessageSquare size={16} className="shrink-0" />}
                <span className="truncate">To: {m.to}</span>
              </p>
              <p className={cn("shrink-0 text-xs", JB.soft)}>{m.date}</p>
            </div>
            <p className={cn("mt-2 line-clamp-2 text-sm [overflow-wrap:anywhere]", JB.soft)}>
              {m.subject ? <span className={cn("font-medium", JB.text)}>{m.subject}</span> : null}
              {m.subject && m.text ? " - " : ""}
              {m.text}
            </p>
            <div className="mt-2">
              <StatusTag status={m.status} />
            </div>
          </div>
        ))}
      </section>
      {open ? (
        <Modal title={open.dialogTitle} onClose={() => setOpen(null)}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className={cn("text-sm", JB.soft)}>Sent on</p>
              <p className={cn("mt-1 text-[15px]", JB.ink)}>{open.sentOn}</p>
            </div>
            <div className="border-l border-[#dadfe2] pl-4">
              <p className={cn("text-sm", JB.soft)}>Status</p>
              <span className={cn("mt-1 inline-flex rounded-full bg-[#eef1f2] px-3 py-1 text-sm", JB.ink)}>
                {STATUS_LABEL[open.status] ?? open.status}
              </span>
            </div>
          </div>
          <div className={cn("mt-6 border-b border-[#dadfe2] py-3 text-[15px]", JB.ink)}>
            <span className="font-bold">From:</span> {companyName}
          </div>
          <div className={cn("border-b border-[#dadfe2] py-3 text-[15px]", JB.ink)}>
            <span className="font-bold">To:</span> {open.toAddress}
          </div>
          {open.subject ? <p className={cn("mt-4 text-[15px] font-bold", JB.ink)}>{open.subject}</p> : null}
          <p className={cn("mt-3 max-h-[50vh] overflow-y-auto whitespace-pre-wrap text-[15px] [overflow-wrap:anywhere]", JB.text)}>
            {open.text}
          </p>
          {open.link ? (
            <Link href={open.link.href} className="mt-4 inline-block text-sm font-semibold text-[#388523] underline underline-offset-4">
              {open.link.label}
            </Link>
          ) : null}
        </Modal>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------- files and media

export interface MediaFile {
  id: string;
  name: string;
  url: string;
  isImage: boolean;
  day: string;
  added: string;
  source: { label: string; href: string | null };
  remove: (() => Promise<void>) | null;
}

export function MediaGallery({ files, clientName }: { files: MediaFile[]; clientName: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const groups: { day: string; files: MediaFile[] }[] = [];
  for (const f of files) {
    const g = groups[groups.length - 1];
    if (g && g.day === f.day) g.files.push(f);
    else groups.push({ day: f.day, files: [f] });
  }
  const current = files.find((f) => f.id === openId) ?? null;
  const sameDay = current ? groups.find((g) => g.day === current.day)?.files ?? [] : [];

  return (
    <>
      <div role="grid" aria-label="Media gallery" className="space-y-4">
        {groups.map((g) => (
          <div key={g.day} role="row" className="space-y-3">
            <p role="columnheader" className={cn("text-sm font-bold", JB.soft)}>
              {g.day}
            </p>
            <div className="flex flex-wrap gap-4">
              {g.files.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="gridcell"
                  title={f.name}
                  onClick={() => setOpenId(f.id)}
                  className="h-[152px] w-[152px] overflow-hidden rounded-lg border border-[#dadfe2] bg-[#dcdad5] hover:ring-2 hover:ring-[#388523]/40"
                >
                  {f.isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f.url} alt={f.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#f9f8f6] px-2 text-xs text-[#233d48]">
                      <FileText size={32} />
                      <span className="line-clamp-2 break-all">{f.name}</span>
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {current ? (
        <div className="fixed inset-0 z-[80] flex bg-white p-6 sm:p-12" role="dialog" aria-modal="true" aria-label="Files and media">
          <div className="flex w-full flex-col">
            <div className="mb-6 flex items-center justify-between">
              <h2 className={cn("text-[30px] font-extrabold", JB.ink)}>Files and media</h2>
              <button type="button" aria-label="Close" onClick={() => setOpenId(null)} className={ghostButton}>
                <X size={26} />
              </button>
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-8 lg:grid-cols-[320px_1fr]">
              <div className="min-w-0">
                <p className={cn("mb-4 break-all text-sm", JB.text)}>{current.name}</p>
                <dl className="text-[15px]">
                  {[
                    ["Client", clientName],
                    ["Source", current.source.label],
                    ["Added", current.added],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[110px_1fr] gap-3 border-b border-[#dadfe2] py-3.5">
                      <dt className={JB.soft}>{k}</dt>
                      <dd className={JB.text}>
                        {k === "Source" && current.source.href ? (
                          <Link href={current.source.href} className="text-[#388523] underline underline-offset-4">
                            {v}
                          </Link>
                        ) : (
                          v
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
                {current.remove ? (
                  <form action={current.remove} onSubmit={() => setOpenId(null)} className="mt-4">
                    <button type="submit" className="inline-flex items-center gap-2 text-sm font-semibold text-rose-700 hover:underline">
                      <Trash2 size={15} /> Delete file
                    </button>
                  </form>
                ) : null}
                <p className={cn("mb-2 mt-8 text-sm font-bold", JB.soft)}>{current.day}</p>
                <div className="flex flex-wrap gap-3">
                  {sameDay.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOpenId(f.id)}
                      className={cn(
                        "h-[84px] w-[84px] overflow-hidden rounded-lg border bg-[#dcdad5]",
                        f.id === current.id ? "border-[#032b3a] ring-2 ring-[#032b3a]/40" : "border-[#dadfe2]",
                      )}
                    >
                      {f.isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={f.url} alt={f.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="grid h-full w-full place-items-center bg-[#f9f8f6] text-[#233d48]">
                          <FileText size={22} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative min-h-[300px] overflow-hidden rounded-xl bg-[#edece8]">
                <div className="absolute left-4 top-4 z-10 flex gap-2">
                  <a href={current.url} download={current.name} aria-label="Download" className="grid h-10 w-10 place-items-center rounded-lg bg-white text-[#233d48] hover:bg-[#f4f6f6]">
                    <Download size={18} />
                  </a>
                  <a href={current.url} target="_blank" rel="noreferrer" aria-label="Open in new tab" className="grid h-10 w-10 place-items-center rounded-lg bg-white text-[#233d48] hover:bg-[#f4f6f6]">
                    <ExternalLink size={18} />
                  </a>
                </div>
                {current.isImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={current.url} alt={current.name} className="absolute inset-0 h-full w-full object-contain" />
                ) : (
                  <iframe src={current.url} title={current.name} className="absolute inset-0 h-full w-full" />
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

// ------------------------------------------------------------- row actions

/** "…" menu whose items run server actions (Jobber's "Mark as incomplete"). */
export function ActionMenu({ actions }: { actions: { label: string; action: () => Promise<void> }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label="More options" className={ghostButton} onClick={() => setOpen((o) => !o)}>
        <span className="text-lg font-bold leading-none">···</span>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-10 z-50 min-w-[200px] rounded-xl border border-[#dadfe2] bg-white p-2 shadow-[0_8px_24px_rgba(3,43,58,0.16)]">
          {actions.map((a) => (
            <form key={a.label} action={a.action} onSubmit={() => setOpen(false)}>
              <button type="submit" role="menuitem" className={cn("w-full rounded-lg px-3 py-2.5 text-left text-[15px] hover:bg-[#f4f6f6]", JB.ink)}>
                {a.label}
              </button>
            </form>
          ))}
        </div>
      ) : null}
    </div>
  );
}
