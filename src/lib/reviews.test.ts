import assert from "node:assert/strict";
import test from "node:test";
import { applyLocalReviews, featuredReviews, formatAverage, parseAllReviewsHtml, photosFirst, summaryFromHeader, type StoreReview } from "./reviews.ts";

const html = `
<div class='jdgm-rev jdgm-divider-top' data-review-id='text-only' data-thumb-up-count='0'>
  <span class='jdgm-rev__rating' data-score='5'></span>
  <span class='jdgm-rev__author'>Ada</span>
  <strong class='jdgm-rev__title'>Fresh &amp; salty</strong>
  <div class='jdgm-rev__body'><p>No photo here.</p></div>
  <div class='jdgm-rev__pics'>   </div>
</div>
<div class='jdgm-rev jdgm-divider-top' data-review-id='with-photo' data-thumb-up-count='0'>
  <span class='jdgm-rev__rating' data-score='4'></span>
  <span class='jdgm-rev__author'>Bea</span>
  <strong class='jdgm-rev__title'>Jar shot</strong>
  <div class='jdgm-rev__body'><p>Love it.</p><p>Second line.</p></div>
  <div class='jdgm-rev__pics'>
    <a class='jdgm-rev__pic-link' href='https://review-images.judgeme.com/purest/pic.jpg?quality=80&amp;width=1024'>
      <img class='jdgm-rev__pic-img' data-src='https://review-images.judgeme.com/purest/pic.jpg?width=160'>
    </a>
  </div>
</div>
`;

test("summary reads the storewide header", () => {
  const summary = summaryFromHeader(`<div data-number-of-reviews='82' data-average-rating='4.81'>`);
  assert.deepEqual(summary, { average: 4.81, count: 82 });
});

test("photo reviews sort ahead of the rest and keep their picture", () => {
  const parsed = parseAllReviewsHtml(html);
  const ordered = photosFirst(parsed);
  assert.deepEqual(ordered.map((review) => review.id), ["with-photo", "text-only"]);
  assert.equal(ordered[0]?.photos[0], "https://review-images.judgeme.com/purest/pic.jpg?quality=80&width=1024");
  assert.equal(ordered[1]?.title, "Fresh & salty");
  assert.match(ordered[0]?.body ?? "", /Love it/);
  assert.match(ordered[0]?.body ?? "", /Second line/);
});

test("photosFirst does not drop reviews", () => {
  const reviews = [
    review("a", []),
    review("b", ["https://example.com/b.jpg"]),
    review("c", []),
  ];
  assert.deepEqual(photosFirst(reviews).map((item) => item.id), ["b", "a", "c"]);
});

test("carousel keeps every review, photos ahead of text", () => {
  const reviews = [
    review("short", [], "Yes!"),
    review("photo", ["https://example.com/a.jpg"], "A picture."),
    review("long", [], "This electrolyte replaced everything else I was drinking during long training days in the mountains."),
    review("four", [], "Four stars because the jar is smaller than I expected from the photo online.", 4),
    review("mid", [], "Clean taste and I drink it every morning before I head out the door."),
  ];
  assert.deepEqual(featuredReviews(reviews).map((item) => item.id), ["photo", "short", "long", "four", "mid"]);
});

const JB_BODY =
  "I love Purest because it has clean ingredients that taste really good. Chocolate is my favorite and I find it really helpful with my muscle spasms and Charlie horses. It's really helpful to stay hydrated. I love Purest. Thank you.";

test("J.B. Chocolate review stays a carousel card without a duplicate", () => {
  const pinned = review("jb", [], JB_BODY);
  pinned.author = "J.B.";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar on my desk.");
  const longer = Array.from({ length: 9 }, (_, index) =>
    review(`long-${index}`, [], `${"wonderful ".repeat(20 + index)}hydration on long training days.`),
  );
  const selected = featuredReviews([photo, ...longer, pinned]);
  assert.equal(selected[0]?.id, "jb");
  assert.equal(selected.filter((item) => item.id === "jb").length, 1);
  assert.equal(selected.filter((item) => item.id === "photo").length, 1);
  assert.equal(selected.length, 11);
  assert.equal(selected[0]?.verified, false);
  assert.deepEqual(selected[0]?.photos, []);
});

