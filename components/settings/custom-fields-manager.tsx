"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, MoreHorizontal } from "lucide-react";
import { archivePropertyCustomField, reorderPropertyCustomFields } from "@/lib/properties/actions";
import { describeField, type PropertyCustomField } from "@/lib/properties/custom-fields";
import type { SettingsCustomField } from "@/lib/properties/queries";
import { CustomFieldModal } from "@/components/properties/custom-fields";

const card = "rounded-xl border border-[#d5dde1] bg-white";
const addBtn =
  "h-10 rounded-lg border border-[#d5dde1] bg-white px-4 text-[14px] font-bold text-[#388623] hover:bg-[#f2f8f0]";

function RowMenu({
  archived,
  onEdit,
  onArchive,
}: {
  archived: boolean;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="More actions"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="grid h-9 w-9 place-items-center rounded-lg text-[#042b3c] hover:bg-[#f3f5f6]"
      >
        <MoreHorizontal size={20} />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-30 mt-1 w-40 overflow-hidden rounded-lg border border-[#d5dde1] bg-white py-1 shadow-lg">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
            className="block w-full px-3 py-2 text-left text-[14px] text-[#042b3c] hover:bg-[#f7faf7]"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onArchive();
            }}
            className="block w-full px-3 py-2 text-left text-[14px] text-[#d34545] hover:bg-[#fdf0f0]"
          >
            {archived ? "Unarchive" : "Archive"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Settings › Custom fields › Property custom fields: add, edit, drag to reorder, archive. */
export function CustomFieldsManager({ initial }: { initial: SettingsCustomField[] }) {
  const router = useRouter();
  const [fields, setFields] = useState(initial);
  const [editing, setEditing] = useState<SettingsCustomField | "new" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => setFields(initial), [initial]);

  const active = fields.filter((f) => !f.archived);
  const archived = fields.filter((f) => f.archived);

  const saveOrder = async (next: SettingsCustomField[]) => {
    setFields([...next, ...archived]);
    try {
      const res = await reorderPropertyCustomFields(next.map((f) => f.id));
      if (!res.ok) setError(res.message ?? "Could not save the order.");
    } catch {
      setError("Could not save the order. Reload the page and try again.");
    }
  };

  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const from = active.findIndex((f) => f.id === dragId);
    const to = active.findIndex((f) => f.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...active];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void saveOrder(next);
  };

  const move = (id: string, by: number) => {
    const i = active.findIndex((f) => f.id === id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= active.length) return;
    const next = [...active];
    [next[i], next[j]] = [next[j], next[i]];
    void saveOrder(next);
  };

  const toggleArchive = async (f: SettingsCustomField) => {
    setError("");
    try {
      const res = await archivePropertyCustomField(f.id, !f.archived);
      if (!res.ok) return setError(res.message ?? "Could not archive the field.");
      setFields((list) => list.map((x) => (x.id === f.id ? { ...x, archived: !f.archived } : x)));
      router.refresh();
    } catch {
      setError("Could not archive the field. Try again.");
    }
  };

  const applySaved = (saved: PropertyCustomField) => {
    setFields((list) =>
      list.some((x) => x.id === saved.id)
        ? list.map((x) => (x.id === saved.id ? { ...x, ...saved } : x))
        : [...list.filter((x) => !x.archived), { ...saved, archived: false, in_use: 0 }, ...list.filter((x) => x.archived)],
    );
    setEditing(null);
    router.refresh();
  };

  const row = (f: SettingsCustomField, draggable: boolean) => (
    <li
      key={f.id}
      draggable={draggable}
      onDragStart={() => setDragId(f.id)}
      onDragEnd={() => setDragId(null)}
      onDragOver={(e) => {
        if (draggable) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        dropOn(f.id);
        setDragId(null);
      }}
      className={`flex items-center gap-3 border-t border-[#e6ebed] px-4 py-3 ${dragId === f.id ? "opacity-50" : ""}`}
    >
      {draggable ? (
        <span
          title="Drag to reorder (or use ↑ ↓ with the handle focused)"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              move(f.id, -1);
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              move(f.id, 1);
            }
          }}
          className="cursor-grab text-[#5d6f78] active:cursor-grabbing"
          aria-label={`Reorder ${f.name}`}
        >
          <GripVertical size={18} />
        </span>
      ) : (
        <span className="w-[18px]" />
      )}
      <button
        type="button"
        onClick={() => setEditing(f)}
        className={`w-[220px] shrink-0 truncate text-left text-[15px] font-semibold hover:underline ${
          f.archived ? "text-[#667880]" : "text-[#388623]"
        }`}
      >
        {f.name}
      </button>
      <p className="min-w-0 flex-1 text-[14px] text-[#1f2a30]">
        {describeField(f)}
        <span className="block text-[12.5px] text-[#5d6f78]">
          {f.in_use === 1 ? "Set on 1 property" : `Set on ${f.in_use} properties`}
        </span>
      </p>
      <RowMenu archived={f.archived} onEdit={() => setEditing(f)} onArchive={() => void toggleArchive(f)} />
    </li>
  );

  return (
    <div className="space-y-6">
      <section className={card}>
        <div className="flex items-center justify-between gap-3 px-4 py-4">
          <div>
            <h2 className="text-[22px] font-extrabold text-[#042b3c]">Property custom fields</h2>
            <p className="text-[13px] text-[#5d6f78]">
              Shown on every property, in this order: in Add property and in each property&apos;s details on the client page.
            </p>
          </div>
          <button type="button" onClick={() => setEditing("new")} className={addBtn}>
            Add Field
          </button>
        </div>
        <div className="flex items-center gap-3 border-t border-[#e6ebed] px-4 py-3 text-[14px]">
          <span className="w-[18px]" />
          <span className="w-[220px] shrink-0 font-semibold text-[#042b3c]">Collection Address Details</span>
          <p className="min-w-0 flex-1 text-[#5d6f78]">
            Built in: the access notes of each property (edited with the property itself).
          </p>
          <span className="w-9" />
        </div>
        {active.length === 0 ? (
          <p className="border-t border-[#e6ebed] px-4 py-4 text-[14px] text-[#5d6f78]">
            No custom fields yet. Keep track of property details by adding a custom field.
          </p>
        ) : (
          <ul>{active.map((f) => row(f, true))}</ul>
        )}
        {archived.length ? (
          <div className="border-t border-[#e6ebed]">
            <button
              type="button"
              onClick={() => setShowArchived((s) => !s)}
              className="px-4 py-3 text-[14px] font-bold text-[#388623]"
            >
              {showArchived ? "Hide" : "Show"} archived ({archived.length})
            </button>
            {showArchived ? <ul>{archived.map((f) => row(f, false))}</ul> : null}
          </div>
        ) : null}
      </section>
      {error ? <p className="text-sm font-semibold text-[#d34545]">{error}</p> : null}

      {editing ? (
        <CustomFieldModal
          field={editing === "new" ? undefined : editing}
          archived={editing !== "new" && editing.archived}
          onClose={() => setEditing(null)}
          onSaved={applySaved}
          onArchived={(isArchived) => {
            if (editing !== "new") {
              const id = editing.id;
              setFields((list) => list.map((x) => (x.id === id ? { ...x, archived: isArchived } : x)));
            }
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
