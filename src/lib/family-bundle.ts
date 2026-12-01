import type { CartItem } from "@/lib/cart-store";
import { FLAVOR_GROUPS } from "@/lib/flavors";
import { money, subscribeUnitPrice } from "@/lib/subscribe-offer";

/** Same rule as Shopify automatic discount 2051882254524: 20% off once any 5 of these jars are in the cart. */
export const FAMILY_BUNDLE_PERCENT = 20;
export const FAMILY_BUNDLE_MIN_JARS = 5;

const HANDLES = new Set(FLAVOR_GROUPS.flatMap((group) => [group.handles[10], group.handles[20]]));

/** Products on that automatic discount. One time jars only. */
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
 * Three paid jars. A subscribed bundle takes 13% off each paid line.
 * The cheapest line stays free, so the total is the sum of those line prices.
 */
export function bundlePaidTotal(lines: CartItem[]): number {
  const free = freeBundleLine(lines);
  const subscribed = lines.some((line) => line.sellingPlanId);
  let total = 0;
  for (const line of lines) {
    if (free && line.lineId === free.lineId) continue;
    const unit = subscribed ? subscribeUnitPrice(undefined, line.price) ?? line.price : line.price;
    total += unit * line.quantity;
  }
  return money(total);
}

/** One bundle of jar prices. The least expensive jar is free. Ties free the last of those jars. */
export function chargeForJarPrices(prices: number[], subscribed: boolean): { full: number; due: number } {
  const full = money(prices.reduce((sum, price) => sum + price, 0));
  if (!prices.length) return { full: 0, due: 0 };
  let freeAt = 0;
  for (let index = 1; index < prices.length; index += 1) {
    const price = prices[index];
    if (price < prices[freeAt] || price === prices[freeAt]) freeAt = index;
  }
  let due = 0;
  prices.forEach((price, index) => {
    if (index === freeAt) return;
    const unit = subscribed ? subscribeUnitPrice(undefined, price) ?? price : price;
    due += unit;
  });
  return { full, due: money(due) };
}

/** Bundle price is three paid jars. Jars outside the bundle stay at full price, or their own subscribe price. */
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
