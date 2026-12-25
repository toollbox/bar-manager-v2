import { describe, expect, it } from "vitest";

import { ingredientCategories } from "./ingredient-categories";
import {
  GLASS_ML,
  maxServings,
  servingCount,
  servingGroup,
  servingsFor,
  SHOT_ML,
  WINE_GLASS_ML,
} from "./serving";

describe("servingGroup", () => {
  it("sorts every category into shots, glasses or not served", () => {
    const groups = Object.groupBy(
      ingredientCategories,
      (category) => servingGroup(category, "ml") ?? "none",
    );
    expect(groups.shots).toEqual(["Spirit", "Liqueur", "Non-Alcoholic Spirit"]);
    expect(groups.glasses).toEqual([
      "Wine & Fortified Wine",
      "Beer & Cider",
      "Mixer",
      "Juice",
      "Coffee & Tea",
      "Water & Ice",
      "Other",
    ]);
  });
  it("serves own categories by the glass, and never weighed items", () => {
    expect(servingGroup("Energy", "ml")).toBe("glasses");
    expect(servingGroup("Other", "g")).toBeNull();
  });
});

describe("servingsFor", () => {
  const kinds = (category: string, bottleSize: number | null) =>
    servingsFor({ category, baseUnit: "ml", bottleSize }).map((item) => [
      item.kind,
      item.amount,
    ]);
  it("offers a shot or a double of a spirit", () => {
    expect(kinds("Spirit", 750)).toEqual([
      ["shot", SHOT_ML],
      ["double", SHOT_ML * 2],
    ]);
    expect(SHOT_ML).toBeCloseTo(44.36, 2);
  });
  it("starts with the whole can for a can, and a glass for a bottle", () => {
    expect(kinds("Other", 473)).toEqual([
      ["can", 473],
      ["glass", GLASS_ML],
    ]);
    expect(kinds("Mixer", 2000)).toEqual([
      ["glass", GLASS_ML],
      ["bottle", 2000],
    ]);
    expect(kinds("Mixer", null)).toEqual([["glass", GLASS_ML]]);
  });
  it("pours a smaller glass of wine", () => {
    expect(kinds("Wine & Fortified Wine", 375)).toEqual([
      ["glass", WINE_GLASS_ML],
      ["bottle", 375],
    ]);
  });
  it("serves counted cans one by one", () => {
    expect(
      servingsFor({ category: "Mixer", baseUnit: "each", bottleSize: 1 }),
    ).toEqual([{ kind: "can", label: "Can", amount: 1 }]);
  });
});

describe("maxServings", () => {
  it("counts only full servings, up to 100", () => {
    expect(maxServings(3784, 473)).toBe(8);
    expect(maxServings(750, SHOT_ML)).toBe(16);
    expect(maxServings(0.3, 0.1)).toBe(3);
    expect(maxServings(40, SHOT_ML)).toBe(0);
    expect(maxServings(1e6, 1)).toBe(100);
    expect(maxServings(100, 0)).toBe(0);
  });
});

describe("servingCount", () => {
  it("uses the right word", () => {
    expect(servingCount("shot", 1)).toBe("1 shot");
    expect(servingCount("glass", 2)).toBe("2 glasses");
    expect(servingCount("custom", 1)).toBe("1 drink");
  });
});
