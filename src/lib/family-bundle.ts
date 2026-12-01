import type { CartItem } from "@/lib/cart-store";
import { FLAVOR_GROUPS } from "@/lib/flavors";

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

function money(amount: number): number {
  return Math.round(amount * 100) / 100;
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

/** What the shopper sees: bundle price is four jars, and jars outside the bundle stay full price. */
export function visibleCartTotal(items: CartItem[]): number {
  const seen = new Set<string>();
  let total = 0;
  for (const item of items) {
    if (!item.bundleId) {
      total += item.price * item.quantity;
      continue;
    }
    if (seen.has(item.bundleId)) continue;
    seen.add(item.bundleId);
    const lines = items.filter((entry) => entry.bundleId === item.bundleId);
    const free = freeBundleLine(lines);
    const full = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
    total += full - (free ? free.price * free.quantity : 0);
  }
  return money(total);
}
