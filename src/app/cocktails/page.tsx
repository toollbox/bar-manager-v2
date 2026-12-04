import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Martini,
} from "lucide-react";
import Link from "next/link";
import { z } from "zod";

import { restoreCocktail } from "@/app/cocktails/actions";
import { CocktailCreateForm } from "@/app/cocktails/cocktail-forms";
import { RecipeCard } from "@/app/cocktails/recipe-card";
import {
  cleanSearch,
  fold,
  pageWindow,
  RECIPES_PER_PAGE,
  recipesHref,
  searchTerms,
} from "@/app/cocktails/recipe-query";
import { RecipeSearch } from "@/app/cocktails/recipe-search";
import { ScrollOnMount } from "@/app/cocktails/scroll-on-mount";
import { CatalogImage } from "@/app/inventory/catalog-image";
import { PageHeader } from "@/components/page-header";
import { WorkspaceNav } from "@/components/workspace-nav";
import { fetchAll } from "@/data/paginate";
import { getVolumeUnit } from "@/data/volume-unit";
import { requireWorkspace } from "@/data/workspace";
import { getDefaultCatalogImage } from "@/lib/catalog-images";

type Supabase = Awaited<ReturnType<typeof requireWorkspace>>["supabase"];
type Hit = { id: string; name: string };

const one = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;

