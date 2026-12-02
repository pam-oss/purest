/**
 * First-touch and last-touch marketing attribution for headless checkout.
 *
 * Shopify only sees the visit that lands on checkout.purestelectrolyte.com, so
 * the order's customer journey was recording this website as the source and
 * leaving utmParameters empty. We remember the real visit on the storefront
 * and send it with the cart.
 *
 * Cart attributes (keys prefixed with `_`) are copied onto the order. Shopify
 * Admin shows them under Additional details, and the leading underscore keeps
 * them off the customer's checkout page. The same last-touch values are also
 * appended to the checkout URL so the checkout visit carries the standard
 * campaign parameters.
 *
 * There is no cookie banner. Google Analytics and the Meta pixel already run
 * for every visitor, and this first-party record follows that behavior. The
 * Klaviyo `_kx` identifier is left on the page URL and is never stored.
 */

export const LANDING_SNAPSHOT_KEY = "purest_landing_v1";
export const ATTRIBUTION_STORAGE_KEY = "purest_attr_v1";
export const ATTRIBUTION_COOKIE = "purest_attr";
export const ATTRIBUTION_SESSION_KEY = "purest_attr_session";

/** How long a first touch stays attached to return visits. */
export const ATTRIBUTION_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

const COOKIE_MAX_AGE_SECONDS = Math.floor(ATTRIBUTION_WINDOW_MS / 1000);
const COOKIE_VALUE_BUDGET = 3500;

export const UTM_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export const CLICK_PARAMS = ["fbclid", "gclid", "ttclid", "msclkid"] as const;

/**
 * Printed booth and race links that cannot be reprinted. A visit to one of
 * these paths is recorded with these campaign values only when the URL has
 * no utm_* parameters. A real utm_* value in the address bar always wins,
 * and these defaults are never written back onto the page URL.
 */
export const PAGE_UTM_DEFAULTS: Readonly<Record<string, { utm_source: string; utm_medium: string; utm_campaign: string }>> = {
  "/lajolla": { utm_source: "event", utm_medium: "qr", utm_campaign: "lajolla_booth" },
  "/aspenmarathon": { utm_source: "event", utm_medium: "qr", utm_campaign: "aspen_marathon" },
};
const DISCOUNT_PARAMS = ["discount", "discount_code"] as const;

const UTM_VALUE = /^[\p{L}\p{N} ._+~|:/-]{1,120}$/u;
const CLICK_VALUE = /^[A-Za-z0-9._~-]{1,500}$/;
const CODE_VALUE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,49}$/;

export interface Touch {
  at: string;
  landing: string;
  referrer?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
  fbclid?: string;
  gclid?: string;
  ttclid?: string;
  msclkid?: string;
  discount?: string;
  bg_ref?: string;
}

export interface AttributionRecord {
  v: 1;
  first: Touch;
  last: Touch;
}

export interface CartAttribute {
  key: string;
  value: string;
}

export interface LandingSnapshot {
  href: string;
  referrer: string;
  at: string;
}

const TOUCH_FIELDS = [
  "referrer",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "fbclid",
  "gclid",
  "ttclid",
  "msclkid",
  "discount",
  "bg_ref",
] as const satisfies readonly (keyof Touch)[];

const CLICK_FIELDS = ["fbclid", "gclid", "ttclid", "msclkid"] as const satisfies readonly (keyof Touch)[];

function clean(raw: string | null | undefined, pattern: RegExp, max: number): string | undefined {
  if (!raw) return undefined;
  const value = raw.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (!value || value.length > max || !pattern.test(value)) return undefined;
  return value;
}

function hasSignal(touch: Touch): boolean {
  return TOUCH_FIELDS.some((key) => Boolean(touch[key]));
}

function isIgnoredReferrerHost(host: string, pageHost: string): boolean {
  const normalized = host.toLowerCase().replace(/\.$/, "");
  const page = pageHost.toLowerCase().replace(/\.$/, "");
  if (!normalized || normalized === page) return true;
  if (normalized === "purestelectrolyte.com" || normalized.endsWith(".purestelectrolyte.com")) return true;
  if (normalized === "shop.app" || normalized.endsWith(".shop.app")) return true;
  // Covers myshopify.com, checkout.shopify.com, and Shopify Pay.
  if (normalized === "shopify.com" || normalized.endsWith(".shopify.com")) return true;
  if (normalized.endsWith(".shopifycloud.com") || normalized.endsWith(".shopifysvc.com")) return true;
  return false;
}

