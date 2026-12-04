import { Archive, ChevronUp } from "lucide-react";
import Link from "next/link";

import { archiveCocktail } from "@/app/cocktails/actions";
import {
  CocktailEditForm,
  RecipeLineForm,
  type Ingredient,
  type Product,
} from "@/app/cocktails/cocktail-forms";
import { InstructionsBox } from "@/app/cocktails/instructions-box";
import { RemoveLineForm } from "@/app/cocktails/remove-line-form";
import { CatalogImage } from "@/app/inventory/catalog-image";
import { renderQuantity } from "@/components/quantity";
import type { VolumeUnitPreference } from "@/domain/units";
import { getDefaultCatalogImage } from "@/lib/catalog-images";

const ruleLabels = {
  any_product: "Any available brand",
  prefer_product: "Prefer",
  require_product: "Require",
} as const;

type Cocktail = {
  id: string;
  name: string;
  description: string | null;
  instructions: string;
  glassware: string | null;
  garnish: string | null;
  image_path: string | null;
  image_url: string | null;
};
type Line = {
  id: string;
  cocktail_id: string;
  ingredient_id: string;
  preferred_product_id: string | null;
  selection_policy: keyof typeof ruleLabels;
  quantity_in_base_unit: number | string;
  notes: string | null;
};
/** One recipe in full: photo, steps, ingredients and the editing sections. */
export function RecipeCard({
  cocktail,
  recipe,
  ingredientMap,
  productMap,
  ingredients,
  products,
  canManage,
  volumeUnit,
  organizationId,
  collapseHref,
}: {
  cocktail: Cocktail;
  recipe: Line[];
  ingredientMap: Map<string, Ingredient>;
  productMap: Map<string, Product>;
  ingredients: Ingredient[];
  products: Product[];
  canManage: boolean;
  volumeUnit: VolumeUnitPreference;
  organizationId: string;
  collapseHref: string;
}) {
  return (
    <article className="overflow-hidden rounded-2xl border border-primary bg-surface ring-2 ring-primary/20">
      <div className="grid lg:grid-cols-[260px_1fr]">
        <div className="border-b border-border-subtle p-4 lg:border-b-0 lg:border-r">
          <CatalogImage
            alt={`${cocktail.name} cocktail`}
            aspect="portrait"
            canUpload={canManage}
            currentPath={cocktail.image_path}
            entityId={cocktail.id}
            entityType="cocktails"
            fallbackUrl={getDefaultCatalogImage("cocktail", cocktail.name)}
            imageUrl={cocktail.image_url}
            organizationId={organizationId}
          />
        </div>
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">{cocktail.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {cocktail.description || "No description yet"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Link
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
                href={collapseHref}
                scroll={false}
              >
                <ChevronUp size={15} /> Collapse
              </Link>
              {canManage ? (
                <form action={archiveCocktail}>
                  <input name="id" type="hidden" value={cocktail.id} />
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-danger-soft hover:text-danger"
                    title="Archive cocktail"
                  >
                    <Archive size={15} /> Archive
                  </button>
                </form>
              ) : null}
            </div>
          </div>
          <InstructionsBox text={cocktail.instructions} />
          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Recipe
            </h3>
            {recipe.length === 0 ? (
              <p className="mt-3 rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">
                This cocktail needs ingredients before availability can be
                calculated.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border-subtle">
                {recipe.map((line) => {
                  const ingredient = ingredientMap.get(line.ingredient_id);
                  const product = line.preferred_product_id
                    ? productMap.get(line.preferred_product_id)
                    : undefined;
                  return (
                    <li
                      className="flex items-center justify-between gap-4 py-3"
                      key={line.id}
                    >
                      <div>
                        <p className="text-sm font-semibold">
                          {renderQuantity(
                            Number(line.quantity_in_base_unit),
                            ingredient?.base_unit,
                            volumeUnit,
                          )}{" "}
                          {ingredient?.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {ruleLabels[line.selection_policy]}
                          {product ? ` ${product.brand} ${product.name}` : ""}
                          {line.notes ? ` · ${line.notes}` : ""}
                        </p>
                      </div>
                      {canManage ? <RemoveLineForm id={line.id} /> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {canManage ? (
            <div className="mt-5">
              <details className="rounded-xl border border-border">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-secondary">
                  Add ingredient
                </summary>
                <div className="border-t border-border-subtle p-4">
                  <RecipeLineForm
                    cocktailId={cocktail.id}
                    ingredients={ingredients}
                    products={products}
                  />
                </div>
              </details>
              <details className="mt-3 rounded-xl border border-border">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-secondary">
                  Edit cocktail details
                </summary>
                <div className="border-t border-border-subtle p-4">
                  <CocktailEditForm cocktail={cocktail} />
                </div>
              </details>
            </div>
          ) : (
            <p className="mt-5 text-sm text-muted-foreground">
              Only owners and managers can edit recipes.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
