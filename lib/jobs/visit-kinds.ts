// A job with packing has two visits: the packing service (date and time inherited from the
// request) and the removal service (the move itself, set by hand). They are told apart by the visit title, which is also
// what the Schedule calendar shows. Pure module: safe for client components and tests.

export const PACKING_VISIT_TITLE = "Packing service";
export const REMOVAL_VISIT_TITLE = "Removal service";

export function isPackingVisit(title: string | null | undefined): boolean {
  return (title ?? "").trim().toLowerCase() === PACKING_VISIT_TITLE.toLowerCase();
}

/** What the visit is for, as the field app names it. A visit without a title of its own is the removal. */
export function visitService(title: string | null | undefined): string {
  return isPackingVisit(title) ? PACKING_VISIT_TITLE : REMOVAL_VISIT_TITLE;
}

type DatedVisit = { title: string | null; status: string; later: boolean; date: string | null; start: string };

const byDate = <T extends DatedVisit>(a: T, b: T) =>
  String(a.date).localeCompare(String(b.date)) || a.start.localeCompare(b.start);

/** Earliest open, dated visit of one kind (packing or collection, i.e. the removal; an untitled visit is the removal). */
export function firstVisitOfKind<T extends DatedVisit>(visits: T[], kind: "packing" | "collection"): T | null {
  return (
    visits
      .filter((v) => v.status !== "cancelled" && !v.later && v.date && isPackingVisit(v.title) === (kind === "packing"))
      .sort(byDate)[0] ?? null
  );
}

/** Estimated duration set on the request ("5" hours → 300 minutes); undefined when none is numeric. */
export function estimatedMinutes(hours: string[]): number | undefined {
  const value = hours.map((h) => h.trim()).find((h) => /^\d+(\.\d+)?$/.test(h));
  const minutes = value ? Math.round(Number(value) * 60) : 0;
  return minutes > 0 ? minutes : undefined;
}
