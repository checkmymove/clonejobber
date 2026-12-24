// Invite links to create an app login. Nothing is stored: the link carries who and until when,
// signed together with the login's present state, so using it (or a newer password) voids it.
import { createHmac, timingSafeEqual } from "node:crypto";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const INVITE_DAYS = 7;

function signature(key: Buffer, memberId: string, expires: string, state: string): Buffer {
  // A key of its own, derived from the server's, so a signature is worth nothing elsewhere.
  const own = createHmac("sha256", key).update("job-to-go:member-invite:v1").digest();
  return createHmac("sha256", own).update(JSON.stringify([memberId, expires, state])).digest();
}

export function makeInvite(key: Buffer, memberId: string, state: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000 + INVITE_DAYS * 24 * 3600).toString(36);
  return `${memberId}.${expires}.${signature(key, memberId, expires, state).toString("hex")}`;
}

/** Whose invite it claims to be; worth nothing until checkInvite. */
export function inviteMember(token: string): string | null {
  const id = token.split(".")[0];
  return UUID.test(id) ? id : null;
}

export function checkInvite(key: Buffer, token: string, state: string, now = Date.now()): boolean {
  const [memberId, expires, given, extra] = token.split(".");
  if (!UUID.test(memberId ?? "") || !/^[0-9a-z]{1,10}$/.test(expires ?? "") || !given || extra !== undefined) return false;
  // Letters and digits only, so no app cuts the link short. Links made before that were base64url.
  const mac = Buffer.from(given, given.length === 64 ? "hex" : "base64url");
  const good = signature(key, memberId, expires, state);
  return mac.length === good.length && timingSafeEqual(mac, good) && parseInt(expires, 36) * 1000 > now;
}
