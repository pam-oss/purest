/**
 * Shopify Storefront API client.
 *
 * Until Pam's real credentials land, this module falls back to mock products
 * (defined in src/data/products.json) so the site works end-to-end in dev.
 *
 * To switch to real Shopify, just fill in PUBLIC_SHOPIFY_STORE_DOMAIN and
 * PUBLIC_SHOPIFY_STOREFRONT_TOKEN in `.env`. No code change required.
 */

import mockProducts from "@/data/products.json";
import { applyProductClaims, rewriteApprovedClaims } from "@/lib/claims";
import { editedLabelUrl } from "@/lib/edited-labels";
import { applyFlavorJarAlts, FLAVOR_SHOP_PATH } from "@/lib/flavors";
import { displayProductTitle } from "@/lib/product-title";
import { replaceLegacyScienceHref, withScienceDisplayTitle, withoutPreviewScienceArticles } from "@/lib/science-overrides";

const domain = import.meta.env.PUBLIC_SHOPIFY_STORE_DOMAIN;
const token = import.meta.env.PUBLIC_SHOPIFY_STOREFRONT_TOKEN;

/** Returns true when real Shopify creds are configured. */
export const hasShopify = Boolean(domain && token);

// --- Public types ----------------------------------------------------------

export interface Money {
  amount: string;
  currencyCode: string;
}

export interface ProductImage {
  url: string;
  altText: string | null;
}

export interface ProductVariant {
  id: string;
  title: string;
  price: Money;
  compareAtPrice: Money | null;
  availableForSale: boolean;
}

export interface SellingPlan {
  id: string;
  name: string;
  description: string | null;
  priceAdjustments: {
    adjustmentValue:
      | { adjustmentPercentage: number }
      | { adjustmentAmount: Money }
      | { price: Money };
  }[];
}

export interface SellingPlanGroup {
  name: string;
  sellingPlans: SellingPlan[];
}

export interface Product {
  id: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  priceRange: { minVariantPrice: Money };
  image: ProductImage | null;
  images?: ProductImage[];
  variants: ProductVariant[];
  sellingPlanGroups: SellingPlanGroup[];
}

const currentPriceOverrides: Record<string, string> = {
  "5-day-hydration-kit": "16.99",
};

function withDisplayTitle<T extends { title: string }>(product: T): T {
  const title = displayProductTitle(product.title);
  return title === product.title ? product : { ...product, title };
}

function applyCurrentPrice<T extends Product>(product: T): T {
  const amount = currentPriceOverrides[product.handle];
  if (!amount) return product;
  const price = { amount, currencyCode: product.priceRange.minVariantPrice.currencyCode };
  return {
    ...product,
    priceRange: { ...product.priceRange, minVariantPrice: price },
    variants: product.variants.map((variant) => ({ ...variant, price })),
  };
}

/**
 * Repairs known stale or malformed links embedded in Shopify blog HTML.
 * Keeping this at the content boundary also protects rebuilt pages when an old
 * Shopify article has not yet been edited in the Shopify admin.
 */
