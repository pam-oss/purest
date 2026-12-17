/**
 * Five jar flavors are separate Shopify products for the 10 and 20 serving
 * sizes. The product page groups each pair and swaps the Shopify product
 * when the shopper changes size.
 */
import { flavorCopyFor } from "@/lib/flavor-copy";
import type { ReviewSummary } from "@/lib/reviews";
import type { Product, ProductImage } from "@/lib/shopify";

export interface BundleJar {
  variantId: string;
  productId: string;
  price: number;
  currencyCode: string;
  available: boolean;
}

export interface FlavorTile {
  name: string;
  handle10: string;
  handle20: string | null;
  image10: string | null;
  image20: string | null;
  current: boolean;
  badge: string | null;
  jar10: BundleJar | null;
  jar20: BundleJar | null;
}

export interface FlavorSizeOption {
  servings: 10 | 20;
  label: string;
  ingredientText: string | null;
  citricNote: string | null;
  labelImages: ProductImage[];
  product: Product & { images: ProductImage[] };
}

export interface FlavorPageModel {
  heading: string;
  flavorName: string;
  initialServings: 10 | 20;
  shortCopy: string;
  moreCopy: string;
  sizes: FlavorSizeOption[];
  tiles: FlavorTile[];
  review: ReviewSummary | null;
}

export const FLAVOR_PAGE_HEADING = "PUREST Real Fruit, Real Salt Electrolytes";

/** The page where a shopper picks a flavor, a jar size, and adds it to the cart. */
export const FLAVOR_SHOP_PATH = "/products/10-count-ginger-limeaid";

export interface FlavorGroup {
  name: string;
  handles: { 10: string; 20: string };
  badge?: string;
}

/** Tile order is popularity: Ginger Lime, then Hibiscus Lime, then the rest. */
export const FLAVOR_GROUPS: FlavorGroup[] = [
  {
    name: "Ginger Lime",
    handles: { 10: "10-count-ginger-limeaid", 20: "20-servings-ginger-lime" },
    badge: "Most Popular",
  },
  {
    name: "Hibiscus Lime",
    handles: { 10: "10-count-hibiscus-lime", 20: "20-servings-hibiscus-lime" },
    badge: "Most Popular",
  },
  {
    name: "Chocolate",
    handles: { 10: "10-count-chocolate-cordyceps-1", 20: "20-servings-chocolate-cordyceps" },
    badge: "Cult Favorite",
  },
  {
    name: "Cranberry",
    handles: { 10: "10-servings-cranberry", 20: "20-servings-cranberry" },
    badge: "Lightest",
  },
  {
    name: "Passion Cherry",
    handles: { 10: "10-serving-passion-cherry", 20: "20-servings-passion-cherry" },
    badge: "Sweetest",
  },
];

const DASHES = /[\u2010\u2011\u2012\u2013\u2014\u2212-]+/g;

/** Removes hyphens and dash punctuation from copy shown to shoppers. */
export function withoutDashes(value: string): string {
  return value.replace(DASHES, " ").replace(/\s+/g, " ").trim();
}

/** Repo override for Shopify jar photo alt text. Does not change Shopify. */
export function flavorJarAltText(flavorName: string): string {
  return `Purest Electrolyte ${flavorName} real fruit electrolyte powder in a clear glass jar`;
}

const SHOPIFY_JAR_ALT = /jar and glass|serving glass jar|jar with prepared drink/i;

/** Lifestyle and front jar photos. Labels, infographics, and info slides stay as they are. */
export function isFlavorJarPhoto(url: string, altText?: string | null): boolean {
  const file = fileName(url);
  if (/ingredient|nutrition|how-to-use|how_to_use|whats-not|trace-minerals|us-vs-them|infographic/.test(file)) {
    return false;
  }
  if (isLifestyleImage(url) || isPlainJarImage(url) || /serving[_-]jar/.test(file)) return true;
  return Boolean(altText && SHOPIFY_JAR_ALT.test(altText));
}

export function withFlavorJarAlt<T extends { url: string; altText: string | null }>(
  image: T,
  flavorName: string,
): T {
  if (!isFlavorJarPhoto(image.url, image.altText)) return image;
  const altText = flavorJarAltText(flavorName);
  return image.altText === altText ? image : { ...image, altText };
}

export function applyFlavorJarAlts<
  T extends { handle: string; image: { url: string; altText: string | null } | null; images?: { url: string; altText: string | null }[] },
>(product: T): T {
  const flavor = matchFlavor(product.handle);
  if (!flavor) return product;
  const image = product.image ? withFlavorJarAlt(product.image, flavor.name) : product.image;
  if (!product.images) return image === product.image ? product : { ...product, image };
  return {
    ...product,
    image,
    images: product.images.map((item) => withFlavorJarAlt(item, flavor.name)),
  };
}

export function matchFlavor(handle: string): (FlavorGroup & { servings: 10 | 20 }) | null {
  for (const group of FLAVOR_GROUPS) {
    if (group.handles[10] === handle) return { ...group, servings: 10 };
    if (group.handles[20] === handle) return { ...group, servings: 20 };
  }
  return null;
}

export function jarLabel(servings: 10 | 20): string {
  return servings === 20 ? "20 Serving Jar" : "10 Serving Jar";
}

export function flavorBlurbs(
  handle: string,
  title: string,
  fallback: string,
): { shortCopy: string; moreCopy: string } {
  const copy = flavorCopyFor(handle, title);
  const shortCopy = withoutDashes(copy?.tagline || fallback);
  const story = withoutDashes(copy?.story || "");
  return { shortCopy, moreCopy: story && story !== shortCopy ? story : "" };
}

function fileName(url: string): string {
  return decodeURIComponent((url.split("?")[0] ?? url).split("/").pop() ?? "").toLowerCase();
}

/** Jar, glass, and fruit in one frame. These are the Shopify lifestyle files, not edited. */
export function isLifestyleImage(url: string): boolean {
  const file = fileName(url);
  return file.includes("passion-size") || file.includes("uniform");
}

/** Plain jar on white. Lifestyle, ingredient, and nutrition frames are not jar tiles. */
export function isPlainJarImage(url: string): boolean {
  const file = fileName(url);
  if (isLifestyleImage(url)) return false;
  if (/ingredient|nutrition|how-to-use|how_to_use/.test(file)) return false;
  return file.includes("front");
}

/** Puts the lifestyle frame first. Leaves the Shopify order alone when none exists. */
export function withLifestyleFirst(images: ProductImage[]): ProductImage[] {
  const index = images.findIndex((image) => isLifestyleImage(image.url));
  if (index <= 0) return images;
  const next = images.slice();
  const [lifestyle] = next.splice(index, 1);
  next.unshift(lifestyle);
  return next;
}

/** Ingredient and nutrition files for the selected jar. Sized files must match that jar. */
export function labelImagesFor(images: ProductImage[], servings: number): ProductImage[] {
  return images
    .filter((image) => {
      const file = fileName(image.url);
      if (!/ingredient|nutrition|how-to-use|how_to_use/.test(file)) return false;
      const sized = file.match(/(\d+)[-_\s]?serving/);
      if (sized) return Number(sized[1]) === servings;
      return true;
    })
    .sort((a, b) => {
      const aNutrition = /nutrition/.test(fileName(a.url)) ? 1 : 0;
      const bNutrition = /nutrition/.test(fileName(b.url)) ? 1 : 0;
      return aNutrition - bNutrition;
    });
}
