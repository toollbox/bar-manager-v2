import { describe, expect, it } from "vitest";
import {
  effectiveLiquidUnit,
  formatQuantity,
  formatStockQuantity,
  quantityParts,
  roundMillilitres,
  roundOunces,
  resolveStockUnit,
  fromBaseQuantity,
  measurementUnitSchema,
  ML_PER_US_FL_OZ,
  toBaseQuantity,
  unitLabel,
} from "./units";
import {
  createInventoryProductSchema,
  normalizeProductQuantities,
} from "./inventory";

describe("US fluid ounce measurements", () => {
  it("converts common recipe and can sizes without rounding stock calculations", () => {
    expect(toBaseQuantity(1.5, "fl_oz", "ml")).toBe(44.36029434375);
    expect(toBaseQuantity(12, "fl_oz", "ml")).toBe(354.88235475);
    expect(toBaseQuantity(1.5, "fl_oz", "ml") * 8).toBe(
      toBaseQuantity(12, "fl_oz", "ml"),
    );
    expect(toBaseQuantity(750, "ml", "ml")).toBe(750);
    expect(750 / ML_PER_US_FL_OZ).toBeCloseTo(25.360517);
  });

  it("keeps legacy base-unit inputs and non-volume quantities unchanged", () => {
    expect(toBaseQuantity(50, undefined, "ml")).toBe(50);
    expect(toBaseQuantity(100, "g", "g")).toBe(100);
    expect(toBaseQuantity(8, "each", "each")).toBe(8);
    expect(formatQuantity(100, "g")).toBe("100 g");
    expect(formatQuantity(8, "each")).toBe("8 each");
  });

  it("rejects mismatched dimensions and invalid or non-finite units", () => {
    expect(() => toBaseQuantity(1, "fl_oz", "g")).toThrow(/does not match/);
    expect(() => toBaseQuantity(1, "ml", "each")).toThrow(/does not match/);
    expect(() => toBaseQuantity(Infinity, "ml", "ml")).toThrow(/finite/);
    expect(() => toBaseQuantity(Number.MAX_VALUE, "fl_oz", "ml")).toThrow(
      /finite/,
    );
    expect(measurementUnitSchema.safeParse("imperial_oz").success).toBe(false);
    expect(measurementUnitSchema.safeParse(null).data).toBeUndefined();
  });

  it("shows the preferred unit first and the other in parentheses, rounded", () => {
    expect(formatQuantity(50, "ml")).toBe("50 ml (1.7 fl oz)");
    expect(formatQuantity(120, "ml")).toBe("120 ml (4 fl oz)");
    expect(formatQuantity(50, "ml", "fl_oz")).toBe("1.7 fl oz (50 ml)");
    expect(formatQuantity(120, "ml", "fl_oz")).toBe("4 fl oz (120 ml)");
    expect(formatQuantity(750, "ml")).toBe("750 ml (25.4 fl oz)");
    expect(formatQuantity(2250, "ml", "fl_oz")).toBe("76.1 fl oz (2,250 ml)");
    expect(formatQuantity(0, "ml")).toBe("0 ml (0 fl oz)");
    expect(formatQuantity(-44.36029434375, "ml")).toBe("-44.4 ml (-1.5 fl oz)");
    expect(unitLabel("ml")).toBe("ml");
    expect(unitLabel("fl_oz")).toBe("fl oz");
  });

  it("rounds ounces to whole numbers, bar quarters, or one decimal", () => {
    expect(roundOunces(4.06)).toBe(4);
    expect(roundOunces(1.69)).toBe(1.7);
    expect(roundOunces(2.96)).toBe(3);
    expect(roundOunces(0.75)).toBe(0.75);
    expect(roundOunces(0.25)).toBe(0.25);
    expect(roundOunces(toBaseQuantity(1.5, "fl_oz", "ml") / ML_PER_US_FL_OZ)).toBe(1.5);
    expect(roundOunces(0.84)).toBe(0.8);
    expect(roundOunces(-4.06)).toBe(-4);
  });

  it("rounds millilitres to one decimal below 100 and whole numbers above", () => {
    expect(roundMillilitres(44.36029434375)).toBe(44.4);
    expect(roundMillilitres(7.386)).toBe(7.4);
    expect(roundMillilitres(354.88235475)).toBe(355);
    expect(roundMillilitres(50)).toBe(50);
  });

  it("splits a quantity so the other unit can be styled lighter", () => {
    expect(quantityParts(50, "ml")).toEqual({ primary: "50 ml", secondary: "1.7 fl oz" });
    expect(quantityParts(50, "ml", "fl_oz")).toEqual({ primary: "1.7 fl oz", secondary: "50 ml" });
    expect(quantityParts(100, "g")).toEqual({ primary: "100 g", secondary: null });
    expect(quantityParts(8, "each")).toEqual({ primary: "8 each", secondary: null });
  });

  it("applies the setting to stock amounts too, regardless of a product's stored unit", () => {
    expect(formatStockQuantity(400, "ml", "ml")).toBe("400 ml (13.5 fl oz)");
    expect(formatStockQuantity(400, "ml", "fl_oz", "fl_oz")).toBe("13.5 fl oz (400 ml)");
    expect(formatStockQuantity(400, "ml", "ml", "fl_oz")).toBe("13.5 fl oz (400 ml)");
    expect(formatStockQuantity(8, "each", "each")).toBe("8 each");
    expect(formatStockQuantity(100, "g", "g")).toBe("100 g");
    expect(effectiveLiquidUnit("ml", "ml", "fl_oz")).toBe("fl_oz");
    expect(effectiveLiquidUnit("g", "g", "fl_oz")).toBe("g");
    expect(fromBaseQuantity(354.88235475, "fl_oz", "ml")).toBe(12);
    expect(() => resolveStockUnit("ml", "each")).toThrow(/does not match/);
  });
});

const product = {
  ingredientId: "7b55c4a1-b7f2-40a3-b5c1-342f724fa8e4",
  locationId: "b2cb66a1-4ddd-4baa-931a-f9368c51c80c",
  brand: "Test",
  name: "12 oz can",
  bottleSize: 12,
  bottleSizeUnit: "fl_oz",
  openingQuantity: 24,
  openingQuantityUnit: "fl_oz",
  reorderPoint: 6,
  reorderPointUnit: "fl_oz",
  targetStock: 750,
  targetStockUnit: "ml",
};

describe("inventory unit normalization", () => {
  it("supports independently entered ml and oz product measurements", () => {
    const input = createInventoryProductSchema.parse(product);
    const result = normalizeProductQuantities(input, "ml");
    expect(result.bottleSize).toBe(354.88235475);
    expect(result.openingQuantity).toBe(709.7647095);
    expect(result.reorderPoint).toBe(177.441177375);
    expect(result.targetStock).toBe(750);
  });

  it("validates stock targets after conversion, rather than comparing raw numbers", () => {
    const input = createInventoryProductSchema.parse({
      ...product,
      reorderPoint: 30,
    });
    expect(() => normalizeProductQuantities(input, "ml")).toThrow(
      /Target stock/,
    );
    expect(() =>
      normalizeProductQuantities(
        createInventoryProductSchema.parse(product),
        "g",
      ),
    ).toThrow(/does not match/);
  });
});
