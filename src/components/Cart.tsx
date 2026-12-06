import { useStore } from "@nanostores/react";
import { Minus, Plus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  $cart,
  $cartOpen,
  addToCart,
  closeCart,
  removeBundle,
  removeFromCart,
  updateBundleQuantity,
  updateQuantity,
  updateSellingPlan,
  type CartItem,
} from "@/lib/cart-store";
import { shopifyNumericId, trackMetaEvent } from "@/lib/meta";
import { displayProductTitle } from "@/lib/product-title";
import { bundlePaidTotal, freeBundleLine, visibleCartTotal } from "@/lib/family-bundle";
import { deliveryLabel, subscribeDetail, subscribeUnitPrice } from "@/lib/subscribe-offer";
import { appendCheckoutTracking, captureAttribution, cartAttributes } from "@/lib/attribution";
import { createCheckout } from "@/lib/shopify";
import { FLAVOR_SHOP_PATH } from "@/lib/flavors";
import { formatPrice } from "@/lib/utils";

export interface CartUpsell {
  name: string;
  productId: string;
  alsoProductIds: string[];
  variantId: string;
  price: number;
  currencyCode: string;
  imageUrl: string | null;
  available: boolean;
}

/**
 * Slide-out cart drawer. Mounted once at the layout level.
 * Subscribes to the global cart store; opens automatically when items are added.
 */