const PAIGE_BODY =
  "I got my electrolytes yesterday and holy WOW!! I'm OBSESSED. Like actually the best electrolytes I've ever had. This hibiscus lime is unbelievable.";
const PAIGE_PHOTO =
  "https://cdn.shopify.com/s/files/1/0658/9864/3644/files/Paige_Wildermuth_Hibiscus_Lime.jpg?v=1797388712";

test("Paige's photo review is pinned after Lauren and ahead of other photos", () => {
  const jb = review("jb", [], JB_BODY);
  jb.author = "J.B.";
  const lauren = review(
    "lauren",
    [],
    "We met Pam at her booth at the La Jolla Half Marathon expo and bought more after the race.",
  );
  lauren.author = "Lauren";
  const paige = review("paige", [PAIGE_PHOTO], PAIGE_BODY);
  paige.author = "Paige W.";
  paige.title = "Obsessed";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar.");
  const selected = featuredReviews([photo, paige, lauren, jb]);
  assert.deepEqual(selected.map((item) => item.id), ["jb", "lauren", "paige", "photo"]);
  assert.equal(selected[2]?.title, "Obsessed");
  assert.equal(selected[2]?.rating, 5);
  assert.equal(selected[2]?.productTitle, "");
  assert.deepEqual(selected[2]?.photos, [PAIGE_PHOTO]);
  assert.equal(selected.filter((item) => item.id === "paige").length, 1);
});

test("another review from Paige W. is not pinned", () => {
  const other = review("other", ["https://example.com/other.jpg"], "I like the ginger lime jar and I drink it after every long run.");
  other.author = "Paige W.";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture.");
  assert.deepEqual(featuredReviews([other, photo]).map((item) => item.id), ["other", "photo"]);
});

test("Paige's local store review is merged once and counted", () => {
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar.");
  const feed = applyLocalReviews({ summary: { average: 4.8, count: 89 }, reviews: [photo] });
  const paige = feed.reviews.find((item) => item.author === "Paige W.");
  assert.equal(paige?.title, "Obsessed");
  assert.equal(paige?.rating, 5);
  assert.equal(paige?.productTitle, "");
  assert.equal(paige?.verified, false);
  assert.deepEqual(paige?.photos, [PAIGE_PHOTO]);
  assert.match(paige?.body ?? "", /hibiscus lime is unbelievable/);
  assert.equal(feed.summary?.count, 91);
  assert.ok(Math.abs((feed.summary?.average ?? 0) - (4.8 * 89 + 5 + 5) / 91) < 1e-9);
  const again = applyLocalReviews(feed);
  assert.equal(again.reviews.filter((item) => item.author === "Paige W.").length, 1);
  assert.equal(again.summary?.count, 91);
});

test("an imported Paige review is not duplicated", () => {
  const imported = review("jm-paige", [PAIGE_PHOTO], PAIGE_BODY);
  imported.author = "Paige W.";
  const feed = applyLocalReviews({ summary: { average: 5, count: 90 }, reviews: [imported] });
  assert.equal(feed.reviews.filter((item) => item.author === "Paige W.").length, 1);
  assert.equal(feed.reviews[0]?.id, "jm-paige");
  assert.equal(feed.summary?.count, 91);
});

const TYLER_BODY = "Chocolate Purest is the best in the world.";
const TYLER_PHOTO = "/images/reviews/tyler-chocolate.jpg";

