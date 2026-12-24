import { replaceLegacyScienceHref } from "./science-overrides.ts";

const FLAVOR_SHOP_PATH = "/products/10-count-ginger-limeaid";

/**
 * Old Shopify product handles that still appear in article HTML.
 * Values are current live handles. The ritual kit is gone, so that path
 * goes to the flavor picker instead of a made up product.
 */
export const LEGACY_PRODUCT_PATHS: Record<string, string> = {
  "cherry-passion": "/products/10-serving-passion-cherry",
  "passion-cherry": "/products/10-serving-passion-cherry",
  "hibiscus-lime": "/products/10-count-hibiscus-lime",
  "chocolate-cordyceps": "/products/10-count-chocolate-cordyceps-1",
  "chocolate-cordyceps-1": "/products/10-count-chocolate-cordyceps-1",
  "ginger-lime": "/products/10-count-ginger-limeaid",
  "ginger-limeaid": "/products/10-count-ginger-limeaid",
  cranberry: "/products/10-servings-cranberry",
  "cranberry-mint": "/products/10-servings-cranberry",
  "20-count-variety-pack": "/products/5-day-hydration-kit",
  "the-hydration-ritual-kit": "/#flavors",
};

const SITE_HOST = /^(?:www\.)?purestelectrolyte\.com$/i;

function productPathFromHref(href: string): { path: string; suffix: string } | null {
  const trimmed = href.trim();
  let path = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      if (!SITE_HOST.test(url.hostname)) return null;
      path = `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return null;
    }
  }
  const match = path.match(/^\/products\/([^/?#]+)\/?([?#].*)?$/);
  if (!match) return null;
  return { path: match[1], suffix: match[2] ?? "" };
}

/** Maps a stale product href to the current live path, or null if it is already current. */
export function repairLegacyProductHref(href: string): string | null {
  const parsed = productPathFromHref(href);
  if (!parsed) return null;
  const next = LEGACY_PRODUCT_PATHS[parsed.path];
  if (!next) return null;
  return `${next}${parsed.suffix}`;
}

/**
 * Repairs known stale or malformed links embedded in Shopify blog HTML.
 * Keeping this at the content boundary also protects rebuilt pages when an old
 * Shopify article has not yet been edited in the Shopify admin.
 */
export function repairArticleLinks(html: string): string {
  return html.replace(/\bhref=(['"])(.*?)\1/gi, (match, quote: string, rawHref: string) => {
    const href = rawHref.trim();

    if (href.startsWith("/article-preview")) {
      return `href=${quote}/science${quote}`;
    }

    if (href === "undefined" || href === "www.purestelectrolyte.com") {
      return `href=${quote}${FLAVOR_SHOP_PATH}${quote}`;
    }

    const productHref = repairLegacyProductHref(href);
    if (productHref) return `href=${quote}${productHref}${quote}`;

    const scienceHref = replaceLegacyScienceHref(href);
    if (scienceHref) return `href=${quote}${scienceHref}${quote}`;

    return match;
  });
}
