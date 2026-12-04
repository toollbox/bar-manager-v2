import { z } from "zod";

export type BaseUnit = "ml" | "g" | "each";
export type InputUnit = BaseUnit | "fl_oz";

export function canonicalUnit(unit: InputUnit): BaseUnit {
  return unit === "fl_oz" ? "ml" : unit;
}

// US liquid gallon = 231 cubic inches; 1 inch = 25.4 mm, 128 fl oz/gallon.
// https://www.nist.gov/document/2025-nist-handbook-44-appx-c
export const ML_PER_US_FL_OZ = 29.5735295625;

export const measurementUnitSchema = z.preprocess(
  (value) => (value === null || value === "" ? undefined : value),
  z.enum(["ml", "fl_oz", "g", "each"]).optional(),
);

export function toBaseQuantity(
  value: number,
  unit: InputUnit | undefined,
  baseUnit: BaseUnit,
) {
  if (!Number.isFinite(value)) throw new Error("Enter a finite quantity.");
  if (!unit || unit === baseUnit) return value;
  if (unit === "fl_oz" && baseUnit === "ml") {
    const converted = value * ML_PER_US_FL_OZ;
    if (!Number.isFinite(converted))
      throw new Error("Enter a finite quantity.");
    return converted;
  }
  throw new Error("The selected unit does not match this ingredient.");
}

export function unitLabel(unit: string | undefined) {
  return unit === "fl_oz" ? "fl oz" : (unit ?? "");
}

export function resolveStockUnit(
  baseUnit: BaseUnit,
  selected?: string | null,
): InputUnit {
  const unit = measurementUnitSchema.parse(selected) ?? baseUnit;
  toBaseQuantity(1, unit, baseUnit);
  return unit;
}

export function fromBaseQuantity(
  value: number,
  unit: InputUnit,
  baseUnit: BaseUnit,
) {
  toBaseQuantity(1, unit, baseUnit);
  return unit === "fl_oz" ? value / ML_PER_US_FL_OZ : value;
}

/** A person's chosen volume unit for showing and entering liquids. */
export type VolumeUnitPreference = "ml" | "fl_oz";

export const volumeUnitSchema = z.enum(["ml", "fl_oz"]);

export const DEFAULT_VOLUME_UNIT: VolumeUnitPreference = "ml";

/** The unit liquid amounts start in: the preference; other units are unaffected. */
export function effectiveLiquidUnit(
  baseUnit: BaseUnit,
  itemUnit: InputUnit,
  preferred: VolumeUnitPreference = DEFAULT_VOLUME_UNIT,
): InputUnit {
  return baseUnit === "ml" ? preferred : itemUnit;
}

const format = (value: number, digits: number) =>
  value.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Millilitres for display: one decimal below 100 ml, whole numbers from there. */
export function roundMillilitres(value: number) {
  const sign = Math.sign(value) || 1;
  const abs = Math.abs(value);
  return sign * (abs >= 100 ? Math.round(abs) : Math.round(abs * 10) / 10);
}

/**
 * Fluid ounces for display. Near-whole values snap to the whole number
 * (4.06 -> 4), bar-style quarters are kept (0.75), anything else rounds to one
 * decimal (1.69 -> 1.7).
 */
export function roundOunces(value: number) {
  const sign = Math.sign(value) || 1;
  const abs = Math.abs(value);
  const whole = Math.round(abs);
  if (Math.abs(abs - whole) <= 0.07) return sign * whole;
  const quarter = Math.round(abs * 4) / 4;
  if (Math.abs(abs - quarter) <= 0.03) return sign * quarter;
  return sign * (Math.round(abs * 10) / 10);
}

export type QuantityParts = {
  /** The amount in the preferred unit, e.g. "50 ml". */
  primary: string;
  /** The other unit for liquids, e.g. "1.7 fl oz"; null for everything else. */
  secondary: string | null;
};

/** A quantity split so the secondary unit can be shown in a lighter color. */
export function quantityParts(
  value: number,
  unit: string | undefined,
  preferred: VolumeUnitPreference = DEFAULT_VOLUME_UNIT,
): QuantityParts {
  if (unit !== "ml")
    return {
      primary: `${format(value, 3)}${unit ? ` ${unit}` : ""}`,
      secondary: null,
    };
  const ml = `${format(roundMillilitres(value), 1)} ml`;
  const oz = `${format(roundOunces(value / ML_PER_US_FL_OZ), 2)} fl oz`;
  return preferred === "fl_oz"
    ? { primary: oz, secondary: ml }
    : { primary: ml, secondary: oz };
}

/** Plain text such as "50 ml (1.7 fl oz)", for places that cannot style parts. */
export function formatQuantity(
  value: number,
  unit: string | undefined,
  preferred: VolumeUnitPreference = DEFAULT_VOLUME_UNIT,
) {
  const { primary, secondary } = quantityParts(value, unit, preferred);
  return secondary ? `${primary} (${secondary})` : primary;
}

/**
 * Stock amounts follow the same site-wide setting as recipes. The third
 * argument (a product's stored stock unit) no longer affects what is shown.
 */
export function formatStockQuantity(
  value: number,
  baseUnit: BaseUnit,
  _selected?: string | null,
  preferred: VolumeUnitPreference = DEFAULT_VOLUME_UNIT,
) {
  return formatQuantity(value, baseUnit, preferred);
}
