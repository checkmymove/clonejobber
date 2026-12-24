import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { locationReady } from "@/lib/location/ready";
import { forgetExpired } from "@/lib/location/share";
import { archiveStaleQuotes } from "@/lib/quotes/auto-archive";

export const dynamic = "force-dynamic";

/**
 * Daily Vercel cron: archives quotes still awaiting a reply 5 days after they were sent.
 * Also forgets the last position of anyone whose location sharing ran out.
 * With CRON_SECRET set, Vercel sends it as a Bearer token and nothing else gets in.
 * The job itself only applies that business rule, so it is safe to run more than once.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const archived = await archiveStaleQuotes();
  if (await locationReady()) await forgetExpired(sql);
  return NextResponse.json({ ok: true, archived });
}
