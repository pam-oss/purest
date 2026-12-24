import type { APIRoute } from "astro";
import { canonicalUrl, stripTrailingSlash } from "@/lib/canonical-url";
import { getProducts, getBlogArticles } from "@/lib/shopify";

export const prerender = true;

const staticPaths = [
  "/",
  "/products",
  "/real-ingredients",
  "/why-french-gray-sea-salt",
  "/about",
  "/science",
  "/science/our-test-results",
  "/science/electrolyte-in-a-glass-jar",
  "/science/why-water-doesnt-hydrate-you",
  "/science/sea-salt-heavy-metal-test-results",
  "/science/water-follows-sugar-and-salt",
  "/science/why-is-sea-salt-better-than-table-salt",
  "/science/best-tasting-electrolyte",
  "/science/5-best-tasting-electrolyte-powders",
  "/science/best-tasting-chocolate-electrolyte",
  "/science/best-tasting-electrolyte-without-stevia-ginger-lime",
  "/faq",
  "/contact",
  "/returns",
  "/news",
  "/affiliate",
];

export const GET: APIRoute = async () => {
  const [products, articles] = await Promise.all([getProducts(), getBlogArticles("science")]);
  const paths = [...new Set([
    ...staticPaths,
    ...products.map((product) => `/products/${product.handle}`),
    ...articles.map((article) => `/science/${article.handle}`),
  ])];

  const urls = paths.map((path) => {
    const loc = canonicalUrl(path);
    const key = stripTrailingSlash(path);
    const lastmod = key === "/science/best-tasting-electrolyte-without-stevia-ginger-lime" || key === "/science/best-tasting-chocolate-electrolyte" || key === "/science/5-best-tasting-electrolyte-powders" || key === "/science/best-tasting-electrolyte" || key === "/science/why-is-sea-salt-better-than-table-salt" || key === "/science"
      ? "<lastmod>2026-12-21</lastmod>"
      : key === "/science/water-follows-sugar-and-salt"
        ? "<lastmod>2026-12-01</lastmod>"
        : ["/science/sea-salt-heavy-metal-test-results", "/faq"].includes(key)
          ? "<lastmod>2026-11-08</lastmod>"
          : "";
    return `  <url><loc>${loc}</loc>${lastmod}</url>`;
  }).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
