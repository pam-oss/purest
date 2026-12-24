/**
 * Canonical URLs already declared by live pages.
 * Sitemap entries and slash redirects follow these addresses.
 * Do not change a page's declared canonical form here.
 */

export const SITE_ORIGIN = "https://www.purestelectrolyte.com";

/**
 * Pages that pass an explicit canonical without a trailing slash.
 * Every other indexable HTML page currently declares a trailing slash,
 * because Layout falls back to Astro.url.pathname on the production host.
 */
export const NO_TRAILING_SLASH_PATHS = new Set([
  "/faq",
  "/science/sea-salt-heavy-metal-test-results",
  "/science/water-follows-sugar-and-salt",
  "/science/why-is-sea-salt-better-than-table-salt",
  "/science/best-tasting-electrolyte",
  "/science/5-best-tasting-electrolyte-powders",
  "/science/best-tasting-chocolate-electrolyte",
  "/science/best-tasting-electrolyte-without-stevia-ginger-lime",
  "/science/trace-minerals-in-electrolytes",
]);

/** Paths that must keep their current slash behavior. */
const UNCHANGED_SLASH_PATHS = new Set(["/", "/products"]);

export function stripTrailingSlash(path: string): string {
  if (path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
}

export function canonicalPath(path: string): string {
  const normalized = stripTrailingSlash(path.startsWith("/") ? path : `/${path}`);
  if (UNCHANGED_SLASH_PATHS.has(normalized) || NO_TRAILING_SLASH_PATHS.has(normalized)) {
    return normalized;
  }
  return `${normalized}/`;
}

export function canonicalUrl(path: string): string {
  return new URL(canonicalPath(path), SITE_ORIGIN).toString();
}