/** External referrer only. Query strings are dropped so tokens are not stored. */
export function externalReferrer(raw: string, pageHost: string): string | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (isIgnoredReferrerHost(host, pageHost)) return undefined;
    const path = url.pathname && url.pathname !== "/" ? url.pathname : "";
    return `${url.protocol}//${host}${path}`.slice(0, 180);
  } catch {
    const fallback = value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180);
    if (!fallback || isIgnoredReferrerHost(fallback, pageHost)) return undefined;
    return fallback;
  }
}

function landingPath(url: URL, touch: Omit<Touch, "at" | "landing" | "referrer" | "fbclid" | "gclid" | "ttclid" | "msclkid">): string {
  const params = new URLSearchParams();
  for (const key of UTM_PARAMS) {
    const value = touch[key];
    if (value) params.set(key, value);
  }
  if (touch.discount) params.set("discount", touch.discount);
  if (touch.bg_ref) params.set("bg_ref", touch.bg_ref);
  const path = url.pathname || "/";
  const query = params.toString();
  return (query ? `${path}?${query}` : path).slice(0, 300);
}

function pagePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1);
  return pathname || "/";
}

/**
 * Campaign values for a printed event page. Returned only when the URL
 * itself has no usable utm_* parameter, so a tagged link is left as-is.
 */
function pageDefaultUtms(url: URL): { utm_source?: string; utm_medium?: string; utm_campaign?: string } | undefined {
  const fromUrl = UTM_PARAMS.some((key) => clean(url.searchParams.get(key), UTM_VALUE, 120));
  if (fromUrl) return undefined;
  const defaults = PAGE_UTM_DEFAULTS[pagePath(url.pathname)];
  if (!defaults) return undefined;
  return {
    utm_source: clean(defaults.utm_source, UTM_VALUE, 120),
    utm_medium: clean(defaults.utm_medium, UTM_VALUE, 120),
    utm_campaign: clean(defaults.utm_campaign, UTM_VALUE, 120),
  };
}

/** A visit is a touch when it carries campaign data or an outside referrer. */
export function touchFromUrl(url: URL, referrer: string, at: Date): Touch | null {
  const defaults = pageDefaultUtms(url);
  const utm_source = clean(url.searchParams.get("utm_source"), UTM_VALUE, 120) ?? defaults?.utm_source;
  const utm_medium = clean(url.searchParams.get("utm_medium"), UTM_VALUE, 120) ?? defaults?.utm_medium;
  const utm_campaign = clean(url.searchParams.get("utm_campaign"), UTM_VALUE, 120) ?? defaults?.utm_campaign;
  const utm_content = clean(url.searchParams.get("utm_content"), UTM_VALUE, 120);
  const utm_term = clean(url.searchParams.get("utm_term"), UTM_VALUE, 120);
  const fbclid = clean(url.searchParams.get("fbclid"), CLICK_VALUE, 500);
  const gclid = clean(url.searchParams.get("gclid"), CLICK_VALUE, 500);
  const ttclid = clean(url.searchParams.get("ttclid"), CLICK_VALUE, 500);
  const msclkid = clean(url.searchParams.get("msclkid"), CLICK_VALUE, 500);
  const bg_ref = clean(url.searchParams.get("bg_ref"), CODE_VALUE, 64);
  let discount: string | undefined;
  for (const name of DISCOUNT_PARAMS) {
    discount = clean(url.searchParams.get(name), CODE_VALUE, 50);
    if (discount) break;
  }
  const outside = externalReferrer(referrer, url.hostname);
  const partial = {
    referrer: outside,
    utm_source,
    utm_medium,
    utm_campaign,
    utm_content,
    utm_term,
    fbclid,
    gclid,
    ttclid,
    msclkid,
    discount,
    bg_ref,
  };
  const touch: Touch = { at: at.toISOString(), landing: landingPath(url, partial), ...partial };
  return hasSignal(touch) ? touch : null;
}

export function touchIdentity(touch: Touch): string {
  return TOUCH_FIELDS.map((key) => touch[key] ?? "").join("|");
}

export function isExpired(record: AttributionRecord, now: Date): boolean {
  const first = Date.parse(record.first.at);
  if (Number.isNaN(first)) return true;
  return now.getTime() - first >= ATTRIBUTION_WINDOW_MS;
}

export function applyTouch(
  existing: AttributionRecord | null,
  touch: Touch | null,
  now: Date,
  sessionIdentity: string | null,
): { record: AttributionRecord | null; sessionIdentity: string | null } {
  const current = existing && !isExpired(existing, now) ? existing : null;
  if (!touch) return { record: current, sessionIdentity };
  const identity = touchIdentity(touch);
  if (!current) return { record: { v: 1, first: touch, last: touch }, sessionIdentity: identity };
  if (sessionIdentity === identity) return { record: current, sessionIdentity };
  return { record: { v: 1, first: current.first, last: touch }, sessionIdentity: identity };
}

