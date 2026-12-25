import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { ingredientCategories } from "@/domain/ingredient-categories";
import {
  getDefaultIngredientIcon,
  getIngredientIcon,
  getInventoryIcon,
} from "./ingredient-icons";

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

describe("getDefaultIngredientIcon", () => {
  it("has a bundled picture for every category", () => {
    for (const category of ingredientCategories) {
      const { src } = getDefaultIngredientIcon("Falernum", category);
      expect(existsSync(`public${src}`)).toBe(true);
      if (category !== "Other") expect(src).not.toContain("/other.png");
    }
  });

  it("writes the name on the label, smaller when it is long", () => {
    const short = getDefaultIngredientIcon("Pisco", "Spirit").label!;
    const long = getDefaultIngredientIcon("Passionfruit Syrup", "Syrup").label!;
    expect(short.lines.map((line) => line.text)).toEqual(["PISCO"]);
    expect(long.lines.map((line) => line.text)).toEqual([
      "PASSIONFRUIT",
      "SYRUP",
    ]);
    expect(long.size).toBeLessThan(short.size);
  });

  it("leaves fruit unlabelled and uses a plain bottle for own categories", () => {
    expect(getDefaultIngredientIcon("Kiwi", "Fruit & Citrus").label).toBe(
      undefined,
    );
    for (const category of ["My own", undefined])
      expect(getDefaultIngredientIcon("Oddity", category).src).toContain(
        "/other.png",
      );
  });
});

describe("getInventoryIcon", () => {
  it("uses the ingredient's own icon, else the default with its name", () => {
    expect(getInventoryIcon("White Rum", "Spirit")).toEqual({
      src: "/images/ingredients/white-rum.png",
    });
    expect(getInventoryIcon("Falernum", "Syrup")).toMatchObject({
      src: "/images/ingredient-defaults/syrup.png",
      label: { lines: [{ text: "FALERNUM" }] },
    });
  });
});
