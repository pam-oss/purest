import type { SellingPlan } from "@/lib/shopify";

/** Flat 13% off, matching the live Appstle selling plans. */
export const SUBSCRIBE_PERCENT = 13;

export function money(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * 13% off one line. The discount is rounded to the cent, then taken off the line,
 * which is how Shopify and Appstle price a percentage selling plan.
 * $25.99 becomes $22.61. $52.00 becomes $45.24.
 */
export function subscribeUnitPrice(_plan: SellingPlan | undefined, oneTime: number): number | null {
  if (!Number.isFinite(oneTime)) return null;
  const cents = Math.round(oneTime * 100);
  const discountCents = Math.round((cents * SUBSCRIBE_PERCENT) / 100);
  return (cents - discountCents) / 100;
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
