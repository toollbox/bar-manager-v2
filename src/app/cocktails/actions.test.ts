import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, formData, OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/revalidate-workspace", () => ({ revalidateWorkspace: vi.fn() }));
vi.mock("@/data/measurement", () => ({ getIngredientUnit: vi.fn() }));

const from = vi.fn();
const rpc = vi.fn();
const requireRole = vi.fn();
vi.mock("@/data/auth", () => ({
  MANAGER_ROLES: ["owner", "manager"],
  requireRole: (...args: unknown[]) => requireRole(...args),
}));

import { getIngredientUnit } from "@/data/measurement";
import {
  archiveCocktail,
  createCocktailWithRecipe,
  deleteRecipeLine,
  restoreCocktail,
  updateCocktail,
} from "./actions";

const details = {
  name: "Negroni",
  instructions: "Stir with ice.",
};

beforeEach(() => {
  vi.clearAllMocks();
  requireRole.mockResolvedValue({
    supabase: { from, rpc },
    membership: { organization_id: OTHER_UUID, role: "manager" },
  });
  vi.mocked(getIngredientUnit).mockResolvedValue("ml");
  rpc.mockResolvedValue({ data: UUID, error: null });
});

const GIN = "11111111-1111-4111-8111-111111111111";
const TONIC = "22222222-2222-4222-8222-222222222222";
const PRODUCT = "33333333-3333-4333-8333-333333333333";

/** A create-form submission with one row per [key, fields] pair. */
function recipeForm(
  rows: Record<string, Record<string, string>>,
  extra: Record<string, string> = {},
) {
  const fields: Record<string, string> = {
    ...details,
    lineKeys: Object.keys(rows).join(","),
    ...extra,
  };
  for (const [key, row] of Object.entries(rows))
    for (const [name, value] of Object.entries(row))
      fields[`${name}-${key}`] = value;
  return formData(fields);
}

const ginRow = {
  ingredientId: GIN,
  selectionPolicy: "any_product",
  preferredProductId: "",
  quantityInBaseUnit: "50",
  quantityUnit: "ml",
};
const tonicRow = {
  ingredientId: TONIC,
  selectionPolicy: "prefer_product",
  preferredProductId: PRODUCT,
  quantityInBaseUnit: "4",
  quantityUnit: "fl_oz",
  notes: "Chilled",
};

describe("createCocktailWithRecipe", () => {
  it("creates the cocktail and every ingredient in one database call", async () => {
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: ginRow, 1: tonicRow }, { glassware: "Highball" }),
    );
    expect(result).toEqual({
      status: "success",
      message: "Negroni was created with 2 ingredients.",
      // The new id lets the form attach an uploaded photo straight away.
      cocktailId: UUID,
    });
    expect(requireRole).toHaveBeenCalledWith(["owner", "manager"], "manage recipes");
    expect(rpc).toHaveBeenCalledTimes(1);
    const [name, args] = rpc.mock.calls[0];
    expect(name).toBe("create_cocktail_with_recipe");
    expect(args).toMatchObject({
      target_organization_id: OTHER_UUID,
      cocktail_name: "Negroni",
      cocktail_instructions: "Stir with ice.",
      cocktail_glassware: "Highball",
    });
    expect(args.recipe_lines).toEqual([
      {
        ingredient_id: GIN,
        preferred_product_id: "",
        selection_policy: "any_product",
        quantity_in_base_unit: 50,
        notes: "",
      },
      {
        ingredient_id: TONIC,
        preferred_product_id: PRODUCT,
        selection_policy: "prefer_product",
        // 4 fl oz is stored in millilitres.
        quantity_in_base_unit: 118.29411825,
        notes: "Chilled",
      },
    ]);
    expect(from).not.toHaveBeenCalled();
  });

  it("says 'ingredient' for a single line", async () => {
    const result = await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }));
    expect(result.message).toBe("Negroni was created with 1 ingredient.");
  });

  it("needs at least one ingredient and never touches the database without one", async () => {
    const result = await createCocktailWithRecipe({}, recipeForm({}));
    expect(result).toEqual({ status: "error", message: "Add at least one ingredient." });
    expect(rpc).not.toHaveBeenCalled();
    expect(requireRole).not.toHaveBeenCalled();
  });

  it("validates the cocktail details first", async () => {
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: ginRow }, { name: "" }),
    );
    expect(result.errors?.name).toBeDefined();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("points at the ingredient row that is wrong", async () => {
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: ginRow, 1: { ...tonicRow, quantityInBaseUnit: "0" } }),
    );
    expect(result.message).toMatch(/^Ingredient 2: /);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires a product when the brand rule asks for one", async () => {
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: { ...tonicRow, preferredProductId: "" } }),
    );
    expect(result.message).toMatch(/Ingredient 1: .*product/i);
  });

  it("refuses the same ingredient twice", async () => {
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: ginRow, 1: { ...ginRow, quantityInBaseUnit: "10" } }),
    );
    expect(result.message).toBe("Each ingredient can only be used once in a recipe.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects an ingredient that is not in this bar", async () => {
    vi.mocked(getIngredientUnit).mockResolvedValueOnce(undefined);
    const result = await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }));
    expect(result.message).toBe("Ingredient 1 was not found.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a unit that does not fit the ingredient", async () => {
    vi.mocked(getIngredientUnit).mockResolvedValueOnce("g");
    const result = await createCocktailWithRecipe(
      {},
      recipeForm({ 0: { ...ginRow, quantityUnit: "fl_oz" } }),
    );
    expect(result.message).toMatch(/Ingredient 1: .*does not match/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignores row keys that are not plain numbers", async () => {
    const form = recipeForm({ 0: ginRow }, { lineKeys: "0,evil,../1" });
    const result = await createCocktailWithRecipe({}, form);
    expect(result.status).toBe("success");
    expect(rpc.mock.calls[0][1].recipe_lines).toHaveLength(1);
  });

  it("maps database refusals to friendly messages", async () => {
    from.mockReturnValue(fakeQuery({ data: null, error: null }).query);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "dup" } });
    expect((await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }))).message).toBe(
      "A cocktail with this name already exists.",
    );
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23503", message: "fk" } });
    expect((await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }))).message).toBe(
      "A chosen product does not match its ingredient.",
    );
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "boom" } });
    expect((await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }))).message).toBe(
      "Could not create the cocktail. Nothing was saved.",
    );
  });

  it("says so when an archived recipe already has the name", async () => {
    const lookup = fakeQuery({ data: { id: OTHER_UUID }, error: null });
    from.mockReturnValue(lookup.query);
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "dup" } });
    const result = await createCocktailWithRecipe({}, recipeForm({ 0: ginRow }));
    expect(result.message).toMatch(/archived recipe already has this name/i);
    expect(lookup.calls).toContainEqual(["eq", ["is_active", false]]);
    expect(lookup.calls).toContainEqual(["eq", ["name", "Negroni"]]);
    expect(lookup.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });

  it("propagates the permission error for non-managers", async () => {
    requireRole.mockRejectedValue(new Error("no permission"));
    await expect(createCocktailWithRecipe({}, recipeForm({ 0: ginRow }))).rejects.toThrow(
      "no permission",
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("updateCocktail", () => {
  it("requires the manager roles", async () => {
    from.mockReturnValue(fakeQuery({ data: { id: UUID }, error: null }).query);
    await updateCocktail(UUID, {}, formData(details));
    expect(requireRole).toHaveBeenCalledWith(["owner", "manager"], "manage recipes");
  });

  it("propagates the permission error for bartenders", async () => {
    requireRole.mockRejectedValue(new Error("no permission"));
    await expect(updateCocktail(UUID, {}, formData(details))).rejects.toThrow(
      "no permission",
    );
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects a non-uuid id without querying", async () => {
    const result = await updateCocktail("nope", {}, formData(details));
    expect(result).toMatchObject({ status: "error", message: "Cocktail not found." });
    expect(from).not.toHaveBeenCalled();
  });

  it("no longer reports success when no row matched", async () => {
    from.mockReturnValue(fakeQuery({ data: null, error: null }).query);
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result).toMatchObject({ status: "error", message: "Cocktail not found." });
  });

  it("scopes the update to the organization and reports success", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result.status).toBe("success");
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });

  it("maps a duplicate name to a friendly message", async () => {
    from.mockReturnValue(
      fakeQuery({ data: null, error: { code: "23505", message: "dup" } }).query,
    );
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result.message).toBe("That cocktail name is already in use.");
  });
});

