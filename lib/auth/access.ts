// Who may use the mobile app (/app) and as what. Pure: used by middleware and tests.

export type AppRole = "admin" | "collaborator";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The team member a login belongs to. It lives in app_metadata, which only the
 * server can write, so signing up with a team member's email gives no access.
 */
export function memberIdFromMetadata(metadata: unknown): string | null {
  const id = (metadata as { member_id?: unknown } | null | undefined)?.member_id;
  return typeof id === "string" && UUID.test(id) ? id : null;
}

/** Owners and admins of the team see the extra manager features in the app. */
export function appRoleFor(teamRole: string): AppRole {
  return teamRole === "owner" || teamRole === "admin" ? "admin" : "collaborator";
}

export function isAppPath(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/") || pathname.startsWith("/app?");
}

/** Where a team member lands after signing in: never outside the app. */
export function memberNextPath(next: string): string {
  return isAppPath(next) && !next.includes("..") ? next : "/app";
}

/** What a person is on the team. Owner and admins open everything, phone and computer; a user only their own jobs in the app. */
export type TeamRank = "owner" | "admin" | "user";

/**
 * Whether the login may leave the app for the desktop. Kept in app_metadata by syncLogin for the
 * middleware, which has no database; requireAdmin then checks the team record itself.
 */
export function desktopFromMetadata(metadata: unknown): boolean {
  return (metadata as { desktop?: unknown } | null | undefined)?.desktop === true;
}

/** Who may invite, reset, remove or deactivate whom: the owner everyone, an admin only users. */
export function canManageAccess(actor: TeamRank, target: string): boolean {
  return actor === "owner" || (actor === "admin" && target === "user");
}
