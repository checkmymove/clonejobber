export const VIEWS = [
  { key: "day", label: "Day" },
  { key: "list", label: "List" },
  { key: "map", label: "Map" },
] as const;
export type ScheduleView = (typeof VIEWS)[number]["key"];

export function scheduleHref(day: string, view: ScheduleView, team: string[] | null): string {
  const query = new URLSearchParams({ view, day });
  if (team) query.set("team", team.join(","));
  return `/app/schedule?${query}`;
}

/** Filter entry for visits nobody is assigned to. */
export const UNASSIGNED = "unassigned";
