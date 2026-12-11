import assert from "node:assert/strict";
import test from "node:test";
import { withProductInfoSlides } from "./product-gallery.ts";
import type { ProductImage } from "./shopify.ts";

function slide(file: string): ProductImage {
  return { url: `https://cdn.shopify.com/s/files/1/0658/9864/3644/files/${file}?v=1`, altText: file };
}

function names(images: ProductImage[]): string[] {
  return images.map((image) => decodeURIComponent(image.url.split("?")[0]?.split("/").pop() ?? ""));
}

test("10 serving gallery keeps What's Not at image 3 and adds the missing slides after it", () => {
  const current = [
    slide("ginger-lime-passion-size-v2.png"),
    slide("Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png"),
    slide("whats-not-in-our-jar-v3.jpg"),
    slide("ginger-lime-10-serving-ingredients-how-to-use.png"),
    slide("ginger-lime-10-serving-nutrition-facts.png"),
    slide("5623E50F-BAB5-4904-90EA-B302B2F05E3E_1_105_c.jpg"),
  ];

  const result = names(withProductInfoSlides(current));

  assert.deepEqual(result, [
    "ginger-lime-passion-size-v2.png",
    "Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png",
    "whats-not-in-our-jar-v3.jpg",
    "purest-trace-minerals-85-plus-color-square-2048.jpg",
    "purest-how-to-use-one-or-two-scoops.png",
    "purest-us-vs-them-square.png",
    "ginger-lime-10-serving-ingredients-how-to-use.png",
    "ginger-lime-10-serving-nutrition-facts.png",
    "5623E50F-BAB5-4904-90EA-B302B2F05E3E_1_105_c.jpg",
  ]);
});

test("a jar that already has trace minerals keeps that slide and adds How to use and Us vs Them after it", () => {
  const current = [
    slide("hibiscus-lime-passion-size-v2.png"),
    slide("Purest_Hibiscus_Lime_In_The_Jar.png"),
    slide("whats-not-in-our-jar-v3.jpg"),
    slide("purest-trace-minerals-85-plus-color-square-2048.jpg"),
    slide("hibiscus-lime-10-serving-ingredients-how-to-use.png"),
  ];

  const result = withProductInfoSlides(current);

  assert.deepEqual(names(result), [
    "hibiscus-lime-passion-size-v2.png",
    "Purest_Hibiscus_Lime_In_The_Jar.png",
    "whats-not-in-our-jar-v3.jpg",
    "purest-trace-minerals-85-plus-color-square-2048.jpg",
    "purest-how-to-use-one-or-two-scoops.png",
    "purest-us-vs-them-square.png",
    "hibiscus-lime-10-serving-ingredients-how-to-use.png",
  ]);
  assert.equal(result[3]?.url, current[3]?.url);
  assert.equal(result[2]?.url, current[2]?.url);
});

test("20 serving gallery keeps the front jar and What's Not where they are", () => {
  const current = [
    slide("ginger-lime-passion-size-v2.png"),
    slide("Ginger-Lime-20-Front-Matched.jpg"),
    slide("Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png"),
    slide("whats-not-in-our-jar-v3.jpg"),
    slide("ginger-lime-10-serving-nutrition-facts.png"),
    slide("ginger-lime-10-serving-ingredients-how-to-use.png"),
    slide("ginger-lime-20-ingredients.jpg"),
  ];

  assert.deepEqual(names(withProductInfoSlides(current)), [
    "ginger-lime-passion-size-v2.png",
    "Ginger-Lime-20-Front-Matched.jpg",
    "Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png",
    "whats-not-in-our-jar-v3.jpg",
    "purest-trace-minerals-85-plus-color-square-2048.jpg",
    "purest-how-to-use-one-or-two-scoops.png",
    "purest-us-vs-them-square.png",
    "ginger-lime-10-serving-nutrition-facts.png",
    "ginger-lime-10-serving-ingredients-how-to-use.png",
    "ginger-lime-20-ingredients.jpg",
  ]);
});

test("5 Day Kit gains What's Not and trace minerals after the product photos", () => {
  const current = [
    slide("5dykit-final.jpg"),
    slide("5dayvials.jpg"),
    slide("5dayvial_back.jpg"),
    slide("Purest_Hibiscus_Lime_In_The_Jar.png"),
    slide("five-day-kit-all-flavors-nutrition-ingredients.png"),
    slide("Purest_Passion_Cherry_In_The_Jar.png"),
    slide("Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png"),
    slide("Purest_Chocolate_In_The_Jar.png"),
    slide("Purest_Cranberry_In_The_Jar.png"),
  ];

  assert.deepEqual(names(withProductInfoSlides(current)), [
    "5dykit-final.jpg",
    "5dayvials.jpg",
    "5dayvial_back.jpg",
    "whats-not-in-our-jar-v3.jpg",
    "purest-trace-minerals-85-plus-color-square-2048.jpg",
    "purest-how-to-use-one-or-two-scoops.png",
    "purest-us-vs-them-square.png",
    "Purest_Hibiscus_Lime_In_The_Jar.png",
    "five-day-kit-all-flavors-nutrition-ingredients.png",
    "Purest_Passion_Cherry_In_The_Jar.png",
    "Purest_Ginger_Lime_Ingredient_Infographic_Fruit_Lineup.png",
    "Purest_Chocolate_In_The_Jar.png",
    "Purest_Cranberry_In_The_Jar.png",
  ]);
});

test("5 Day Kit does not duplicate trace minerals already stored on the Shopify product", () => {
  const current = [
    slide("5dykit-final.jpg"),
    slide("5dayvials.jpg"),
    slide("5dayvial_back.jpg"),
    slide("purest-trace-minerals-85-plus-color-square-2048.jpg"),
    slide("Purest_Hibiscus_Lime_In_The_Jar.png"),
  ];
  const trace = current[3];

  const result = withProductInfoSlides(current);

  assert.deepEqual(names(result), [
    "5dykit-final.jpg",
    "5dayvials.jpg",
    "5dayvial_back.jpg",
    "whats-not-in-our-jar-v3.jpg",
    "purest-trace-minerals-85-plus-color-square-2048.jpg",
    "purest-how-to-use-one-or-two-scoops.png",
    "purest-us-vs-them-square.png",
    "Purest_Hibiscus_Lime_In_The_Jar.png",
  ]);
  assert.equal(result[4], trace);
});

test("running the gallery twice does not add a second copy", () => {
  const once = withProductInfoSlides([slide("5dykit-final.jpg"), slide("5dayvials.jpg"), slide("5dayvial_back.jpg")]);
  assert.deepEqual(names(withProductInfoSlides(once)), names(once));
});
