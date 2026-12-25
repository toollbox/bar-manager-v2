"use server";

import { z } from "zod";

import { ALL_ROLES, requireRole } from "@/data/auth";
import { servingKinds } from "@/domain/serving";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";

export type ProductionState = {
  status?: "success" | "error";
  message?: string;
};

const productionSchema = z.object({
  cocktailId: z.uuid(),
  locationId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(100),
  selections: z.record(z.uuid(), z.uuid()),
  requestId: z.uuid(),
});

export async function makeCocktail(
  _state: ProductionState,
  formData: FormData,
): Promise<ProductionState> {
  let selections: unknown;
  try {
    selections = JSON.parse(String(formData.get("selections") ?? "{}"));
  } catch {
    return {
      status: "error",
      message: "Select a product for every ingredient.",
    };
  }
  const result = productionSchema.safeParse({
    cocktailId: formData.get("cocktailId"),
    locationId: formData.get("locationId"),
    quantity: formData.get("quantity"),
    selections,
    requestId: formData.get("requestId"),
  });
  if (!result.success)
    return {
      status: "error",
      message: "Check the quantity and product selections.",
    };

  // Every role, including bartenders, may record drinks; the database enforces membership.
  const { supabase, membership } = await requireRole(ALL_ROLES, "make drinks");

  const { error } = await supabase.rpc("make_cocktail", {
    target_organization_id: membership.organization_id,
    target_location_id: result.data.locationId,
    target_cocktail_id: result.data.cocktailId,
    production_quantity: result.data.quantity,
    product_selections: result.data.selections,
    request_id: result.data.requestId,
  });
  if (error) {
    revalidateWorkspace();
    const message = error.message.includes("Insufficient inventory")
      ? "Stock changed and is no longer sufficient. Review the refreshed quantities."
      : error.message.includes("eligible")
        ? "One of the selected products is not eligible for this recipe."
        : "The drink could not be recorded. No inventory was changed.";
    return { status: "error", message };
  }

  revalidateWorkspace();
  return {
    status: "success",
    message: `${result.data.quantity} drink${result.data.quantity === 1 ? "" : "s"} made. Inventory and history were updated.`,
  };
}

const servingSchema = z.object({
  productId: z.uuid(),
  locationId: z.uuid(),
  kind: z.enum(servingKinds),
  /** Per drink, in the product's base unit. */
  amount: z.number().positive().max(10000),
  count: z.number().int().min(1).max(100),
  requestId: z.uuid(),
});

/** Serves a product on its own (a shot, a can, a glass), without a recipe. */
export async function serveProduct(
  input: z.input<typeof servingSchema>,
): Promise<{ status: "success" | "error"; message: string }> {
  const result = servingSchema.safeParse(input);
  if (!result.success)
    return { status: "error", message: "Check the amount and quantity." };

  // Every role, including bartenders, may serve; the database enforces membership.
  const { supabase, membership } = await requireRole(ALL_ROLES, "serve drinks");
  const { error } = await supabase.rpc("serve_product", {
    target_organization_id: membership.organization_id,
    target_location_id: result.data.locationId,
    target_product_id: result.data.productId,
    serving_kind: result.data.kind,
    serving_amount: result.data.amount,
    serving_count: result.data.count,
    request_id: result.data.requestId,
  });
  revalidateWorkspace();
  if (error)
    return {
      status: "error",
      message: error.message.includes("Insufficient inventory")
        ? "Stock changed and there is not enough left. Check the new amount."
        : error.message.includes("not eligible")
          ? "This product cannot be served at this location."
          : "The drink could not be recorded. No inventory was changed.",
    };
  return { status: "success", message: "Recorded." };
}
