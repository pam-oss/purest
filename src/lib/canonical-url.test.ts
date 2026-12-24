import assert from "node:assert/strict";
import test from "node:test";
import { canonicalPath, canonicalUrl } from "./canonical-url.ts";

test("homepage stays at the site root", () => {
  assert.equal(canonicalPath("/"), "/");
  assert.equal(canonicalUrl("/"), "https://www.purestelectrolyte.com/");
});

test("products index stays without a trailing slash", () => {
  assert.equal(canonicalPath("/products"), "/products");
  assert.equal(canonicalPath("/products/"), "/products");
});

test("pages with an explicit no slash canonical keep that form", () => {
  assert.equal(canonicalUrl("/faq"), "https://www.purestelectrolyte.com/faq");
  assert.equal(canonicalUrl("/faq/"), "https://www.purestelectrolyte.com/faq");
  assert.equal(
    canonicalUrl("/science/best-tasting-electrolyte"),
    "https://www.purestelectrolyte.com/science/best-tasting-electrolyte",
  );
});

test("pages that declare a trailing slash canonical use that form", () => {
  assert.equal(canonicalUrl("/about"), "https://www.purestelectrolyte.com/about/");
  assert.equal(
    canonicalUrl("/products/10-count-hibiscus-lime"),
    "https://www.purestelectrolyte.com/products/10-count-hibiscus-lime/",
  );
  assert.equal(
    canonicalUrl("/science/are-you-worried-about-drinking-too-much-salt"),
    "https://www.purestelectrolyte.com/science/are-you-worried-about-drinking-too-much-salt/",
  );
});
