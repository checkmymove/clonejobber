import { getMember } from "@/lib/auth/member";
import { sql } from "@/lib/db";
import { readBrowser } from "@/lib/location/position";
import { locationReady } from "@/lib/location/ready";
import { getLivePeople, saveReport } from "@/lib/location/share";

export const dynamic = "force-dynamic";

/** Where everyone sharing is now, for the live map. Owners and admins only. */
export async function GET() {
  const member = await getMember();
  if (member?.role !== "admin") return new Response("Unauthorized", { status: 401 });
  const people = (await locationReady()) ? await getLivePeople(sql, member.companyId) : [];
  return Response.json({ people }, { headers: { "cache-control": "no-store" } });
}

/** The signed-in person's own position, sent while the app is open on their phone. */
export async function POST(request: Request) {
  const member = await getMember();
  if (!member?.memberId) return new Response("Unauthorized", { status: 401 });
  const report = readBrowser(await request.json().catch(() => null));
  if (!report || !(await locationReady())) return new Response(null, { status: 400 });
  await saveReport(sql, { memberId: member.memberId }, report);
  return new Response(null, { status: 204 });
}
