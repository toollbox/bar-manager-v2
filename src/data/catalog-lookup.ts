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

/** Escapes `%`, `_` and `\\` so a name matches only itself in ilike. */
export function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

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
 * one with the same brand, name and variant, ignoring case. When editing, the
 * product itself (`exceptId`) does not count.
 */
export async function findExistingProduct(
  client: Client,
  organizationId: string,
  match: {
    barcode?: string;
    brand: string;
    name: string;
    variant?: string;
    exceptId?: string;
  },
) {
  if (match.barcode) {
    const byBarcode = await findProductByBarcode(
      client,
      organizationId,
      match.barcode,
    );
    if (byBarcode && byBarcode.id !== match.exceptId) return byBarcode;
  }
  let query = client
    .from("inventory_products")
    .select(productColumns)
    .eq("organization_id", organizationId)
    .ilike("brand", escapeLike(match.brand))
    .ilike("name", escapeLike(match.name));
  query = match.variant
    ? query.ilike("variant", escapeLike(match.variant))
    : query.is("variant", null);
  if (match.exceptId) query = query.neq("id", match.exceptId);
  const { data } = await query.maybeSingle();
  return data ? productRecord(data) : null;
}
