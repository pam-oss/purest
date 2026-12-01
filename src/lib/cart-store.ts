import { atom, computed } from "nanostores";
import { shopifyNumericId, trackMetaEvent } from "@/lib/meta";
import { displayProductTitle } from "@/lib/product-title";

/**
 * Cart state shared across React islands.
 *
 * Why nanostores instead of React Context?
 * In Astro, every `client:load` component is rendered as a separate "island"
 * with its own React tree. They don't share React context. Nanostores gives
 * us a tiny global store that any island can subscribe to.
 *
 * The cart is also persisted to localStorage so it survives page navigations
 * (Astro hydrates each page fresh, so without persistence the cart would reset).
 */

export interface CartPlan {
  id: string;
  name: string;
  discountPct: number;
}

export interface CartItem {
  variantId: string;
  productId: string;
  title: string;
  variantTitle: string;
  price: number;
  currencyCode: string;
  imageUrl: string | null;
  handle?: string;
  quantity: number;
  /** Groups five jar lines into one Family Bundle row. Shopify still receives each jar. */
  lineId?: string;
  bundleId?: string;
  bundleSlot?: number;
  bundleServings?: 10 | 20;
  sellingPlanId?: string;
  sellingPlanName?: string;
  availablePlans?: CartPlan[];
}

const STORAGE_KEY = "purest-cart-v1";

// SSR-safe initial load. `import.meta.env.SSR` is true during the Astro build.
function loadInitial(): CartItem[] {
  if (import.meta.env.SSR || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return (JSON.parse(raw) as CartItem[]).map((item) => ({
      ...item,
      title: displayProductTitle(item.title),
    }));
  } catch {
    return [];
  }
}

export const $cart = atom<CartItem[]>(loadInitial());
export const $cartOpen = atom<boolean>(false);

// Derived totals. Recompute automatically when $cart changes.
export const $cartCount = computed($cart, (items) =>
  items.reduce((sum, item) => sum + item.quantity, 0),
);

export const $cartSubtotal = computed($cart, (items) =>
  items.reduce((sum, item) => sum + item.price * item.quantity, 0),
);

// Persist to localStorage whenever the cart changes.
if (typeof window !== "undefined") {
  $cart.subscribe((items) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // localStorage can throw if the user has it disabled — silently no-op.
    }
  });
}

// --- Actions ---------------------------------------------------------------

function sameLine(left: CartItem, right: Omit<CartItem, "quantity">): boolean {
  if (right.bundleId && right.bundleSlot) {
    return left.bundleId === right.bundleId && left.bundleSlot === right.bundleSlot;
  }
  return !left.bundleId && left.variantId === right.variantId;
}

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1): void {
  const titled = { ...item, title: displayProductTitle(item.title) };
  const current = $cart.get();
  const existing = current.find((entry) => sameLine(entry, titled));
  if (existing) {
    $cart.set(
      current.map((entry) =>
        sameLine(entry, titled)
          ? { ...entry, title: titled.title, quantity: entry.quantity + quantity }
          : entry,
      ),
    );
  } else {
    $cart.set([...current, { ...titled, quantity }]);
  }
  $cartOpen.set(true); // Open the drawer when something is added — instant feedback.

  // Every add button (product page, product card, homepage) comes through here.
  const unitPrice = Number(titled.price) || 0;
  void trackMetaEvent("AddToCart", {
    content_ids: [shopifyNumericId(titled.variantId)],
    content_type: "product",
    content_name: titled.title,
    contents: [
      {
        id: shopifyNumericId(titled.variantId),
        quantity,
        item_price: Math.round(unitPrice * 100) / 100,
      },
    ],
    currency: titled.currencyCode || "USD",
    value: Math.round(unitPrice * quantity * 100) / 100,
    num_items: quantity,
  });
}

export function updateQuantity(variantId: string, quantity: number): void {
  if (quantity <= 0) {
    removeFromCart(variantId);
    return;
  }
  $cart.set(
    $cart.get().map((c) => (c.variantId === variantId && !c.bundleId ? { ...c, quantity } : c)),
  );
}

export function removeFromCart(variantId: string): void {
  $cart.set($cart.get().filter((c) => c.variantId !== variantId || c.bundleId));
}

export function updateBundleQuantity(bundleId: string, quantity: number): void {
  if (quantity <= 0) {
    removeBundle(bundleId);
    return;
  }
  $cart.set(
    $cart.get().map((item) => (item.bundleId === bundleId ? { ...item, quantity } : item)),
  );
}

export function removeBundle(bundleId: string): void {
  $cart.set($cart.get().filter((item) => item.bundleId !== bundleId));
}

export function updateSellingPlan(variantId: string, plan: CartPlan | null): void {
  $cart.set(
    $cart.get().map((c) =>
      c.variantId === variantId
        ? {
            ...c,
            sellingPlanId: plan?.id ?? undefined,
            sellingPlanName: plan?.name ?? undefined,
          }
        : c,
    ),
  );
}

export function clearCart(): void {
  $cart.set([]);
}

export function openCart(): void {
  $cartOpen.set(true);
}

export function closeCart(): void {
  $cartOpen.set(false);
}