/** Every active recipe (id and name) matching all the search words, A to Z. */
async function findRecipes(
  supabase: Supabase,
  organizationId: string,
  terms: string[],
  ingredients: { id: string; name: string }[],
  products: { ingredient_id: string; brand: string; name: string }[],
) {
  const sorted = (hits: Iterable<Hit>) =>
    [...hits].sort(
      (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );

  if (terms.length === 0) {
    const all = await fetchAll<Hit>((from, to) =>
      supabase
        .from("cocktails")
        .select("id, name")
        .eq("organization_id", organizationId)
        .eq("is_active", true)
        .order("name")
        .order("id")
        .range(from, to),
    );
    if (all.error) throw new Error("Unable to load recipes.");
    return all.data;
  }

  // One word matches a recipe's name, description or glass, or any ingredient
  // (or brand of one) in its recipe.
  async function matching(term: string) {
    const folded = fold(term);
    const ingredientIds = new Set(
      ingredients.filter((i) => fold(i.name).includes(folded)).map((i) => i.id),
    );
    for (const product of products)
      if (fold(`${product.brand} ${product.name}`).includes(folded))
        ingredientIds.add(product.ingredient_id);
    const ids = [...ingredientIds].slice(0, 300);
    const [text, byIngredient] = await Promise.all([
      fetchAll<Hit>((from, to) =>
        supabase
          .from("cocktails")
          .select("id, name")
          .eq("organization_id", organizationId)
          .eq("is_active", true)
          .or(
            `name.ilike.%${term}%,description.ilike.%${term}%,glassware.ilike.%${term}%`,
          )
          .order("id")
          .range(from, to),
      ),
      ids.length === 0
        ? Promise.resolve({ data: [] as Hit[], error: null })
        : fetchAll<Hit>((from, to) =>
            supabase
              .from("cocktails")
              .select("id, name, cocktail_ingredients!inner(ingredient_id)")
              .eq("organization_id", organizationId)
              .eq("is_active", true)
              .in("cocktail_ingredients.ingredient_id", ids)
              .order("id")
              .range(from, to),
          ),
    ]);
    if (text.error || byIngredient.error)
      throw new Error("Unable to search recipes.");
    return new Map(
      [...text.data, ...byIngredient.data].map(
        (hit) => [hit.id, { id: hit.id, name: hit.name }] as const,
      ),
    );
  }

  let result = new Map<string, Hit>();
  for (const [index, term] of terms.entries()) {
    const hits = await matching(term);
    result =
      index === 0 ? hits : new Map([...result].filter(([id]) => hits.has(id)));
    if (result.size === 0) break;
  }
  return sorted(result.values());
}

export default async function CocktailsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase, membership } = await requireWorkspace();
  const volumeUnit = await getVolumeUnit();
  const params = await searchParams;
  const q = cleanSearch(one(params.q));
  const terms = searchTerms(q);
  const requestedPage = Number.parseInt(one(params.page) ?? "1", 10);
  const openParam = z.uuid().safeParse(one(params.open));
  const organizationId = membership.organization_id;

  const [archivedResult, ingredientsResult, productsResult] = await Promise.all(
    [
      fetchAll((from, to) =>
        supabase
          .from("cocktails")
          .select("id, name, description, glassware")
          .eq("organization_id", organizationId)
          .eq("is_active", false)
          .order("name")
          .order("id")
          .range(from, to),
      ),
      fetchAll((from, to) =>
        supabase
          .from("ingredients")
          .select("id, name, base_unit, default_unit, is_active")
          .eq("organization_id", organizationId)
          .order("name")
          .order("id")
          .range(from, to),
      ),
      fetchAll((from, to) =>
        supabase
          .from("inventory_products")
          .select("id, ingredient_id, brand, name, is_active")
          .eq("organization_id", organizationId)
          .order("brand")
          .order("id")
          .range(from, to),
      ),
    ],
  );
  if (archivedResult.error || ingredientsResult.error || productsResult.error)
    throw new Error("Unable to load recipes.");
  const archived = archivedResult.data;
  const allIngredients = ingredientsResult.data;
  const allProducts = productsResult.data;

  // Only the recipes on this page are loaded in full.
  const hits = await findRecipes(
    supabase,
    organizationId,
    terms,
    allIngredients,
    allProducts,
  );
  // A link to a recipe without a page number lands on the page that holds it.
  const openIndex = openParam.success
    ? hits.findIndex((hit) => hit.id === openParam.data)
    : -1;
  const win = pageWindow(
    hits.length,
    params.page === undefined && openIndex >= 0
      ? Math.floor(openIndex / RECIPES_PER_PAGE) + 1
      : requestedPage,
  );
  const pageIds = hits
    .slice(win.offset, win.offset + RECIPES_PER_PAGE)
    .map((hit) => hit.id);
  const [cocktailsResult, linesResult] =
    pageIds.length === 0
      ? [
          { data: [], error: null },
          { data: [], error: null },
        ]
      : await Promise.all([
          supabase
            .from("cocktails")
            .select(
              "id, name, description, instructions, glassware, garnish, image_path, image_url",
            )
            .eq("organization_id", organizationId)
            .in("id", pageIds),
          supabase
            .from("cocktail_ingredients")
            .select(
              "id, cocktail_id, ingredient_id, preferred_product_id, selection_policy, quantity_in_base_unit, notes",
            )
            .eq("organization_id", organizationId)
            .in("cocktail_id", pageIds)
            .order("created_at")
            .order("id"),
        ]);
  if (cocktailsResult.error || linesResult.error)
    throw new Error("Unable to load recipes.");
  const byId = new Map(cocktailsResult.data.map((item) => [item.id, item]));
  const cocktails = pageIds.flatMap((id) => byId.get(id) ?? []);
  const lines = linesResult.data;

  const ingredients = allIngredients.filter((item) => item.is_active);
  const products = allProducts.filter((item) => item.is_active);
  const ingredientMap = new Map(allIngredients.map((item) => [item.id, item]));
  const productMap = new Map(allProducts.map((item) => [item.id, item]));
  const canManage =
    membership.role === "owner" || membership.role === "manager";
  const openId =
    openParam.success && pageIds.includes(openParam.data)
      ? openParam.data
      : undefined;
  const here = { q, page: win.page };

  return (
    <main className="min-h-screen bg-background text-foreground">
      <WorkspaceNav />
      <PageHeader title="Cocktails & recipes" role={membership.role} />
      <div className="mx-auto max-w-7xl px-6 py-8">
        <div>
          <p className="text-sm font-medium text-accent-strong">Recipe book</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.035em]">
            Cocktail management
          </h1>
          <p className="mt-2 max-w-4xl text-muted-foreground">
            Your recipes, with the glass, steps and ingredients for each. Add a
            drink with its full recipe in one step.
          </p>
        </div>

        {canManage ? (
          <section className="mt-8 rounded-2xl border border-border bg-surface">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-6 [&::-webkit-details-marker]:hidden">
                <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-strong">
                  <Martini size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">Create a cocktail</h2>
                  <p className="text-sm text-muted-foreground">
                    Enter the drink and its whole recipe here, then create it in
                    one step.
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  size={20}
                />
              </summary>
              <div className="border-t border-border-subtle p-6">
                <CocktailCreateForm
                  ingredients={ingredients}
                  organizationId={organizationId}
                  products={products}
                />
              </div>
            </details>
          </section>
        ) : null}

        <section aria-label="Recipes" className="mt-5">
          <div className="rounded-2xl border border-border bg-surface p-4">
            <RecipeSearch defaultValue={q} />
            <p
              aria-live="polite"
              className="mt-3 text-xs text-muted-foreground"
            >
              {q
                ? `${hits.length} ${hits.length === 1 ? "recipe matches" : "recipes match"} “${q}”. `
                : hits.length > RECIPES_PER_PAGE
                  ? `Showing ${win.first}–${win.last} of ${hits.length} recipes. `
                  : `${hits.length} ${hits.length === 1 ? "recipe" : "recipes"}. `}
              Select a recipe to open it.
            </p>
          </div>

          {cocktails.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center">
              <Martini className="mx-auto text-muted-foreground" size={30} />
              <h2 className="mt-4 font-semibold">
                {q ? "No matching recipes" : "No cocktails yet"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {q
                  ? "Try a different word, or clear the search."
                  : "Create the first drink above."}
              </p>
            </div>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-3 min-[540px]:grid-cols-3 min-[700px]:grid-cols-4 min-[860px]:grid-cols-5 min-[1280px]:grid-cols-6">
              {cocktails.map((cocktail) => {
                const recipe = lines.filter(
                  (line) => line.cocktail_id === cocktail.id,
                );
                if (cocktail.id === openId)
                  return (
                    <li className="col-span-full" key={cocktail.id}>
                      <ScrollOnMount>
                        <RecipeCard
                          canManage={canManage}
                          cocktail={cocktail}
                          collapseHref={recipesHref(here)}
                          ingredientMap={ingredientMap}
                          ingredients={ingredients}
                          organizationId={organizationId}
                          productMap={productMap}
                          products={products}
                          recipe={recipe}
                          volumeUnit={volumeUnit}
                        />
                      </ScrollOnMount>
                    </li>
                  );
                return (
                  <li
                    className="overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-border-strong"
                    data-testid="recipe-tile"
                    key={cocktail.id}
                  >
                    <Link
                      className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                      href={recipesHref({ ...here, open: cocktail.id })}
                      scroll={false}
                    >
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
                        organizationId={organizationId}
                      />
                      <div className="px-3 pb-3 pt-2.5">
                        <h2 className="truncate font-semibold">
                          {cocktail.name}
                        </h2>
                        <p
                          className={`mt-0.5 truncate text-xs ${recipe.length === 0 ? "text-warning" : "text-muted-foreground"}`}
                        >
                          {recipe.length === 0
                            ? "Needs ingredients"
                            : [
                                cocktail.glassware,
                                `${recipe.length} ${recipe.length === 1 ? "ingredient" : "ingredients"}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}

          {win.pages > 1 ? (
            <nav
              aria-label="Recipe pages"
              className="mt-6 flex items-center justify-between gap-3"
            >
              {win.page > 1 ? (
                <Link
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-secondary hover:bg-surface-muted"
                  href={recipesHref({ q, page: win.page - 1 })}
                >
                  <ChevronLeft size={16} /> Previous
                </Link>
              ) : (
                <span />
              )}
              <p className="text-sm text-muted-foreground">
                Page {win.page} of {win.pages}
              </p>
              {win.page < win.pages ? (
                <Link
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-border bg-surface px-3.5 text-sm font-medium text-secondary hover:bg-surface-muted"
                  href={recipesHref({ q, page: win.page + 1 })}
                >
                  Next <ChevronRight size={16} />
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </section>

        {canManage && archived.length > 0 ? (
          <section className="mt-8 rounded-2xl border border-border bg-surface">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 p-6 [&::-webkit-details-marker]:hidden">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-secondary">
                  <Archive size={19} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold">Archived recipes</h2>
                  <p className="text-sm text-muted-foreground">
                    {archived.length} hidden from the menu and the Service
                    board. Restore one to bring it back with its recipe.
                  </p>
                </div>
                <ChevronDown
                  aria-hidden="true"
                  className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                  size={20}
                />
              </summary>
              <ul className="divide-y divide-border-subtle border-t border-border-subtle px-6">
                {archived.map((item) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                    key={item.id}
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{item.name}</p>
                      {item.description || item.glassware ? (
                        <p className="truncate text-xs text-muted-foreground">
                          {item.description || item.glassware}
                        </p>
                      ) : null}
                    </div>
                    <form action={restoreCocktail}>
                      <input name="id" type="hidden" value={item.id} />
                      <button className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-sm font-medium hover:bg-surface-subtle">
                        <ArchiveRestore size={16} /> Restore
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        ) : null}
      </div>
    </main>
  );
}
