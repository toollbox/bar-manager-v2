import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { getIngredientIcon } from "./ingredient-icons";

describe("getIngredientIcon", () => {
  it("matches names regardless of case, spacing and punctuation", () => {
    expect(getIngredientIcon("Vodka")).toBe("/images/ingredients/vodka.png");
    expect(getIngredientIcon("  lemon lime SODA ")).toBe(
      "/images/ingredients/lemon-lime-soda.png",
    );
  });

  it("returns null for names without an icon", () => {
    expect(getIngredientIcon("Dragonfruit Juice")).toBeNull();
    expect(getIngredientIcon("")).toBeNull();
  });

  it("has a name match for every bundled file", () => {
    const files = readdirSync("public/images/ingredients");
    expect(files).toHaveLength(55);
    for (const file of files) {
      const name = file.replace(".png", "").replaceAll("-", " ");
      expect(getIngredientIcon(name)).toBe(`/images/ingredients/${file}`);
    }
  });
});
