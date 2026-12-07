import assert from "node:assert/strict";
import test from "node:test";
import { parseAllReviewsHtml, photosFirst, summaryFromHeader, type StoreReview } from "./reviews.ts";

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

function review(id: string, photos: string[]): StoreReview {
  return { id, rating: 5, title: "", body: "", author: "", location: "", productTitle: "", photos };
}
