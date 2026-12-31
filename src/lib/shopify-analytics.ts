/**
 * Helpers for reporting headless storefront visits to Shopify Analytics.
 *
 * Shopify Admin sessions come from the same Monorail page view events a Liquid
 * theme sends. This site is a custom Astro storefront, so those events have to
 * be posted from the browser. Visitor tokens come from Shopify's Customer
 * Privacy API after a same origin Storefront API request.
 *
 * The shop id is public. It is the numeric id inside gid://shopify/Shop/65898643644,
 * confirmed from the Storefront API shop query.
 */

export const SHOPIFY_SHOP_GID = "gid://shopify/Shop/65898643644";
export const SHOPIFY_SHOP_NUMERIC_ID = 65898643644;
export const SHOPIFY_CHECKOUT_DOMAIN = "checkout.purestelectrolyte.com";
export const SHOPIFY_STOREFRONT_ROOT_DOMAIN = "purestelectrolyte.com";
export const SHOPIFY_HEADLESS_APP_ID = "12875497473";
export const SHOPIFY_ANALYTICS_ASSET_VERSION = "purest-headless-1";

const PARENT_COOKIE_DOMAIN = ".purestelectrolyte.com";

/**
 * Astro builds `request.url` from the Host header only when that host is listed
 * in `security.allowedDomains`. This site leaves that list empty, so on Vercel
 * `request.url` becomes `https://localhost/...` even when the visitor opened
 * www.purestelectrolyte.com. Cookie Domain has to follow the host the browser
 * actually requested.
 */
export function publicRequestHost(request: Request): string {
  const host = request.headers.get("host")?.trim();
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const raw = host || forwarded || "";
  if (raw) return raw.split(":")[0]?.toLowerCase() ?? "";
  try {
    return new URL(request.url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function cookieDomainForHost(hostname: string): string | null {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host === "purestelectrolyte.com" || host.endsWith(".purestelectrolyte.com")) {
    return PARENT_COOKIE_DOMAIN;
  }
  return null;
}

/**
 * Shopify sets analytics cookies for the myshopify host that answered the
 * Storefront API. A browser on www.purestelectrolyte.com will drop those, and
 * checkout.purestelectrolyte.com would never see a host-only www cookie.
 * Rewrite Domain onto the shared parent so the visit stays one shopper.
 */
export function rewriteShopifySetCookie(cookie: string, requestHost: string): string {
  const parent = cookieDomainForHost(requestHost);
  const withoutDomain = cookie.replace(/;\s*Domain=[^;]*/gi, "");
  if (!parent) return withoutDomain;
  return `${withoutDomain}; Domain=${parent}`;
}

export function analyticsPageType(pathname: string): string {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname || "/";
  if (path === "/") return "index";
  if (path.startsWith("/products/") && path !== "/products") return "product";
  if (path.startsWith("/science/") && path !== "/science") return "article";
  if (path === "/science") return "blog";
  return "page";
}

export function monorailBatchUrl(shopDomain = SHOPIFY_CHECKOUT_DOMAIN): string {
  return `https://${shopDomain}/.well-known/shopify/monorail/unstable/produce_batch`;
}
