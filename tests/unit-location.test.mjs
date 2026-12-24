import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { agoLabel, isTrackerToken, readBrowser, readTracker, trackerSetupLink } from "../.testbuild/location/position.js";

const now = Date.parse("2026-12-24T10:00:00Z");
const form = (over = {}) =>
  new URLSearchParams({ id: "x", lat: "51.5", lon: "-0.12", timestamp: String(now / 1000 - 10), accuracy: "8", speed: "10", ...over });

describe("positions from Traccar Client", () => {
  it("reads seconds and knots", () => {
    const { at, fix } = readTracker(form(), now);
    assert.equal(at.getTime(), now - 10_000);
    assert.deepEqual([fix.lat, fix.lng, fix.accuracy], [51.5, -0.12, 8]);
    assert.ok(Math.abs(fix.speed - 5.14444) < 0.001);
  });

  it("takes a sign of life with no position", () => {
    const f = form();
    f.delete("lat");
    f.delete("lon");
    assert.equal(readTracker(f, now).fix, null);
  });

  it("refuses what would misplace the person", () => {
    assert.equal(readTracker(form({ lat: "91" }), now), null);
    assert.equal(readTracker(form({ lat: "0", lon: "0" }), now), null);
    assert.equal(readTracker(form({ lat: "abc" }), now).fix, null);
    assert.equal(readTracker(form({ accuracy: "5000" }), now).fix, null);
    assert.equal(readTracker(form({ timestamp: "" }), now), null);
    assert.equal(readTracker(form({ timestamp: String(now / 1000 + 3600) }), now), null);
  });

  it("holds back a phone clock that is slightly ahead", () => {
    assert.equal(readTracker(form({ timestamp: String(now / 1000 + 60) }), now).at.getTime(), now);
  });
});

describe("positions from the browser", () => {
  it("reads metres per second and counts as now, whatever the phone says", () => {
    const { at, fix } = readBrowser({ lat: 51.5, lng: -0.12, accuracy: 8, speed: 5, at: 1 }, now);
    assert.equal(fix.speed, 5);
    assert.equal(at.getTime(), now);
    assert.equal(readBrowser({ lat: 51.5, lng: -0.12, accuracy: 8, speed: null }, now).fix.speed, null);
  });
  it("refuses anything else", () => {
    for (const body of [null, "x", {}, []]) assert.equal(readBrowser(body, now), null);
  });
});

it("builds the set-up link Traccar Client reads", () => {
  const url = new URL(trackerSetupLink("https://example.com", "a".repeat(64)));
  assert.equal(url.protocol, "org.traccar.client:");
  assert.equal(url.searchParams.get("url"), "https://example.com/api/track");
  assert.equal(url.searchParams.get("id"), "a".repeat(64));
  assert.ok(isTrackerToken("a".repeat(64)));
  assert.ok(!isTrackerToken("a".repeat(63)) && !isTrackerToken(null));
});

it("says how long ago", () => {
  assert.equal(agoLabel(new Date(now - 30_000).toISOString(), now), "just now");
  assert.equal(agoLabel(new Date(now - 4 * 60_000).toISOString(), now), "4 min ago");
  assert.equal(agoLabel(new Date(now - 130 * 60_000).toISOString(), now), "2 h ago");
});
