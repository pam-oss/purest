import assert from "node:assert/strict";
import test from "node:test";
import { repairArticleLinks, repairLegacyProductHref } from "./article-links.ts";

test("maps leftover flavor handles to the current product pages", () => {
  assert.equal(repairLegacyProductHref("/products/cherry-passion"), "/products/10-serving-passion-cherry");
  assert.equal(repairLegacyProductHref("/products/hibiscus-lime"), "/products/10-count-hibiscus-lime");
  assert.equal(repairLegacyProductHref("/products/chocolate-cordyceps"), "/products/10-count-chocolate-cordyceps-1");
  assert.equal(repairLegacyProductHref("/products/cranberry-mint"), "/products/10-servings-cranberry");
  assert.equal(
    repairLegacyProductHref("https://www.purestelectrolyte.com/products/cherry-passion/"),
    "/products/10-serving-passion-cherry",
  );
});

test("sends the retired ritual kit path to the flavor picker", () => {
  assert.equal(repairLegacyProductHref("/products/the-hydration-ritual-kit"), "/#flavors");
});

test("rewrites stale product cards inside article HTML", () => {
  const html = `
    <a class="bggle_button-link" href="/products/cherry-passion"><img src="" alt=""></a>
    <a class="bggle_button-link" href="/products/hibiscus-lime"></a>
    <a class="bggle_button-link" href="/products/chocolate-cordyceps"></a>
    <a href="/products/10-count-ginger-limeaid">Discover</a>
  `;
  const repaired = repairArticleLinks(html);
  assert.match(repaired, /href="\/products\/10-serving-passion-cherry"/);
  assert.match(repaired, /href="\/products\/10-count-hibiscus-lime"/);
  assert.match(repaired, /href="\/products\/10-count-chocolate-cordyceps-1"/);
  assert.match(repaired, /href="\/products\/10-count-ginger-limeaid"/);
  assert.doesNotMatch(repaired, /cherry-passion|\/products\/hibiscus-lime"|chocolate-cordyceps"/);
});
