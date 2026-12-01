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

export function familyBundleOffer(items: CartItem[]): { amount: number; jarCount: number } | null {
  const jars = items.filter(isQualifyingJar);
  const jarCount = jars.reduce((sum, item) => sum + item.quantity, 0);
  if (jarCount < FAMILY_BUNDLE_MIN_JARS) return null;
  const jarSubtotal = jars.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const amount = Math.round(jarSubtotal * (FAMILY_BUNDLE_PERCENT / 100) * 100) / 100;
  return { amount, jarCount };
}
