"use server";

import { MANAGER_ROLES, requireRole } from "@/data/auth";
import { findProductByBarcode } from "@/data/catalog-lookup";
import {
  cleanBarcode,
  parseOpenFoodFacts,
  suggestIngredient,
} from "@/domain/barcode";
import type { ExistingRecord } from "@/app/inventory/actions";

export type BarcodeLookup =
  | { status: "invalid" }
  | { status: "existing"; barcode: string; product: ExistingRecord }
  | {
      status: "found";
      barcode: string;
      brand: string;
      name: string;
      /** In millilitres or grams, as the ingredient counts them. */
      size: { amount: number; baseUnit: "ml" | "g" | "each" } | null;
      ingredientId: string | null;
    }
  | { status: "unknown"; barcode: string }
  | { status: "unavailable"; barcode: string };

/**
 * Looks up a scanned or typed barcode. A product already in the workspace wins;
 * otherwise Open Food Facts is asked. Only the digits are sent to them.
 */
export async function lookupBarcode(raw: string): Promise<BarcodeLookup> {
  const barcode = cleanBarcode(raw);
  if (!barcode) return { status: "invalid" };

  const { supabase, membership } = await requireRole(
    MANAGER_ROLES,
    "look up barcodes",
  );
  const existing = await findProductByBarcode(
    supabase,
    membership.organization_id,
    barcode,
  );
  if (existing) return { status: "existing", barcode, product: existing };

  let guess;
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_en,generic_name,brands,quantity,categories`,
      {
        headers: { "User-Agent": "BarManager/1.0 (home bar inventory)" },
        signal: AbortSignal.timeout(6000),
        next: { revalidate: 86400 },
      },
    );
    // A 404 is how they say "not in the database".
    if (response.status === 404) return { status: "unknown", barcode };
    if (!response.ok) return { status: "unavailable", barcode };
    guess = parseOpenFoodFacts(await response.json());
  } catch {
    return { status: "unavailable", barcode };
  }
  if (!guess) return { status: "unknown", barcode };

  const { data: ingredients } = await supabase
    .from("ingredients")
    .select("id, name")
    .eq("organization_id", membership.organization_id)
    .eq("is_active", true);
  return {
    status: "found",
    barcode,
    brand: guess.brand,
    name: guess.name,
    size: guess.size
      ? { amount: guess.size.amount, baseUnit: guess.size.baseUnit }
      : null,
    ingredientId:
      suggestIngredient(
        `${guess.name} ${guess.brand} ${guess.hints}`,
        ingredients ?? [],
      )?.id ?? null,
  };
}
