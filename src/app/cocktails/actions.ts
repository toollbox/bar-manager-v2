"use server";

import { z } from "zod";

import { revalidateWorkspace } from "@/lib/revalidate-workspace";

import { MANAGER_ROLES, requireRole } from "@/data/auth";
import {
  cocktailSchema,
  MAX_RECIPE_LINES,
  newRecipeLineSchema,
  recipeLineSchema,
} from "@/domain/cocktails";
import { getIngredientUnit } from "@/data/measurement";
import { toBaseQuantity } from "@/domain/units";

export type CocktailFormState = {
  status?: "success" | "error";
  message?: string;
  errors?: Record<string, string[]>;
  /** The new cocktail's id after a successful create, so a photo can be attached. */
  cocktailId?: string;
};

type RecipeSupabase = Awaited<ReturnType<typeof requireRecipeManager>>["supabase"];

/** True when an archived recipe is the one holding this name. */
async function archivedRecipeHasName(
  supabase: RecipeSupabase,
  organizationId: string,
  name: string,
) {
  const { data } = await supabase
    .from("cocktails")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("name", name)
    .eq("is_active", false)
    .maybeSingle();
  return Boolean(data);
}

const ARCHIVED_NAME_MESSAGE =
  "An archived recipe already has this name. Restore it from Archived recipes below, or choose another name.";

async function requireRecipeManager() {
  return requireRole(MANAGER_ROLES, "manage recipes");
}

function cocktailInput(formData: FormData) {
  return cocktailSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
    instructions: formData.get("instructions"),
    glassware: formData.get("glassware"),
    garnish: formData.get("garnish"),
    imageUrl: formData.get("imageUrl"),
  });
}

export async function createCocktailWithRecipe(
  _state: CocktailFormState,
  formData: FormData,
): Promise<CocktailFormState> {
  const details = cocktailInput(formData);
  if (!details.success)
    return { status: "error", errors: details.error.flatten().fieldErrors };

  // Each ingredient row posts its fields with a "-<key>" suffix; "lineKeys"
  // lists the keys of the rows the person left in the form, in order.
  const keys = String(formData.get("lineKeys") ?? "")
    .split(",")
    .filter((key) => /^\d+$/.test(key))
    .slice(0, MAX_RECIPE_LINES);
  if (keys.length === 0)
    return { status: "error", message: "Add at least one ingredient." };
  const lines = [];
  for (const [index, key] of keys.entries()) {
    const line = newRecipeLineSchema.safeParse({
      ingredientId: formData.get(`ingredientId-${key}`),
      preferredProductId: formData.get(`preferredProductId-${key}`),
      selectionPolicy: formData.get(`selectionPolicy-${key}`),
      quantityInBaseUnit: formData.get(`quantityInBaseUnit-${key}`),
      quantityUnit: formData.get(`quantityUnit-${key}`),
      notes: formData.get(`notes-${key}`),
    });
    if (!line.success)
      return {
        status: "error",
        message: `Ingredient ${index + 1}: ${line.error.issues[0]?.message ?? "check the values."}`,
      };
    lines.push(line.data);
  }
  if (new Set(lines.map((line) => line.ingredientId)).size !== lines.length)
    return {
      status: "error",
      message: "Each ingredient can only be used once in a recipe.",
    };

  const { supabase, membership } = await requireRecipeManager();
  const recipeLines = [];
  for (const [index, line] of lines.entries()) {
    const unit = await getIngredientUnit(
      supabase,
      membership.organization_id,
      line.ingredientId,
    );
    if (!unit)
      return {
        status: "error",
        message: `Ingredient ${index + 1} was not found.`,
      };
    let quantity;
    try {
      quantity = toBaseQuantity(line.quantityInBaseUnit, line.quantityUnit, unit);
    } catch (error) {
      return {
        status: "error",
        message: `Ingredient ${index + 1}: ${error instanceof Error ? error.message : "check the amount unit."}`,
      };
    }
    recipeLines.push({
      ingredient_id: line.ingredientId,
      preferred_product_id: line.preferredProductId ?? "",
      selection_policy: line.selectionPolicy,
      quantity_in_base_unit: quantity,
      notes: line.notes ?? "",
    });
  }

  const { data: cocktailId, error } = await supabase.rpc(
    "create_cocktail_with_recipe",
    {
      target_organization_id: membership.organization_id,
      cocktail_name: details.data.name,
      cocktail_description: details.data.description ?? "",
      cocktail_instructions: details.data.instructions,
      cocktail_glassware: details.data.glassware ?? "",
      cocktail_garnish: details.data.garnish ?? "",
      cocktail_image_url: details.data.imageUrl ?? "",
      recipe_lines: recipeLines,
    },
  );
  if (error) {
    const nameTaken =
      error.code === "23505"
        ? (await archivedRecipeHasName(
            supabase,
            membership.organization_id,
            details.data.name,
          ))
          ? ARCHIVED_NAME_MESSAGE
          : "A cocktail with this name already exists."
        : null;
    return {
      status: "error",
      message:
        nameTaken ??
        (error.code === "23503"
            ? "A chosen product does not match its ingredient."
            : "Could not create the cocktail. Nothing was saved."),
    };
  }
  revalidateWorkspace();
  return {
    status: "success",
    message: `${details.data.name} was created with ${recipeLines.length} ingredient${recipeLines.length === 1 ? "" : "s"}.`,
    cocktailId: cocktailId ?? undefined,
  };
}

