"use client";

import { useEffect, useState } from "react";
import { inlineField } from "@/components/inline-edit-card";
import { getEntryTargetsAction, getJobVisitsAction, type EntryTarget, type JobOption } from "@/lib/team/actions";
import { TIME_CATEGORIES } from "@/lib/team/time";

const label = "mb-1 block text-[13px] text-ink-soft";

/** "job:<id>" or "cat:<category>" in the select; turned into an EntryTarget on save. */
export function targetKey(jobId: string | null, category = "general"): string {
  return jobId ? `job:${jobId}` : `cat:${category || "general"}`;
}

export function targetFromKey(key: string, visitId: string | null): EntryTarget {
  if (key.startsWith("job:")) return { jobId: key.slice(4), visitId, category: "general" };
  return { jobId: null, visitId: null, category: key.slice(4) || "general" };
}

/**
 * Jobber's "Search jobs, assessments, or categories": the person's jobs that day first,
 * then other open jobs, then categories such as General. With a job, its visits.
 */
export function EntryTargetFields({
  memberId,
  date,
  value,
  visitId,
  currentJob,
  onChange,
  onVisitChange,
}: {
  memberId: string | null;
  date: string;
  value: string;
  visitId: string | null;
  /** The entry's own job, listed even when it is finished. */
  currentJob?: { id: string; label: string } | null;
  onChange: (key: string) => void;
  /** Called with the visit to use; on a job change, its visit on `date` when it has one. */
  onVisitChange: (visitId: string | null) => void;
}) {
  const [options, setOptions] = useState<{ today: JobOption[]; active: JobOption[] } | null>(null);
  const [visits, setVisits] = useState<{ id: string; label: string; date: string | null }[] | null>(null);
  const jobId = value.startsWith("job:") ? value.slice(4) : null;

  useEffect(() => {
    let live = true;
    void getEntryTargetsAction(memberId, date, currentJob?.id ?? null).then((o) => live && setOptions(o));
    return () => {
      live = false;
    };
  }, [memberId, date, currentJob?.id]);

  useEffect(() => {
    if (!jobId) {
      setVisits(null);
      return;
    }
    let live = true;
    setVisits(null);
    void getJobVisitsAction(jobId).then((v) => live && setVisits(v));
    return () => {
      live = false;
    };
  }, [jobId]);

  const known = options ? [...options.today, ...options.active].some((o) => o.id === jobId) : true;

  const choose = async (key: string) => {
    onChange(key);
    if (!key.startsWith("job:")) return onVisitChange(null);
    // Jobber links the time to the job's visit that day.
    const list = await getJobVisitsAction(key.slice(4));
    onVisitChange(list.find((v) => v.date === date)?.id ?? null);
  };

  return (
    <>
      <label className="col-span-2 block">
        <span className={label}>Job or category</span>
        <select value={value} onChange={(e) => void choose(e.target.value)} className={inlineField}>
          {!known && jobId ? <option value={value}>{currentJob?.label ?? "Current job"}</option> : null}
          {options && options.today.length ? (
            <optgroup label="Today's jobs">
              {options.today.map((o) => (
                <option key={o.id} value={`job:${o.id}`}>
                  {o.label}
                  {o.client ? ` · ${o.client}` : ""}
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label="Categories">
            {TIME_CATEGORIES.map((c) => (
              <option key={c.key} value={`cat:${c.key}`}>
                {c.label}
              </option>
            ))}
          </optgroup>
          {options && options.active.length ? (
            <optgroup label="Active jobs">
              {options.active.map((o) => (
                <option key={o.id} value={`job:${o.id}`}>
                  {o.label}
                  {o.client ? ` · ${o.client}` : ""}
                </option>
              ))}
            </optgroup>
          ) : null}
          {!options && jobId && known ? <option value={value}>{currentJob?.label ?? "Loading…"}</option> : null}
        </select>
      </label>
      {jobId ? (
        <label className="col-span-2 block">
          <span className={label}>Visit</span>
          <select
            value={visitId ?? ""}
            onChange={(e) => onVisitChange(e.target.value || null)}
            className={inlineField}
            disabled={!visits}
          >
            <option value="">{visits ? "No visit (whole job)" : "Loading visits…"}</option>
            {(visits ?? []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
            {visits && visitId && !visits.some((v) => v.id === visitId) ? <option value={visitId}>Current visit</option> : null}
          </select>
        </label>
      ) : null}
    </>
  );
}