export function repairArticleLinks(html: string): string {
  return html.replace(/\bhref=(['"])(.*?)\1/gi, (match, quote: string, rawHref: string) => {
    const href = rawHref.trim();

    if (href.startsWith('/article-preview')) {
      return `href=${quote}/science${quote}`;
    }

    if (href === 'undefined' || href === 'www.purestelectrolyte.com') {
      return `href=${quote}${FLAVOR_SHOP_PATH}${quote}`;
    }

    if (/^\/products\/cranberry-mint\/?(?:[?#].*)?$/.test(href)) {
      return `href=${quote}/products/10-servings-cranberry${quote}`;
    }

    const scienceHref = replaceLegacyScienceHref(href);
    if (scienceHref) return `href=${quote}${scienceHref}${quote}`;

    return match;
  });
}

// --- API client ------------------------------------------------------------

/**
 * Low-level fetch wrapper. Throws on network errors; bubbles GraphQL errors up
 * to the caller via the returned `errors` array.
 */
export async function shopifyFetch<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<{ data?: T; errors?: { message: string }[] }> {
  if (!hasShopify) {
    throw new Error("Shopify is not configured. Set PUBLIC_SHOPIFY_* env vars.");
  }
  const res = await fetch(`https://${domain}/api/2025-01/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": token,
    },
    body: JSON.stringify({ query, variables }),
  });
  return res.json();
}

// --- Public functions ------------------------------------------------------

/** Fetches all products, or returns mock data if Shopify is not configured. */
export async function getProducts(): Promise<Product[]> {
  if (!hasShopify) {
    if (import.meta.env.PUBLIC_PUREST_PUBLIC_CATALOG === "1") {
      const { loadPublicCatalog } = await import("@/lib/public-catalog");
      const products = await loadPublicCatalog();
      return products;
    }
    return (mockProducts as Product[]).map((product) => {
      const copy = applyProductClaims(product.handle, product.description, product.descriptionHtml ?? "");
      return applyFlavorJarAlts(withDisplayTitle({ ...product, ...copy }));
    });
  }
  const query = `{
    products(first: 50) {
      edges {
        node {
          id
          title
          description
          handle
          priceRange { minVariantPrice { amount currencyCode } }
          images(first: 12) { edges { node { url altText } } }
          variants(first: 10) {
            edges {
              node {
                id
                title
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
                availableForSale
              }
            }
          }
          sellingPlanGroups(first: 1) {
            edges {
              node {
                name
                sellingPlans(first: 3) {
                  edges {
                    node {
                      id name description
                      priceAdjustments {
                        adjustmentValue {
                          ... on SellingPlanPercentagePriceAdjustment { adjustmentPercentage }
                          ... on SellingPlanFixedAmountPriceAdjustment { adjustmentAmount { amount currencyCode } }
                          ... on SellingPlanFixedPriceAdjustment { price { amount currencyCode } }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }`;
  type Edge<T> = { node: T };
  type Resp = {
    products: {
      edges: Edge<{
        id: string;
        title: string;
        description: string;
        handle: string;
        priceRange: { minVariantPrice: Money };
        images: { edges: Edge<ProductImage>[] };
        variants: { edges: Edge<ProductVariant>[] };
      }>[];
    };
  };
  const { data, errors } = await shopifyFetch<Resp>(query);
  if (errors?.length || !data) {
    throw new Error(errors?.map((e) => e.message).join("; ") ?? "Unknown Shopify error");
  }
  return data.products.edges.map(({ node }) => {
    const copy = applyProductClaims(node.handle, node.description, "");
    return applyFlavorJarAlts(applyCurrentPrice(withDisplayTitle({
      id: node.id,
      title: node.title,
      description: copy.description,
      descriptionHtml: copy.descriptionHtml,
      handle: node.handle,
      priceRange: node.priceRange,
      image: node.images.edges[0]?.node ?? null,
      images: node.images.edges.map((edge) => edge.node),
      variants: node.variants.edges.map((e) => e.node),
      sellingPlanGroups: (node.sellingPlanGroups?.edges ?? []).map((g: any) => ({
        name: g.node.name,
        sellingPlans: g.node.sellingPlans.edges.map((s: any) => s.node),
      })),
    })));
  });
}

export interface CheckoutLine {
  variantId: string;
  quantity: number;
  sellingPlanId?: string;
  /** Line-level properties, such as the Family Bundle markers. Not order attribution. */
  attributes?: { key: string; value: string }[];
}

export interface CheckoutOptions {
  /** Cart attributes. Shopify copies these onto the order as additional details. */
  attributes?: { key: string; value: string }[];
  /** Discount codes from the landing link. Invalid codes do not block the cart. */
  discountCodes?: string[];
}

/**
 * Creates a Shopify cart and returns the hosted checkout URL.
 *
 * Shopify deprecated the Checkout API (`checkoutCreate`) in 2024 and replaced
 * it with the Cart API (`cartCreate`). The output is the same — a URL we
 * redirect the user to — but the field names changed:
 *   - `lineItems` -> `lines`
 *   - `variantId` -> `merchandiseId`
 *   - `checkout.webUrl` -> `cart.checkoutUrl`
 *
 * Cart attributes are the order's additional details. The caller appends the
 * campaign query string to the returned URL before the redirect.
 *
 * In mock mode (no Shopify creds), redirects to /thank-you instead.
 */
export async function createCheckout(lines: CheckoutLine[], options?: CheckoutOptions): Promise<string> {
  if (!hasShopify) {
    return "/thank-you";
  }
  const attempts = [cartInput(lines, options)];
  if (options?.discountCodes?.length && options.attributes?.length) {
    attempts.push(cartInput(lines, { attributes: options.attributes }));
  }
  if (options?.attributes?.length || options?.discountCodes?.length) {
    attempts.push(cartInput(lines));
  }
  let lastError: Error | null = null;
  for (const input of attempts) {
    try {
      return await submitCart(input);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("Failed to create checkout");
    }
  }
  throw lastError ?? new Error("Failed to create checkout");
}

function cartInput(lines: CheckoutLine[], options?: CheckoutOptions): Record<string, unknown> {
  const input: Record<string, unknown> = {
    lines: lines.map((line) => {
      const entry: Record<string, unknown> = {
        merchandiseId: line.variantId,
        quantity: line.quantity,
      };
      if (line.sellingPlanId) entry.sellingPlanId = line.sellingPlanId;
      if (line.attributes?.length) entry.attributes = line.attributes;
      return entry;
    }),
  };
  const attributes = (options?.attributes ?? []).filter((attribute) => attribute.key && attribute.value).slice(0, 250);
  if (attributes.length) input.attributes = attributes;
  const discountCodes = (options?.discountCodes ?? []).map((code) => code.trim()).filter(Boolean).slice(0, 250);
  if (discountCodes.length) input.discountCodes = discountCodes;
  return input;
}

async function submitCart(input: Record<string, unknown>): Promise<string> {
  const query = `mutation CartCreate($input: CartInput!) {
    cartCreate(input: $input) {
      cart {
        id
        checkoutUrl
        attributes { key value }
      }
      userErrors { field message }
    }
  }`;
  type Resp = {
    cartCreate: {
      cart: { id: string; checkoutUrl: string; attributes: { key: string; value: string }[] } | null;
      userErrors: { field?: string[] | null; message: string }[];
    };
  };
  const { data, errors } = await shopifyFetch<Resp>(query, { input });
  const userErrors = data?.cartCreate.userErrors ?? [];
  if (errors?.length || userErrors.length || !data?.cartCreate.cart?.checkoutUrl) {
    const all = [...(errors ?? []), ...userErrors].map((error) => error.message).join("; ");
    throw new Error(all || "Failed to create checkout");
  }
  return rewriteToShopifyDomain(data.cartCreate.cart.checkoutUrl);
}

/**
 * Reads automatic discount allocations from a Storefront cart.
 * Returns null when Shopify has no active discount, so the preview can use the scheduled rule locally.
 */
export async function readAutomaticDiscount(
  lines: { variantId: string; quantity: number; sellingPlanId?: string }[],
): Promise<{ amount: number; currencyCode: string } | null> {
  if (!hasShopify || lines.length === 0) return null;
  const query = `mutation CartDiscount($lines: [CartLineInput!]!) {
    cartCreate(input: { lines: $lines }) {
      cart {
        discountAllocations { discountedAmount { amount currencyCode } }
        lines(first: 30) {
          edges { node { discountAllocations { discountedAmount { amount currencyCode } } } }
        }
      }
      userErrors { message }
    }
  }`;
  type Money = { amount: string; currencyCode: string };
  type Allocation = { discountedAmount: Money };
  type Resp = {
    cartCreate: {
      cart: {
        discountAllocations: Allocation[];
        lines: { edges: { node: { discountAllocations: Allocation[] } }[] };
      } | null;
      userErrors: { message: string }[];
    };
  };
  try {
    const { data, errors } = await shopifyFetch<Resp>(query, {
      lines: lines.map((line) => ({
        merchandiseId: line.variantId,
        quantity: line.quantity,
        ...(line.sellingPlanId ? { sellingPlanId: line.sellingPlanId } : {}),
      })),
    });
    const cart = data?.cartCreate.cart;
    if (errors?.length || data?.cartCreate.userErrors.length || !cart) return null;
    const lineAmount = cart.lines.edges.reduce(
      (sum, edge) => sum + edge.node.discountAllocations.reduce((inner, entry) => inner + Number(entry.discountedAmount.amount), 0),
      0,
    );
    const cartAmount = cart.discountAllocations.reduce((sum, entry) => sum + Number(entry.discountedAmount.amount), 0);
    const amount = Math.round((lineAmount > 0 ? lineAmount : cartAmount) * 100) / 100;
    if (!(amount > 0)) return null;
    const currencyCode = cart.discountAllocations[0]?.discountedAmount.currencyCode
      ?? cart.lines.edges[0]?.node.discountAllocations[0]?.discountedAmount.currencyCode
      ?? "USD";
    return { amount, currencyCode };
  } catch {
    return null;
  }
}

/**
 * checkout.purestelectrolyte.com is now configured as the checkout subdomain
 * in Shopify Admin. Shopify returns correct checkout URLs directly — no rewrite needed.
 */
function rewriteToShopifyDomain(checkoutUrl: string): string {
  return checkoutUrl;
}

export async function getArticle(blogHandle: string, articleHandle: string): Promise<{ title: string; contentHtml: string; publishedAt: string; image: { url: string; altText: string | null } | null } | null> {
  if (!hasShopify) return null;
  const query = `{
    blog(handle: "${blogHandle}") {
      articleByHandle(handle: "${articleHandle}") {
        title contentHtml publishedAt
        image { url altText }
      }
    }
  }`;
  type Resp = { blog: { articleByHandle: any } };
  const { data, errors } = await shopifyFetch<Resp>(query);
  if (errors?.length || !data?.blog?.articleByHandle) return null;
  const article = data.blog.articleByHandle;
  const shown = blogHandle === "science"
    ? withScienceDisplayTitle({ ...article, handle: articleHandle })
    : article;
  return {
    title: shown.title,
    publishedAt: article.publishedAt,
    image: shown.image ?? null,
    contentHtml: rewriteApprovedClaims(repairArticleLinks(article.contentHtml ?? '')),
  };
}

export async function getBlogArticles(blogHandle: string): Promise<{ handle: string; title: string; excerptHtml: string; publishedAt: string; image: { url: string; altText: string | null } | null }[]> {
  if (!hasShopify) return [];
  const query = `query ScienceArticles($handle: String!, $after: String) {
    blog(handle: $handle) {
      articles(first: 100, after: $after) {
        edges {
          node {
            handle title excerptHtml publishedAt
            image { url altText }
          }
        }
        pageInfo { hasNextPage endCursor }
      }
    }
  }`;
  type Resp = { blog: { articles: { edges: { node: any }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } | null };
  const articles: any[] = [];
  const seen = new Set<string>();
  let after: string | null = null;
  while (true) {
    const { data, errors } = await shopifyFetch<Resp>(query, { handle: blogHandle, after });
    if (errors?.length || !data?.blog) {
      throw new Error(errors?.map((e) => e.message).join("; ") || `Unable to load the ${blogHandle} article index`);
    }
    const connection = data.blog.articles;
    articles.push(...connection.edges.map(({ node }) => ({ ...node, excerptHtml: rewriteApprovedClaims(repairArticleLinks(node.excerptHtml ?? '')) })));
    if (!connection.pageInfo.hasNextPage) break;
    const next = connection.pageInfo.endCursor;
    if (!next || seen.has(next)) throw new Error("The article index returned an invalid pagination cursor");
    seen.add(next);
    after = next;
  }
  const unique = [...new Map(articles.map((article) => [article.handle, article])).values()];
  if (blogHandle !== "science") return unique;
  return withoutPreviewScienceArticles(unique).map((article) => withScienceDisplayTitle(article));
}

/** Fetches a single product by handle with all images. */
export async function getProduct(handle: string): Promise<Product & { images: ProductImage[] } | null> {
  if (!hasShopify) {
    if (import.meta.env.PUBLIC_PUREST_PUBLIC_CATALOG === "1") {
      const { loadPublicCatalog } = await import("@/lib/public-catalog");
      const products = await loadPublicCatalog();
      return products.find((item) => item.handle === handle) ?? null;
    }
    const p = (mockProducts as Product[]).find(p => p.handle === handle);
    if (!p) return null;
    const copy = applyProductClaims(p.handle, p.description, "");
    return applyFlavorJarAlts(withDisplayTitle({ ...p, ...copy, images: p.image ? [p.image] : [] }));
  }
  const query = `{
    product(handle: "${handle}") {
      id title description descriptionHtml handle
      priceRange { minVariantPrice { amount currencyCode } }
      images(first: 20) { edges { node { url altText } } }
      variants(first: 10) {
        edges { node { id title price { amount currencyCode } compareAtPrice { amount currencyCode } availableForSale } }
      }
      sellingPlanGroups(first: 5) {
        edges {
          node {
            name
            sellingPlans(first: 5) {
              edges {
                node {
                  id name description
                  priceAdjustments {
                    adjustmentValue {
                      ... on SellingPlanPercentagePriceAdjustment { adjustmentPercentage }
                      ... on SellingPlanFixedAmountPriceAdjustment { adjustmentAmount { amount currencyCode } }
                      ... on SellingPlanFixedPriceAdjustment { price { amount currencyCode } }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }`;
  type Resp = { product: any };
  const { data, errors } = await shopifyFetch<Resp>(query);
  // Treat fatal errors (missing product) as null, but allow partial-data errors (e.g. missing scopes for optional fields)
  if (!data?.product) return null;
  if (errors?.length) {
    // Log non-fatal errors (e.g. unauthenticated_read_product_inventory) but continue
    console.warn('[shopify] getProduct partial errors:', errors.map(e => e.message).join('; '));
  }
  const p = data.product;
  const images = p.images.edges.map((e: any) => ({ ...e.node, url: editedLabelUrl(e.node.url) }));
  const copy = applyProductClaims(p.handle, p.description, p.descriptionHtml ?? "");
  return applyFlavorJarAlts(applyCurrentPrice(withDisplayTitle({
    id: p.id, title: p.title, description: copy.description, descriptionHtml: copy.descriptionHtml, handle: p.handle,
    priceRange: p.priceRange,
    image: images[0] ?? null,
    images,
    variants: p.variants.edges.map((e: any) => e.node),
    sellingPlanGroups: (p.sellingPlanGroups?.edges ?? []).map((g: any) => ({
      name: g.node.name,
      sellingPlans: g.node.sellingPlans.edges.map((s: any) => s.node),
    })),
  })));
}
