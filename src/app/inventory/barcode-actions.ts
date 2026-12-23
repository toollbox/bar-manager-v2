"use server";

import { z } from "zod";

import { MANAGER_ROLES, requireRole } from "@/data/auth";
import { findProductByBarcode } from "@/data/catalog-lookup";
import {
  cleanBarcode,
  isShopBarcode,
  parseOpenFoodFacts,
  parseUpcItemDb,
  rankBarcodeMatches,
  suggestIngredient,
  type ProductGuess,
} from "@/domain/barcode";
import { getProductMeasurement } from "@/data/measurement";
import { fetchAll } from "@/data/paginate";
import {
  measurementUnitSchema,
  toBaseQuantity,
  type BaseUnit,
  type InputUnit,
} from "@/domain/units";
import { revalidateWorkspace } from "@/lib/revalidate-workspace";
import type {
  ExistingRecord,
  InventoryFormState,
} from "@/app/inventory/actions";

/** A product without a barcode that the scanned bottle might be. */
export type BarcodeCandidate = {
  id: string;
  brand: string;
  name: string;
  ingredient: string;
  baseUnit: BaseUnit;
  bottleSize: number | null;
  /** The brand agrees with what the lookup found. */
  likely: boolean;
};

export type BarcodeSource = "Open Food Facts" | "UPCitemdb";

export type BarcodeLookup =
  | { status: "invalid" }
  | { status: "existing"; barcode: string; product: ExistingRecord }
  | {
      status: "found";
      source: BarcodeSource;
      barcode: string;
      brand: string;
      name: string;
      /** In millilitres or grams, as the ingredient counts them. */
      size: { amount: number; baseUnit: "ml" | "g" | "each" } | null;
      ingredientId: string | null;
      candidates: BarcodeCandidate[];
    }
  | {
      status: "unknown" | "unavailable";
      barcode: string;
      candidates: BarcodeCandidate[];
    };

/** `answered` is false when the service failed or its limit is used up. */
type ServiceAnswer = { answered: boolean; guess: ProductGuess | null };

async function askService(
  url: string,
  parse: (data: unknown) => ProductGuess | null,
): Promise<ServiceAnswer> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "BarManager/1.0 (home bar inventory)" },
      signal: AbortSignal.timeout(6000),
      next: { revalidate: 86400 },
    });
    // A 404 is how they say "not in the database".
    if (response.status === 404) return { answered: true, guess: null };
    if (!response.ok) return { answered: false, guess: null };
    return { answered: true, guess: parse(await response.json()) };
  } catch {
    return { answered: false, guess: null };
  }
}

function askOpenFoodFacts(barcode: string) {
  return askService(
    `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_en,generic_name,brands,quantity,categories`,
    parseOpenFoodFacts,
  );
}

/** The free plan needs no key and allows 100 lookups a day, 6 a minute. */
function askUpcItemDb(barcode: string) {
  return askService(
    `https://api.upcitemdb.com/prod/trial/lookup?upc=${barcode}`,
    parseUpcItemDb,
  );
}

/**
 * Looks up a scanned or typed barcode. A product already in the workspace wins;
 * otherwise Open Food Facts is asked, then UPCitemdb when that does not name
 * the brand. Only the digits are sent to them.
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

  const [{ data: products }, { data: ingredients }] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("inventory_products")
        .select("id, brand, name, variant, bottle_size, ingredient_id")
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .is("barcode", null)
        .order("brand")
        .order("name")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("ingredients")
        .select("id, name, base_unit")
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .order("id")
        .range(from, to),
    ),
  ]);
  const ingredientMap = new Map(
    (ingredients ?? []).map((item) => [item.id, item]),
  );
  const candidatesFor = (guess: { brand: string; name: string } | null) =>
    rankBarcodeMatches(
      guess,
      (products ?? []).flatMap((product) => {
        const ingredient = ingredientMap.get(product.ingredient_id);
        return ingredient
          ? [
              {
                id: product.id,
                brand: product.brand,
                name: [product.name, product.variant].filter(Boolean).join(" "),
                ingredient: ingredient.name,
                baseUnit: ingredient.base_unit,
                bottleSize: product.bottle_size,
              },
            ]
          : [];
      }),
    );
  const notFound = (status: "unknown" | "unavailable") => ({
    status,
    barcode,
    candidates: candidatesFor(null),
  });

  const first = await askOpenFoodFacts(barcode);
  let guess = first.guess;
  let source: BarcodeSource = "Open Food Facts";
  let answered = first.answered;
  // Without a brand, the answer is too vague to name a bottle.
  if (!guess?.brand && !isShopBarcode(barcode)) {
    const second = await askUpcItemDb(barcode);
    answered = answered && second.answered;
    if (second.guess && (second.guess.brand || !guess)) {
      guess = {
        ...second.guess,
        size: second.guess.size ?? guess?.size ?? null,
      };
      source = "UPCitemdb";
    }
  }
  if (!guess) return notFound(answered ? "unknown" : "unavailable");

  return {
    status: "found",
    source,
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
    candidates: candidatesFor(guess),
  };
}

const linkSchema = z.object({
  productId: z.uuid(),
  size: z
    .object({ amount: z.number().positive(), unit: measurementUnitSchema })
    .optional(),
});

/**
 * Saves a scanned barcode to a product that has none yet, and its bottle size
 * when one is given. A product that already has a barcode is left alone.
 */
export async function linkBarcode(input: {
  productId: string;
  barcode: string;
  size?: { amount: number; unit: InputUnit };
}): Promise<InventoryFormState> {
  const parsed = linkSchema.safeParse(input);
  const barcode = cleanBarcode(input.barcode);
  if (!parsed.success || !barcode)
    return { status: "error", message: "Check the barcode and bottle size." };
  const { productId, size } = parsed.data;

  const { supabase, membership } = await requireRole(
    MANAGER_ROLES,
    "manage inventory",
  );
  const measurement = await getProductMeasurement(
    supabase,
    membership.organization_id,
    productId,
  );
  if (!measurement) return { status: "error", message: "Product not found." };
  let bottleSize: number | undefined;
  try {
    if (size)
      bottleSize = toBaseQuantity(size.amount, size.unit, measurement.baseUnit);
  } catch {
    return { status: "error", message: "Check the bottle size." };
  }

  const { data, error } = await supabase
    .from("inventory_products")
    .update({
      barcode,
      ...(bottleSize === undefined ? {} : { bottle_size: bottleSize }),
    })
    .eq("id", productId)
    .eq("organization_id", membership.organization_id)
    .is("barcode", null)
    .select("id, brand, name")
    .maybeSingle();
  if (error) {
    const existing =
      error.code === "23505"
        ? await findProductByBarcode(
            supabase,
            membership.organization_id,
            barcode,
          )
        : null;
    return existing
      ? {
          status: "error",
          message: `That barcode already belongs to ${existing.label}.`,
          existing,
        }
      : { status: "error", message: "Could not save the barcode." };
  }
  if (!data)
    return {
      status: "error",
      message: "That product already has a barcode. Scan the bottle again.",
    };

  revalidateWorkspace();
  return {
    status: "success",
    message: `Barcode saved to ${data.brand} ${data.name}.`,
    productId: data.id,
  };
}
