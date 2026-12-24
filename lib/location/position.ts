// Reads a position sent by a phone. Pure: tests import it.

export type Fix = { lat: number; lng: number; accuracy: number | null; speed: number | null; at: Date };
/** `fix` is null for a sign of life with no new position. */
export type Report = { at: Date; fix: Fix | null };

const KNOTS = 0.514444;
/** A phone this unsure of where it is would jump around the map. */
const MAX_ACCURACY = 2000;
const TOKEN = /^[0-9a-f]{64}$/;

export function isTrackerToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

const number = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

function read(input: { lat: unknown; lng: unknown; accuracy: unknown; speed: number | null; at: number | null }, now: number): Report | null {
  // A phone clock a little ahead is normal; far ahead, its position would block every later one.
  if (input.at === null || input.at <= 0 || input.at > now + 5 * 60_000) return null;
  const at = new Date(Math.min(input.at, now));
  const lat = number(input.lat);
  const lng = number(input.lng);
  if (lat === null || lng === null) return { at, fix: null };
  const accuracy = number(input.accuracy);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  if (accuracy !== null && (accuracy < 0 || accuracy > MAX_ACCURACY)) return { at, fix: null };
  const speed = input.speed !== null && input.speed >= 0 && input.speed < 100 ? input.speed : null;
  return { at, fix: { lat, lng, accuracy, speed, at } };
}

/** Traccar Client's form: seconds since 1970, speed in knots. */
export function readTracker(form: URLSearchParams, now = Date.now()): Report | null {
  const seconds = number(form.get("timestamp"));
  const knots = number(form.get("speed"));
  return read(
    { lat: form.get("lat"), lng: form.get("lon"), accuracy: form.get("accuracy"), speed: knots === null ? null : knots * KNOTS, at: seconds === null ? null : seconds * 1000 },
    now,
  );
}

/**
 * What components/app/location-share posts, straight from the browser, in metres per second. It
 * is sent at once, so it counts as now: a phone standing still can date its position long ago.
 */
export function readBrowser(body: unknown, now = Date.now()): Report | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  return read({ lat: b.lat, lng: b.lng, accuracy: b.accuracy, speed: number(b.speed), at: number(b.lat) === null ? null : now }, now);
}

/** The link that sets Traccar Client up: a position every 100 m, or a sign of life every 5 minutes when still. */
export function trackerSetupLink(origin: string, token: string): string {
  const settings = new URLSearchParams({
    url: `${origin}/api/track`,
    id: token,
    accuracy: "high",
    distance: "100",
    heartbeat: "300",
    stop_detection: "true",
    buffer: "true",
  });
  return `org.traccar.client://config?${settings}`;
}

export const TRACKER_START = "org.traccar.client://action/start";
export const TRACKER_STOP = "org.traccar.client://action/stop";

/** "just now", "4 min ago", "2 h ago". */
export function agoLabel(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
}

/** Still counted as live; older than this the photo fades on the map. */
export const FRESH_MS = 10 * 60_000;
