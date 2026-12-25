import { ChevronDown, History, Martini, PackageSearch } from "lucide-react";
import Link from "next/link";

import { CatalogImage } from "@/app/inventory/catalog-image";
import { MakeDrinkForm } from "@/app/service/make-drink-form";
import { DirectMenu, type DirectProduct } from "@/app/service/direct-menu";
import { ServiceMenu } from "@/app/service/service-menu";
import { ServiceTabs } from "@/app/service/service-tabs";
import { fetchAll } from "@/data/paginate";
import { findGlass } from "@/domain/glassware";
import { getVolumeUnit } from "@/data/volume-unit";
import { requireWorkspace } from "@/data/workspace";
import { PageHeader } from "@/components/page-header";
import { WorkspaceNav } from "@/components/workspace-nav";
import { calculateCocktailAvailability } from "@/domain/availability";
import { GlassIcon } from "@/components/glass-icon";
import { renderQuantity } from "@/components/quantity";
import { servingGroup, servingsFor, type ServingGroup } from "@/domain/serving";
import { getDefaultCatalogImage } from "@/lib/catalog-images";
import { getInventoryIcon } from "@/lib/ingredient-icons";

export default async function ServicePage() {
  const { supabase, membership, location } = await requireWorkspace();
  const volumeUnit = await getVolumeUnit();

  const [
    cocktailsResult,
    recipeResult,
    ingredientsResult,
    productsResult,
    balancesResult,
    settingsResult,
    historyResult,
  ] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("cocktails")
        .select(
          "id, name, description, instructions, glassware, garnish, image_path, image_url",
        )
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
        .order("name")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("cocktail_ingredients")
        .select(
          "id, cocktail_id, ingredient_id, preferred_product_id, selection_policy, quantity_in_base_unit",
        )
        .eq("organization_id", membership.organization_id)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("ingredients")
        .select("id, name, category, base_unit, is_active")
        .eq("organization_id", membership.organization_id)
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("inventory_products")
        .select(
          "id, ingredient_id, brand, name, bottle_size, image_path, image_url",
        )
        .eq("organization_id", membership.organization_id)
        .eq("is_active", true)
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
        .select(
          "inventory_product_id, is_available, reorder_point, target_stock",
        )
        .eq("location_id", location.id)
        .order("inventory_product_id")
        .range(from, to),
    ),
    supabase
      .from("cocktail_productions")
      .select("id, cocktail_name, quantity, created_at")
      .eq("location_id", location.id)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  if (
    [
      cocktailsResult,
      recipeResult,
      ingredientsResult,
      productsResult,
      balancesResult,
      settingsResult,
      historyResult,
    ].some((result) => result.error)
  )
    throw new Error("Unable to load service data. Please try again.");
  const ingredients = new Map(
    (ingredientsResult.data ?? []).map((item) => [item.id, item]),
  );
  const balances = new Map(
    (balancesResult.data ?? []).map((item) => [
      item.inventory_product_id,
      Number(item.quantity),
    ]),
  );
  const settings = new Map(
    (settingsResult.data ?? []).map((item) => [
      item.inventory_product_id,
      item.is_available,
    ]),
  );
  // How full each bottle is relative to its stock target, and whether it is at
  // or below its reorder point. Used for the small level bars on product chips.
  const levels = new Map(
    (settingsResult.data ?? []).map((item) => {
      const quantity = balances.get(item.inventory_product_id) ?? 0;
      const target = Number(item.target_stock ?? 0);
      const reorder = Number(item.reorder_point ?? 0);
      return [
        item.inventory_product_id,
        {
          percent:
            target > 0
              ? Math.max(
                  0,
                  Math.min(100, Math.round((quantity / target) * 100)),
                )
              : null,
          low: reorder > 0 && quantity <= reorder,
        },
      ] as const;
    }),
  );
  const stock = (productsResult.data ?? []).map((product) => ({
    id: product.id,
    ingredientId: product.ingredient_id,
    label: `${product.brand} ${product.name}`,
    quantity: balances.get(product.id) ?? 0,
    isAvailable:
      (settings.get(product.id) ?? false) &&
      (ingredients.get(product.ingredient_id)?.is_active ?? false),
  }));
  const cocktails = (cocktailsResult.data ?? [])
    .map((cocktail) => {
      const recipe = (recipeResult.data ?? [])
        .filter((line) => line.cocktail_id === cocktail.id)
        .flatMap((line) => {
          const ingredient = ingredients.get(line.ingredient_id);
          return ingredient
            ? [
                {
                  lineId: line.id,
                  ingredientId: ingredient.id,
                  ingredientName: ingredient.name,
                  unit: ingredient.base_unit,
                  required: Number(line.quantity_in_base_unit),
                  selectionPolicy: line.selection_policy,
                  preferredProductId: line.preferred_product_id,
                },
              ]
            : [];
        });
      return {
        ...cocktail,
        availability: calculateCocktailAvailability(recipe, stock),
      };
    })
    .sort(
      (left, right) =>
        Number(right.availability.canMake) -
          Number(left.availability.canMake) ||
        left.name.localeCompare(right.name),
    );
  // Anything in stock can be served on its own, apart from syrups and the like.
  const directProducts = (group: ServingGroup): DirectProduct[] =>
    (productsResult.data ?? [])
      .flatMap((product) => {
        const ingredient = ingredients.get(product.ingredient_id);
        const quantity = balances.get(product.id) ?? 0;
        if (
          !ingredient?.is_active ||
          !settings.get(product.id) ||
          quantity <= 0 ||
          servingGroup(ingredient.category, ingredient.base_unit) !== group
        )
          return [];
        return [
          {
            id: product.id,
            label: `${product.brand} ${product.name}`,
            ingredient: ingredient.name,
            baseUnit: ingredient.base_unit,
            stock: quantity,
            servings: servingsFor({
              category: ingredient.category,
              baseUnit: ingredient.base_unit,
              bottleSize:
                product.bottle_size === null
                  ? null
                  : Number(product.bottle_size),
            }),
            icon: getInventoryIcon(ingredient.name, ingredient.category),
            imagePath: product.image_path,
            imageUrl: product.image_url,
          },
        ];
      })
      .sort((left, right) => left.label.localeCompare(right.label));
  const shots = directProducts("shots");
  const glasses = directProducts("glasses");
  const availableCount = cocktails.filter(
    (cocktail) => cocktail.availability.canMake,
  ).length;

  return (
    <main className="min-h-screen bg-background text-foreground">
      <WorkspaceNav />
      <PageHeader
        title="Service"
        role={membership.role}
        badge={
          cocktails.length > 0 ? (
            <span className="inline-flex h-9 items-center rounded-full bg-success-soft px-3.5 text-sm font-medium text-success">
              {availableCount} of {cocktails.length} cocktails available
            </span>
          ) : undefined
        }
      />
      <div className="mx-auto max-w-7xl px-6 py-5">
        <p className="text-sm font-medium text-accent-strong">Live menu</p>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-[-0.03em]">
          What can we serve?
        </h1>
        <p className="mt-1 max-w-4xl text-sm text-muted-foreground">
          Make a cocktail, pour a shot, or hand over a can or a glass.
          Everything served comes off the stock at {location.name}.
        </p>
        <ServiceTabs
          first={
            cocktails.length > 0 || shots.length + glasses.length === 0
              ? "cocktails"
              : shots.length > 0
                ? "shots"
                : "glasses"
          }
          tabs={[
            {
              id: "cocktails",
              label: "Cocktails",
              count: cocktails.length,
              content:
                cocktails.length === 0 ? (
                  <div className="mt-8 rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
                    <Martini
                      className="mx-auto text-muted-foreground"
                      size={30}
                    />
                    <h2 className="mt-4 font-semibold">
                      No cocktails on the menu
                    </h2>
                    <Link
                      className="mt-3 inline-block text-sm font-semibold text-accent-strong"
                      href="/cocktails"
                    >
                      Create a cocktail →
                    </Link>
                  </div>
                ) : (
                  <ServiceMenu
                    drinks={cocktails.map((cocktail) => {
                      return {
                        id: cocktail.id,
                        name: cocktail.name,
                        canMake: cocktail.availability.canMake,
                        maxServings: cocktail.availability.maxServings,
                        missing:
                          cocktail.availability.lines.find(
                            (line) => !line.canMake,
                          )?.ingredientName ?? null,
                        baseSpirits: cocktail.availability.lines.flatMap(
                          (line) => {
                            const ingredient = ingredients.get(
                              line.ingredientId,
                            );
                            return ingredient &&
                              /^spirits?$/i.test(ingredient.category.trim())
                              ? [{ id: ingredient.id, name: ingredient.name }]
                              : [];
                          },
                        ),
                        searchText: [
                          cocktail.name,
                          cocktail.description,
                          ...cocktail.availability.lines.flatMap((line) => [
                            line.ingredientName,
                            ...line.products.map((product) => product.label),
                          ]),
                        ]
                          .filter(Boolean)
                          .join(" "),
                        image: (
                          <CatalogImage
                            alt={`${cocktail.name} cocktail`}
                            aspect="landscape"
                            canUpload={false}
                            currentPath={cocktail.image_path}
                            entityId={cocktail.id}
                            entityType="cocktails"
                            fallbackUrl={getDefaultCatalogImage(
                              "cocktail",
                              cocktail.name,
                            )}
                            imageUrl={cocktail.image_url}
                            organizationId={membership.organization_id}
                          />
                        ),
                        details: (
                          <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                            <div className="border-t border-border-subtle px-5 py-4 lg:border-r">
                              <p className="text-sm text-muted-foreground">
                                {cocktail.description ||
                                  [cocktail.glassware, cocktail.garnish]
                                    .filter(Boolean)
                                    .join(" · ") ||
                                  "Recipe-defined cocktail"}
                              </p>
                              <p className="mt-3 whitespace-pre-line text-sm text-secondary">
                                {cocktail.instructions}
                              </p>
                              {cocktail.glassware ? (
                                <p className="mt-3 flex items-center gap-3 text-sm">
                                  <GlassIcon
                                    className="shrink-0 text-secondary"
                                    glass={findGlass(cocktail.glassware)}
                                    height={40}
                                  />
                                  <span>
                                    <span className="block font-semibold">
                                      {findGlass(cocktail.glassware)?.name ??
                                        cocktail.glassware}
                                    </span>
                                    {cocktail.garnish ? (
                                      <span className="block text-xs text-muted-foreground">
                                        Garnish: {cocktail.garnish}
                                      </span>
                                    ) : null}
                                  </span>
                                </p>
                              ) : null}
                              <p
                                className={`mt-3 text-xs font-semibold ${cocktail.availability.canMake ? "text-success" : "text-warning"}`}
                              >
                                {cocktail.availability.canMake
                                  ? `${cocktail.availability.maxServings} serving${cocktail.availability.maxServings === 1 ? "" : "s"} possible`
                                  : "Cannot make right now"}
                              </p>
                            </div>
                            <div>
                              <div className="divide-y divide-border-subtle px-5 lg:border-t lg:border-border-subtle">
                                {cocktail.availability.lines.length === 0 ? (
                                  <p className="py-5 text-sm text-warning">
                                    Recipe has no ingredients.
                                  </p>
                                ) : (
                                  cocktail.availability.lines.map((line) => (
                                    <div className="py-4" key={line.lineId}>
                                      <div className="flex items-center justify-between gap-3">
                                        <p className="text-sm font-semibold">
                                          {renderQuantity(
                                            line.required,
                                            line.unit,
                                            volumeUnit,
                                          )}{" "}
                                          {line.ingredientName}
                                        </p>
                                        <span
                                          className={`text-xs font-semibold ${line.canMake ? "text-success" : "text-danger"}`}
                                        >
                                          {renderQuantity(
                                            line.available,
                                            line.unit,
                                            volumeUnit,
                                          )}{" "}
                                          across eligible products
                                        </span>
                                      </div>
                                      {line.products.length ? (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                          {line.products.map(
                                            (product, index) => (
                                              <span
                                                className={`rounded-full px-2.5 py-1 text-xs ${index === 0 && line.preferredProductId === product.id ? "bg-accent-soft text-accent-strong" : "bg-surface-subtle text-secondary"}`}
                                                key={product.id}
                                              >
                                                {product.label} ·{" "}
                                                {renderQuantity(
                                                  product.quantity,
                                                  line.unit,
                                                  volumeUnit,
                                                )}
                                                {index === 0 &&
                                                line.preferredProductId ===
                                                  product.id
                                                  ? " · preferred"
                                                  : ""}
                                                {levels.get(product.id)
                                                  ?.percent != null ? (
                                                  <span
                                                    aria-hidden="true"
                                                    className="ml-2 inline-block h-1.5 w-9 overflow-hidden rounded-full bg-border align-middle"
                                                    title={`${levels.get(product.id)?.percent}% of target stock`}
                                                  >
                                                    <span
                                                      className={`block h-full rounded-full ${levels.get(product.id)?.low ? "bg-warning" : "bg-success"}`}
                                                      style={{
                                                        width: `${levels.get(product.id)?.percent}%`,
                                                      }}
                                                    />
                                                  </span>
                                                ) : null}
                                              </span>
                                            ),
                                          )}
                                        </div>
                                      ) : (
                                        <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
                                          <PackageSearch size={14} />
                                          No eligible product in stock
                                        </p>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                              {cocktail.availability.canMake ? (
                                <MakeDrinkForm
                                  requestId={crypto.randomUUID()}
                                  cocktailId={cocktail.id}
                                  lines={cocktail.availability.lines}
                                  locationId={location.id}
                                  maxServings={
                                    cocktail.availability.maxServings
                                  }
                                />
                              ) : null}
                            </div>
                          </div>
                        ),
                      };
                    })}
                  />
                ),
            },
            {
              id: "shots",
              label: "Shots",
              count: shots.length,
              content: (
                <DirectMenu
                  empty="No spirits or liqueurs in stock. Add stock on the Inventory page and they appear here."
                  locationId={location.id}
                  organizationId={membership.organization_id}
                  products={shots}
                  title="Shots"
                />
              ),
            },
            {
              id: "glasses",
              label: "Cans & glasses",
              count: glasses.length,
              content: (
                <DirectMenu
                  empty="No sodas, energy drinks, juice, beer or wine in stock. Add stock on the Inventory page and they appear here."
                  locationId={location.id}
                  organizationId={membership.organization_id}
                  products={glasses}
                  title="Cans & glasses"
                />
              ),
            },
          ]}
        />
        {(historyResult.data ?? []).length > 0 ? (
          <section className="mt-8 overflow-hidden rounded-2xl border border-border bg-surface">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-4 [&::-webkit-details-marker]:hidden">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <History size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">Recent production</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    The latest drinks recorded at {location.name}.
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  size={20}
                />
              </summary>
              <div className="border-t border-border-subtle">
                <div className="divide-y divide-border-subtle">
                  {(historyResult.data ?? []).map((production) => (
                    <div
                      className="flex items-center justify-between px-6 py-4 text-sm"
                      key={production.id}
                    >
                      <div>
                        <p className="font-semibold">
                          {production.cocktail_name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Date(production.created_at).toLocaleString(
                            "en-US",
                            {
                              timeZone: location.timezone,
                            },
                          )}
                        </p>
                      </div>
                      <span className="rounded-full bg-surface-subtle px-3 py-1 text-xs font-semibold">
                        × {production.quantity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </details>
          </section>
        ) : null}
      </div>
    </main>
  );
}