describe("updateCocktail with an archived name", () => {
  it("points to Archived recipes when one holds the name", async () => {
    from
      .mockReturnValueOnce(
        fakeQuery({ data: null, error: { code: "23505", message: "dup" } }).query,
      )
      .mockReturnValueOnce(fakeQuery({ data: { id: OTHER_UUID }, error: null }).query);
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result.message).toMatch(/archived recipe already has this name/i);
  });
});

describe("deleteRecipeLine", () => {
  it("rejects a non-uuid id without querying", async () => {
    const result = await deleteRecipeLine({}, formData({ id: "nope" }));
    expect(result.status).toBe("error");
    expect(from).not.toHaveBeenCalled();
  });

  it("deletes within the organization", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    const result = await deleteRecipeLine({}, formData({ id: UUID }));
    expect(result.status).toBe("success");
    expect(q.called("delete")).toBe(true);
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });
});

describe("archiveCocktail", () => {
  it("ignores a non-uuid id instead of throwing", async () => {
    await expect(archiveCocktail(formData({ id: "nope" }))).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("archives by setting is_active to false", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    await archiveCocktail(formData({ id: UUID }));
    expect(q.args("update")).toEqual([{ is_active: false }]);
  });
});

describe("restoreCocktail", () => {
  it("ignores a non-uuid id instead of throwing", async () => {
    await expect(restoreCocktail(formData({ id: "nope" }))).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("requires the manager roles", async () => {
    from.mockReturnValue(fakeQuery({ data: { id: UUID }, error: null }).query);
    await restoreCocktail(formData({ id: UUID }));
    expect(requireRole).toHaveBeenCalledWith(["owner", "manager"], "manage recipes");
  });

  it("propagates the permission error for bartenders", async () => {
    requireRole.mockRejectedValue(new Error("no permission"));
    await expect(restoreCocktail(formData({ id: UUID }))).rejects.toThrow("no permission");
    expect(from).not.toHaveBeenCalled();
  });

  it("restores by setting is_active to true, within the organization", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    await restoreCocktail(formData({ id: UUID }));
    expect(q.args("update")).toEqual([{ is_active: true }]);
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });

  it("throws when the database refuses", async () => {
    from.mockReturnValue(fakeQuery({ data: null, error: { code: "XX000", message: "x" } }).query);
    await expect(restoreCocktail(formData({ id: UUID }))).rejects.toThrow(
      "Could not restore cocktail.",
    );
  });
});
