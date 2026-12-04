"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { GlasswarePicker } from "@/components/glassware-picker";
import { QuantityField } from "@/components/quantity-field";
import {
  checkImageFile,
  IMAGE_ACCEPT,
  uploadCatalogImage,
} from "@/lib/catalog-image-upload";
import { MAX_RECIPE_LINES } from "@/domain/cocktails";
import { resolveStockUnit } from "@/domain/units";

import { recipesHref } from "@/app/cocktails/recipe-query";
import {
  addRecipeLine,
  createCocktailWithRecipe,
  updateCocktail,
  type CocktailFormState,
} from "@/app/cocktails/actions";

const initialState: CocktailFormState = {};
const inputClass =
  "mt-1.5 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/10";

function Message({ state }: { state: CocktailFormState }) {
  if (!state.message) return null;
  return (
    <p
      aria-live="polite"
      className={`rounded-xl px-3.5 py-2.5 text-sm ${state.status === "success" ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}
    >
      {state.message}
    </p>
  );
}

type CocktailValues = {
  id?: string;
  name?: string;
  description?: string | null;
  instructions?: string;
  glassware?: string | null;
  garnish?: string | null;
  image_url?: string | null;
};

function Fields({ values = {} }: { values?: CocktailValues }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-secondary">
          Name
          <input
            className={inputClass}
            defaultValue={values.name}
            name="name"
            placeholder="Margarita"
            required
          />
        </label>
        <div className="text-sm font-medium text-secondary">
          Glassware
          <GlasswarePicker defaultValue={values.glassware} />
        </div>
      </div>
      <label className="block text-sm font-medium text-secondary">
        Short description
        <input
          className={inputClass}
          defaultValue={values.description ?? ""}
          maxLength={500}
          name="description"
          placeholder="Bright, tart, and refreshing"
        />
      </label>
      <label className="block text-sm font-medium text-secondary">
        Instructions
        <textarea
          className={inputClass}
          defaultValue={values.instructions}
          name="instructions"
          placeholder="Shake with ice and strain…"
          required
          rows={3}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-secondary">
          Garnish
          <input
            className={inputClass}
            defaultValue={values.garnish ?? ""}
            name="garnish"
            placeholder="Lime wheel"
          />
        </label>
        <label className="text-sm font-medium text-secondary">
          External image URL
          <input
            className={inputClass}
            defaultValue={values.image_url ?? ""}
            name="imageUrl"
            placeholder="https://…"
            type="url"
          />
        </label>
      </div>
    </>
  );
}

export function CocktailCreateForm({
  organizationId,
  ingredients,
  products,
}: {
  organizationId: string;
  ingredients: Ingredient[];
  products: Product[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  // Bumping the key clears the recipe rows after a successful save; the plain
  // fields are cleared by React when the form action finishes.
  const [formKey, setFormKey] = useState(0);
  const [state, action, pending] = useActionState(
    async (previous: CocktailFormState, formData: FormData) => {
      // The photo is not part of the form data (it is too big for a server
      // action); it is read here and uploaded once the cocktail has an id.
      const file = photo.current?.files?.[0];
      if (file) {
        const problem = checkImageFile(file);
        if (problem) return { status: "error" as const, message: problem };
      }
      const result = await createCocktailWithRecipe(previous, formData);
      if (result.status !== "success") return result;
      // Cleared only on success, so a mistake never wipes what was typed.
      formRef.current?.reset();
      setFormKey((key) => key + 1);
      let message = result.message;
      if (file && result.cocktailId) {
        const problem = await uploadCatalogImage({
          organizationId,
          entityType: "cocktails",
          entityId: result.cocktailId,
          file,
        });
        if (problem)
          message = `${message} The photo was not added (${problem.replace(/\.$/, "")}); add it from the card.`;
        router.refresh();
      }
      return { ...result, message };
    },
    initialState,
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        // Submitting through onSubmit (not the form's action attribute) stops
        // React from clearing the fields after an unsuccessful attempt.
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      ref={formRef}
    >
      <Fields />
      <label className="block text-sm font-medium text-secondary">
        Photo{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
        <input
          accept={IMAGE_ACCEPT}
          className={`${inputClass} file:mr-3 file:rounded-lg file:border-0 file:bg-surface-subtle file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-secondary`}
          ref={photo}
          type="file"
        />
        <span className="mt-1 block text-xs font-normal text-muted-foreground">
          JPG, PNG, WebP or AVIF, up to 5 MB. It is saved with the cocktail.
        </span>
      </label>
      <RecipeRows ingredients={ingredients} key={formKey} products={products} />
      {state.errors ? (
        <p className="text-sm text-danger">Check the cocktail details.</p>
      ) : null}
      <Message state={state} />
      {state.status === "success" && state.cocktailId ? (
        <Link
          className="inline-block text-sm font-semibold text-accent-strong underline"
          href={recipesHref({ open: state.cocktailId })}
          scroll={false}
        >
          Open its card
        </Link>
      ) : null}
      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
        disabled={pending || ingredients.length === 0}
      >
        <Plus size={17} />
        {pending ? "Creating…" : "Create cocktail"}
      </button>
    </form>
  );
}

/** The recipe part of the create form: one or more ingredient rows. */
function RecipeRows({
  ingredients,
  products,
}: {
  ingredients: Ingredient[];
  products: Product[];
}) {
  const [rows, setRows] = useState([0]);
  const nextKey = useRef(1);
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-secondary">Recipe</legend>
      {ingredients.length === 0 ? (
        <p className="rounded-xl bg-accent-soft px-3.5 py-2.5 text-sm text-accent-strong">
          Add ingredients in Inventory first, then build the recipe here.
        </p>
      ) : null}
      <input name="lineKeys" type="hidden" value={rows.join(",")} />
      {rows.map((key, index) => (
        <div className="rounded-xl bg-surface-muted p-4" key={key}>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-secondary">
              Ingredient {index + 1}
            </p>
            {rows.length > 1 ? (
              <button
                aria-label={`Remove ingredient ${index + 1}`}
                className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-subtle hover:text-danger"
                onClick={() =>
                  setRows((current) => current.filter((k) => k !== key))
                }
                type="button"
              >
                <Trash2 size={17} />
              </button>
            ) : null}
          </div>
          <RecipeLineFields
            ingredients={ingredients}
            products={products}
            startBlank
            suffix={String(key)}
          />
        </div>
      ))}
      <button
        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-subtle disabled:opacity-60"
        disabled={ingredients.length === 0 || rows.length >= MAX_RECIPE_LINES}
        onClick={() => setRows((current) => [...current, nextKey.current++])}
        type="button"
      >
        <Plus size={16} />
        Add another ingredient
      </button>
    </fieldset>
  );
}

export function CocktailEditForm({
  cocktail,
}: {
  cocktail: Required<Pick<CocktailValues, "id" | "name" | "instructions">> &
    CocktailValues;
}) {
  const action = useMemo(
    () => updateCocktail.bind(null, cocktail.id),
    [cocktail.id],
  );
  const [state, formAction, pending] = useActionState(action, initialState);
  return (
    <form action={formAction} className="space-y-4">
      <Fields values={cocktail} />
      {state.errors ? (
        <p className="text-sm text-danger">Check the cocktail details.</p>
      ) : null}
      <Message state={state} />
      <button
        className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        disabled={pending}
      >
        <Save size={16} />
        {pending ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

export type Ingredient = {
  id: string;
  name: string;
  base_unit: "ml" | "g" | "each";
  default_unit: string;
};
export type Product = {
  id: string;
  ingredient_id: string;
  brand: string;
  name: string;
};

/**
 * The fields of one recipe ingredient. With a suffix (the create form, which has
 * several rows) every field name ends in "-<suffix>"; without one (the add form)
 * the names are plain. A new row can start with no ingredient chosen.
 */
function RecipeLineFields({
  ingredients,
  products,
  suffix,
  startBlank = false,
}: {
  ingredients: Ingredient[];
  products: Product[];
  suffix?: string;
  startBlank?: boolean;
}) {
  const initialIngredient = startBlank ? "" : (ingredients[0]?.id ?? "");
  const [ingredientId, setIngredientId] = useState(initialIngredient);
  const [policy, setPolicy] = useState("any_product");
  const root = useRef<HTMLDivElement>(null);
  // The enclosing form resets itself after a successful save; reset our state too.
  useEffect(() => {
    const form = root.current?.closest("form");
    const reset = () => {
      setIngredientId(initialIngredient);
      setPolicy("any_product");
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initialIngredient]);
  const name = (base: string) =>
    suffix === undefined ? base : `${base}-${suffix}`;
  const matchingProducts = products.filter(
    (product) => product.ingredient_id === ingredientId,
  );
  const unit =
    ingredients.find((ingredient) => ingredient.id === ingredientId)
      ?.base_unit ?? "ml";
  return (
    <div className="space-y-3" ref={root}>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="text-xs font-semibold text-secondary">
          Ingredient
          <select
            className={`${inputClass} h-11`}
            name={name("ingredientId")}
            onChange={(event) => setIngredientId(event.target.value)}
            required
            value={ingredientId}
          >
            {startBlank ? <option value="">Select an ingredient</option> : null}
            {ingredients.map((ingredient) => (
              <option key={ingredient.id} value={ingredient.id}>
                {ingredient.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-secondary">
          Brand rule
          <select
            className={`${inputClass} h-11`}
            name={name("selectionPolicy")}
            onChange={(event) => setPolicy(event.target.value)}
            value={policy}
          >
            <option value="any_product">Any available brand</option>
            <option value="prefer_product">Prefer a brand</option>
            <option value="require_product">Require a brand</option>
          </select>
        </label>
        <div className="text-xs font-semibold text-secondary">
          <QuantityField
            key={ingredientId}
            label="Amount"
            name={name("quantityInBaseUnit")}
            unitName={name("quantityUnit")}
            baseUnit={unit}
            defaultUnit={resolveStockUnit(
              unit,
              ingredients.find((ingredient) => ingredient.id === ingredientId)
                ?.default_unit,
            )}
            min={0.001}
            required
            inputClass={inputClass}
          />
        </div>
      </div>
      {policy === "any_product" ? (
        <input name={name("preferredProductId")} type="hidden" value="" />
      ) : (
        <label className="block text-xs font-semibold text-secondary">
          {policy === "require_product"
            ? "Required product"
            : "Preferred product"}
          <select
            className={`${inputClass} h-11`}
            name={name("preferredProductId")}
            required
          >
            <option value="">Select a matching product</option>
            {matchingProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.brand} {product.name}
              </option>
            ))}
          </select>
          {matchingProducts.length === 0 ? (
            <span className="mt-1 block font-normal text-accent-strong">
              Add a branded product for this ingredient first.
            </span>
          ) : null}
        </label>
      )}
      <label className="block text-xs font-semibold text-secondary">
        Recipe note{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
        <input
          className={`${inputClass} h-11`}
          name={name("notes")}
          placeholder="Freshly squeezed, chilled…"
        />
      </label>
    </div>
  );
}

export function RecipeLineForm({
  cocktailId,
  ingredients,
  products,
}: {
  cocktailId: string;
  ingredients: Ingredient[];
  products: Product[];
}) {
  const [state, action, pending] = useActionState(addRecipeLine, initialState);
  return (
    <form action={action} className="space-y-3">
      <input name="cocktailId" type="hidden" value={cocktailId} />
      <RecipeLineFields ingredients={ingredients} products={products} />
      <Message state={state} />
      <button
        className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-subtle disabled:opacity-60"
        disabled={pending || ingredients.length === 0}
      >
        <Plus size={16} />
        {pending ? "Adding…" : "Add ingredient"}
      </button>
    </form>
  );
}
