export const prerender = false;

import type { APIRoute } from "astro";
import { publicRequestHost, rewriteShopifySetCookie } from "@/lib/shopify-analytics";

const MAX_BODY_BYTES = 20_000;
const FORWARD_HEADERS = [
  "X-Shopify-UniqueToken",
  "X-Shopify-VisitToken",
  "Shopify-Storefront-Consent-Management",
] as const;

function runtimeEnv(name: string): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  const value = env?.[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Same origin Storefront API proxy used only for Shopify consent and visitor
 * tokens. Cart and catalog requests stay on the existing browser client.
 * The Customer Privacy API calls this path when analytics is configured as a
 * headless storefront on this domain.
 */
export const POST: APIRoute = async ({ request }) => {
  const token = runtimeEnv("PUBLIC_SHOPIFY_STOREFRONT_TOKEN") || String(import.meta.env.PUBLIC_SHOPIFY_STOREFRONT_TOKEN ?? "").trim();
  const domain = runtimeEnv("PUBLIC_SHOPIFY_STORE_DOMAIN") || String(import.meta.env.PUBLIC_SHOPIFY_STORE_DOMAIN ?? "").trim() || "purestelectrolyte.myshopify.com";
  if (!token) return json(503, { errors: [{ message: "Shopify analytics is not configured" }] });

  let body: string;
  try {
    body = await request.text();
  } catch {
    return json(400, { errors: [{ message: "Invalid body" }] });
  }
  if (!body || body.length > MAX_BODY_BYTES) return json(413, { errors: [{ message: "Body too large" }] });

  const headers = new Headers({
    "Content-Type": "application/json",
    "X-Shopify-Storefront-Access-Token": token,
  });
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  for (const name of FORWARD_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let upstream: Response;
  try {
    upstream = await fetch(`https://${domain}/api/unstable/graphql.json`, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return json(502, { errors: [{ message: "Shopify could not be reached" }] });
  }

  const responseHeaders = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  const timing = upstream.headers.get("server-timing");
  if (timing) responseHeaders.set("Server-Timing", timing);

  const host = publicRequestHost(request);
  const setCookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  for (const cookieValue of setCookies) {
    responseHeaders.append("Set-Cookie", rewriteShopifySetCookie(cookieValue, host));
  }

  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: responseHeaders,
  });
};
