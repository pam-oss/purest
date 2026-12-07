import { useId, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { addToCart } from "@/lib/cart-store";
import { flavorCopyFor } from "@/lib/flavor-copy";
import type { Product, SellingPlan } from "@/lib/shopify";
import { displayProductTitle } from "@/lib/product-title";
import { subscribeDetail, subscribeLabel, subscribePercent, subscribeUnitPrice } from "@/lib/subscribe-offer";
import type { ReviewSummary } from "@/lib/reviews";
import { formatPrice } from "@/lib/utils";

interface Props {
  product: Product;
  review?: ReviewSummary | null;
}

export default function ProductCard({ product, review }: Props) {
  const hasVariants = product.variants.length > 1;
  const variant = product.variants.find((v) => v.availableForSale) ?? product.variants[0];
  const price = variant?.price ?? product.priceRange.minVariantPrice;
  const compareAt = variant?.compareAtPrice;
  const soldOut = !variant?.availableForSale;
  const isBundle = product.handle === 'the-hydration-ritual-kit';
  const displayTitle = displayProductTitle(product.title);
  const tagline = flavorCopyFor(product.handle, product.title)?.tagline ?? product.description;

  // All subscription plans
  const allPlans: SellingPlan[] = (product.sellingPlanGroups ?? []).flatMap((g) => g.sellingPlans);
  const hasSubscription = allPlans.length > 0 && !hasVariants && !soldOut;

  // State: is the frequency picker open?
  const [showFrequency, setShowFrequency] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(allPlans[0]?.id ?? "");
  const [isHydrated, setIsHydrated] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  // Astro renders the buttons before React attaches their event handlers. Keep
  // them visibly unavailable during that short window so an early mobile tap
  // cannot be silently lost.
  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const selectedPlan = allPlans.find((p) => p.id === selectedPlanId) ?? allPlans[0];

  // Get subscribe price for a given plan
  function getPlanPrice(plan: SellingPlan): string | null {
    if (!plan || !price) return null;
    const basePrice = parseFloat(price.amount);
    const subscribed = subscribeUnitPrice(plan, basePrice);
    if (subscribed !== null) return formatPrice(subscribed, price.currencyCode);
    const adj = plan.priceAdjustments?.[0]?.adjustmentValue as any;
    if (adj?.adjustmentAmount?.amount) {
      const subPrice = basePrice - parseFloat(adj.adjustmentAmount.amount);
      return formatPrice(subPrice.toFixed(2), price.currencyCode);
    }
    if (adj?.price?.amount) {
      return formatPrice(adj.price.amount, price.currencyCode);
    }
    return null;
  }

  // Get discount % label for a plan
  function getPlanDiscount(plan: SellingPlan): string {
    const adj = plan.priceAdjustments?.[0]?.adjustmentValue as any;
    if (adj?.adjustmentPercentage) return `${adj.adjustmentPercentage}% off`;
    return "Save";
  }

  // Friendly label shortening
  function shortLabel(name: string): string {
    if (/month/i.test(name) && !/2|3|two|three/i.test(name)) return "Monthly";
    if (/2.month|every 2/i.test(name)) return "Every 2 Mo";
    if (/3.month|every 3/i.test(name)) return "Every 3 Mo";
    return name;
  }

  function handleAdd() {
    if (!variant) return;
    addToCart({
      variantId: variant.id,
      productId: product.id,
      title: displayTitle,
      variantTitle: variant.title,
      price: parseFloat(price.amount),
      currencyCode: price.currencyCode,
      imageUrl: product.image?.url ?? null,
    });
    setShowFrequency(false);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1500);
  }

  // Build CartPlan objects for the store
  function buildCartPlan(plan: SellingPlan) {
    const adj = plan.priceAdjustments?.[0]?.adjustmentValue as any;
    const discountPct = adj?.adjustmentPercentage ?? 0;
    return { id: plan.id, name: plan.name, discountPct };
  }

  function handleSubscribeConfirm() {
    if (!variant || !selectedPlan) return;
    addToCart({
      variantId: variant.id,
      productId: product.id,
      title: displayTitle,
      variantTitle: variant.title,
      price: parseFloat(price.amount),
      currencyCode: price.currencyCode,
      imageUrl: product.image?.url ?? null,
      sellingPlanId: selectedPlan.id,
      sellingPlanName: selectedPlan.name,
      availablePlans: allPlans.map(buildCartPlan),
    });
    setShowFrequency(false);
  }

  const firstPlanPrice = allPlans[0] ? getPlanPrice(allPlans[0]) : null;
  const selectedPlanPrice = selectedPlan ? getPlanPrice(selectedPlan) : null;
  const oneTimeAmount = price ? parseFloat(price.amount) : 0;
  const currency = price?.currencyCode ?? "USD";
  const firstOff = subscribePercent(allPlans[0], oneTimeAmount);
  const selectedOff = subscribePercent(selectedPlan, oneTimeAmount);
  const selectedSale = subscribeUnitPrice(selectedPlan, oneTimeAmount);

  return (
    <article className="group flex flex-col">
      <a href={`/products/${product.handle}`} className="block relative">
        {isBundle && (
          <div className="absolute top-3 left-3 z-10 bg-foreground text-background text-xs font-medium px-3 py-1 rounded-full">
            Best Value
          </div>
        )}
        <div className="aspect-square overflow-hidden rounded-lg bg-white">
          {product.image ? (
            <img
              src={product.image.url}
              alt={product.image.altText ?? displayTitle}
              loading="lazy"
              className="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="h-full w-full" />
          )}
        </div>
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-base font-medium">{displayTitle}</h3>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              {compareAt && parseFloat(compareAt.amount) > parseFloat(price.amount) ? (
                <span className="text-sm text-muted-foreground line-through">
                  {formatPrice(compareAt.amount, compareAt.currencyCode)}
                </span>
              ) : isBundle ? (
                <span className="text-sm text-muted-foreground line-through">$66.98</span>
              ) : null}
              <span className="text-base font-semibold">
                {formatPrice(price.amount, price.currencyCode)}
              </span>
            </div>
          </div>
          {isBundle && (
            <p className="text-xs font-medium mt-0.5">You save $17.98 vs. buying separately</p>
          )}
          {review && review.count > 0 ? (
            <p
              className="mt-2 flex items-center gap-2 text-sm"
              aria-label={`${Number.isInteger(review.average) ? review.average : review.average.toFixed(1)} out of 5 stars from ${review.count} ${review.count === 1 ? "review" : "reviews"}`}
            >
              <CardStars value={review.average} idPrefix={product.handle} />
              <span className="font-medium">
                {review.count} {review.count === 1 ? "review" : "reviews"}
              </span>
            </p>
          ) : review === undefined ? (
            <div className="mt-2" aria-label="Customer rating">
              <div
                className="jdgm-widget jdgm-preview-badge"
                data-id={product.id.split("/").pop() ?? ""}
              ></div>
            </div>
          ) : null}
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {tagline}
          </p>
        </div>
      </a>

      {hasVariants ? (
        <a
          href={`/products/${product.handle}`}
          className="mt-auto inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          View sizes →
        </a>
      ) : hasSubscription && firstPlanPrice ? (
        <div className="mt-auto pt-4 flex flex-col gap-2">
          {/* One-time button — always visible */}
          <button
            type="button"
            onClick={handleAdd}
            disabled={soldOut || !isHydrated}
            aria-label={justAdded ? `${displayTitle} added to cart` : `Add ${displayTitle} to cart for ${formatPrice(price.amount, price.currencyCode)}`}
            className="flex items-center justify-between w-full rounded-full border border-input bg-background px-5 py-2.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors disabled:opacity-50"
          >
            <span className="flex items-center gap-1.5">
              <span className="text-xs">{justAdded ? "✓" : "↗"}</span> {justAdded ? "Added" : "One time"}
            </span>
            <span className="font-semibold">{formatPrice(price.amount, price.currencyCode)}</span>
          </button>

          {/* Subscribe button — opens frequency picker */}
          {!showFrequency ? (
            <div>
              <button
                type="button"
                onClick={() => setShowFrequency(true)}
                disabled={!isHydrated}
                className="flex w-full items-center justify-between gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-90 transition-opacity"
              >
                <span className="min-w-0 text-left leading-tight">{subscribeLabel(firstOff)}</span>
                <span className="shrink-0 whitespace-nowrap text-right font-semibold">
                  <span className="mr-1 line-through opacity-70">{formatPrice(oneTimeAmount, currency)}</span>
                  {firstPlanPrice}
                </span>
              </button>
              <p className="mt-1.5 text-center text-xs leading-relaxed text-black">{subscribeDetail(firstOff)}</p>
            </div>
          ) : (
            /* Frequency picker — expands in place */
            <div className="rounded-2xl border border-foreground/20 bg-white p-3 flex flex-col gap-2">
              <p className="text-xs font-medium text-foreground/60 uppercase tracking-wide">Delivery frequency</p>
              <div className="flex gap-2 flex-wrap">
                {allPlans.map((plan) => (
                  <button
                    type="button"
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`flex-1 min-w-0 rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                      selectedPlanId === plan.id
                        ? "bg-foreground text-background border-foreground"
                        : "bg-background border-input hover:border-foreground"
                    }`}
                  >
                    {shortLabel(plan.name)}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 px-1 text-xs text-black">
                <span className="min-w-0">{selectedPlan?.name}</span>
                {selectedSale !== null && (
                  <span className="shrink-0 whitespace-nowrap tabular-nums">
                    <span className="mr-1 line-through">{formatPrice(oneTimeAmount, currency)}</span>
                    {formatPrice(selectedSale, currency)}
                  </span>
                )}
              </div>
              <p className="px-1 text-xs leading-relaxed text-black">{subscribeDetail(selectedOff)}</p>
              <button
                type="button"
                onClick={handleSubscribeConfirm}
                className="w-full rounded-full bg-foreground text-background py-2.5 text-sm font-medium hover:opacity-90 transition-opacity"
              >
                Subscribe{selectedSale !== null ? ` ${formatPrice(selectedSale, currency)}` : ""}
              </button>
              <button
                type="button"
                onClick={() => setShowFrequency(false)}
                className="text-xs text-muted-foreground hover:text-foreground text-center transition-colors"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : (
        <Button
          className="mt-auto"
          variant="outline"
          disabled={soldOut}
          onClick={handleAdd}
        >
          {soldOut ? "Sold out" : "Add to cart"}
        </Button>
      )}
    </article>
  );
}

function CardStars({ value, idPrefix }: { value: number; idPrefix: string }) {
  const reactId = useId().replace(/:/g, "");
  const point = "M10 1.7 12.2 7.1l5.8.5-4.4 3.8 1.4 5.6L10 14.2 4.9 17l1.4-5.6L1.9 7.6l5.8-.5L10 1.7Z";
  return (
    <span className="inline-flex text-foreground" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((index) => {
        const amount = Math.min(1, Math.max(0, value - index));
        const id = `${idPrefix}-${reactId}-${index}`;
        return (
          <svg key={index} viewBox="0 0 20 20" className="h-3.5 w-3.5">
            <defs>
              <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">
                <stop offset={`${amount * 100}%`} stopColor="currentColor" />
                <stop offset={`${amount * 100}%`} stopColor="transparent" />
              </linearGradient>
            </defs>
            <path d={point} fill={`url(#${id})`} stroke="currentColor" strokeWidth="1" />
          </svg>
        );
      })}
    </span>
  );
}
