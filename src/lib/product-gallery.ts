import type { ProductImage } from "@/lib/shopify";

/**
 * Info slides added to jar and 5 Day Kit galleries.
 * Existing slides stay in their current order. A slide is inserted only when
 * that file is not already in the product media.
 *
 * What's Not In Our Jar stays where it already is (image 3 on a 10 serving
 * jar). Trace minerals follows it. On the 5 Day Kit those slides sit after
 * the three product photos and before the flavor infographics.
 *
 * Us vs Them is not a gallery slide. The square file's side labels sit under
 * the gallery arrows on a phone, so the page uses the homepage graphic in a
 * section instead.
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

const WHATS_NOT_FILE = /whats-not-in-our-jar/;
const TRACE_FILE = /trace-minerals-85-plus/;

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

  return next;
}
