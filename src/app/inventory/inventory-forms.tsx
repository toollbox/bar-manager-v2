"use client";

import { ArrowDownToLine, Camera, Plus, Tag, X } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { QuantityField } from "@/components/quantity-field";
import { ScanBarcodeButton } from "@/components/scan-barcode";
import { IMAGE_ACCEPT, uploadCatalogImage } from "@/lib/catalog-image-upload";
import { useVolumeUnit } from "@/components/volume-unit-context";
import {
  formatStockQuantity,
  resolveStockUnit,
  unitLabel,
} from "@/domain/units";
import { InventoryMeasurements } from "./inventory-measurements";
import { BarcodeMatch } from "./barcode-match";
import { BaseUnitSelect } from "./base-unit-select";
import { CategorySelect } from "./category-select";

import {
  createIngredient,
  createInventoryProduct,
  recordStockMovement,
  type InventoryFormState,
} from "@/app/inventory/actions";
import {
  lookupBarcode,
  type BarcodeLookup,
} from "@/app/inventory/barcode-actions";

type Ingredient = {
  id: string;
  name: string;
  base_unit: "ml" | "g" | "each";
  default_unit: string;
};

const initialState: InventoryFormState = {};
const inputClass =
  "mt-1.5 h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/10";

function Message({ state }: { state: InventoryFormState }) {
  if (!state.message) return null;
  const { existing } = state;
  return (
    <p
      className={`rounded-xl px-3.5 py-2.5 text-sm ${
        state.status === "success"
          ? "bg-success-soft text-success"
          : "bg-danger-soft text-danger"
      }`}
    >
      {state.message}
      {existing ? (
        <>
          {" "}
          <a
            className="font-semibold underline"
            href={
              existing.active
                ? `#${existing.kind}-${existing.id}`
                : "#archived-catalog"
            }
          >
            {existing.active ? "Open it" : "Go to Archived catalog"}
          </a>
        </>
      ) : null}
    </p>
  );
}

type StockProduct = {
  id: string;
  label: string;
  unit: "ml" | "g" | "each";
  quantity: number;
  stockUnit: string;
  barcode?: string | null;
};

export function IngredientForm({ categories = [] }: { categories?: string[] }) {
  const [state, action, pending] = useActionState(
    createIngredient,
    initialState,
  );

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-secondary">
          Ingredient name
          <input
            className={inputClass}
            name="name"
            placeholder="Vodka"
            required
          />
        </label>
        <label className="text-sm font-medium text-secondary">
          Category
          <CategorySelect className={inputClass} categories={categories} />
        </label>
      </div>
      <label className="block text-sm font-medium text-secondary">
        Base unit
        <BaseUnitSelect className={inputClass} />
      </label>
      <label className="block text-sm font-medium text-secondary">
        Default image URL{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
        <input
          className={inputClass}
          name="imageUrl"
          placeholder="https://…"
          type="url"
        />
      </label>
      {state.errors ? (
        <p className="text-sm text-danger">Check the ingredient details.</p>
      ) : null}
      <Message state={state} />
      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        disabled={pending}
      >
        <Plus size={17} /> {pending ? "Creating…" : "Create ingredient"}
      </button>
    </form>
  );
}

