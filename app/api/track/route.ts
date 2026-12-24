import { sql } from "@/lib/db";
import { isTrackerToken, readTracker } from "@/lib/location/position";
import { locationReady } from "@/lib/location/ready";
import { markTrackerSeen, saveReport } from "@/lib/location/share";

export const dynamic = "force-dynamic";

const ok = () => new Response("OK");

/**
 * Positions from Traccar Client, the app that keeps sending while TomTom is on screen. It has
 * no login: the token in "id" says whose phone it is, and only lets it write that position.
 * Anything but a 2xx makes the phone send the same position again and hold back the next ones,
 * so what is not wanted (sharing off, unknown token) is dropped with an OK.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 4096) return ok();
  const form = new URLSearchParams((await request.text()).slice(0, 4096));
  const token = form.get("id");
  if (!isTrackerToken(token) || !(await locationReady())) return ok();
  await markTrackerSeen(sql, token);
  const report = readTracker(form);
  if (report) await saveReport(sql, { token }, report);
  return ok();
}
