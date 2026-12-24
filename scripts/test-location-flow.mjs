// Integration test for live location (0039) against Postgres: positions count only while the
// person shares, an older one never wins, and turning it off forgets the last one.
// Runs in one transaction, rolled back.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { ensureShare, forgetExpired, getLivePeople, getShare, markTrackerSeen, saveReport, startSharing, stopSharing } from "../.testbuild/location/share.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const line of readFileSync(join(root, ".env"), "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)=(.*)\s*$/);
  if (m && !process.env[m[1]]) {
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    process.env[m[1]] = v;
  }
}

const url = process.env.DATABASE_URL || process.env.DIRECT_URL;
if (!url) {
  console.error("Missing DATABASE_URL / DIRECT_URL");
  process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1 });
let passed = 0;
const check = (name, cond) => {
  if (!cond) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ok: ${name}`);
};

try {
  await sql.begin(async (tx) => {
    const [company] = await tx`select id from companies where slug = 'moving-london' limit 1`;
    const [{ id }] = await tx`insert into team_members (company_id, name) values (${company.id}, 'Location Test') returning id`;
    const at = (seconds) => new Date(Date.now() + seconds * 1000);
    const report = (seconds, lat) => ({ at: at(seconds), fix: lat === null ? null : { lat, lng: -0.1, accuracy: 9.5, speed: 4.2, at: at(seconds) } });
    const mine = async () => (await getLivePeople(tx, company.id)).find((p) => p.id === id);

    check("no row before the first time", (await getShare(tx, id)) === null);
    await ensureShare(tx, id);
    const { token, until, trackerSeenAt } = await getShare(tx, id);
    check("gets a token, not sharing, not connected", /^[0-9a-f]{64}$/.test(token) && until === null && trackerSeenAt === null);

    await saveReport(tx, { token }, report(0, 51.1));
    check("a position is dropped while sharing is off", (await mine()) === undefined);
    await markTrackerSeen(tx, token);
    check("but the phone counts as connected", (await getShare(tx, id)).trackerSeenAt !== null);

    await startSharing(tx, id);
    check("sharing keeps the token", (await getShare(tx, id)).token === token);
    check("not on the map before a position", (await mine()) === undefined);
    await saveReport(tx, { token }, report(-3600, 51.2));
    check("a position from before sharing is dropped", (await mine()) === undefined);
    // now() is fixed inside a transaction, so sharing starts "two minutes ago" to leave room.
    await tx`update member_locations set sharing_since = now() - interval '2 minutes' where member_id = ${id}`;
    await saveReport(tx, { token }, report(-60, 51.3));
    check("a position while sharing is on the map", (await mine())?.lat === 51.3);
    await saveReport(tx, { token }, report(-90, 51.4));
    check("an older one arriving late does not win", (await mine()).lat === 51.3);
    const before = (await mine()).seenAt;
    await saveReport(tx, { token }, report(-30, null));
    check("a sign of life refreshes the time and keeps the place", (await mine()).lat === 51.3 && (await mine()).seenAt > before && (await mine()).speed === null);
    await saveReport(tx, { memberId: id }, report(-10, 51.5));
    check("the browser's position counts the same", (await mine()).lat === 51.5);
    await saveReport(tx, { token: "0".repeat(64) }, report(0, 1));
    check("another token changes nothing", (await mine()).lat === 51.5);

    check("no photo yet", (await mine()).photo === null);
    await tx`insert into member_photos (member_id, mime_type, data) values (${id}, 'image/jpeg', ${Buffer.from([1])})`;
    check("the photo comes with the person", (await mine()).photo.startsWith(`/app/files/member/${id}?v=`));

    await tx`update team_members set active = false where id = ${id}`;
    check("someone deactivated leaves the map", (await mine()) === undefined);
    await tx`update team_members set active = true where id = ${id}`;

    const lat = async () => (await tx`select lat from member_locations where member_id = ${id}`)[0].lat;
    await tx`update member_locations set sharing_until = now() where member_id = ${id}`;
    check("off the map when the time runs out", (await mine()) === undefined && (await lat()) === 51.5);
    await forgetExpired(tx);
    check("and then forgotten", (await lat()) === null);
    await startSharing(tx, id);
    await saveReport(tx, { memberId: id }, report(1, 51.6));
    check("shares again", (await mine())?.lat === 51.6);
    await stopSharing(tx, id);
    check("turning it off forgets the place", (await mine()) === undefined && (await lat()) === null);
    throw new Error("__rollback__");
  });
} catch (error) {
  if (error.message !== "__rollback__") {
    console.error(error);
    process.exitCode = 1;
  }
} finally {
  await sql.end();
}
if (!process.exitCode) console.log(`location flow: ${passed} checks passed (rolled back)`);
