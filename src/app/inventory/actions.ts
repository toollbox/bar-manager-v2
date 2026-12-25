"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { escapeLike, findExistingProduct } from "@/data/catalog-lookup";
import { getVolumeUnit } from "@/data/volume-unit";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";

import { MANAGER_ROLES, requireRole } from "@/data/auth";
import { getIngredientUnit, getProductMeasurement } from "@/data/measurement";
import {
  canonicalUnit,
  formatStockQuantity,
  resolveStockUnit,
  toBaseQuantity,
} from "@/domain/units";
import {
  createIngredientSchema,
  createInventoryProductSchema,
  normalizeProductQuantities,
  stockMovementSchema,
} from "@/domain/inventory";

/** A catalog record that already holds the name or barcode being added. */
export type ExistingRecord = {
  kind: "ingredient" | "product";
  id: string;
  label: string;
  active: boolean;
};

export type InventoryFormState = {
  status?: "success" | "error";
  message?: string;
  errors?: Record<string, string[]>;
  /** Set on a duplicate, so the form can link to the record that exists. */
  existing?: ExistingRecord;
  /** Set when a product was created, so a photo can be attached to it. */
  productId?: string;
};

async function requireInventoryManager() {
  return requireRole(MANAGER_ROLES, "manage inventory");
}

const productFields = [
  "locationId",
  "brand",
  "name",
  "variant",
  "bottleSize",
  "bottleSizeUnit",
  "stockUnit",
  "defaultCost",
  "openingQuantity",
  "openingQuantityUnit",
  "reorderPoint",
  "reorderPointUnit",
  "targetStock",
  "targetStockUnit",
  "imageUrl",
  "barcode",
] as const;

/** Picks only the known product fields from a form submission. */
function productFormInput(formData: FormData) {
  return Object.fromEntries(
    productFields.map((field) => [field, formData.get(field)]),
  );
}

/** Says which product a duplicate clashed with, with a link to it. */
function duplicateProductState(existing: ExistingRecord): InventoryFormState {
  return {
    status: "error",
    message: existing.active
      ? `${existing.label} is already in your inventory. For another size, add the size to the product name.`
      : `${existing.label} is already in your inventory but is archived. Restore it from the Archived catalog below.`,
    existing,
  };
}

