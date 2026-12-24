// Directions open TomTom GO, the crew's navigation app. The only place that builds these links. Pure: tests import it.

export type Place = { lat: number; lng: number };
export type Device = "iphone" | "android" | "computer";

export function deviceOf(userAgent: string, touchPoints: number): Device {
  if (/Android/i.test(userAgent)) return "android";
  // An iPad introduces itself as a Mac; only the touch screen tells them apart.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return "iphone";
  return "computer";
}

/**
 * TomTom GO takes coordinates, never an address, so it needs `place` (from the postcode).
 * - iPhone: TomTom's own link. A page cannot know whether the app is there, so `other` is offered beside it.
 * - Android: the link names the TomTom app; without it, the phone opens `other` by itself.
 * - Computer, or an address with no postcode: the ordinary map. TomTom has no computer app,
 *   and its web planner takes no destination in the link.
 */
export function directionsTo(address: string, place: Place | null, device: Device): { href: string; other: string; tomtom: boolean } {
  const to = encodeURIComponent(address);
  const other =
    device === "iphone" ? `https://maps.apple.com/?daddr=${to}` : `https://www.google.com/maps/dir/?api=1&destination=${to}`;
  if (!place || device === "computer") return { href: other, other, tomtom: false };
  const point = `${place.lat},${place.lng}`;
  const href =
    device === "iphone"
      ? `tomtomgo://x-callback-url/navigate?destination=${point}`
      : `intent:${point}?q=${point}#Intent;scheme=geo;action=android.intent.action.VIEW;package=com.tomtom.gplay.navapp;S.browser_fallback_url=${encodeURIComponent(other)};end`;
  return { href, other, tomtom: true };
}
