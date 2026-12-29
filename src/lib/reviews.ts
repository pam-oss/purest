/**
 * Judge.me is the storefront's review source. The public token is the same
 * one Layout already loads for the review widget.
 *
 * Product pages and the homepage show every published store review, not one
 * product. A null summary means we have no count to show. Callers must render
 * nothing. Never substitute a made up rating or review count.
 */

const JUDGE_ME_SHOP = "6d47f8-3c.myshopify.com";
const JUDGE_ME_TOKEN = "RVolVt5dOmLGdFEmALNqeYeIRK0";
const PAGE_SIZE = 25;

export interface ReviewSummary {
  average: number;
  count: number;
}

export interface StoreReview {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
  location: string;
  productTitle: string;
  photos: string[];
  verified: boolean;
}

export interface StoreReviewFeed {
  summary: ReviewSummary | null;
  reviews: StoreReview[];
}

let feedPromise: Promise<StoreReviewFeed> | null = null;

/**
 * Star average and count for the whole store. Product ids are ignored so every
 * surface shows the same total.
 */
export function getReviewSummary(
  productId = "",
  alsoProductIds: string[] = [],
): Promise<ReviewSummary | null> {
  void productId;
  void alsoProductIds;
  return getStoreReviewFeed().then((feed) => feed.summary);
}

export function getStoreReviewFeed(): Promise<StoreReviewFeed> {
  if (!feedPromise) feedPromise = loadStoreReviewFeed();
  return feedPromise;
}