function canonicalVisit(href: string): string | null {
  try {
    const url = new URL(href);
    url.hash = "";
    const keys = [...new Set([...url.searchParams.keys()])].sort();
    const next = new URLSearchParams();
    for (const key of keys) {
      for (const value of url.searchParams.getAll(key)) next.append(key, value);
    }
    url.search = next.toString() ? `?${next.toString()}` : "";
    return url.toString();
  } catch {
    return null;
  }
}

export function reduceAttribution(input: {
  stored: AttributionRecord | null;
  sessionIdentity: string | null;
  snapshot: LandingSnapshot | null;
  currentHref: string;
  currentReferrer: string;
  now: Date;
}): { record: AttributionRecord | null; sessionIdentity: string | null } {
  const visits: { href: string; referrer: string; at: Date }[] = [];
  if (input.snapshot?.href) {
    const parsed = new Date(input.snapshot.at);
    visits.push({
      href: input.snapshot.href,
      referrer: input.snapshot.referrer || "",
      at: Number.isNaN(parsed.getTime()) ? input.now : parsed,
    });
  }
  const snapshotKey = input.snapshot?.href ? canonicalVisit(input.snapshot.href) : null;
  const currentKey = canonicalVisit(input.currentHref);
  if (!snapshotKey || snapshotKey !== currentKey) {
    visits.push({ href: input.currentHref, referrer: input.currentReferrer, at: input.now });
  }

  let record = input.stored;
  let sessionIdentity = input.sessionIdentity;
  for (const visit of visits) {
    let url: URL;
    try {
      url = new URL(visit.href);
    } catch {
      continue;
    }
    const next = applyTouch(record, touchFromUrl(url, visit.referrer, visit.at), input.now, sessionIdentity);
    record = next.record;
    sessionIdentity = next.sessionIdentity;
  }
  return { record, sessionIdentity };
}

function asTouch(value: unknown): Touch | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  if (typeof source.at !== "string" || Number.isNaN(Date.parse(source.at))) return null;
  if (typeof source.landing !== "string" || !source.landing.startsWith("/")) return null;
  const touch: Touch = { at: source.at, landing: source.landing.slice(0, 300) };
  for (const key of TOUCH_FIELDS) {
    const field = source[key];
    if (typeof field === "string" && field.trim()) touch[key] = field.slice(0, 500);
  }
  return hasSignal(touch) ? touch : null;
}

export function parseRecord(raw: string | null | undefined): AttributionRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { v?: unknown; first?: unknown; last?: unknown };
    if (parsed.v !== 1) return null;
    const first = asTouch(parsed.first);
    const last = asTouch(parsed.last);
    if (!first || !last) return null;
    return { v: 1, first, last };
  } catch {
    return null;
  }
}

function richer(preferred: Touch, other: Touch): Touch {
  if (preferred.at !== other.at) return preferred;
  const merged: Touch = { ...preferred };
  for (const key of TOUCH_FIELDS) {
    if (!merged[key] && other[key]) merged[key] = other[key];
  }
  if (other.landing.length > merged.landing.length) merged.landing = other.landing;
  return merged;
}

/** Keep the oldest first touch and the newest last touch across the two stores. */
export function mergeRecords(left: AttributionRecord | null, right: AttributionRecord | null, now: Date): AttributionRecord | null {
  const records = [left, right].filter((record): record is AttributionRecord => Boolean(record) && !isExpired(record as AttributionRecord, now));
  if (records.length === 0) return null;
  let first = records[0].first;
  let last = records[0].last;
  for (const record of records.slice(1)) {
    if (record.first.at < first.at) first = record.first;
    else if (record.first.at === first.at) first = richer(first, record.first);
    if (record.last.at > last.at) last = record.last;
    else if (record.last.at === last.at) last = richer(last, record.last);
  }
  return { v: 1, first, last };
}

function withoutClicks(touch: Touch): Touch {
  const copy: Touch = { ...touch };
  for (const key of CLICK_FIELDS) delete copy[key];
  return copy;
}

function cookieJson(record: AttributionRecord): string {
  const full = JSON.stringify(record);
  if (encodeURIComponent(full).length <= COOKIE_VALUE_BUDGET) return full;
  return JSON.stringify({ v: 1, first: withoutClicks(record.first), last: withoutClicks(record.last) });
}

