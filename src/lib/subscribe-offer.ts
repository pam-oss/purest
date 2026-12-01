import type { SellingPlan } from "@/lib/shopify";

type Adjustment = {
  adjustmentPercentage?: number;
  adjustmentAmount?: { amount: string };
  price?: { amount: string };
};

/** Subscribe unit price from the selling plan's first adjustment. */
export function subscribeUnitPrice(plan: SellingPlan | undefined, oneTime: number): number | null {
  const adjustment = plan?.priceAdjustments?.[0]?.adjustmentValue as Adjustment | undefined;
  if (!adjustment || !Number.isFinite(oneTime)) return null;
  if (adjustment.adjustmentPercentage) return oneTime * (1 - adjustment.adjustmentPercentage / 100);
  if (adjustment.adjustmentAmount?.amount) return oneTime - parseFloat(adjustment.adjustmentAmount.amount);
  if (adjustment.price?.amount) return parseFloat(adjustment.price.amount);
  return null;
}

/** Whole percent off, from the prices the selling plan produces. */
export function subscribePercent(plan: SellingPlan | undefined, oneTime: number): number | null {
  const sale = subscribeUnitPrice(plan, oneTime);
  if (sale === null || !Number.isFinite(oneTime) || oneTime <= 0) return null;
  const full = Math.round(oneTime * 100) / 100;
  const rounded = Math.round(sale * 100) / 100;
  if (rounded >= full) return null;
  const percent = Math.round((1 - rounded / full) * 100);
  return percent > 0 ? percent : null;
}

export function subscribeLabel(percent: number | null): string {
  return percent ? `Subscribe & Save ${percent}%` : "Subscribe & Save";
}

export function subscribeDetail(percent: number | null): string {
  const saving = percent ? `Save ${percent}% on every order. ` : "";
  return `${saving}Free US shipping. Cancel anytime.`;
}
