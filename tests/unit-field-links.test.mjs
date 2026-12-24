import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { deviceOf, directionsTo } from "../.testbuild/geo/directions.js";
import { onMyWayMessage, smsHref } from "../.testbuild/sms/on-my-way.js";
import { visitService } from "../.testbuild/jobs/visit-kinds.js";

const place = { lat: 51.5, lng: -0.12 };

describe("directions", () => {
  it("tells the devices apart", () => {
    assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), "iphone");
    assert.equal(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "iphone");
    assert.equal(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), "computer");
    assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5), "android");
  });

  it("opens TomTom on the phone", () => {
    assert.equal(directionsTo("1 High St, SW1A 1AA", place, "iphone").href, "tomtomgo://x-callback-url/navigate?destination=51.5,-0.12");
    const { href } = directionsTo("1 High St, SW1A 1AA", place, "android");
    assert.match(href, /^intent:51\.5,-0\.12\?q=51\.5,-0\.12#Intent;scheme=geo;/);
    assert.match(href, /package=com\.tomtom\.gplay\.navapp;S\.browser_fallback_url=https%3A%2F%2Fwww\.google\.com/);
  });

  it("falls back to the ordinary map without coordinates or on a computer", () => {
    assert.match(directionsTo("1 High St", null, "iphone").href, /^https:\/\/maps\.apple\.com/);
    assert.match(directionsTo("1 High St", place, "computer").href, /^https:\/\/www\.google\.com\/maps\/dir/);
  });
});

describe("On My Way", () => {
  it("writes the text and its link", () => {
    const text = onMyWayMessage("Moving London", "020 335 52161", 30);
    assert.match(text, /approximately 30 minutes/);
    assert.equal(smsHref("+44 7700 900-101", "Hi & bye"), "sms:+447700900101?&body=Hi%20%26%20bye");
  });
});

describe("visit service", () => {
  it("is packing only for a packing visit", () => {
    assert.equal(visitService("Packing service"), "Packing service");
    assert.equal(visitService("Removal service"), "Removal service");
    assert.equal(visitService("Driver + Helper"), "Removal service");
    assert.equal(visitService(null), "Removal service");
  });
});
