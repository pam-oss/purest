/**
 * Local copies of the old 10 serving label graphics.
 * Only the How to Use line and the Nutrition Facts serving size line are edited.
 * Shopify CDN originals stay untouched.
 */
const EDITED_LABELS: Record<string, string> = {
  "ginger-lime-10-serving-ingredients-how-to-use.png":
    "/images/labels/ginger-lime-10-serving-ingredients-how-to-use.png",
  "ginger-lime-10-serving-nutrition-facts.png":
    "/images/labels/ginger-lime-10-serving-nutrition-facts.png",
  "hibiscus-lime-10-serving-ingredients-how-to-use.png":
    "/images/labels/hibiscus-lime-10-serving-ingredients-how-to-use.png",
  "hibiscus-lime-10-serving-nutrition-facts.png":
    "/images/labels/hibiscus-lime-10-serving-nutrition-facts.png",
  "cranberry-10-serving-ingredients-how-to-use.png":
    "/images/labels/cranberry-10-serving-ingredients-how-to-use.png",
  "cranberry-10-serving-nutrition-facts.png":
    "/images/labels/cranberry-10-serving-nutrition-facts.png",
  "passion-cherry-10-serving-ingredients-how-to-use.png":
    "/images/labels/passion-cherry-10-serving-ingredients-how-to-use.png",
  "passion-cherry-10-serving-nutrition-facts.png":
    "/images/labels/passion-cherry-10-serving-nutrition-facts.png",
  "chocolate-10-serving-ingredients-how-to-use.png":
    "/images/labels/chocolate-10-serving-ingredients-how-to-use.png",
  "chocolate-10-serving-nutrition-facts.png":
    "/images/labels/chocolate-10-serving-nutrition-facts.png",
};

export function editedLabelUrl(url: string): string {
  const file = decodeURIComponent((url.split("?")[0] ?? url).split("/").pop() ?? "");
  return EDITED_LABELS[file] ?? url;
}
