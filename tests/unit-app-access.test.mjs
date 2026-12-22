import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appRoleFor, isAppPath, memberIdFromMetadata, memberNextPath } from "../.testbuild/auth/access.js";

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
