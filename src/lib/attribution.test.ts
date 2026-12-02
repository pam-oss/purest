import assert from "node:assert/strict";
import test from "node:test";
import {
  appendCheckoutTracking,
  applyTouch,
  ATTRIBUTION_WINDOW_MS,
  cartAttributes,
  mergeRecords,
  parseRecord,
  reduceAttribution,
  touchFromUrl,
  type AttributionRecord,
} from "./attribution.ts";

const NOW = new Date("2026-12-02T16:00:00.000Z");

function visit(search: string, referrer = "", at = NOW): ReturnType<typeof touchFromUrl> {
  return touchFromUrl(new URL(`https://www.purestelectrolyte.com/${search}`), referrer, at);
}

test("reads campaign params, click ids, a discount, and an affiliate code", () => {
  const touch = visit(
    "?utm_source=instagram&utm_medium=social&utm_campaign=test&utm_content=bio&utm_term=electrolyte&fbclid=IwAR0preview&gclid=abc123XYZ&ttclid=tt123456&msclkid=ms123456&discount=WELCOME10&bg_ref=VQ9q75OD&_kx=secret-profile",
    "https://l.instagram.com/some/path?fbclid=should-not-stick",
  );
  assert.ok(touch);
  assert.equal(touch.utm_source, "instagram");
  assert.equal(touch.utm_medium, "social");
  assert.equal(touch.utm_campaign, "test");
  assert.equal(touch.utm_content, "bio");
  assert.equal(touch.utm_term, "electrolyte");
  assert.equal(touch.fbclid, "IwAR0preview");
  assert.equal(touch.gclid, "abc123XYZ");
  assert.equal(touch.ttclid, "tt123456");
  assert.equal(touch.msclkid, "ms123456");
  assert.equal(touch.discount, "WELCOME10");
  assert.equal(touch.bg_ref, "VQ9q75OD");
  assert.equal(touch.referrer, "https://l.instagram.com/some/path");
  assert.equal(
    touch.landing,
    "/?utm_source=instagram&utm_medium=social&utm_campaign=test&utm_content=bio&utm_term=electrolyte&discount=WELCOME10&bg_ref=VQ9q75OD",
  );
  assert.equal(JSON.stringify(touch).includes("_kx"), false);
  assert.equal(JSON.stringify(touch).includes("secret-profile"), false);
});

test("accepts discount_code and ignores our own referrer", () => {
  const touch = visit("?discount_code=Partner10", "https://www.purestelectrolyte.com/products/10-count-ginger-limeaid");
  assert.ok(touch);
  assert.equal(touch.discount, "Partner10");
  assert.equal(touch.referrer, undefined);
});

test("ignores a direct visit and a return from Shopify checkout", () => {
  assert.equal(visit(""), null);
  assert.equal(visit("", "https://checkout.purestelectrolyte.com/cart/c/abc"), null);
  assert.equal(visit("", "https://pay.shopify.com/checkout"), null);
});

test("keeps an Instagram app referrer when the link has no UTMs", () => {
  const touch = visit("", "android-app://com.instagram.android");
  assert.ok(touch);
  assert.equal(touch.referrer, "android-app://com.instagram.android");
});

test("rejects markup and oversized junk in campaign values", () => {
  assert.equal(visit("?utm_source=%3Cscript%3E"), null);
  const touch = visit("?utm_source=instagram&utm_campaign=" + "a".repeat(300));
  assert.ok(touch);
  assert.equal(touch.utm_source, "instagram");
  assert.equal(touch.utm_campaign, undefined);
});

test("first touch stays and a later campaign replaces only the last touch", () => {
  const first = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio", "", new Date("2026-11-01T00:00:00.000Z"));
  assert.ok(first);
  const opened = applyTouch(null, first, NOW, null);
  const email = visit("?utm_source=klaviyo&utm_medium=email&utm_campaign=welcome", "", NOW);
  assert.ok(email);
  const next = applyTouch(opened.record, email, NOW, opened.sessionIdentity);
  assert.equal(next.record?.first.utm_source, "instagram");
  assert.equal(next.record?.first.utm_campaign, "bio");
  assert.equal(next.record?.last.utm_source, "klaviyo");
  assert.equal(next.record?.last.utm_campaign, "welcome");
});

test("the same tab does not rewrite the last touch on every page", () => {
  const first = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio");
  assert.ok(first);
  const opened = applyTouch(null, first, NOW, null);
  const again = applyTouch(opened.record, first, new Date(NOW.getTime() + 60_000), opened.sessionIdentity);
  assert.equal(again.record?.last.at, first.at);
});

test("a new visit from the same link refreshes the last-touch time", () => {
  const first = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio", "", new Date("2026-11-01T00:00:00.000Z"));
  assert.ok(first);
  const stored = applyTouch(null, first, first.at ? new Date(first.at) : NOW, null).record;
  const again = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio", "", NOW);
  const next = applyTouch(stored, again, NOW, null);
  assert.equal(next.record?.first.at, first.at);
  assert.equal(next.record?.last.at, NOW.toISOString());
});