export async function createIngredient(
  _state: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> {
  const result = createIngredientSchema.safeParse({
    name: formData.get("name"),
    category: formData.get("category"),
    baseUnit: formData.get("baseUnit"),
    imageUrl: formData.get("imageUrl"),
  });

  if (!result.success) {
    return { status: "error", errors: result.error.flatten().fieldErrors };
  }

  const { supabase, membership } = await requireInventoryManager();
  const { error } = await supabase.from("ingredients").insert({
    organization_id: membership.organization_id,
    name: result.data.name,
    category: result.data.category,
    base_unit: canonicalUnit(result.data.baseUnit),
    default_unit: result.data.baseUnit,
    image_url: result.data.imageUrl,
  });

  if (error) {
    if (error.code === "23505") {
      const { data: existing } = await supabase
        .from("ingredients")
        .select("id, name, is_active")
        .eq("organization_id", membership.organization_id)
        .ilike("name", escapeLike(result.data.name))
        .maybeSingle();
      if (existing) {
        return {
          status: "error",
          message: existing.is_active
            ? `${existing.name} already exists.`
            : `${existing.name} already exists but is archived. Restore it from the Archived catalog below.`,
          existing: {
            kind: "ingredient",
            id: existing.id,
            label: existing.name,
            active: existing.is_active,
          },
        };
      }
      return { status: "error", message: "That ingredient already exists." };
    }
    return { status: "error", message: "Could not create the ingredient." };
  }

  revalidateWorkspace();
  return { status: "success", message: `${result.data.name} was created.` };
}

export async function createInventoryProduct(
  _state: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> {
  const result = createInventoryProductSchema.safeParse({
    ...productFormInput(formData),
    ingredientId: formData.get("ingredientId"),
  });

  if (!result.success) {
    return { status: "error", errors: result.error.flatten().fieldErrors };
  }

  const { supabase, membership } = await requireInventoryManager();
  const unit = await getIngredientUnit(
    supabase,
    membership.organization_id,
    result.data.ingredientId,
  );
  if (!unit) return { status: "error", message: "Ingredient not found." };
  let quantities;
  let stockUnit;
  try {
    quantities = normalizeProductQuantities(result.data, unit);
    stockUnit = resolveStockUnit(
      unit,
      result.data.stockUnit ?? result.data.bottleSizeUnit,
    );
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "Check the units and quantities.",
    };
  }
  const { data: created, error } = await supabase.rpc(
    "create_inventory_product",
    {
      target_organization_id: membership.organization_id,
      target_location_id: result.data.locationId,
      target_ingredient_id: result.data.ingredientId,
      product_brand: result.data.brand,
      product_name: result.data.name,
      product_variant: result.data.variant || undefined,
      product_bottle_size: quantities.bottleSize,
      product_stock_unit: stockUnit,
      opening_quantity: quantities.openingQuantity,
      product_reorder_point: quantities.reorderPoint,
      product_target_stock: quantities.targetStock,
      product_image_url: result.data.imageUrl,
      product_barcode: result.data.barcode,
    },
  );

  if (error) {
    if (error.code === "23505") {
      const existing = await findExistingProduct(
        supabase,
        membership.organization_id,
        {
          barcode: result.data.barcode,
          brand: result.data.brand,
          name: result.data.name,
          variant: result.data.variant,
        },
      );
      if (existing) return duplicateProductState(existing);
    }
    return { status: "error", message: "Could not add this branded product." };
  }

  revalidateWorkspace();
  return {
    status: "success",
    message: `${result.data.brand} ${result.data.name} was added.`,
    productId: created ?? undefined,
  };
}

export async function updateCatalogImage(
  entityType: "ingredients" | "products" | "cocktails",
  entityId: string,
  imagePath: string,
) {
  if (
    !z.enum(["ingredients", "products", "cocktails"]).safeParse(entityType)
      .success ||
    !z.uuid().safeParse(entityId).success
  ) {
    return { error: "Invalid catalog item." };
  }
  const { supabase, membership } = await requireInventoryManager();
  const expectedPrefix = `${membership.organization_id}/${entityType}/${entityId}/`;

  const fileName = imagePath.slice(expectedPrefix.length);
  // One plain file name under the item's folder: no nested or dot segments.
  if (
    !imagePath.startsWith(expectedPrefix) ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(fileName) ||
    fileName.includes("..")
  ) {
    return { error: "Invalid image path." };
  }

  const table =
    entityType === "ingredients"
      ? "ingredients"
      : entityType === "products"
        ? "inventory_products"
        : "cocktails";
  const { error } = await supabase
    .from(table)
    .update({ image_path: imagePath })
    .eq("id", entityId)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .single();

  if (error) return { error: "Could not attach the uploaded image." };

  revalidatePath(entityType === "cocktails" ? "/cocktails" : "/inventory");
  return { error: null };
}

/**
 * Takes an uploaded picture off a catalog item, which then shows its image
 * link, icon or default picture again. The file is deleted afterward.
 */
export async function removeCatalogImage(
  entityType: "ingredients" | "products" | "cocktails",
  entityId: string,
) {
  if (
    !z.enum(["ingredients", "products", "cocktails"]).safeParse(entityType)
      .success ||
    !z.uuid().safeParse(entityId).success
  ) {
    return { error: "Invalid catalog item." };
  }
  const { supabase, membership } = await requireInventoryManager();
  const table = entityType === "products" ? "inventory_products" : entityType;
  const { data: item } = await supabase
    .from(table)
    .select("image_path")
    .eq("id", entityId)
    .eq("organization_id", membership.organization_id)
    .maybeSingle();
  if (!item) return { error: "Could not remove the photo." };
  if (item.image_path) {
    const { error } = await supabase
      .from(table)
      .update({ image_path: null })
      .eq("id", entityId)
      .eq("organization_id", membership.organization_id)
      .select("id")
      .single();
    if (error) return { error: "Could not remove the photo." };
    await supabase.storage.from("catalog-images").remove([item.image_path]);
  }

  revalidatePath(entityType === "cocktails" ? "/cocktails" : "/inventory");
  return { error: null };
}

export async function recordStockMovement(
  _state: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> {
  const result = stockMovementSchema.safeParse({
    productId: formData.get("productId"),
    locationId: formData.get("locationId"),
    movementType: formData.get("movementType"),
    correctionDirection: formData.get("correctionDirection"),
    quantity: formData.get("quantity"),
    quantityUnit: formData.get("quantityUnit"),
    notes: formData.get("notes"),
  });

  if (!result.success) {
    return { status: "error", errors: result.error.flatten().fieldErrors };
  }

  const { supabase, membership } = await requireInventoryManager();
  const measurement = await getProductMeasurement(
    supabase,
    membership.organization_id,
    result.data.productId,
  );
  if (!measurement) return { status: "error", message: "Product not found." };
  const unit = measurement.baseUnit;
  let quantity;
  try {
    quantity = toBaseQuantity(
      result.data.quantity,
      result.data.quantityUnit,
      unit,
    );
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Check the quantity unit.",
    };
  }
  const shouldSubtract =
    result.data.movementType === "waste" ||
    result.data.movementType === "spill" ||
    (result.data.movementType === "correction" &&
      result.data.correctionDirection === "remove");
  const quantityDelta = shouldSubtract ? -quantity : quantity;

  const { data: balance, error } = await supabase.rpc("record_stock_movement", {
    target_organization_id: membership.organization_id,
    target_location_id: result.data.locationId,
    target_inventory_product_id: result.data.productId,
    stock_movement_type: result.data.movementType,
    stock_quantity_delta: quantityDelta,
    movement_notes: result.data.notes,
  });

  if (error) {
    return {
      status: "error",
      message: error.message.includes("Insufficient inventory")
        ? "This movement would make inventory negative."
        : error.message.includes("not available at this location")
          ? "This product is not set up at this location yet. Save its stock targets on the Inventory page first."
          : "Could not record the stock movement.",
    };
  }

  revalidateWorkspace();
  return {
    status: "success",
    message: `Movement recorded. New balance: ${formatStockQuantity(Number(balance), unit, measurement.stockUnit, await getVolumeUnit())}.`,
  };
}

export async function updateIngredient(
  id: string,
  _state: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> {
  const result = createIngredientSchema.safeParse({
    name: formData.get("name"),
    category: formData.get("category"),
    baseUnit: formData.get("baseUnit"),
    imageUrl: formData.get("imageUrl"),
  });
  if (!z.uuid().safeParse(id).success || !result.success)
    return { status: "error", message: "Check the ingredient details." };
  const { supabase, membership } = await requireInventoryManager();
  const { error, data } = await supabase
    .from("ingredients")
    .update({
      name: result.data.name,
      category: result.data.category,
      base_unit: canonicalUnit(result.data.baseUnit),
      default_unit: result.data.baseUnit,
      image_url: result.data.imageUrl ?? null,
    })
    .eq("id", id)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .single();
  if (error || !data)
    return {
      status: "error",
      message: error?.message.includes("Base unit")
        ? "Base unit cannot change once this ingredient is used."
        : "Could not save ingredient. Check for a duplicate name.",
    };
  revalidateWorkspace();
  return { status: "success", message: "Ingredient saved." };
}

export async function updateProduct(
  id: string,
  ingredientId: string,
  _state: InventoryFormState,
  formData: FormData,
): Promise<InventoryFormState> {
  const result = createInventoryProductSchema.safeParse({
    ...productFormInput(formData),
    ingredientId,
    openingQuantity: 0,
  });
  if (!z.uuid().safeParse(id).success || !result.success)
    return {
      status: "error",
      message: result.error?.issues.some((issue) => issue.path[0] === "barcode")
        ? "A barcode has 8, 12, 13 or 14 digits. Leave it empty for none."
        : "Check the product values. Target must be at least the reorder point.",
    };
  const { supabase, membership } = await requireInventoryManager();
  const measurement = await getProductMeasurement(
    supabase,
    membership.organization_id,
    id,
  );
  if (!measurement) return { status: "error", message: "Product not found." };
  const unit = measurement.baseUnit;
  let quantities;
  let stockUnit;
  try {
    quantities = normalizeProductQuantities(result.data, unit);
    stockUnit = resolveStockUnit(
      unit,
      result.data.stockUnit ?? measurement.stockUnit,
    );
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "Check the units and quantities.",
    };
  }
  const { error } = await supabase.rpc("update_inventory_product", {
    target_organization_id: membership.organization_id,
    target_location_id: result.data.locationId,
    target_product_id: id,
    product_brand: result.data.brand,
    product_name: result.data.name,
    product_bottle_size: quantities.bottleSize ?? null,
    product_cost: measurement.cost,
    product_stock_unit: stockUnit,
    product_reorder_point: quantities.reorderPoint,
    product_target_stock: quantities.targetStock,
    product_image_url: result.data.imageUrl,
    // An empty field removes the barcode; a form without the field keeps it.
    product_barcode: formData.has("barcode")
      ? (result.data.barcode ?? "")
      : undefined,
  });
  if (error?.code === "23505") {
    const existing = await findExistingProduct(
      supabase,
      membership.organization_id,
      {
        barcode: result.data.barcode,
        brand: result.data.brand,
        name: result.data.name,
        exceptId: id,
      },
    );
    if (existing) return duplicateProductState(existing);
  }
  if (error)
    return { status: "error", message: "Could not save this product." };
  revalidateWorkspace();
  return {
    status: "success",
    message: "Product and location stock targets saved.",
  };
}

export async function setCatalogActive(
  entity: "ingredients" | "inventory_products",
  id: string,
  active: boolean,
  _state: InventoryFormState,
): Promise<InventoryFormState> {
  void _state;
  if (
    !["ingredients", "inventory_products"].includes(entity) ||
    !z.uuid().safeParse(id).success
  )
    return { status: "error", message: "Invalid item." };
  const { supabase, membership } = await requireInventoryManager();
  const { error } = await supabase
    .from(entity)
    .update({ is_active: active })
    .eq("id", id)
    .eq("organization_id", membership.organization_id)
    .select("id")
    .single();
  if (error) return { status: "error", message: "Could not update item." };
  revalidateWorkspace();
  return {
    status: "success",
    message: active ? "Item restored." : "Item archived. History is preserved.",
  };
}
