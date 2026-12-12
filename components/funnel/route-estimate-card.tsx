import { Suspense } from "react";
import { estimateFullRoute } from "@/lib/geo/route";
import { routeStops } from "@/lib/geo/route-math";
import { getExtraRouteStops } from "@/lib/requests/queries";
import { RouteEstimateView } from "@/components/funnel/route-estimate-view";

/**
 * One-line box under Collection and Delivery on the Request, Quote and Job pages (and on
 * the client's quote and job): miles and estimated drive time for the whole route, every
 * collection and then every delivery when there is more than one of either.
 */
export function RouteEstimateCard({ className = "xl:col-span-2", ...props }: RouteEstimateCardProps) {
  const { collection, delivery } = props;
  if (!routeStops(collection, []).length || !routeStops([], delivery).length) return null;
  // The route comes from outside services: the rest of the page does not wait for it.
  return (
    <Suspense fallback={<RouteEstimateView route={null} loading className={className} />}>
      <LoadedRoute {...props} className={className} />
    </Suspense>
  );
}

type RouteEstimateCardProps = {
  /** Adds the request's extra collections and deliveries (client pages that only have the first ones). */
  requestId?: string | null;
  collection: string | string[];
  delivery: string | string[];
  className?: string;
};

async function LoadedRoute({ collection, delivery, className, requestId }: RouteEstimateCardProps) {
  const extra = requestId ? (await getExtraRouteStops([requestId])).get(requestId) : undefined;
  const route = await estimateFullRoute(
    [...routeStops(collection, []), ...(extra?.pickups ?? [])],
    [...routeStops([], delivery), ...(extra?.deliveries ?? [])],
  );
  return <RouteEstimateView route={route} className={className} />;
}
