import type { SellingPlan } from "@/lib/shopify";

/** Preview rate Pam set. Shopify and Appstle still use the old plan until they are updated. */
export const SUBSCRIBE_PERCENT = 13.33;

export function money(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * 13.33% is 2/15, the rate that turns $45 into $39.
 * Multiply by 13/15 so the cents match Pam's prices.
 */
export function subscribeUnitPrice(_plan: SellingPlan | undefined, oneTime: number): number | null {
  if (!Number.isFinite(oneTime)) return null;
  return money((oneTime * 13) / 15);
}

export function subscribePercent(plan: SellingPlan | undefined, oneTime: number): number | null {
  if (!plan || !Number.isFinite(oneTime) || oneTime <= 0) return null;
  return SUBSCRIBE_PERCENT;
}

export function subscribeLabel(_percent?: number | null): string {
  return "Subscribe & Save";
}

export function subscribeDetail(_percent?: number | null): string {
  return "Automatic delivery on your schedule. Free US shipping. Cancel anytime.";
}

/** LMNT labels the schedule as "Deliver every 1 month". */
export function deliveryLabel(name: string | undefined): string {
  if (!name) return "1 month";
  if (/every\s*3|3\s*month/i.test(name)) return "3 months";
  if (/every\s*2|2\s*month/i.test(name)) return "2 months";
  if (/month/i.test(name)) return "1 month";
  return name;
}

export function monthlyPlan<T extends { name: string }>(plans: T[]): T | undefined {
  return plans.find((plan) => deliveryLabel(plan.name) === "1 month") ?? plans[0];
}
