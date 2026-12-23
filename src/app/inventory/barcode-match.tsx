"use client";

import { Link2 } from "lucide-react";
import { useState, useTransition } from "react";

import {
  linkBarcode,
  type BarcodeCandidate,
} from "@/app/inventory/barcode-actions";
import type { InventoryFormState } from "@/app/inventory/actions";
import { useVolumeUnit } from "@/components/volume-unit-context";
import {
  effectiveLiquidUnit,
  formatQuantity,
  fromBaseQuantity,
  unitLabel,
  type BaseUnit,
} from "@/domain/units";

const field =
  "mt-1.5 h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3.5 text-sm outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/10";

const LIKELY_SHOWN = 3;

/**
 * Shown after a new barcode is scanned: pick a product that has no barcode yet
 * and save the barcode to it, instead of adding the same bottle twice.
 * It sits inside the add-product form, so it uses buttons rather than a form.
 */
export function BarcodeMatch({
  barcode,
  candidates,
  size,
  onLinked,
  onDismiss,
}: {
  barcode: string;
  candidates: BarcodeCandidate[];
  /** The bottle size the lookup found, if any. */
  size: { amount: number; baseUnit: BaseUnit } | null;
  onLinked: (state: InventoryFormState) => void;
  onDismiss: () => void;
}) {
  const volumeUnit = useVolumeUnit();
  const likely = candidates
    .filter((item) => item.likely)
    .slice(0, LIKELY_SHOWN);
  const [selectedId, setSelectedId] = useState(
    likely.length === 1 ? likely[0].id : "",
  );
  // What the person typed; null while the suggested size is untouched.
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [saving, startSaving] = useTransition();

  const selected = candidates.find((item) => item.id === selectedId);
  const scanned =
    selected && size?.baseUnit === selected.baseUnit ? size.amount : null;
  const suggested = scanned ?? selected?.bottleSize ?? null;
  const unit = selected
    ? effectiveLiquidUnit(selected.baseUnit, selected.baseUnit, volumeUnit)
    : "ml";
  const shown =
    typed ??
    (selected && suggested !== null
      ? String(
          Math.round(
            fromBaseQuantity(suggested, unit, selected.baseUnit) * 100,
          ) / 100,
        )
      : "");

  function choose(id: string) {
    setSelectedId(id);
    setTyped(null);
    setProblem("");
  }

  function save() {
    if (!selected || saving) return;
    const amount = Number(typed);
    if (typed !== null && typed.trim() !== "" && !(amount > 0)) {
      setProblem("Enter a bottle size above zero.");
      return;
    }
    // An untouched size is sent exactly, not as the rounded number on screen.
    const newSize =
      typed === null
        ? suggested === null
          ? undefined
          : { amount: suggested, unit: selected.baseUnit }
        : typed.trim() === ""
          ? undefined
          : { amount, unit };
    startSaving(async () => {
      const result = await linkBarcode({
        productId: selected.id,
        barcode,
        size: newSize,
      });
      if (result.status === "success") onLinked(result);
      else setProblem(result.message ?? "Could not save the barcode.");
    });
  }

  return (
    <div
      aria-label="Match the barcode to a product"
      className="space-y-3 rounded-xl border border-accent-border bg-accent-soft/60 p-4"
      role="group"
    >
      <div>
        <p className="text-sm font-semibold">
          {likely.length === 1
            ? `Is this ${likely[0].brand} ${likely[0].name}?`
            : "Is this one of your products?"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Save the barcode to a product you already have, so it is not added
          twice.
        </p>
      </div>
      {likely.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {likely.map((item) => (
            <button
              aria-pressed={item.id === selectedId}
              className={`min-h-10 rounded-xl border px-3.5 py-2 text-left text-sm font-semibold ${item.id === selectedId ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-secondary hover:bg-surface-muted"}`}
              key={item.id}
              onClick={() => choose(item.id)}
              type="button"
            >
              {item.brand} {item.name}
            </button>
          ))}
        </div>
      ) : null}
      <label className="block text-sm font-medium text-secondary">
        {likely.length > 0
          ? "Or another product without a barcode"
          : "Products without a barcode"}
        <select
          className={field}
          onChange={(event) => choose(event.target.value)}
          value={selectedId}
        >
          <option value="">Select a product</option>
          {candidates.map((item) => (
            <option key={item.id} value={item.id}>
              {item.brand} {item.name} · {item.ingredient}
            </option>
          ))}
        </select>
      </label>
      {selected ? (
        <label className="block text-sm font-medium text-secondary">
          Bottle size on the label ({unitLabel(unit)})
          <input
            className={field}
            inputMode="decimal"
            onChange={(event) => {
              setTyped(event.target.value);
              setProblem("");
            }}
            onKeyDown={(event) => {
              // Enter would otherwise submit the add-product form around this.
              if (event.key !== "Enter") return;
              event.preventDefault();
              save();
            }}
            value={shown}
          />
          {selected.bottleSize !== null ? (
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              Saved now:{" "}
              {formatQuantity(
                selected.bottleSize,
                selected.baseUnit,
                volumeUnit,
              )}
              {scanned !== null ? " · Filled in from the barcode lookup" : ""}
            </span>
          ) : null}
        </label>
      ) : null}
      {problem ? (
        <p aria-live="polite" className="text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
          disabled={!selected || saving}
          onClick={save}
          type="button"
        >
          <Link2 size={16} /> {saving ? "Saving…" : "Save barcode to it"}
        </button>
        <button
          className="h-10 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
          onClick={onDismiss}
          type="button"
        >
          No, it is a new product
        </button>
      </div>
    </div>
  );
}
