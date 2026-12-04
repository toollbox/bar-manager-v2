import { describe, expect, it } from "vitest";

import {
  cocktailSchema,
  newRecipeLineSchema,
  recipeLineSchema,
} from "@/domain/cocktails";

const ids = {
  cocktailId: "8f7393f3-06a0-4e54-9839-ac7583e34d55",
  ingredientId: "7b55c4a1-b7f2-40a3-b5c1-342f724fa8e4",
  productId: "a06db372-9bc3-41bd-9c15-dfbb36b9e943",
};

describe("cocktailSchema", () => {
  it("accepts a cocktail with optional presentation details", () => {
    expect(cocktailSchema.safeParse({
      name: "Margarita",
      instructions: "Shake with ice and strain.",
      glassware: "Coupe",
      imageUrl: "https://images.example.com/margarita.webp",
    }).success).toBe(true);
  });
});

describe("newRecipeLineSchema", () => {
  const base = {
    ingredientId: "11111111-1111-4111-8111-111111111111",
    selectionPolicy: "any_product",
    quantityInBaseUnit: "50",
  };

  it("takes a line without a cocktail id (the cocktail does not exist yet)", () => {
    expect(newRecipeLineSchema.safeParse(base).success).toBe(true);
  });

  it("applies the same brand-rule and amount checks as adding a line later", () => {
    expect(
      newRecipeLineSchema.safeParse({ ...base, selectionPolicy: "prefer_product" }).success,
    ).toBe(false);
    expect(
      newRecipeLineSchema.safeParse({
        ...base,
        preferredProductId: "33333333-3333-4333-8333-333333333333",
      }).success,
    ).toBe(false);
    expect(newRecipeLineSchema.safeParse({ ...base, quantityInBaseUnit: "0" }).success).toBe(
      false,
    );
  });
});

describe("recipeLineSchema", () => {
  it("accepts any available brand without a selected product", () => {
    expect(recipeLineSchema.safeParse({
      cocktailId: ids.cocktailId,
      ingredientId: ids.ingredientId,
      selectionPolicy: "any_product",
      quantityInBaseUnit: "50",
    }).success).toBe(true);
  });

  it("requires a product for preferred-brand recipes", () => {
    expect(recipeLineSchema.safeParse({
      cocktailId: ids.cocktailId,
      ingredientId: ids.ingredientId,
      selectionPolicy: "prefer_product",
      quantityInBaseUnit: "50",
    }).success).toBe(false);
  });

  it("accepts a required product", () => {
    expect(recipeLineSchema.safeParse({
      cocktailId: ids.cocktailId,
      ingredientId: ids.ingredientId,
      preferredProductId: ids.productId,
      selectionPolicy: "require_product",
      quantityInBaseUnit: "50",
    }).success).toBe(true);
  });
});
