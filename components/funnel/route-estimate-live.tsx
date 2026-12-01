"use client";

import { useEffect, useState } from "react";
import { estimateRouteAction } from "@/lib/geo/actions";
import { routeStops, type RouteEstimate } from "@/lib/geo/route-math";
import { RouteEstimateView } from "@/components/funnel/route-estimate-view";

/** Route estimate that follows addresses edited on the page (New quote from a request). */
export function RouteEstimateLive({
  collection,
  delivery,
  className,
}: {
  collection: string | string[];
  delivery: string | string[];
  className?: string;
}) {
  const [route, setRoute] = useState<RouteEstimate | null>(null);
  const [loading, setLoading] = useState(false);
  const from = routeStops(collection, []);
  const to = routeStops([], delivery);
  // Arrays are new on every render: follow their text instead.
  const key = JSON.stringify([from, to]);
  const ready = from.length > 0 && to.length > 0;

  useEffect(() => {
    if (!ready) {
      setRoute(null);
      return;
    }
    let live = true;
    setLoading(true);
    const [a, b] = JSON.parse(key) as [string[], string[]];
    estimateRouteAction(a, b)
      .then((r) => live && setRoute(r))
      .catch(() => live && setRoute(null))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [key, ready]);

  if (!ready) return null;
  return <RouteEstimateView route={route} loading={loading} className={className} />;
}