export function decodeReviewText(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function summaryFromHeader(html: string): ReviewSummary | null {
  const count = html.match(/data-number-of-reviews='(\d+)'/);
  const average = html.match(/data-average-rating='([0-9.]+)'/);
  if (!count || !average) return null;
  const reviews = Number(count[1]);
  const rating = Number(average[1]);
  if (!Number.isFinite(reviews) || reviews <= 0 || !Number.isFinite(rating) || rating <= 0) return null;
  return { average: rating, count: reviews };
}

export function parseAllReviewsHtml(html: string): StoreReview[] {
  return html
    .split("<div class='jdgm-rev ")
    .slice(1)
    .map(parseReviewBlock)
    .filter((review): review is StoreReview => review !== null);
}

/** Photo reviews stay in their original order, then every review without a photo. */
export function photosFirst(reviews: StoreReview[]): StoreReview[] {
  return [
    ...reviews.filter((review) => review.photos.length > 0),
    ...reviews.filter((review) => review.photos.length === 0),
  ];
}

/**
 * Approved store review that is not in Judge.me yet. The token in this file is
 * the public widget token, which cannot publish a review. Once the same
 * reviewer and text are in the feed, this copy is left out.
 */
const LOCAL_REVIEWS: readonly StoreReview[] = [
  {
    id: "local-paige-w",
    rating: 5,
    title: "Obsessed",
    body: "I got my electrolytes yesterday and holy WOW!! I'm OBSESSED. Like actually the best electrolytes I've ever had. This hibiscus lime is unbelievable.",
    author: "Paige W.",
    location: "",
    productTitle: "",
    photos: [
      "https://cdn.shopify.com/s/files/1/0658/9864/3644/files/Paige_Wildermuth_Hibiscus_Lime.jpg?v=1797388712",
    ],
    verified: false,
  },
  {
    id: "local-tyler",
    rating: 5,
    title: "",
    body: "Chocolate Purest is the best in the world.",
    author: "Tyler",
    location: "",
    productTitle: "",
    photos: ["/images/reviews/tyler-chocolate.jpg"],
    verified: false,
  },
];

/**
 * Reviews that must lead the carousel on every page. Matched by reviewer and
 * review text, not the Judge.me id, so a new import still lands in this order.
 * J.B. and Lauren stay first. Paige and Tyler follow them, ahead of the other photos.
 */
const PINNED_REVIEWS = [
  { author: "j.b.", body: "muscle spasms and charlie horses" },
  { author: "lauren", body: "la jolla half marathon" },
  { author: "paige w.", body: "hibiscus lime is unbelievable" },
  { author: "tyler", body: "chocolate purest is the best in the world" },
] as const;

function normalized(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function matchesPin(review: StoreReview, pin: { author: string; body: string }): boolean {
  return normalized(review.author) === pin.author && normalized(review.body).includes(pin.body);
}

/**
 * Every published review, on the homepage and on every product page.
 * J.B. leads, then Lauren, then Paige's photo review, then Tyler's photo
 * review, then the other photo reviews, then the rest. Nothing is dropped for
 * length or for which product it belongs to. J.B.'s Chocolate review stays in
 * that same list.
 */
export function featuredReviews(reviews: StoreReview[]): StoreReview[] {
  const pinned: StoreReview[] = [];
  for (const pin of PINNED_REVIEWS) {
    const match = reviews.find((review) => matchesPin(review, pin) && !pinned.includes(review));
    if (match) pinned.push(match);
  }
  const pinnedIds = new Set(pinned.map((review) => review.id));
  const rest = reviews.filter((review) => !pinnedIds.has(review.id));
  return [...pinned, ...photosFirst(rest)];
}

/**
 * Adds approved local reviews that are missing from the Judge.me feed and
 * counts them in the store total. A review already in the feed is kept as is.
 */
export function applyLocalReviews(feed: StoreReviewFeed): StoreReviewFeed {
  const reviews = [...feed.reviews];
  const added: StoreReview[] = [];
  for (const local of LOCAL_REVIEWS) {
    const pin = PINNED_REVIEWS.find((item) => item.author === normalized(local.author));
    const needle = pin?.body ?? normalized(local.body);
    const present = reviews.some(
      (review) => normalized(review.author) === normalized(local.author) && normalized(review.body).includes(needle),
    );
    if (present) continue;
    reviews.push(local);
    added.push(local);
  }
  if (added.length === 0 || !feed.summary) return { summary: feed.summary, reviews };
  const previous = feed.summary.count;
  const count = previous + added.length;
  const ratingTotal = feed.summary.average * previous + added.reduce((total, review) => total + review.rating, 0);
  return { summary: { average: ratingTotal / count, count }, reviews };
}

export function formatAverage(average: number): string {
  if (Number.isInteger(average)) return String(average);
  return average.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function parseReviewBlock(block: string): StoreReview | null {
  const id = field(block, /data-review-id='([^']+)'/);
  const rating = Number(field(block, /data-score='(\d+)'/));
  if (!id || !Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  const title = textBetween(block, "jdgm-rev__title");
  const body = decodeReviewText(block.match(/class='jdgm-rev__body'>([\s\S]*?)<\/div>/)?.[1] ?? "");
  const author = textBetween(block, "jdgm-rev__author");
  const location = textBetween(block, "jdgm-rev__location");
  const productTitle = textBetween(block, "jdgm-rev__prod-link") || textBetween(block, "jdgm-rev__prod-title");
  return {
    id,
    rating,
    title,
    body,
    author,
    location,
    productTitle,
    photos: pictureUrls(block),
    verified: /data-verified-buyer='true'/.test(block),
  };
}

function textBetween(block: string, className: string): string {
  const match = block.match(new RegExp(`class='${className}'[^>]*>([\\s\\S]*?)</`));
  return match ? decodeReviewText(match[1]) : "";
}

function pictureUrls(block: string): string[] {
  const pics = block.match(/class='jdgm-rev__pics'>([\s\S]*?)<\/div>/)?.[1] ?? "";
  const links = [...pics.matchAll(/href='([^']+)'/g)].map((match) => decodeReviewText(match[1]));
  const thumbs = [...pics.matchAll(/data-src='([^']+)'/g)].map((match) => decodeReviewText(match[1]));
  const urls = links.length > 0 ? links : thumbs;
  return urls.filter((url) => url.startsWith("http"));
}

function field(block: string, pattern: RegExp): string {
  return block.match(pattern)?.[1] ?? "";
}

async function loadStoreReviewFeed(): Promise<StoreReviewFeed> {
  try {
    const reviews: StoreReview[] = [];
    let summary: ReviewSummary | null = null;
    for (let page = 1; page <= 10; page += 1) {
      const url = `https://judge.me/api/v1/widgets/all_reviews_page?api_token=${JUDGE_ME_TOKEN}&shop_domain=${JUDGE_ME_SHOP}&page=${page}&per_page=${PAGE_SIZE}`;
      const response = await fetch(url);
      if (!response.ok) break;
      const data = (await response.json()) as { all_reviews?: string; all_reviews_header?: string };
      if (!summary) summary = summaryFromHeader(data.all_reviews_header ?? "");
      const batch = parseAllReviewsHtml(data.all_reviews ?? "");
      if (batch.length === 0) break;
      reviews.push(...batch);
      if (summary && reviews.length >= summary.count) break;
    }
    const seen = new Set<string>();
    const unique = reviews.filter((review) => {
      if (seen.has(review.id)) return false;
      seen.add(review.id);
      return true;
    });
    const merged = applyLocalReviews({ summary, reviews: unique });
    const ordered = photosFirst(merged.reviews);
    let nextSummary = merged.summary;
    if (!nextSummary && ordered.length > 0) {
      const count = ordered.length;
      const average = ordered.reduce((total, review) => total + review.rating, 0) / count;
      nextSummary = { average, count };
    }
    return { summary: nextSummary, reviews: ordered };
  } catch {
    return { summary: null, reviews: [] };
  }
}
