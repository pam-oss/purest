import { useState } from "react";
import { Button } from "@/components/ui/button";
import { addToCart } from "@/lib/cart-store";
import { displayProductTitle } from "@/lib/product-title";
import type { Product, SellingPlan } from "@/lib/shopify";
import { subscribeDetail, subscribeLabel, subscribePercent, subscribeUnitPrice } from "@/lib/subscribe-offer";
import { formatPrice } from "@/lib/utils";

export default function AddToCart({ product }: { product: Product }) {
  const hasVariants = product.variants.length > 1;
  const isSizeProduct = product.variants.some((v) => /^\d+\s+servings?$/i.test(v.title.trim()));
  const displayTitle = displayProductTitle(product.title);
  const defaultVariant = isSizeProduct
    ? product.variants.find((v) => /^10\s+servings?$/i.test(v.title.trim()))
    : undefined;
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    (defaultVariant ?? product.variants.find((v) => v.availableForSale) ?? product.variants[0])?.id ?? ""
  );
  const variant = product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const soldOut = !variant?.availableForSale;

  function chooseVariant(nextVariant: Product["variants"][number]) {
    setSelectedVariantId(nextVariant.id);
  }

  // Only the glass bottle is one time purchase. The 5 Day Kit keeps its selling plans.
  const oneTimeOnly = product.handle === "free-purest-glass-water-bottle";

  // Flatten all selling plans from all groups
  const allPlans: SellingPlan[] = oneTimeOnly
    ? []
    : (product.sellingPlanGroups ?? []).flatMap((g) => g.sellingPlans);
  const hasSubscription = allPlans.length > 0;

  const [purchaseType, setPurchaseType] = useState<"one-time" | "subscribe">(
    hasSubscription ? "subscribe" : "one-time",
  );
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    allPlans[0]?.id ?? "",
  );

  const selectedPlan = allPlans.find((p) => p.id === selectedPlanId);
  const unit = variant ? parseFloat(variant.price.amount) : 0;
  const currency = variant?.price.currencyCode ?? "USD";
  const subscribeAmount = subscribeUnitPrice(selectedPlan, unit);
  const subscribeOff = subscribePercent(selectedPlan, unit);

  function handleAdd() {
    if (!variant) return;
    addToCart({
      variantId: variant.id,
      productId: product.id,
      title: displayTitle,
      variantTitle: variant.title,
      price: parseFloat(variant.price.amount),
      currencyCode: variant.price.currencyCode,
      imageUrl: product.image?.url ?? null,
      sellingPlanId: purchaseType === "subscribe" ? selectedPlanId : undefined,
      sellingPlanName: purchaseType === "subscribe" ? selectedPlan?.name : undefined,
    });
  }

  return (
    <div className="space-y-4">
      {isSizeProduct && variant && (
        <p className="text-2xl font-medium" aria-live="polite">
          {formatPrice(variant.price.amount, variant.price.currencyCode)}
        </p>
      )}

      {/* Variant selector */}
      {hasVariants && (
        <div>
          <p className="text-sm font-medium mb-2">
            {isSizeProduct ? "Choose jar size" : "Choose your jar option"}
          </p>
          <div className={`gap-2 ${isSizeProduct ? "grid grid-cols-2" : "flex flex-wrap"}`}>
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => chooseVariant(v)}
                disabled={!v.availableForSale}
                aria-pressed={selectedVariantId === v.id}
                className={`min-h-14 rounded-full px-4 py-2 text-sm border transition-colors ${
                  selectedVariantId === v.id
                    ? "bg-foreground text-background border-foreground"
                    : v.availableForSale
                    ? "border-border hover:border-foreground"
                    : "border-border opacity-40 cursor-not-allowed"
                }`}
              >
                <span className="block font-medium">{v.title}</span>
                {isSizeProduct && (
                  <span className="mt-0.5 block text-xs opacity-80">
                    {formatPrice(v.price.amount, v.price.currencyCode)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Purchase type toggle */}
      {hasSubscription && (
        <div className="rounded-xl border border-border overflow-hidden">
          {/* One-time option */}
          <button
            onClick={() => setPurchaseType("one-time")}
            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
              purchaseType === "one-time"
                ? "bg-neutral-50 border-b border-border"
                : "hover:bg-neutral-50 border-b border-border"
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                purchaseType === "one-time"
                  ? "border-foreground"
                  : "border-muted-foreground"
              }`}
            >
              {purchaseType === "one-time" && (
                <span className="w-2 h-2 rounded-full bg-foreground block" />
              )}
            </span>
            <span className="text-sm font-medium">One time purchase</span>
          </button>

          {/* Subscribe option */}
          <button
            onClick={() => setPurchaseType("subscribe")}
            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${
              purchaseType === "subscribe" ? "bg-neutral-100" : "hover:bg-neutral-100"
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${
                purchaseType === "subscribe"
                  ? "border-foreground"
                  : "border-muted-foreground"
              }`}
            >
              {purchaseType === "subscribe" && (
                <span className="w-2 h-2 rounded-full bg-foreground block" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium leading-snug text-black">{subscribeLabel(subscribeOff)}</span>
                <span className="shrink-0 whitespace-nowrap text-right text-sm font-medium tabular-nums text-black">
                  {subscribeAmount !== null && (
                    <span className="mr-1.5 line-through">{formatPrice(unit, currency)}</span>
                  )}
                  <span>{formatPrice(subscribeAmount ?? unit, currency)}</span>
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-black">{subscribeDetail(subscribeOff)}</p>
              {/* Plan frequency selector */}
              {purchaseType === "subscribe" && allPlans.length > 1 && (
                <select
                  value={selectedPlanId}
                  onChange={(e) => setSelectedPlanId(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 text-xs text-muted-foreground bg-transparent border border-border rounded px-2 py-1"
                >
                  {allPlans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.name}
                    </option>
                  ))}
                </select>
              )}
              {purchaseType === "subscribe" && allPlans.length === 1 && (
                <p className="text-xs text-muted-foreground mt-0.5">{allPlans[0].name}</p>
              )}
            </div>
          </button>
        </div>
      )}

      <Button
        size="lg"
        className="w-full rounded-full h-14 text-base"
        disabled={soldOut}
        onClick={handleAdd}
      >
        {soldOut ? "Sold out" : purchaseType === "subscribe" ? "Subscribe" : "Add to cart"}
      </Button>

      {/* Trust badges */}
      <div className="flex items-center justify-center gap-6 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">Satisfaction guaranteed</span>
        <span className="flex items-center gap-1">Free shipping over $45</span>
      </div>
    </div>
  );
}
