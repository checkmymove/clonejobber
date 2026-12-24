import type { Report } from "./position";

/**
 * Who shares their location and where they are. Callers check who is asking.
 * Takes the connection as an argument, so tests run it in a transaction.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

/** Sharing ends by itself after a long working day, in case nobody turns it off. */
export const SHARE_HOURS = 12;

export type Share = { token: string; until: string | null; trackerSeenAt: string | null };

export type LivePerson = {
  id: string;
  name: string;
  /** Null when they have no photo: the initials stand in. */
  photo: string | null;
  lat: number;
  lng: number;
  /** Metres. */
  accuracy: number | null;
  /** Metres per second. */
  speed: number | null;
  seenAt: string;
  /** Client of the visit they are clocked in on. */
  client: string | null;
};

const iso = (value: Date | string | null) => (value ? new Date(value).toISOString() : null);

export const photoUrl = (memberId: string, updatedAt: Date | string) =>
  `/app/files/member/${memberId}?v=${new Date(updatedAt).getTime()}`;

/** Gives the person their row, and with it the token their phone connects with. */
export async function ensureShare(db: Db, memberId: string): Promise<void> {
  await db`insert into member_locations (member_id) values (${memberId}) on conflict do nothing`;
}

/** The person's own sharing state; null before their row exists. */
export async function getShare(db: Db, memberId: string): Promise<Share | null> {
  const [row] = await db`
    select token, tracker_seen_at, case when sharing_until > now() then sharing_until end as until
    from member_locations where member_id = ${memberId}
  `;
  if (!row) return null;
  return { token: row.token, until: iso(row.until), trackerSeenAt: iso(row.tracker_seen_at) };
}

export async function startSharing(db: Db, memberId: string): Promise<void> {
  await db`
    insert into member_locations (member_id, sharing_since, sharing_until)
    values (${memberId}, now(), now() + make_interval(hours => ${SHARE_HOURS}))
    on conflict (member_id) do update set
      sharing_since = excluded.sharing_since, sharing_until = excluded.sharing_until,
      lat = null, lng = null, accuracy = null, speed = null, fixed_at = null, seen_at = null
  `;
}

/** Turning it off also forgets where they were. */
export async function stopSharing(db: Db, memberId: string): Promise<void> {
  await db`
    update member_locations set sharing_since = null, sharing_until = null,
      lat = null, lng = null, accuracy = null, speed = null, fixed_at = null, seen_at = null
    where member_id = ${memberId}
  `;
}

/** Forgets the last position of whoever let the 12 hours run out. */
export async function forgetExpired(db: Db): Promise<void> {
  await db`
    update member_locations set sharing_since = null, sharing_until = null,
      lat = null, lng = null, accuracy = null, speed = null, fixed_at = null, seen_at = null
    where sharing_until <= now()
  `;
}

/**
 * Keeps a position, only if the person was sharing when the phone was there. Positions may
 * arrive late and out of order (the phone holds them with no signal): an older one never wins.
 */
export async function saveReport(db: Db, who: { memberId: string } | { token: string }, report: Report): Promise<void> {
  const { at, fix } = report;
  await db`
    update member_locations l set
      lat = case when ${fix !== null} then ${fix?.lat ?? null}::float8 else l.lat end,
      lng = case when ${fix !== null} then ${fix?.lng ?? null}::float8 else l.lng end,
      accuracy = case when ${fix !== null} then ${fix?.accuracy ?? null}::real else l.accuracy end,
      speed = case when ${fix !== null} then ${fix?.speed ?? null}::real else null end,
      fixed_at = case when ${fix !== null} then ${at}::timestamptz else l.fixed_at end,
      seen_at = ${at}::timestamptz
    where ${"token" in who ? db`l.token = ${who.token}` : db`l.member_id = ${who.memberId}`}
      and l.sharing_until > now() and ${at}::timestamptz >= l.sharing_since
      and (l.seen_at is null or l.seen_at < ${at}::timestamptz)
      and exists (select 1 from team_members m where m.id = l.member_id and m.active)
  `;
}

/** The phone's tracking app reached us, sharing or not: that is how its set-up is confirmed. */
export async function markTrackerSeen(db: Db, token: string): Promise<void> {
  await db`
    update member_locations set tracker_seen_at = now()
    where token = ${token} and (tracker_seen_at is null or tracker_seen_at < now() - interval '1 minute')
  `;
}

export async function getLivePeople(db: Db, companyId: string): Promise<LivePerson[]> {
  const rows = await db`
    select m.id, m.name, l.lat, l.lng, l.accuracy, l.speed, l.seen_at, p.updated_at as photo_at,
      (select nullif(trim(c.first_name || ' ' || c.last_name), '')
       from time_entries t join jobs j on j.id = t.job_id join clients c on c.id = j.client_id
       where t.member_id = m.id and t.ended_at is null limit 1) as client
    from member_locations l
    join team_members m on m.id = l.member_id
    left join member_photos p on p.member_id = m.id
    where m.company_id = ${companyId} and m.active and l.sharing_until > now() and l.lat is not null
    order by m.sort, m.name
  `;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.map((r: any) => ({
    id: r.id, name: r.name, photo: r.photo_at ? photoUrl(r.id, r.photo_at) : null,
    lat: r.lat, lng: r.lng, accuracy: r.accuracy, speed: r.speed, seenAt: iso(r.seen_at)!, client: r.client,
  }));
}