export function ProductForm({
  ingredients,
  locationId,
  organizationId,
}: {
  ingredients: Ingredient[];
  locationId: string;
  organizationId: string;
}) {
  const [state, action, pending] = useActionState(
    async (
      previous: InventoryFormState,
      formData: FormData,
    ): Promise<InventoryFormState> => {
      // The photo goes straight to storage from the browser, never through the
      // server action, which has a small body limit.
      const photo = formData.get("photo");
      formData.delete("photo");
      const result = await createInventoryProduct(previous, formData);
      if (result.productId && photo instanceof File && photo.size > 0) {
        const problem = await uploadCatalogImage({
          organizationId,
          entityType: "products",
          entityId: result.productId,
          file: photo,
        });
        if (problem)
          return {
            ...result,
            message: `${result.message} The photo was not saved: ${problem}`,
          };
      }
      return result;
    },
    initialState,
  );
  const [ingredientId, setIngredientId] = useState("");
  const [brand, setBrand] = useState("");
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [bottleSize, setBottleSize] = useState<number | undefined>();
  const [fillKey, setFillKey] = useState(0);
  const [scanNotice, setScanNotice] = useState<{
    tone: "info" | "warning" | "success";
    text: string;
    existing?: { id: string; label: string; active: boolean };
  } | null>(null);
  // Set while a new barcode might belong to a product already in the list.
  const [match, setMatch] = useState<Exclude<
    BarcodeLookup,
    { status: "invalid" | "existing" }
  > | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [photoName, setPhotoName] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);
  const [looking, startLookup] = useTransition();
  const selected = ingredients.find(
    (ingredient) => ingredient.id === ingredientId,
  );
  const unit = selected?.base_unit ?? "ml";

  function applyLookup(result: BarcodeLookup) {
    setMatch(null);
    if (result.status === "invalid") {
      setScanNotice({ tone: "warning", text: "That is not a valid barcode." });
      return;
    }
    if (result.status === "existing") {
      setScanNotice({
        tone: "warning",
        text: result.product.active
          ? `${result.product.label} is already in your inventory.`
          : `${result.product.label} is already in your inventory but is archived.`,
        existing: result.product,
      });
      return;
    }
    setBarcode(result.barcode);
    if (result.candidates.length > 0) setMatch(result);
    if (result.status === "found") {
      setBrand(result.brand);
      setName(result.name);
      const ingredient = ingredients.find(
        (item) => item.id === result.ingredientId,
      );
      if (ingredient) setIngredientId(ingredient.id);
      // A size in ml or g only fits an ingredient counted the same way.
      const fits =
        result.size &&
        (!ingredient || ingredient.base_unit === result.size.baseUnit);
      setBottleSize(fits ? result.size?.amount : undefined);
      setFillKey((key) => key + 1);
      setScanNotice({
        tone: "info",
        text: ingredient
          ? "Filled in from Open Food Facts. Check the details before saving."
          : "Filled in from Open Food Facts. Pick the ingredient and check the details before saving.",
      });
    } else {
      setScanNotice({
        tone: "info",
        text:
          result.status === "unknown"
            ? "This barcode is not in Open Food Facts. Fill in the details yourself; the barcode is saved with the product."
            : "The product lookup is unavailable right now. Fill in the details yourself; the barcode is saved with the product.",
      });
    }
  }

  return (
    <form
      action={action}
      className="space-y-4"
      onReset={() => {
        setIngredientId("");
        setBrand("");
        setName("");
        setBarcode("");
        setBottleSize(undefined);
        setScanNotice(null);
        setMatch(null);
        setPhotoName("");
      }}
      ref={formRef}
    >
      <input name="locationId" type="hidden" value={locationId} />
      <input name="barcode" type="hidden" value={barcode} />
      <div className="flex flex-wrap items-center gap-2">
        <ScanBarcodeButton
          onBarcode={(code) =>
            startLookup(async () => applyLookup(await lookupBarcode(code)))
          }
        />
        {looking ? (
          <span className="text-sm text-muted-foreground">Looking it up…</span>
        ) : barcode ? (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-muted pl-3.5 pr-2 text-sm">
            Barcode {barcode}
            <button
              aria-label="Remove barcode"
              className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-border"
              onClick={() => {
                setBarcode("");
                setMatch(null);
              }}
              type="button"
            >
              <X size={14} />
            </button>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            Scan a bottle to fill in the details.
          </span>
        )}
      </div>
      {scanNotice ? (
        <p
          className={`rounded-xl px-3.5 py-2.5 text-sm ${scanNotice.tone === "warning" ? "bg-warning-soft text-warning" : scanNotice.tone === "success" ? "bg-success-soft text-success" : "bg-surface-muted text-secondary"}`}
        >
          {scanNotice.text}
          {scanNotice.existing ? (
            <>
              {" "}
              <a
                className="font-semibold underline"
                href={
                  scanNotice.existing.active
                    ? `#product-${scanNotice.existing.id}`
                    : "#archived-catalog"
                }
              >
                {scanNotice.existing.active
                  ? "Open it"
                  : "Go to Archived catalog"}
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {match ? (
        <BarcodeMatch
          barcode={match.barcode}
          candidates={match.candidates}
          key={match.barcode}
          onDismiss={() => setMatch(null)}
          onLinked={(result) => {
            // Clears the details filled in for a new product.
            formRef.current?.reset();
            setScanNotice({
              tone: "success",
              text: result.message ?? "Barcode saved.",
              existing: result.productId
                ? { id: result.productId, label: "", active: true }
                : undefined,
            });
          }}
          size={match.status === "found" ? match.size : null}
        />
      ) : null}
      <label className="block text-sm font-medium text-secondary">
        Ingredient
        <select
          className={inputClass}
          name="ingredientId"
          onChange={(event) => setIngredientId(event.target.value)}
          required
          value={ingredientId}
        >
          <option value="">Select an ingredient</option>
          {ingredients.map((ingredient) => (
            <option key={ingredient.id} value={ingredient.id}>
              {ingredient.name} · {unitLabel(ingredient.default_unit)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-secondary">
          Brand
          <input
            className={inputClass}
            name="brand"
            onChange={(event) => setBrand(event.target.value)}
            placeholder="Smirnoff"
            required
            value={brand}
          />
        </label>
        <label className="text-sm font-medium text-secondary">
          Product name
          <input
            className={inputClass}
            name="name"
            onChange={(event) => setName(event.target.value)}
            placeholder="No. 21 Vodka"
            required
            value={name}
          />
        </label>
      </div>
      <div className="text-sm font-medium text-secondary">
        Photo{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
        <input
          accept={IMAGE_ACCEPT}
          capture="environment"
          className="hidden"
          name="photo"
          onChange={(event) =>
            setPhotoName(event.currentTarget.files?.[0]?.name ?? "")
          }
          ref={photoRef}
          type="file"
        />
        <div className="mt-1.5 flex items-center gap-3">
          <button
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
            onClick={() => photoRef.current?.click()}
            type="button"
          >
            <Camera size={17} /> {photoName ? "Retake photo" : "Take photo"}
          </button>
          {photoName ? (
            <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
              {photoName}
            </span>
          ) : null}
        </div>
      </div>
      <label className="block text-sm font-medium text-secondary">
        Product image URL{" "}
        <span className="font-normal text-muted-foreground">(optional)</span>
        <input
          className={inputClass}
          name="imageUrl"
          placeholder="https://…"
          type="url"
        />
      </label>
      <div className="text-sm font-medium text-secondary">
        <InventoryMeasurements
          key={`${ingredientId}-${fillKey}`}
          baseUnit={unit}
          bottleSize={bottleSize}
          stockUnit={selected?.default_unit}
          openingQuantity={0}
          inputClass={inputClass}
        />
      </div>
      {state.errors ? (
        <p className="text-sm text-danger">
          Check all values. Target stock cannot be below the reorder point.
        </p>
      ) : null}
      <Message state={state} />
      <button
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground hover:bg-accent-hover disabled:opacity-60"
        disabled={pending || ingredients.length === 0}
      >
        <Tag size={17} /> {pending ? "Adding…" : "Add branded product"}
      </button>
    </form>
  );
}

export function StockMovementForm({
  products,
  locationId,
}: {
  products: StockProduct[];
  locationId: string;
}) {
  const volumeUnit = useVolumeUnit();
  const [state, action, pending] = useActionState(
    recordStockMovement,
    initialState,
  );
  const [movementType, setMovementType] = useState("purchase");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const selectedProduct = products.find((product) => product.id === productId);
  const [scanMessage, setScanMessage] = useState("");

  return (
    <form
      action={action}
      className={`grid items-end gap-4 sm:grid-cols-2 ${movementType === "correction" ? "xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]" : "lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]"}`}
      onReset={() => {
        setProductId(products[0]?.id ?? "");
        setMovementType("purchase");
      }}
    >
      <input name="locationId" type="hidden" value={locationId} />
      <div className="col-span-full flex flex-wrap items-center justify-end gap-3">
        {scanMessage ? (
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {scanMessage}
          </span>
        ) : null}
        <ScanBarcodeButton
          label="Scan to select"
          onBarcode={(code) => {
            const match = products.find((item) => item.barcode === code);
            if (match) {
              setProductId(match.id);
              setScanMessage(`Selected ${match.label}.`);
            } else {
              setScanMessage(
                "No product has that barcode yet. Scan it under Add Branded Product above to match or add it.",
              );
            }
          }}
        />
      </div>
      <label className="min-w-0 text-sm font-medium text-secondary">
        Product
        <select
          className={inputClass}
          name="productId"
          onChange={(event) => setProductId(event.target.value)}
          required
          value={productId}
        >
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.label} ·{" "}
              {formatStockQuantity(
                product.quantity,
                product.unit,
                product.stockUnit,
                volumeUnit,
              )}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-secondary">
        Operation
        <select
          className={inputClass}
          name="movementType"
          onChange={(event) => setMovementType(event.target.value)}
          value={movementType}
        >
          <option value="purchase">Receive stock</option>
          <option value="waste">Record waste</option>
          <option value="spill">Record spill</option>
          <option value="correction">Correction</option>
        </select>
      </label>
      {movementType === "correction" ? (
        <label className="text-sm font-medium text-secondary">
          Direction
          <select className={inputClass} name="correctionDirection">
            <option value="add">Add</option>
            <option value="remove">Remove</option>
          </select>
        </label>
      ) : (
        <input name="correctionDirection" type="hidden" value="add" />
      )}
      <div className="text-sm font-medium text-secondary">
        <QuantityField
          key={productId}
          label="Quantity"
          name="quantity"
          baseUnit={selectedProduct?.unit ?? "ml"}
          defaultUnit={resolveStockUnit(
            selectedProduct?.unit ?? "ml",
            selectedProduct?.stockUnit,
          )}
          showConversion={false}
          min={0.001}
          placeholder="750"
          required
          inputClass={inputClass}
        />
      </div>
      <label className="text-sm font-medium text-secondary">
        Note
        <input
          className={inputClass}
          maxLength={1000}
          name="notes"
          placeholder="Delivery, reason…"
        />
      </label>
      <button
        className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        disabled={pending || products.length === 0}
      >
        <ArrowDownToLine size={17} /> {pending ? "Saving…" : "Record"}
      </button>
      <div className="col-span-full">
        {state.errors ? (
          <p className="text-sm text-danger">
            Select a product and enter a positive quantity.
          </p>
        ) : null}
        <Message state={state} />
      </div>
    </form>
  );
}
