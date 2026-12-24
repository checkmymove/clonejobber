import "server-only";
import { unstable_cache } from "next/cache";
import { extractPostcode } from "@/lib/geo/postcode";

export type LatLng = { lat: number; lng: number };

// Postcodes never move: keep what this server instance already looked up.
const cache = new Map<string, LatLng | null>();

type Lookup = [postcode: string, place: LatLng | null][];

/** One postcodes.io lookup, kept for 30 days across server instances. Throws (and keeps nothing) when it fails. */
const lookupPostcodes = unstable_cache(
  async (postcodes: string[]): Promise<Lookup> => {
    const response = await fetch("https://api.postcodes.io/postcodes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ postcodes }),
      signal: AbortSignal.timeout(2500),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`postcodes.io answered ${response.status}`);
    const body = (await response.json()) as {
      result?: { query: string; result: { latitude: number; longitude: number } | null }[];
    };
    return (body.result ?? []).map((row) => [
      row.query.toUpperCase(),
      row.result ? { lat: row.result.latitude, lng: row.result.longitude } : null,
    ]);
  },
  ["postcodes"],
  { revalidate: 30 * 24 * 3600 },
);

/** Coordinates for UK postcodes from postcodes.io (free, no key). Missing ones are left out. */
export async function geocodePostcodes(postcodes: string[]): Promise<Map<string, LatLng>> {
  const wanted = [...new Set(postcodes)];
  const missing = wanted.filter((p) => !cache.has(p));
  if (missing.length) {
    try {
      for (const [postcode, place] of await lookupPostcodes(missing.sort().slice(0, 100))) cache.set(postcode, place);
    } catch {
      // The map just shows fewer pins; the dashboard never waits on it failing.
    }
  }
  const out = new Map<string, LatLng>();
  for (const p of wanted) {
    const hit = cache.get(p);
    if (hit) out.set(p, hit);
  }
  return out;
}

/** Coordinates of each address, from its postcode. */
export async function locate(addresses: string[]): Promise<Map<string, LatLng>> {
  const postcodes = new Map(addresses.map((a) => [a, extractPostcode(a)]));
  const found = await geocodePostcodes([...postcodes.values()].filter((p): p is string => Boolean(p)));
  return new Map([...postcodes].flatMap(([address, p]) => {
    const place = p ? found.get(p) : undefined;
    return place ? [[address, place] as const] : [];
  }));
}
