import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import type { ExistingRecord } from "@/app/inventory/actions";

type Client = SupabaseClient<Database>;

function productRecord(product: {
  id: string;
  brand: string;
  name: string;
  variant: string | null;
  is_active: boolean;
}): ExistingRecord {
  return {
    kind: "product",
    id: product.id,
    label: [product.brand, product.name, product.variant]
      .filter(Boolean)
      .join(" "),
    active: product.is_active,
  };
}

const productColumns = "id, brand, name, variant, is_active";

/** The product that already has this barcode in the workspace, if any. */
export async function findProductByBarcode(
  client: Client,
  organizationId: string,
  barcode: string,
) {
  const { data } = await client
    .from("inventory_products")
    .select(productColumns)
    .eq("organization_id", organizationId)
    .eq("barcode", barcode)
    .maybeSingle();
  return data ? productRecord(data) : null;
}

/**
 * The product a duplicate clashed with: the one holding the barcode, else the
 * one with the same brand, name and variant.
 */
export async function findExistingProduct(
  client: Client,
  organizationId: string,
  match: {
    barcode?: string;
    brand: string;
    name: string;
    variant?: string;
  },
) {
  if (match.barcode) {
    const byBarcode = await findProductByBarcode(
      client,
      organizationId,
      match.barcode,
    );
    if (byBarcode) return byBarcode;
  }
  let query = client
    .from("inventory_products")
    .select(productColumns)
    .eq("organization_id", organizationId)
    .eq("brand", match.brand)
    .eq("name", match.name);
  query = match.variant
    ? query.eq("variant", match.variant)
    : query.is("variant", null);
  const { data } = await query.maybeSingle();
  return data ? productRecord(data) : null;
}
