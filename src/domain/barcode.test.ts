import { describe, expect, it } from "vitest";
import {
  cleanBarcode,
  hasValidCheckDigit,
  isShopBarcode,
  parseOpenFoodFacts,
  parseSize,
  parseUpcItemDb,
  rankBarcodeMatches,
  suggestIngredient,
} from "./barcode";

describe("cleanBarcode", () => {
  it("keeps digit-only barcodes of a real length", () => {
    expect(cleanBarcode("012000161155")).toBe("012000161155");
    expect(cleanBarcode("5000299225004")).toBe("5000299225004");
    expect(cleanBarcode("96385074")).toBe("96385074");
  });
  it("drops spaces and dashes", () => {
    expect(cleanBarcode(" 5000 2992-25004 ")).toBe("5000299225004");
  });
  it("rejects other text and odd lengths", () => {
    expect(cleanBarcode("abc")).toBeNull();
    expect(cleanBarcode("12345")).toBeNull();
    expect(cleanBarcode("50002992250041234")).toBeNull();
    expect(cleanBarcode("")).toBeNull();
    expect(cleanBarcode(null)).toBeNull();
  });
});

describe("hasValidCheckDigit", () => {
  it("accepts good codes and rejects a wrong last digit", () => {
    expect(hasValidCheckDigit("5000299225004")).toBe(true);
    expect(hasValidCheckDigit("5000299225005")).toBe(false);
    expect(hasValidCheckDigit("96385074")).toBe(true);
  });
});

describe("parseSize", () => {
  it("converts metric sizes to millilitres", () => {
    expect(parseSize("750 ml")).toEqual({ amount: 750, baseUnit: "ml" });
    expect(parseSize("70cl")).toEqual({ amount: 700, baseUnit: "ml" });
    expect(parseSize("1.75 L")).toEqual({ amount: 1750, baseUnit: "ml" });
    expect(parseSize("1,5 l")).toEqual({ amount: 1500, baseUnit: "ml" });
  });
  it("converts fluid ounces and weights", () => {
    expect(parseSize("25.4 fl oz")).toEqual({ amount: 751.17, baseUnit: "ml" });
    expect(parseSize("500 g")).toEqual({ amount: 500, baseUnit: "g" });
  });
  it("returns null for anything else", () => {
    expect(parseSize("")).toBeNull();
    expect(parseSize("a bottle")).toBeNull();
    expect(parseSize("0 ml")).toBeNull();
    expect(parseSize("12 widgets")).toBeNull();
  });
});

describe("parseOpenFoodFacts", () => {
  const found = {
    status: 1,
    product: {
      brands: "Smirnoff, Diageo",
      product_name: "Smirnoff No. 21 Vodka",
      quantity: "750 ml",
      categories: "Beverages, Alcoholic beverages, Spirits, Vodka",
    },
  };
  it("takes the first brand and drops it from the name", () => {
    expect(parseOpenFoodFacts(found)).toMatchObject({
      brand: "Smirnoff",
      name: "No. 21 Vodka",
      size: { amount: 750, baseUnit: "ml" },
    });
  });
  it("returns null when the product is not known", () => {
    expect(parseOpenFoodFacts({ status: 0 })).toBeNull();
    expect(parseOpenFoodFacts(null)).toBeNull();
    expect(parseOpenFoodFacts({ status: 1, product: {} })).toBeNull();
  });
  it("copes with a missing brand or size", () => {
    expect(
      parseOpenFoodFacts({ status: 1, product: { product_name: "Cola" } }),
    ).toMatchObject({ brand: "", name: "Cola", size: null });
  });
});

describe("isShopBarcode", () => {
  it("spots codes shops print themselves", () => {
    expect(isShopBarcode("2000000000015")).toBe(true);
    expect(isShopBarcode("212345678901")).toBe(true);
    expect(isShopBarcode("089540333472")).toBe(false);
    expect(isShopBarcode("0089540333472")).toBe(false);
  });
});