test("a record older than 90 days starts over", () => {
  const oldAt = new Date(NOW.getTime() - ATTRIBUTION_WINDOW_MS - 1000);
  const oldTouch = visit("?utm_source=google&utm_medium=cpc&utm_campaign=old", "", oldAt);
  assert.ok(oldTouch);
  const stored: AttributionRecord = { v: 1, first: oldTouch, last: oldTouch };
  const fresh = visit("?utm_source=instagram&utm_medium=social&utm_campaign=new");
  const next = applyTouch(stored, fresh, NOW, null);
  assert.equal(next.record?.first.utm_campaign, "new");
  assert.equal(next.record?.last.utm_campaign, "new");
  assert.equal(applyTouch(stored, null, NOW, null).record, null);
});

test("a later page keeps the landing snapshot after the query string is gone", () => {
  const landing = "https://www.purestelectrolyte.com/?utm_source=instagram&utm_medium=social&utm_campaign=test&fbclid=IwAR0preview&_kx=keep-me-out";
  const reduced = reduceAttribution({
    stored: null,
    sessionIdentity: null,
    snapshot: { href: landing, referrer: "https://instagram.com/stories/purest", at: "2026-12-02T15:59:00.000Z" },
    currentHref: "https://www.purestelectrolyte.com/products/10-count-ginger-limeaid",
    currentReferrer: "https://www.purestelectrolyte.com/",
    now: NOW,
  });
  assert.equal(reduced.record?.first.utm_source, "instagram");
  assert.equal(reduced.record?.first.utm_campaign, "test");
  assert.equal(reduced.record?.first.fbclid, "IwAR0preview");
  assert.equal(reduced.record?.first.referrer, "https://instagram.com/stories/purest");
  assert.equal(reduced.record?.last.utm_campaign, "test");
  assert.equal(JSON.stringify(reduced.record).includes("keep-me-out"), false);
});

test("cart attributes list the last touch before the first and hide Klaviyo _kx", () => {
  const first = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio&bg_ref=afffirst", "", new Date("2026-11-01T00:00:00.000Z"));
  const last = visit("?utm_source=klaviyo&utm_medium=email&utm_campaign=welcome&discount_code=WELCOME10", "", NOW);
  assert.ok(first && last);
  const attributes = cartAttributes({ v: 1, first, last });
  const keys = attributes.map((attribute) => attribute.key);
  assert.deepEqual(keys.slice(0, 5), ["_last_source", "_last_medium", "_last_campaign", "_last_landing", "_last_seen"]);
  assert.equal(attributes.find((attribute) => attribute.key === "_last_discount")?.value, "WELCOME10");
  assert.equal(attributes.find((attribute) => attribute.key === "_first_affiliate")?.value, "afffirst");
  assert.equal(attributes.find((attribute) => attribute.key === "_first_source")?.value, "instagram");
  assert.equal(keys.every((key) => key.startsWith("_")), true);
});

test("checkout URL keeps Shopify's key and adds the last touch", () => {
  const touch = visit("?utm_source=instagram&utm_medium=social&utm_campaign=test&fbclid=IwAR0preview&bg_ref=previewaff&discount=PURESTTEST");
  assert.ok(touch);
  const url = appendCheckoutTracking("https://checkout.purestelectrolyte.com/cart/c/abc?key=secret#pay", { v: 1, first: touch, last: touch });
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("key"), "secret");
  assert.equal(parsed.searchParams.get("utm_source"), "instagram");
  assert.equal(parsed.searchParams.get("utm_medium"), "social");
  assert.equal(parsed.searchParams.get("utm_campaign"), "test");
  assert.equal(parsed.searchParams.get("fbclid"), "IwAR0preview");
  assert.equal(parsed.searchParams.get("bg_ref"), "previewaff");
  assert.equal(parsed.searchParams.get("discount"), "PURESTTEST");
  assert.equal(parsed.hash, "#pay");
  assert.equal(appendCheckoutTracking("/thank-you", { v: 1, first: touch, last: touch }).startsWith("/thank-you?"), true);
});

test("stored copies keep the older first touch and fill click ids saved only on one copy", () => {
  const at = "2026-11-20T00:00:00.000Z";
  const withClick = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio&fbclid=IwAR0preview", "", new Date(at));
  assert.ok(withClick);
  const cookieCopy: AttributionRecord = {
    v: 1,
    first: { ...withClick, fbclid: undefined },
    last: { ...withClick, fbclid: undefined },
  };
  const localCopy: AttributionRecord = { v: 1, first: withClick, last: withClick };
  const merged = mergeRecords(cookieCopy, localCopy, NOW);
  assert.equal(merged?.first.fbclid, "IwAR0preview");
  assert.equal(merged?.first.utm_source, "instagram");
});

test("a broken cookie is ignored", () => {
  assert.equal(parseRecord("not json"), null);
  assert.equal(parseRecord(JSON.stringify({ v: 2 })), null);
  const touch = visit("?utm_source=instagram&utm_medium=social&utm_campaign=bio");
  assert.ok(touch);
  const raw = JSON.stringify({ v: 1, first: touch, last: touch });
  assert.equal(parseRecord(raw)?.last.utm_campaign, "bio");
});
