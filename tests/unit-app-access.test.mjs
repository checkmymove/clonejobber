import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appRoleFor, canManageAccess, desktopFromMetadata, isAppPath, memberIdFromMetadata, memberNextPath } from "../.testbuild/auth/access.js";
import { checkInvite, inviteMember, makeInvite } from "../.testbuild/auth/invite-token.js";

const id = "0b8f7a10-1111-4222-8333-944455556666";

describe("app access", () => {
  it("reads the member only from a well-formed app_metadata id", () => {
    assert.equal(memberIdFromMetadata({ member_id: id }), id);
    for (const bad of [undefined, null, {}, { member_id: 1 }, { member_id: "x' or 1=1" }]) {
      assert.equal(memberIdFromMetadata(bad), null);
    }
  });

  it("gives manager features to owners and admins only", () => {
    assert.equal(appRoleFor("owner"), "admin");
    assert.equal(appRoleFor("admin"), "admin");
    assert.equal(appRoleFor("user"), "collaborator");
    assert.equal(appRoleFor(""), "collaborator");
  });

  it("keeps team members inside the app", () => {
    assert.equal(isAppPath("/app"), true);
    assert.equal(isAppPath("/app/jobs/1"), true);
    assert.equal(isAppPath("/application"), false);
    assert.equal(isAppPath("/clientes"), false);
    assert.equal(memberNextPath("/app/schedule"), "/app/schedule");
    assert.equal(memberNextPath("/faturas"), "/app");
    assert.equal(memberNextPath("/app/../faturas"), "/app");
    assert.equal(memberNextPath("/"), "/app");
  });
});

describe("who opens the desktop and manages access", () => {
  it("opens the desktop only on an explicit flag", () => {
    assert.equal(desktopFromMetadata({ desktop: true }), true);
    for (const no of [undefined, null, {}, { desktop: "true" }, { desktop: false }]) assert.equal(desktopFromMetadata(no), false);
  });

  it("keeps the owner and admins out of an admin's reach", () => {
    for (const target of ["owner", "admin", "user"]) assert.equal(canManageAccess("owner", target), true);
    assert.deepEqual(["owner", "admin", "user"].map((t) => canManageAccess("admin", t)), [false, false, true]);
    assert.equal(canManageAccess("user", "user"), false);
  });
});

describe("invite links", () => {
  const key = Buffer.alloc(32, 7);
  const now = Date.UTC(2026, 11, 24);
  const day = 24 * 3600 * 1000;
  const token = makeInvite(key, id, "none", now);

  it("opens for the person it was made for, during seven days", () => {
    assert.equal(inviteMember(token), id);
    assert.equal(checkInvite(key, token, "none", now + 6 * day), true);
    assert.equal(checkInvite(key, token, "none", now + 8 * day), false);
  });

  it("ends in letters and digits, and still takes the first links sent", () => {
    assert.match(token, /^[0-9a-f-]{36}\.[0-9a-z]+\.[0-9a-f]{64}$/);
    const [who, expires, mac] = token.split(".");
    assert.equal(checkInvite(key, `${who}.${expires}.${Buffer.from(mac, "hex").toString("base64url")}`, "none", now), true);
  });

  it("stops working once the login changes", () => {
    assert.equal(checkInvite(key, token, "user:hash", now), false);
  });

  it("refuses anything altered", () => {
    const other = "1b8f7a10-1111-4222-8333-944455556666";
    const [, expires, mac] = token.split(".");
    assert.equal(checkInvite(key, `${other}.${expires}.${mac}`, "none", now), false);
    assert.equal(checkInvite(key, `${id}.zzzzzz.${mac}`, "none", now), false);
    assert.equal(checkInvite(Buffer.alloc(32, 8), token, "none", now), false);
    for (const bad of ["", "a.b.c", `${id}.${expires}`, `${token}.x`]) assert.equal(checkInvite(key, bad, "none", now), false);
  });
});