describe("parseUpcItemDb", () => {
  const answer = (item: object) => ({ code: "OK", items: [item] });

  it("splits a shop title into brand, name and size", () => {
    expect(
      parseUpcItemDb(
        answer({
          brand: "Maker's Mark",
          title: "Maker's Mark Bourbon Whisky, 750mL",
          size: "25.40 fl oz",
        }),
      ),
    ).toMatchObject({
      brand: "Maker's Mark",
      name: "Bourbon Whisky",
      size: { amount: 750, baseUnit: "ml" },
    });
  });
  it("uses the title's spelling of a brand in capitals", () => {
    expect(
      parseUpcItemDb(
        answer({
          brand: "BUFFALO TRACE",
          title:
            "Buffalo Trace Kentucky Straight Bourbon Whiskey 750ML 90 Proof",
        }),
      ),
    ).toMatchObject({
      brand: "Buffalo Trace",
      name: "Kentucky Straight Bourbon Whiskey 90 Proof",
    });
  });
  it("prefers a shop title when the main one misspells the brand", () => {
    const guess = parseUpcItemDb(
      answer({
        brand: "Beefeater",
        title: "Beefater Gin England London Dry 1.75 Bottle",
        description: "1 part Beefeater dry, 2-3 parts tonic",
        category: "Beverages > Liquor & Spirits > Gin",
        offers: [{ title: "Beefeater Gin - 1.75 L" }, { title: null }],
      }),
    );
    expect(guess).toMatchObject({
      brand: "Beefeater",
      name: "Gin",
      size: { amount: 1750, baseUnit: "ml" },
    });
    expect(guess?.hints).toContain("gin");
    expect(guess?.hints).not.toContain("tonic");
  });
  it("returns null when nothing usable came back", () => {
    expect(parseUpcItemDb({ code: "OK", items: [] })).toBeNull();
    expect(parseUpcItemDb(null)).toBeNull();
    expect(parseUpcItemDb(answer({}))).toBeNull();
  });
});

describe("rankBarcodeMatches", () => {
  const products = [
    { id: "monin", brand: "Monin", name: "Organic Agave Nectar" },
    { id: "real", brand: "Reàl", name: "Blue Agave Nectar" },
    { id: "ks-honey", brand: "Kirkland Signature", name: "Wild Honey" },
    { id: "ks-agave", brand: "Kirkland Signature", name: "Organic Blue Agave" },
  ];
  const ranked = (brand: string, name: string) =>
    rankBarcodeMatches({ brand, name }, products);

  it("puts the same brand first, best name match on top", () => {
    const result = ranked("Kirkland Signature", "Organic Blue Agave Nectar");
    expect(result.map((item) => item.id)).toEqual([
      "ks-agave",
      "ks-honey",
      "monin",
      "real",
    ]);
    expect(result.map((item) => item.likely)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
  it("copes with short brands, accents and a brand inside the name", () => {
    expect(ranked("Kirkland", "Blue Agave")[0]).toMatchObject({
      id: "ks-agave",
      likely: true,
    });
    expect(ranked("Real", "Agave")[0]).toMatchObject({
      id: "real",
      likely: true,
    });
    expect(ranked("", "Monin agave syrup")[0]).toMatchObject({
      id: "monin",
      likely: true,
    });
  });
  it("marks nothing likely without a lookup, and keeps the order", () => {
    const result = rankBarcodeMatches(null, products);
    expect(result.map((item) => item.id)).toEqual(products.map((p) => p.id));
    expect(result.some((item) => item.likely)).toBe(false);
  });
});

describe("suggestIngredient", () => {
  const ingredients = [
    { id: "1", name: "Vodka" },
    { id: "2", name: "Gin" },
    { id: "3", name: "London Dry Gin" },
  ];
  it("finds the ingredient named in the lookup words", () => {
    expect(
      suggestIngredient("smirnoff no. 21 vodka beverages", ingredients)?.id,
    ).toBe("1");
  });
  it("prefers the most specific match", () => {
    expect(suggestIngredient("a london dry gin", ingredients)?.id).toBe("3");
  });
  it("matches whole words only and may find nothing", () => {
    expect(suggestIngredient("ginger beer", ingredients)).toBeNull();
    expect(suggestIngredient("", ingredients)).toBeNull();
  });
});
