"use server";

import { requireAdmin } from "@/lib/auth/session";
import { estimateFullRoute, type RouteEstimate } from "@/lib/geo/route";

/** Route estimate for forms that change the addresses in the browser (New quote). */
export async function estimateRouteAction(
  collection: string | string[],
  delivery: string | string[],
): Promise<RouteEstimate | null> {
  await requireAdmin();
  // At most a handful of stops, each a short address.
  const clean = (v: string | string[]) => (Array.isArray(v) ? v : [v]).slice(0, 6).map((a) => String(a).slice(0, 300));
  return estimateFullRoute(clean(collection), clean(delivery));
}