export default function Cart({ upsells = [] }: { upsells?: CartUpsell[] }) {
  const items = useStore($cart);
  const open = useStore($cartOpen);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Record the landing visit before the shopper can navigate or check out.
  useEffect(() => {
    captureAttribution();
  }, []);

  const currency = items[0]?.currencyCode ?? "USD";
  const due = visibleCartTotal(items);

  const inCart = new Set(items.flatMap((item) => [item.productId, item.title]));
  const offers = items.some((item) => item.bundleId)
    ? []
    : upsells.filter(
    (offer) =>
      !inCart.has(offer.productId) &&
      !inCart.has(offer.name) &&
      !offer.alsoProductIds.some((id) => inCart.has(id)),
  );

  // Why an event handler instead of an effect: this only runs when the user clicks.
  async function handleCheckout() {
    setCheckoutError(null);
    setIsCheckingOut(true);
    try {
      const attribution = captureAttribution();
      const discount = attribution?.last.discount;
      const url = await createCheckout(
        items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          sellingPlanId: item.sellingPlanId,
          attributes: item.bundleId
            ? [
                { key: "_bundle_id", value: item.bundleId },
                { key: "_bundle_slot", value: String(item.bundleSlot ?? "") },
                { key: "_bundle_size", value: item.bundleServings === 20 ? "large" : "original" },
                {
                  key: "_bundle_free",
                  value: freeBundleLine(items.filter((entry) => entry.bundleId === item.bundleId))?.lineId === item.lineId
                    ? "true"
                    : "false",
                },
              ]
            : undefined,
        })),
        {
          attributes: cartAttributes(attribution),
          discountCodes: discount ? [discount] : undefined,
        },
      );
      const destination = appendCheckoutTracking(url, attribution);
      const numItems = items.reduce((sum, item) => sum + item.quantity, 0);
      // Let the pixel and the server event leave before Shopify's checkout page loads.
      await Promise.race([
        trackMetaEvent("InitiateCheckout", {
          content_ids: items.map((item) => shopifyNumericId(item.variantId)),
          content_type: "product",
          contents: items.map((item) => ({
            id: shopifyNumericId(item.variantId),
            quantity: item.quantity,
            item_price: Math.round(item.price * 100) / 100,
          })),
          currency,
          value: due,
          num_items: numItems,
        }),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
      window.location.href = destination;
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : "Checkout failed");
      setIsCheckingOut(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(o) => (o ? null : closeCart())}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>Your cart</SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-muted-foreground">Your cart is empty.</p>
            <Button asChild variant="outline" onClick={closeCart}>
              <a href={FLAVOR_SHOP_PATH}>Browse products</a>
            </Button>
          </div>
        ) : (
          <>
            <ul className="divide-y overflow-y-auto px-6">
              {cartRows(items).map((row) =>
                row.type === "bundle" ? (
                  <BundleRow key={row.id} lines={row.lines} />
                ) : (
                  <ItemRow key={row.item.lineId ?? row.item.variantId} item={row.item} />
                ),
              )}
            </ul>
            {offers.length > 0 && (
              <div className="min-w-0 border-t bg-white px-6 py-4">
                <p className="text-xs uppercase tracking-widest text-muted-foreground">Complete your order</p>
                <ul className="mt-3 flex snap-x gap-3 overflow-x-auto pb-1">
                  {offers.map((offer) => (
                    <li key={offer.variantId} className="w-28 shrink-0 snap-start">
                      <div className="aspect-square overflow-hidden bg-white ring-1 ring-inset ring-black/10">
                        {offer.imageUrl ? (
                          <img src={offer.imageUrl} alt="" className="h-full w-full object-contain" />
                        ) : (
                          <span className="block h-full w-full" />
                        )}
                      </div>
                      <p className="mt-2 text-sm font-medium leading-tight">{offer.name}</p>
                      <p className="mt-1 text-xs">{formatPrice(offer.price, offer.currencyCode)}</p>
                      <button
                        type="button"
                        disabled={!offer.available}
                        onClick={() =>
                          addToCart({
                            variantId: offer.variantId,
                            productId: offer.productId,
                            title: offer.name,
                            variantTitle: "10 Serving Jar",
                            price: offer.price,
                            currencyCode: offer.currencyCode,
                            imageUrl: offer.imageUrl,
                          })
                        }
                        className="mt-2 h-8 w-full rounded-full border border-foreground bg-white text-xs font-medium text-foreground transition-colors hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {offer.available ? "Add" : "Sold out"}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t px-6 py-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-black">Subtotal</span>
                <span className="font-medium tabular-nums text-black">
                  {formatPrice(due, currency)}
                </span>
              </div>
              {checkoutError && (
                <p className="mt-2 text-xs text-destructive">{checkoutError}</p>
              )}
              <Button
                className="mt-4 w-full bg-black text-white hover:bg-black"
                size="lg"
                disabled={isCheckingOut}
                onClick={handleCheckout}
              >
                {isCheckingOut ? "Redirecting…" : "Checkout"}
              </Button>
              <p className="mt-3 text-center font-sans text-[15px] font-light italic tracking-[0.08em] text-black">
                Free shipping over $45
              </p>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function cartRows(items: CartItem[]): Array<{ type: "bundle"; id: string; lines: CartItem[] } | { type: "item"; item: CartItem }> {
  const rows: Array<{ type: "bundle"; id: string; lines: CartItem[] } | { type: "item"; item: CartItem }> = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (item.bundleId) {
      if (seen.has(item.bundleId)) continue;
      seen.add(item.bundleId);
      rows.push({
        type: "bundle",
        id: item.bundleId,
        lines: items
          .filter((entry) => entry.bundleId === item.bundleId)
          .sort((a, b) => (a.bundleSlot ?? 0) - (b.bundleSlot ?? 0)),
      });
    } else {
      rows.push({ type: "item", item });
    }
  }
  return rows;
}

function money(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function BundleRow({ lines }: { lines: CartItem[] }) {
  const first = lines[0];
  if (!first?.bundleId) return null;
  const quantity = first.quantity;
  const subscribed = lines.some((line) => line.sellingPlanId);
  const free = subscribed ? null : freeBundleLine(lines);
  const full = money(lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
  const sale = bundlePaidTotal(lines);
  const sizeName = first.bundleServings === 20 ? "Large jar" : "Original jar";
  const paid = new Map<string, number>();
  for (const line of lines) {
    if (free && line.lineId === free.lineId) continue;
    const name = displayProductTitle(line.title);
    paid.set(name, (paid.get(name) ?? 0) + 1);
  }
  return (
    <li className="flex gap-4 py-4">
      {first.imageUrl && (
        <img src={first.imageUrl} alt="" className="h-20 w-20 flex-shrink-0 rounded-md bg-white object-contain ring-1 ring-inset ring-black/10" />
      )}
      <div className="flex flex-1 flex-col">
        <div className="flex justify-between gap-2">
          <div className="text-sm font-medium leading-tight text-black">Family Bundle</div>
          <button
            type="button"
            aria-label="Remove Family Bundle"
            onClick={() => removeBundle(first.bundleId!)}
            className="text-black"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-1 text-sm font-medium tabular-nums text-black">
          <span className="mr-1.5 line-through">{formatPrice(full, first.currencyCode)}</span>
          <span>{formatPrice(sale, first.currencyCode)}</span>
        </div>
        {first.sellingPlanId && (
          <p className="mt-1 text-xs leading-relaxed text-black">
            Subscribe & Save. Deliver every {deliveryLabel(first.sellingPlanName)}.
          </p>
        )}
        <ul className="mt-2 space-y-0.5 text-xs leading-snug text-black">
          {[...paid].map(([name, count]) => (
            <li key={name}>{name} x{count}</li>
          ))}
          {free && (
            <li className="flex items-baseline justify-between gap-2">
              <span>FREE {displayProductTitle(free.title)}</span>
              <span className="shrink-0 tabular-nums">
                <span className="mr-1 line-through">{formatPrice(free.price, free.currencyCode)}</span>
                <span>$0.00</span>
              </span>
            </li>
          )}
          <li>{sizeName}</li>
          {!first.sellingPlanId && <li>One time purchase</li>}
        </ul>
        <div className="mt-3">
          <QuantityStepper value={quantity} onChange={(next) => updateBundleQuantity(first.bundleId!, next)} />
        </div>
      </div>
    </li>
  );
}

function ItemRow({ item }: { item: CartItem }) {
  return (
    <li className="flex gap-4 py-4">
      {item.imageUrl && (
        <img src={item.imageUrl} alt="" className="h-20 w-20 flex-shrink-0 rounded-md bg-white object-contain ring-1 ring-inset ring-black/10" />
      )}
      <div className="flex flex-1 flex-col">
        <div className="flex justify-between gap-2">
          <div>
            <div className="text-sm font-medium leading-tight">{displayProductTitle(item.title)}</div>
            {item.variantTitle && item.variantTitle !== "Default Title" && (
              <div className="text-xs text-muted-foreground">{item.variantTitle}</div>
            )}
          </div>
          <button
            type="button"
            aria-label={`Remove ${displayProductTitle(item.title)}`}
            onClick={() => removeFromCart(item.variantId)}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {item.availablePlans && item.availablePlans.length > 0 && (
          <div className="mt-2">
            <p className="mb-1 text-xs text-muted-foreground">Subscribe &amp; Save Frequency</p>
            <select
              value={item.sellingPlanId ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                if (!value) {
                  updateSellingPlan(item.variantId, null);
                  return;
                }
                const plan = item.availablePlans?.find((entry) => entry.id === value);
                if (plan) updateSellingPlan(item.variantId, plan);
              }}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium"
            >
              <option value="">One time</option>
              {item.availablePlans.map((plan) => (
                <option key={plan.id} value={plan.id}>{plan.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="mt-auto flex items-center justify-between pt-2">
          <QuantityStepper value={item.quantity} onChange={(next) => updateQuantity(item.variantId, next)} />
          <div className="text-sm font-medium">
            {item.sellingPlanId ? (
              <>
                <span className="mr-1 line-through text-black">{formatPrice(item.price * item.quantity, item.currencyCode)}</span>
                <span>{formatPrice((subscribeUnitPrice(undefined, item.price) ?? item.price) * item.quantity, item.currencyCode)}</span>
              </>
            ) : (
              formatPrice(item.price * item.quantity, item.currencyCode)
            )}
          </div>
        </div>
        {item.sellingPlanId ? <p className="mt-1 text-xs leading-relaxed text-black">{subscribeDetail()}</p> : null}
      </div>
    </li>
  );
}

function QuantityStepper({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="inline-flex items-center rounded-md border">
      <button
        type="button"
        aria-label="Decrease quantity"
        onClick={() => onChange(value - 1)}
        className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="w-6 text-center text-sm tabular-nums">{value}</span>
      <button
        type="button"
        aria-label="Increase quantity"
        onClick={() => onChange(value + 1)}
        className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
