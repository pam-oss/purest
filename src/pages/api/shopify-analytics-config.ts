export const prerender = false;

import type { APIRoute } from "astro";
import {
  SHOPIFY_CHECKOUT_DOMAIN,
  SHOPIFY_SHOP_GID,
  SHOPIFY_STOREFRONT_ROOT_DOMAIN,
} from "@/lib/shopify-analytics";

function runtimeEnv(name: string): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const value = env?.[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * Public config for the headless Shopify analytics script.
 * The Storefront token is already public: the cart sends it from the browser.
 */
export const GET: APIRoute = async () => {
  const storefrontAccessToken =
    runtimeEnv("PUBLIC_SHOPIFY_STOREFRONT_TOKEN") ||
    String(import.meta.env.PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? "").trim();
  if (!storefrontAccessToken) {
    return new Response(JSON.stringify({ ok: false }), {
      status: 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      shopId: SHOPIFY_SHOP_GID,
      storefrontAccessToken,
      checkoutDomain: SHOPIFY_CHECKOUT_DOMAIN,
      storefrontRootDomain: SHOPIFY_STOREFRONT_ROOT_DOMAIN,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    },
  );
};
