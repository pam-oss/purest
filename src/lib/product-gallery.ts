import type { ProductImage } from "@/lib/shopify";

/**
 * Info slides added to jar and 5 Day Kit galleries.
 * Existing slides stay in their current order. A slide is inserted only when
 * that file is not already in the product media.
 *
 * What's Not In Our Jar stays where it already is (image 3 on a 10 serving
 * jar). Trace minerals follows it, then the desk-and-running How to use
 * graphic, then the square Us vs Them graphic. On the 5 Day Kit that run
 * sits after the three product photos and before the flavor infographics.
 * The ingredients label that already says How to Use stays in the gallery.
 */
const SHOPIFY_FILES = "https://cdn.shopify.com/s/files/1/0658/9864/3644/files";

const WHATS_NOT_IN_JAR: ProductImage = {
  url: `${SHOPIFY_FILES}/whats-not-in-our-jar-v3.jpg`,
  altText:
    "What's not in our jar. Left out of every flavor: no added sugar, no maltodextrin, no artificial flavors, no anti caking agents, no natural flavors, no gums, no artificial colors, no fillers or bulking agents, and no artificial sweeteners.",
};

const TRACE_MINERALS: ProductImage = {
  url: `${SHOPIFY_FILES}/purest-trace-minerals-85-plus-color-square-2048.jpg`,
  altText:
    "85 plus trace minerals. Real sea salt from Guérande, France, with the salt farmer. Elements found in the ocean, where the Guérande sea salt begins. Not amounts per serving.",
};

const HOW_TO_USE: ProductImage = {
  url: "/images/purest-how-to-use-one-or-two-scoops.png",
  altText:
    "How to use Purest. One scoop on a work day, or two scoops on an active day. Add to 8 to 16 ounces of water.",
};

const US_VS_THEM: ProductImage = {
  url: "/images/purest-us-vs-them-square.png",
  altText:
    "Purest vs other electrolytes: real organic freeze dried fruit, real sun dried sea salt, 85+ trace minerals, no added sugar, nothing artificial, no anti caking agents, no hidden ingredients",
};

const WHATS_NOT_FILE = /whats-not-in-our-jar/;
const TRACE_FILE = /trace-minerals-85-plus/;
const HOW_TO_USE_FILE = /how-to-use-one-or-two-scoops/;
const US_VS_THEM_FILE = /us-vs-them-square/;

function fileName(url: string): string {
  return decodeURIComponent((url.split("?")[0] ?? url).split("/").pop() ?? "").toLowerCase();
}

function findSlide(images: ProductImage[], pattern: RegExp): number {
  return images.findIndex((image) => pattern.test(fileName(image.url)));
}

function insertSlide(images: ProductImage[], index: number, slide: ProductImage): void {
  const at = Math.max(0, Math.min(index, images.length));
  images.splice(at, 0, slide);
}

export function withProductInfoSlides(images: ProductImage[]): ProductImage[] {
  const next = images.slice();

  if (findSlide(next, WHATS_NOT_FILE) < 0) {
    const traceAt = findSlide(next, TRACE_FILE);
    insertSlide(next, traceAt >= 0 ? traceAt : Math.min(3, next.length), WHATS_NOT_IN_JAR);
  }

  if (findSlide(next, TRACE_FILE) < 0) {
    const whatsAt = findSlide(next, WHATS_NOT_FILE);
    insertSlide(next, whatsAt >= 0 ? whatsAt + 1 : Math.min(3, next.length), TRACE_MINERALS);
  }

  if (findSlide(next, HOW_TO_USE_FILE) < 0) {
    const traceAt = findSlide(next, TRACE_FILE);
    insertSlide(next, traceAt >= 0 ? traceAt + 1 : next.length, HOW_TO_USE);
  }

  if (findSlide(next, US_VS_THEM_FILE) < 0) {
    const howAt = findSlide(next, HOW_TO_USE_FILE);
    insertSlide(next, howAt >= 0 ? howAt + 1 : next.length, US_VS_THEM);
  }

  return next;
}