export async function updateCocktail(
  cocktailId: string,
  _state: CocktailFormState,
  formData: FormData,
): Promise<CocktailFormState> {
  const result = cocktailInput(formData);
  if (!result.success)
    return { status: "error", errors: result.error.flatten().fieldErrors };
  if (!z.uuid().safeParse(cocktailId).success)
    return { status: "error", message: "Cocktail not found." };
  const { supabase, membership } = await requireRecipeManager();
  const { data, error } = await supabase
    .from("cocktails")
    .update({
      name: result.data.name,
      description: result.data.description ?? null,
      instructions: result.data.instructions,
      glassware: result.data.glassware ?? null,
      garnish: result.data.garnish ?? null,
      image_url: result.data.imageUrl ?? null,
    })
    .eq("id", cocktailId)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .maybeSingle();
  if (error) {
    const archived =
      error.code === "23505" &&
      (await archivedRecipeHasName(
        supabase,
        membership.organization_id,
        result.data.name,
      ));
    return {
      status: "error",
      message: archived
        ? ARCHIVED_NAME_MESSAGE
        : error.code === "23505"
          ? "That cocktail name is already in use."
          : "Could not update the cocktail.",
    };
  }
  // An unknown or other-organization id matches no rows and is not a DB error.
  if (!data) return { status: "error", message: "Cocktail not found." };
  revalidateWorkspace();
  return { status: "success", message: "Cocktail details updated." };
}

export async function addRecipeLine(
  _state: CocktailFormState,
  formData: FormData,
): Promise<CocktailFormState> {
  const result = recipeLineSchema.safeParse({
    cocktailId: formData.get("cocktailId"),
    ingredientId: formData.get("ingredientId"),
    preferredProductId: formData.get("preferredProductId"),
    selectionPolicy: formData.get("selectionPolicy"),
    quantityInBaseUnit: formData.get("quantityInBaseUnit"),
    quantityUnit: formData.get("quantityUnit"),
    notes: formData.get("notes"),
  });
  if (!result.success)
    return {
      status: "error",
      errors: result.error.flatten().fieldErrors,
      message: "Check the recipe line.",
    };
  const { supabase, membership } = await requireRecipeManager();
  const { data: cocktail } = await supabase
    .from("cocktails")
    .select("id")
    .eq("id", result.data.cocktailId)
    .eq("organization_id", membership.organization_id)
    .single();
  if (!cocktail) return { status: "error", message: "Cocktail not found." };
  const unit = await getIngredientUnit(
    supabase,
    membership.organization_id,
    result.data.ingredientId,
  );
  if (!unit) return { status: "error", message: "Ingredient not found." };
  let quantity;
  try {
    quantity = toBaseQuantity(
      result.data.quantityInBaseUnit,
      result.data.quantityUnit,
      unit,
    );
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Check the amount unit.",
    };
  }
  if (result.data.preferredProductId) {
    const { data: product } = await supabase
      .from("inventory_products")
      .select("id")
      .eq("id", result.data.preferredProductId)
      .eq("ingredient_id", result.data.ingredientId)
      .eq("organization_id", membership.organization_id)
      .single();
    if (!product)
      return {
        status: "error",
        message: "That product does not match the selected ingredient.",
      };
  }
  const { error } = await supabase.from("cocktail_ingredients").insert({
    organization_id: membership.organization_id,
    cocktail_id: result.data.cocktailId,
    ingredient_id: result.data.ingredientId,
    preferred_product_id: result.data.preferredProductId,
    selection_policy: result.data.selectionPolicy,
    quantity_in_base_unit: quantity,
    notes: result.data.notes,
  });
  if (error)
    return {
      status: "error",
      message:
        error.code === "23505"
          ? "That ingredient is already in this recipe."
          : "Could not add the recipe ingredient.",
    };
  revalidateWorkspace();
  return { status: "success", message: "Recipe ingredient added." };
}

export async function deleteRecipeLine(
  _state: CocktailFormState,
  formData: FormData,
): Promise<CocktailFormState> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success)
    return { status: "error", message: "Recipe ingredient not found." };
  const { supabase, membership } = await requireRecipeManager();
  const { error } = await supabase
    .from("cocktail_ingredients")
    .delete()
    .eq("id", id.data)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .single();
  if (error)
    return { status: "error", message: "Could not remove recipe ingredient." };
  revalidateWorkspace();
  return {
    status: "success",
    message: "Recipe ingredient removed. Past production is preserved.",
  };
}

export async function archiveCocktail(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const { supabase, membership } = await requireRecipeManager();
  const { error } = await supabase
    .from("cocktails")
    .update({ is_active: false })
    .eq("id", id.data)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .single();
  if (error) throw new Error("Could not archive cocktail.");
  revalidateWorkspace();
}

export async function restoreCocktail(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return;
  const { supabase, membership } = await requireRecipeManager();
  const { error } = await supabase
    .from("cocktails")
    .update({ is_active: true })
    .eq("id", id.data)
    .eq("organization_id", membership.organization_id)
    .eq("is_active", false)
    .select("id")
    .maybeSingle();
  if (error) throw new Error("Could not restore cocktail.");
  revalidateWorkspace();
}
