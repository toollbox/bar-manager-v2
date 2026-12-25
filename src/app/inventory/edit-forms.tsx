"use client";

import { useActionState, useState } from "react";
import { ScanBarcodeButton } from "@/components/scan-barcode";
import { InventoryMeasurements } from "./inventory-measurements";
import type { BaseUnit } from "@/domain/units";
import { BaseUnitSelect } from "./base-unit-select";
import { CategorySelect } from "./category-select";
import {
  setCatalogActive,
  updateIngredient,
  updateProduct,
  type InventoryFormState,
} from "./actions";

const input =
  "mt-1 h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 py-2 text-sm";
function Feedback({ state }: { state: InventoryFormState }) {
  return state.message ? (
    <p
      aria-live="polite"
      className={`mt-2 text-xs ${state.status === "error" ? "text-danger" : "text-success"}`}
    >
      {state.message}
    </p>
  ) : null;
}
export function ActiveForm({
  entity,
  id,
  active,
}: {
  entity: "ingredients" | "inventory_products";
  id: string;
  active: boolean;
}) {
  const [state, action, pending] = useActionState(
    setCatalogActive.bind(null, entity, id, !active),
    {} as InventoryFormState,
  );
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          active &&
          !confirm(
            "Archive this item? Its inventory and history will be preserved.",
          )
        )
          event.preventDefault();
      }}
    >
      <button
        className="mt-3 text-xs font-semibold text-accent-strong disabled:opacity-50"
        disabled={pending}
      >
        {active ? "Archive" : "Restore"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
type Ingredient = {
  id: string;
  name: string;
  category: string;
  base_unit: string;
  default_unit: string;
  image_url: string | null;
};
export function IngredientEditForm({
  ingredient,
  categories = [],
}: {
  ingredient: Ingredient;
  categories?: string[];
}) {
  const [state, action, pending] = useActionState(
    updateIngredient.bind(null, ingredient.id),
    {} as InventoryFormState,
  );
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
        Edit ingredient
      </summary>
      <form
        action={action}
        className="mt-3 grid max-w-xl grid-cols-1 gap-2 sm:min-w-96 sm:grid-cols-2"
      >
        <label className="text-xs sm:col-span-2">
          Name
          <input
            className={input}
            defaultValue={ingredient.name}
            name="name"
            required
          />
        </label>
        <label className="text-xs">
          Category
          <CategorySelect
            className={input}
            defaultValue={ingredient.category}
            categories={categories}
          />
        </label>
        <label className="text-xs">
          Base unit
          <BaseUnitSelect
            className={input}
            defaultValue={ingredient.default_unit}
          />
        </label>
        <label className="text-xs sm:col-span-2">
          Image URL
          <input
            className={input}
            defaultValue={ingredient.image_url ?? ""}
            name="imageUrl"
            type="url"
          />
        </label>
        <button
          className="rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground"
          disabled={pending}
        >
          Save ingredient
        </button>
        <div className="sm:col-span-2">
          <Feedback state={state} />
        </div>
      </form>
      <ActiveForm active entity="ingredients" id={ingredient.id} />
    </details>
  );
}
type Product = {
  id: string;
  ingredient_id: string;
  brand: string;
  name: string;
  bottle_size: number | null;
  stock_unit: string;
  barcode: string | null;
  image_url: string | null;
  reorderPoint: number;
  targetStock: number;
};
function BarcodeField({ saved }: { saved: string }) {
  const [value, setValue] = useState(saved);
  return (
    <div className="flex items-end gap-2 sm:col-span-2">
      <label className="min-w-0 flex-1 text-xs">
        Barcode
        <input
          autoComplete="off"
          className={input}
          inputMode="numeric"
          name="barcode"
          onChange={(event) => setValue(event.target.value)}
          placeholder="Scan, or type the digits"
          value={value}
        />
      </label>
      <ScanBarcodeButton
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold text-secondary hover:bg-surface-muted"
        label="Scan"
        onBarcode={setValue}
      />
    </div>
  );
}
export function ProductEditForm({
  product,
  locationId,
  baseUnit,
}: {
  product: Product;
  locationId: string;
  baseUnit: BaseUnit;
}) {
  const [state, action, pending] = useActionState(
    updateProduct.bind(null, product.id, product.ingredient_id),
    {} as InventoryFormState,
  );
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
        Edit product & stock targets
      </summary>
      <form
        action={action}
        className="mt-3 grid max-w-xl grid-cols-1 gap-2 sm:min-w-96 sm:grid-cols-2"
      >
        <input name="locationId" type="hidden" value={locationId} />
        <label className="text-xs">
          Brand
          <input
            className={input}
            defaultValue={product.brand}
            name="brand"
            required
          />
        </label>
        <label className="text-xs">
          Name
          <input
            className={input}
            defaultValue={product.name}
            name="name"
            required
          />
        </label>
        <div className="text-xs sm:col-span-2">
          <InventoryMeasurements
            editing
            baseUnit={baseUnit}
            stockUnit={product.stock_unit}
            bottleSize={product.bottle_size}
            reorderPoint={product.reorderPoint}
            targetStock={product.targetStock}
            inputClass={input}
          />
        </div>
        {/* Keyed so a barcode saved elsewhere replaces what is shown here. */}
        <BarcodeField
          key={product.barcode ?? ""}
          saved={product.barcode ?? ""}
        />
        <label className="text-xs sm:col-span-2">
          Image URL
          <input
            className={input}
            defaultValue={product.image_url ?? ""}
            name="imageUrl"
            type="url"
          />
        </label>
        <button
          className="rounded-lg bg-primary px-3 py-2 text-xs text-primary-foreground"
          disabled={pending}
        >
          Save product
        </button>
        <div className="sm:col-span-2">
          <Feedback state={state} />
        </div>
      </form>
      <ActiveForm active entity="inventory_products" id={product.id} />
    </details>
  );
}