function touchAttributes(prefix: "first" | "last", touch: Touch): CartAttribute[] {
  const pairs: [string, string | undefined][] = [
    [`_${prefix}_source`, touch.utm_source],
    [`_${prefix}_medium`, touch.utm_medium],
    [`_${prefix}_campaign`, touch.utm_campaign],
    [`_${prefix}_content`, touch.utm_content],
    [`_${prefix}_term`, touch.utm_term],
    [`_${prefix}_referrer`, touch.referrer],
    [`_${prefix}_landing`, touch.landing],
    [`_${prefix}_seen`, touch.at],
    [`_${prefix}_discount`, touch.discount],
    [`_${prefix}_affiliate`, touch.bg_ref],
    [`_${prefix}_fbclid`, touch.fbclid],
    [`_${prefix}_gclid`, touch.gclid],
    [`_${prefix}_ttclid`, touch.ttclid],
    [`_${prefix}_msclkid`, touch.msclkid],
  ];
  return pairs.flatMap(([key, value]) => (value ? [{ key, value }] : []));
}

/** Order note attributes. Last touch is listed first because it is the latest visit. */
export function cartAttributes(record: AttributionRecord | null): CartAttribute[] {
  if (!record) return [];
  return [...touchAttributes("last", record.last), ...touchAttributes("first", record.first)];
}

/** Adds last-touch campaign params without replacing Shopify's own query string. */
export function appendCheckoutTracking(checkoutUrl: string, record: AttributionRecord | null): string {
  if (!record) return checkoutUrl;
  let url: URL;
  try {
    url = new URL(checkoutUrl, "https://www.purestelectrolyte.com");
  } catch {
    return checkoutUrl;
  }
  const touch = record.last;
  const pairs: [string, string | undefined][] = [
    ["utm_source", touch.utm_source],
    ["utm_medium", touch.utm_medium],
    ["utm_campaign", touch.utm_campaign],
    ["utm_content", touch.utm_content],
    ["utm_term", touch.utm_term],
    ["fbclid", touch.fbclid],
    ["gclid", touch.gclid],
    ["ttclid", touch.ttclid],
    ["msclkid", touch.msclkid],
    ["discount", touch.discount],
    ["bg_ref", touch.bg_ref],
  ];
  for (const [key, value] of pairs) {
    if (!value || url.searchParams.has(key)) continue;
    url.searchParams.set(key, value);
  }
  if (checkoutUrl.startsWith("/")) return `${url.pathname}${url.search}${url.hash}`;
  return url.toString();
}

function readCookie(name: string): string | null {
  const pieces = document.cookie ? document.cookie.split("; ") : [];
  for (const piece of pieces) {
    const eq = piece.indexOf("=");
    if (eq === -1 || piece.slice(0, eq) !== name) continue;
    const raw = piece.slice(eq + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

function cookieDomain(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host === "purestelectrolyte.com" || host.endsWith(".purestelectrolyte.com")) return ".purestelectrolyte.com";
  return null;
}

function writeCookie(hostname: string, value: string | null): void {
  const domain = cookieDomain(hostname);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const domainAttr = domain ? `; Domain=${domain}` : "";
  const payload = value === null ? "" : encodeURIComponent(value);
  const maxAge = value === null ? 0 : COOKIE_MAX_AGE_SECONDS;
  document.cookie = `${ATTRIBUTION_COOKIE}=${payload}; Path=/; Max-Age=${maxAge}; SameSite=Lax${domainAttr}${secure}`;
}

function readSnapshot(): LandingSnapshot | null {
  try {
    const raw = sessionStorage.getItem(LANDING_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LandingSnapshot>;
    if (!parsed.href || typeof parsed.href !== "string") return null;
    return { href: parsed.href, referrer: typeof parsed.referrer === "string" ? parsed.referrer : "", at: typeof parsed.at === "string" ? parsed.at : "" };
  } catch {
    return null;
  }
}

/**
 * Reads the landing snapshot, folds it into the 90-day record, and returns
 * the record checkout should send. Safe to call more than once per page.
 */
export function captureAttribution(now = new Date()): AttributionRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = mergeRecords(
      parseRecord(readCookie(ATTRIBUTION_COOKIE)),
      parseRecord(window.localStorage.getItem(ATTRIBUTION_STORAGE_KEY)),
      now,
    );
    const reduced = reduceAttribution({
      stored,
      sessionIdentity: sessionStorage.getItem(ATTRIBUTION_SESSION_KEY),
      snapshot: readSnapshot(),
      currentHref: window.location.href,
      currentReferrer: document.referrer || "",
      now,
    });
    if (reduced.record) {
      window.localStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(reduced.record));
      writeCookie(window.location.hostname, cookieJson(reduced.record));
    } else {
      window.localStorage.removeItem(ATTRIBUTION_STORAGE_KEY);
      writeCookie(window.location.hostname, null);
    }
    if (reduced.sessionIdentity) sessionStorage.setItem(ATTRIBUTION_SESSION_KEY, reduced.sessionIdentity);
    else sessionStorage.removeItem(ATTRIBUTION_SESSION_KEY);
    return reduced.record;
  } catch {
    return null;
  }
}
