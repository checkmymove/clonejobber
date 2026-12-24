"use client";

import { DashCard, DashTitle } from "@/components/dashboard/kit";
import { TeamMap, type MapPoint } from "@/components/live/team-map";

/**
 * Dashboard "Live map – Team location": the photo of whoever is sharing their location, where
 * they are now. The others appear at the visit they are clocked in on or assigned to.
 */
export function LiveMap({ points, onSite, live }: { points: MapPoint[]; onSite: number; live: boolean }) {
  return (
    <DashCard className="p-4 sm:p-5">
      <TeamMap points={points} live={live} className="mt-4 h-[640px] rounded-xl border border-slate-200 sm:h-[720px]">
        {({ people, ok }) => (
          <DashTitle
            action={
              people.length > 0 || onSite > 0 ? (
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-600">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </span>
                  {live ? `${people.length} sharing location · ` : ""}{onSite} clocked in{ok ? "" : " · reconnecting…"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-500">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  {live ? "No one sharing location or clocked in" : "No one clocked in"}
                </span>
              )
            }
          >
            Live map – Team location
          </DashTitle>
        )}
      </TeamMap>
      <p className="mt-2 text-xs text-slate-400">
        Photos with a name show where the person is now, while they share their location. Everyone else appears at the visit
        they are clocked in on or assigned to, placed by the address postcode.
      </p>
    </DashCard>
  );
}
