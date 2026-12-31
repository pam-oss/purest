import assert from "node:assert/strict";
import test from "node:test";
import {
  analyticsPageType,
  cookieDomainForHost,
  monorailBatchUrl,
  rewriteShopifySetCookie,
} from "./shopify-analytics.ts";

test("shares Shopify cookies across www and checkout", () => {
  assert.equal(cookieDomainForHost("www.purestelectrolyte.com"), ".purestelectrolyte.com");
  assert.equal(cookieDomainForHost("checkout.purestelectrolyte.com"), ".purestelectrolyte.com");
  assert.equal(cookieDomainForHost("purest-git-preview.vercel.app"), null);
});

test("rewrites a myshopify Set-Cookie onto the storefront parent domain", () => {
  const rewritten = rewriteShopifySetCookie(
    "_shopify_analytics=abc; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=purestelectrolyte.myshopify.com",
    "www.purestelectrolyte.com",
  );
  assert.equal(
    rewritten,
    "_shopify_analytics=abc; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax; Domain=.purestelectrolyte.com",
  );
});

test("keeps preview cookies host only", () => {
  const rewritten = rewriteShopifySetCookie(
    "_shopify_essential=abc; Path=/; HttpOnly; Secure; Domain=purestelectrolyte.myshopify.com",
    "purest-git-preview.vercel.app",
  );
  assert.equal(rewritten, "_shopify_essential=abc; Path=/; HttpOnly; Secure");
});

test("classifies storefront paths for Shopify page views", () => {
  assert.equal(analyticsPageType("/"), "index");
  assert.equal(analyticsPageType("/thirsty"), "page");
  assert.equal(analyticsPageType("/products/10-count-ginger-limeaid/"), "product");
  assert.equal(analyticsPageType("/science/why-water-doesnt-hydrate-you"), "article");
});

test("posts analytics to the checkout domain monorail path", () => {
  assert.equal(
    monorailBatchUrl(),
    "https://checkout.purestelectrolyte.com/.well-known/shopify/monorail/unstable/produce_batch",
  );
});
