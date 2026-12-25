import {
  ArrowLeftRight,
  Boxes,
  ChevronDown,
  Citrus,
  CircleAlert,
  History,
  PackageCheck,
  Tags,
  Wine,
} from "lucide-react";

import {
  ActiveForm,
  IngredientEditForm,
  ProductEditForm,
} from "@/app/inventory/edit-forms";
import { CatalogImage } from "@/app/inventory/catalog-image";
import { OpenOnTarget } from "@/app/inventory/open-on-target";
import {
  IngredientForm,
  ProductForm,
  StockMovementForm,
} from "@/app/inventory/inventory-forms";
import { fetchAll } from "@/data/paginate";
import { getVolumeUnit } from "@/data/volume-unit";
import { requireWorkspace } from "@/data/workspace";
import { PageHeader } from "@/components/page-header";
import { WorkspaceNav } from "@/components/workspace-nav";
import { renderStock } from "@/components/quantity";
import { unitLabel } from "@/domain/units";
import { getInventoryPhoto } from "@/lib/catalog-images";
import {
  getDefaultIngredientIcon,
  getIngredientIcon,
} from "@/lib/ingredient-icons";
import { SearchableTable } from "./searchable-table";

export default async function InventoryPage() {
  const { supabase, membership, location, canManage } =
    await requireWorkspace();
  const volumeUnit = await getVolumeUnit();

  const [
    ingredientsResult,
    productsResult,
    balancesResult,
    settingsResult,
    movementsResult,
  ] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("ingredients")
        .select(
          "id, name, category, base_unit, default_unit, image_path, image_url, is_active",
        )
        .eq("organization_id", membership.organization_id)
        .order("name")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("inventory_products")
        .select(
          "id, ingredient_id, brand, name, variant, bottle_size, stock_unit, barcode, image_path, image_url, is_active",
        )
        .eq("organization_id", membership.organization_id)
        .order("brand")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("inventory_balances")
        .select("inventory_product_id, quantity")
        .eq("location_id", location.id)
        .order("inventory_product_id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("location_products")
        .select("inventory_product_id, reorder_point, target_stock")
        .eq("location_id", location.id)
        .order("inventory_product_id")
        .range(from, to),
    ),
    supabase
      .from("inventory_movements")
      .select(
        "id, inventory_product_id, movement_type, quantity_delta, notes, created_at",
      )
      .eq("location_id", location.id)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  if (
    [
      ingredientsResult,
      productsResult,
      balancesResult,
      settingsResult,
      movementsResult,
    ].some((result) => result.error)
  )
    throw new Error("Unable to load inventory data. Please try again.");
  const allIngredients = ingredientsResult.data ?? [];
  const categories = Array.from(
    new Set(allIngredients.map((ingredient) => ingredient.category)),
  );
  const ingredients = allIngredients.filter((item) => item.is_active);
  const allProducts = productsResult.data ?? [];
  const products = allProducts.filter((item) => item.is_active);
  const balances = new Map(
    (balancesResult.data ?? []).map((row) => [
      row.inventory_product_id,
      row.quantity,
    ]),
  );
  const settings = new Map(
    (settingsResult.data ?? []).map((row) => [row.inventory_product_id, row]),
  );
  const ingredientMap = new Map(allIngredients.map((item) => [item.id, item]));
  const rows = products.map((product) => {
    const quantity = balances.get(product.id) ?? 0;
    const productSettings = settings.get(product.id);
    return {
      ...product,
      quantity,
      reorderPoint: productSettings?.reorder_point ?? 0,
      targetStock: productSettings?.target_stock ?? 0,
      ingredient: ingredientMap.get(product.ingredient_id),
      lowStock:
        (productSettings?.reorder_point ?? 0) > 0 &&
        quantity <= (productSettings?.reorder_point ?? 0),
    };
  });
  const lowStockCount = rows.filter((row) => row.lowStock).length;
  const productMap = new Map(
    allProducts.map((product) => [product.id, product]),
  );
  const movementLabels: Record<string, string> = {
    opening_balance: "Opening balance",
    purchase: "Stock received",
    waste: "Waste",
    spill: "Spill",
    correction: "Correction",
    drink_production: "Drink production",
    transfer_in: "Transfer in",
    transfer_out: "Transfer out",
  };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <WorkspaceNav />
      <PageHeader title="Inventory" role={membership.role} />
      <OpenOnTarget />

      <div className="mx-auto max-w-7xl px-6 py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium text-accent-strong">Stock room</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.035em]">
              Branded inventory
            </h1>
            <p className="mt-2 max-w-4xl text-muted-foreground">
              Recipes use ingredients. Stock and consumption use the exact brand
              selected by the bartender.
            </p>
          </div>
          <div className="flex gap-2 text-sm">
            <span className="rounded-xl bg-surface px-3 py-2 ring-1 ring-border">
              {ingredients.length} ingredients
            </span>
            <span className="rounded-xl bg-surface px-3 py-2 ring-1 ring-border">
              {products.length} products
            </span>
          </div>
        </div>

        {canManage ? (
          <section className="mt-8 grid items-start gap-6 lg:grid-cols-2">
            <article className="rounded-2xl border border-border bg-surface">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-6 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-10 place-items-center rounded-xl bg-surface-subtle">
                    <Boxes size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">Add Ingredient</h2>
                    <p className="text-sm text-muted-foreground">
                      Example: Vodka, Gin, Lime Juice
                    </p>
                  </div>
                  <ChevronDown
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    size={20}
                  />
                </summary>
                <div className="border-t border-border-subtle p-6">
                  <IngredientForm categories={categories} />
                </div>
              </details>
            </article>

            <article className="rounded-2xl border border-border bg-surface">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 p-6 [&::-webkit-details-marker]:hidden">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-strong">
                    <Tags size={19} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">Add Branded Product</h2>
                    <p className="text-sm text-muted-foreground">
                      Example: Smirnoff No. 21
                    </p>
                  </div>
                  <ChevronDown
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    size={20}
                  />
                </summary>
                <div className="border-t border-border-subtle p-6">
                  <ProductForm
                    ingredients={ingredients}
                    locationId={location.id}
                    organizationId={membership.organization_id}
                  />
                </div>
              </details>
            </article>
          </section>
        ) : null}

        {ingredients.length > 0 ? (
          <section className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface">
            <details className="group" id="ingredients-list">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <Citrus size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">Ingredients</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {ingredients.length} ingredients · What recipes call for,
                    such as Vodka or Lime Juice. Stock is tracked by brand in
                    the products list below.
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  size={20}
                />
              </summary>
              <div className="border-t border-border-subtle">
                <SearchableTable
                  head={
                    <tr>
                      <th className="px-6 py-3 font-semibold" scope="col">
                        Product
                      </th>
                      <th className="px-4 py-3 font-semibold" scope="col">
                        Category
                      </th>
                      <th className="px-4 py-3 font-semibold" scope="col">
                        Base unit
                      </th>
                    </tr>
                  }
                  label="Search ingredients"
                  noun="ingredients"
                  placeholder="Name or category…"
                  rows={ingredients.map((ingredient) => {
                    const icon = getIngredientIcon(ingredient.name);
                    const photo = getInventoryPhoto({
                      name: ingredient.name,
                    });
                    const drawn =
                      icon || photo
                        ? null
                        : getDefaultIngredientIcon(
                            ingredient.name,
                            ingredient.category,
                          );
                    return {
                      id: `ingredient-${ingredient.id}`,
                      text: `${ingredient.name} ${ingredient.category}`,
                      cells: (
                        <>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <CatalogImage
                                alt={`${ingredient.name} ingredient`}
                                canUpload={canManage}
                                compact
                                currentPath={ingredient.image_path}
                                entityId={ingredient.id}
                                entityType="ingredients"
                                fallbackLabel={drawn?.label}
                                fallbackUrl={
                                  icon ?? photo?.src ?? drawn?.src ?? ""
                                }
                                fit={icon || drawn ? "contain" : photo?.fit}
                                imageUrl={ingredient.image_url}
                                organizationId={membership.organization_id}
                              />
                              <div>
                                <p className="font-semibold">
                                  {ingredient.name}
                                </p>
                                {canManage ? (
                                  <IngredientEditForm
                                    ingredient={ingredient}
                                    categories={categories}
                                  />
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-secondary">
                            {ingredient.category}
                          </td>
                          <td className="px-4 py-4 text-muted-foreground">
                            {unitLabel(ingredient.default_unit)}
                          </td>
                        </>
                      ),
                    };
                  })}
                />
              </div>
            </details>
          </section>
        ) : null}

        <section className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface">
          <details className="group" id="products-list">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                <Wine size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Products at {location.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {rows.length} products · Opening stock and future movements
                  update these balances.
                </p>
              </div>
              {lowStockCount > 0 ? (
                <span className="flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1.5 text-xs font-semibold text-warning">
                  <CircleAlert size={14} /> {lowStockCount} low
                </span>
              ) : null}
              <ChevronDown
                aria-hidden="true"
                className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                size={20}
              />
            </summary>
            <div className="border-t border-border-subtle">
              {rows.length === 0 ? (
                <div className="grid place-items-center px-6 py-16 text-center">
                  <span className="grid size-12 place-items-center rounded-2xl bg-surface-subtle text-muted-foreground">
                    <PackageCheck size={22} />
                  </span>
                  <h3 className="mt-4 font-semibold">
                    No branded products yet
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    Create an ingredient above, then add the specific bottle or
                    product you stock.
                  </p>
                </div>
              ) : (
                <SearchableTable
                  head={
                    <tr>
                      <th className="px-6 py-3 font-semibold">Product</th>
                      <th className="px-4 py-3 font-semibold">Ingredient</th>
                      <th className="px-4 py-3 font-semibold">On hand</th>
                      <th className="px-4 py-3 font-semibold">Reorder at</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  }
                  label="Search products"
                  noun="products"
                  placeholder="Brand, name, ingredient, or barcode…"
                  rows={rows.map((row) => {
                    const photo = getInventoryPhoto({
                      name: row.name,
                      brand: row.brand,
                      ingredientName: row.ingredient?.name,
                    });
                    // A photo of this very bottle wins; otherwise show the
                    // ingredient's icon, not a photo of another brand.
                    const icon =
                      photo && !photo.isIngredientReference
                        ? null
                        : getIngredientIcon(row.ingredient?.name ?? "");
                    const drawn =
                      icon || photo
                        ? null
                        : getDefaultIngredientIcon(
                            row.ingredient?.name ?? "",
                            row.ingredient?.category,
                          );
                    return {
                      id: `product-${row.id}`,
                      text: [
                        row.brand,
                        row.name,
                        row.variant,
                        row.ingredient?.name,
                        row.ingredient?.category,
                        row.barcode,
                      ]
                        .filter(Boolean)
                        .join(" "),
                      cells: (
                        <>
                          <td className="px-6 py-4">
                            {/* On a phone the picture goes above the details, and the
                                two fill the screen; the other columns scroll. */}
                            <div className="flex w-[calc(100vw-6.25rem)] flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
                              <CatalogImage
                                alt={`${row.brand} ${row.name}`}
                                canUpload={canManage}
                                compact
                                currentPath={row.image_path}
                                entityId={row.id}
                                entityType="products"
                                fallbackLabel={drawn?.label}
                                fallbackUrl={
                                  icon ?? photo?.src ?? drawn?.src ?? ""
                                }
                                fit={icon || drawn ? "contain" : photo?.fit}
                                imageUrl={row.image_url}
                                organizationId={membership.organization_id}
                              />
                              <div>
                                <p className="font-semibold">
                                  {row.brand} {row.name}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  {row.bottle_size
                                    ? renderStock(
                                        row.bottle_size,
                                        row.ingredient?.base_unit ?? "each",
                                        row.stock_unit,
                                        volumeUnit,
                                      )
                                    : "Size not set"}
                                </p>
                                {!row.image_path &&
                                !row.image_url &&
                                !icon &&
                                photo?.isIngredientReference ? (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    Ingredient reference photo
                                  </p>
                                ) : null}
                                {canManage ? (
                                  <ProductEditForm
                                    baseUnit={
                                      row.ingredient?.base_unit ?? "each"
                                    }
                                    locationId={location.id}
                                    product={row}
                                  />
                                ) : null}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-secondary">
                            {row.ingredient?.name ?? "Unknown"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 font-semibold">
                            {renderStock(
                              row.quantity,
                              row.ingredient?.base_unit ?? "each",
                              row.stock_unit,
                              volumeUnit,
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">
                            {renderStock(
                              row.reorderPoint,
                              row.ingredient?.base_unit ?? "each",
                              row.stock_unit,
                              volumeUnit,
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${row.lowStock ? "bg-warning-soft text-warning" : row.quantity > 0 ? "bg-success-soft text-success" : "bg-surface-muted text-muted-foreground"}`}
                            >
                              {row.lowStock
                                ? "Low stock"
                                : row.quantity > 0
                                  ? "In stock"
                                  : "Out of stock"}
                            </span>
                          </td>
                        </>
                      ),
                    };
                  })}
                />
              )}
            </div>
          </details>
        </section>

        {canManage ? (
          <section
            className="mt-8 scroll-mt-24 overflow-hidden rounded-2xl border border-border bg-surface"
            id="stock-movement"
          >
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <ArrowLeftRight size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">Record a stock movement</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Receive deliveries, record losses, or reconcile a physical
                    count.
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  size={20}
                />
              </summary>
              <div className="border-t border-border-subtle p-6">
                <StockMovementForm
                  locationId={location.id}
                  products={rows.map((row) => ({
                    id: row.id,
                    label: `${row.brand} ${row.name}`,
                    unit: row.ingredient?.base_unit ?? "each",
                    quantity: row.quantity,
                    stockUnit: row.stock_unit,
                    barcode: row.barcode,
                  }))}
                />
              </div>
            </details>
          </section>
        ) : null}

        <section className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                <History size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">Recent movement history</h2>
                <p className="text-sm text-muted-foreground">
                  An immutable audit trail of stock changes.
                </p>
              </div>
              <ChevronDown
                aria-hidden="true"
                className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                size={20}
              />
            </summary>
            <div className="border-t border-border-subtle">
              {(movementsResult.data ?? []).length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                  No movements recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {(movementsResult.data ?? []).map((movement) => {
                    const product = productMap.get(
                      movement.inventory_product_id,
                    );
                    const ingredient = product
                      ? ingredientMap.get(product.ingredient_id)
                      : undefined;
                    const positive = movement.quantity_delta > 0;
                    return (
                      <div
                        className="grid gap-2 px-6 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-center sm:gap-8"
                        key={movement.id}
                      >
                        <div>
                          <p className="text-sm font-semibold">
                            {product
                              ? `${product.brand} ${product.name}`
                              : "Unknown product"}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {movement.notes ||
                              movementLabels[movement.movement_type]}
                          </p>
                        </div>
                        <p
                          className={`text-sm font-semibold ${positive ? "text-success" : "text-danger"}`}
                        >
                          {positive ? "+" : ""}
                          {renderStock(
                            movement.quantity_delta,
                            ingredient?.base_unit ?? "each",
                            product?.stock_unit,
                            volumeUnit,
                          )}
                        </p>
                        <time
                          className="text-xs text-muted-foreground"
                          dateTime={movement.created_at}
                        >
                          {new Intl.DateTimeFormat("en-US", {
                            timeZone: location.timezone,
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          }).format(new Date(movement.created_at))}
                        </time>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </details>
        </section>
        {canManage &&
        (allProducts.some((p) => !p.is_active) ||
          allIngredients.some((i) => !i.is_active)) ? (
          <section
            className="mt-8 scroll-mt-24 rounded-2xl border border-border bg-surface p-6"
            id="archived-catalog"
          >
            <h2 className="font-semibold">Archived catalog</h2>
            {allIngredients
              .filter((i) => !i.is_active)
              .map((i) => (
                <div className="mt-3 text-sm" key={i.id}>
                  {i.name}
                  <ActiveForm active={false} entity="ingredients" id={i.id} />
                </div>
              ))}
            {allProducts
              .filter((p) => !p.is_active)
              .map((p) => (
                <div className="mt-3 text-sm" key={p.id}>
                  {p.brand} {p.name}
                  <ActiveForm
                    active={false}
                    entity="inventory_products"
                    id={p.id}
                  />
                </div>
              ))}
          </section>
        ) : null}
      </div>
    </main>
  );
}
