import type { CartItem } from "@/lib/cart-store";
import { FLAVOR_GROUPS } from "@/lib/flavors";
import { money, subscribeUnitPrice } from "@/lib/subscribe-offer";

/**
 * One time Family Bundle is the Shopify automatic discount "Family Bundle Buy 3 Get 1 Free".
 * The cheapest jar is free. Ties free the last of those jars.
 * Four original jars are $77.97. Four large jars are $156.00.
 *
 * Subscribed Family Bundle is "Family Bundle Subscribe Buy 3 Get 1 Free":
 * 25% off each jar after the 13% selling plan, rounded to the cent on that jar.
 * Four original jars are $67.84. Four large jars are $135.72.
 */
export const FAMILY_BUNDLE_JARS = 4;
export const FAMILY_BUNDLE_SUBSCRIBE_PERCENT = 25;

const HANDLES = new Set(FLAVOR_GROUPS.flatMap((group) => [group.handles[10], group.handles[20]]));

/** Jar products on the Family Bundle automatic discounts. */
const PRODUCT_IDS = new Set([
  "9322060611772",
  "9323195400380",
  "9324515688636",
  "9332887355580",
  "9332965376188",
  "9398757556412",
  "9398757589180",
  "9398757654716",
  "9398757687484",
  "9398757720252",
]);

function productKey(id: string): string {
  return id.split("/").pop() ?? id;
}

export function isQualifyingJar(item: Pick<CartItem, "productId" | "sellingPlanId"> & { handle?: string }): boolean {
  if (item.sellingPlanId) return false;
  if (item.handle && HANDLES.has(item.handle)) return true;
  return PRODUCT_IDS.has(productKey(item.productId));
}

/** The free jar is the least expensive one in that bundle. Ties use the last of those jars. */
export function freeBundleLine(lines: CartItem[]): CartItem | null {
  if (!lines.length) return null;
  return lines.reduce((cheapest, line) => {
    if (line.price < cheapest.price) return line;
    if (line.price === cheapest.price && (line.bundleSlot ?? 0) > (cheapest.bundleSlot ?? 0)) return line;
    return cheapest;
  });
}

function outsideCharge(item: CartItem): number {
  const unit = item.sellingPlanId ? subscribeUnitPrice(undefined, item.price) ?? item.price : item.price;
  return unit * item.quantity;
}

/**
 * Price of one subscribed Family Bundle jar.
 * The selling plan takes 13% off, then the automatic discount takes 25% off that price.
 * Each percent is rounded to the cent, which is what Shopify returns.
 * $25.99 becomes $16.96. $52.00 becomes $33.93.
 */
export function familySubscribeUnit(listPrice: number): number {
  const subscribed = subscribeUnitPrice(undefined, listPrice) ?? listPrice;
  const cents = Math.round(subscribed * 100);
  const discountCents = Math.round((cents * FAMILY_BUNDLE_SUBSCRIBE_PERCENT) / 100);
  return (cents - discountCents) / 100;
}

/**
 * One time: three paid jars, cheapest jar free.
 * Subscribed: 25% off every jar after Subscribe & Save, so four original jars are $67.84.
 */
export function bundlePaidTotal(lines: CartItem[]): number {
  const subscribed = lines.some((line) => line.sellingPlanId);
  if (subscribed) {
    const total = lines.reduce((sum, line) => sum + familySubscribeUnit(line.price) * line.quantity, 0);
    return money(total);
  }
  const free = freeBundleLine(lines);
  let total = 0;
  for (const line of lines) {
    if (free && line.lineId === free.lineId) continue;
    total += line.price * line.quantity;
  }
  return money(total);
}

/** One bundle of jar prices. One time frees the cheapest jar. Subscribed takes 25% off each jar. */
export function chargeForJarPrices(prices: number[], subscribed: boolean): { full: number; due: number } {
  const full = money(prices.reduce((sum, price) => sum + price, 0));
  if (!prices.length) return { full: 0, due: 0 };
  if (subscribed) {
    const due = prices.reduce((sum, price) => sum + familySubscribeUnit(price), 0);
    return { full, due: money(due) };
  }
  let freeAt = 0;
  for (let index = 1; index < prices.length; index += 1) {
    const price = prices[index];
    if (price < prices[freeAt] || price === prices[freeAt]) freeAt = index;
  }
  let due = 0;
  prices.forEach((price, index) => {
    if (index === freeAt) return;
    due += price;
  });
  return { full, due: money(due) };
}

/** One time bundle price is three paid jars. A subscribed bundle is 25% off every jar. Other jars stay at full price, or their own subscribe price. */
export function visibleCartTotal(items: CartItem[]): number {
  const seen = new Set<string>();
  let total = 0;
  for (const item of items) {
    if (!item.bundleId) {
      total += outsideCharge(item);
      continue;
    }
    if (seen.has(item.bundleId)) continue;
    seen.add(item.bundleId);
    total += bundlePaidTotal(items.filter((entry) => entry.bundleId === item.bundleId));
  }
  return money(total);
}