test("Tyler's photo review is pinned after Paige and ahead of other photos", () => {
  const jb = review("jb", [], JB_BODY);
  jb.author = "J.B.";
  const lauren = review(
    "lauren",
    [],
    "We met Pam at her booth at the La Jolla Half Marathon expo and bought more after the race.",
  );
  lauren.author = "Lauren";
  const paige = review("paige", [PAIGE_PHOTO], PAIGE_BODY);
  paige.author = "Paige W.";
  paige.title = "Obsessed";
  const tyler = review("tyler", [TYLER_PHOTO], TYLER_BODY);
  tyler.author = "Tyler";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar.");
  const selected = featuredReviews([photo, tyler, paige, lauren, jb]);
  assert.deepEqual(selected.map((item) => item.id), ["jb", "lauren", "paige", "tyler", "photo"]);
  assert.equal(selected[3]?.title, "");
  assert.equal(selected[3]?.rating, 5);
  assert.equal(selected[3]?.productTitle, "");
  assert.deepEqual(selected[3]?.photos, [TYLER_PHOTO]);
  assert.equal(selected.filter((item) => item.id === "tyler").length, 1);
});

test("another review from Tyler is not pinned", () => {
  const other = review("other", ["https://example.com/other.jpg"], "I like the ginger lime jar and I drink it after every long run.");
  other.author = "Tyler";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture.");
  assert.deepEqual(featuredReviews([other, photo]).map((item) => item.id), ["other", "photo"]);
});

test("Tyler's local store review is merged once and counted", () => {
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar.");
  const feed = applyLocalReviews({ summary: { average: 4.8, count: 89 }, reviews: [photo] });
  const tyler = feed.reviews.find((item) => item.author === "Tyler");
  assert.equal(tyler?.title, "");
  assert.equal(tyler?.rating, 5);
  assert.equal(tyler?.productTitle, "");
  assert.equal(tyler?.verified, false);
  assert.deepEqual(tyler?.photos, [TYLER_PHOTO]);
  assert.equal(tyler?.body, TYLER_BODY);
  assert.equal(feed.summary?.count, 91);
  const again = applyLocalReviews(feed);
  assert.equal(again.reviews.filter((item) => item.author === "Tyler").length, 1);
  assert.equal(again.summary?.count, 91);
});

test("an imported Tyler review is not duplicated", () => {
  const imported = review("jm-tyler", [TYLER_PHOTO], TYLER_BODY);
  imported.author = "Tyler";
  const feed = applyLocalReviews({ summary: { average: 5, count: 90 }, reviews: [imported] });
  assert.equal(feed.reviews.filter((item) => item.author === "Tyler").length, 1);
  assert.equal(feed.reviews.find((item) => item.author === "Tyler")?.id, "jm-tyler");
  assert.equal(feed.summary?.count, 91);
});

test("Lauren's La Jolla review is pinned right after J.B.", () => {
  const jb = review("jb", [], JB_BODY);
  jb.author = "J.B.";
  const lauren = review(
    "lauren",
    [],
    "We met Pam at her booth at the La Jolla Half Marathon expo and bought more after the race.",
  );
  lauren.author = "Lauren";
  const otherLauren = review("other", [], "I like the ginger lime jar and I drink it after every long run.");
  otherLauren.author = "Lauren";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture of the jar.");
  const selected = featuredReviews([photo, otherLauren, lauren, jb]);
  assert.deepEqual(selected.map((item) => item.id), ["jb", "lauren", "photo", "other"]);
});

test("the same J.B. review still matches when spacing changes", () => {
  const pinned = review("jb", [], JB_BODY.replace("spasms and", "spasms\n\nand"));
  pinned.author = "  J.B.  ";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture.");
  const selected = featuredReviews([photo, pinned]);
  assert.deepEqual(selected.map((item) => item.id), ["jb", "photo"]);
});

test("another review from J.B. is not pinned", () => {
  const other = review("other", [], "I like the ginger lime jar and I drink it after every long run.");
  other.author = "J.B.";
  const photo = review("photo", ["https://example.com/a.jpg"], "A picture.");
  assert.deepEqual(featuredReviews([other, photo]).map((item) => item.id), ["photo", "other"]);
});

test("formatAverage keeps the store hundredths", () => {
  assert.equal(formatAverage(4.81), "4.81");
  assert.equal(formatAverage(5), "5");
});

function review(id: string, photos: string[], body = "", rating = 5): StoreReview {
  return { id, rating, title: "", body, author: "", location: "", productTitle: "", photos, verified: false };
}
