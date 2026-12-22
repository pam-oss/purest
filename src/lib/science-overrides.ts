/**
 * Preview-only stand-in for one Shopify Science article.
 *
 * The Storefront API still owns the rest of the blog. This module hides the
 * old article and the new slug (the new slug is a local page) so the build
 * does not publish both. Nothing here writes to Shopify.
 */

export const REPLACED_SCIENCE_HANDLE =
  "the-synergy-of-nature-how-glucose-from-freeze-dried-fruit-enhances-mineral-absorption";

export const WATER_FOLLOWS_HANDLE = "water-follows-sugar-and-salt";

export const WATER_FOLLOWS_TITLE = "Water Follows Sugar and Salt: How Hydration Really Works";

export const WATER_FOLLOWS_DESCRIPTION =
  "Water follows sodium and glucose into your body. Here is the science behind oral rehydration, and why Purest pairs real fruit with real salt.";

/** Noon UTC so the calendar date stays December 1 in every US timezone. */
export const WATER_FOLLOWS_PUBLISHED_AT = "2026-12-01T12:00:00.000Z";

export const WATER_FOLLOWS_IMAGE = {
  url: "https://cdn.shopify.com/s/files/1/0658/9864/3644/articles/1520084527028.jpg?v=1756312110",
  altText: WATER_FOLLOWS_TITLE,
};

/**
 * Display titles only. Handles stay the Shopify slugs so existing links work.
 * Nothing here writes to Shopify.
 */
export const SCIENCE_TITLE_OVERRIDES: Record<string, string> = {
  gatorade: "Why is Gatorade Blue?",
  "the-salty-solution-how-sea-salt-electrolytes-enhance-sleep-quality": "Sea Salt for Sleep Quality",
};

export function scienceArticleTitle(handle: string, title: string): string {
  return SCIENCE_TITLE_OVERRIDES[handle] ?? title;
}

type ScienceTitleFields = {
  handle: string;
  title: string;
  image?: { url: string; altText: string | null } | null;
  excerptHtml?: string;
};

/** Applies a local title on the science index, article page, and page meta. */
export function withScienceDisplayTitle<T extends ScienceTitleFields>(article: T): T {
  const title = scienceArticleTitle(article.handle, article.title);
  if (title === article.title) return article;
  const image = article.image
    ? {
        ...article.image,
        altText:
          article.image.altText && article.image.altText !== article.title
            ? article.image.altText
            : title,
      }
    : article.image;
  const next = { ...article, title, image };
  if (typeof article.excerptHtml === "string") {
    next.excerptHtml = article.excerptHtml.split(article.title).join(title);
  }
  return next;
}

const HIDDEN_FROM_SHOPIFY_INDEX = new Set([
  REPLACED_SCIENCE_HANDLE,
  WATER_FOLLOWS_HANDLE,
  "why-is-sea-salt-better-than-table-salt",
  "best-tasting-electrolyte",
  "5-best-tasting-electrolyte-powders",
  "best-tasting-chocolate-electrolyte",
  "best-tasting-electrolyte-without-stevia-ginger-lime",
]);

export function formatScienceDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(iso));
}

export function withoutPreviewScienceArticles<T extends { handle: string }>(articles: T[]): T[] {
  return articles.filter((article) => !HIDDEN_FROM_SHOPIFY_INDEX.has(article.handle));
}

/** Rewrites a stored href when it still points at the replaced article. */
export function replaceLegacyScienceHref(href: string): string | null {
  const path = href.trim().replace(/^https?:\/\/(?:www\.)?purestelectrolyte\.com/i, "");
  const legacy = new RegExp(
    `^/science/${REPLACED_SCIENCE_HANDLE}/?(?:[?#].*)?$`,
  );
  if (!legacy.test(path)) return null;
  return `/science/${WATER_FOLLOWS_HANDLE}`;
}
