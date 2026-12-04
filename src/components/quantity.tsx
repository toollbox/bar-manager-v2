import { quantityParts, type VolumeUnitPreference } from "@/domain/units";

/**
 * A quantity such as "50 ml (1.7 fl oz)": the site's chosen unit first, and the
 * other liquid unit in parentheses in a lighter color. Safe in server and client
 * components. Where only text is allowed (options, messages), use formatQuantity.
 */
export function renderQuantity(
  value: number,
  unit: string | undefined,
  preferred?: VolumeUnitPreference,
) {
  const { primary, secondary } = quantityParts(value, unit, preferred);
  return (
    <>
      {primary}
      {secondary ? (
        <span className="font-normal text-muted-foreground"> ({secondary})</span>
      ) : null}
    </>
  );
}

/** Stock amounts use the same display; a product's stored unit is not consulted. */
export function renderStock(
  value: number,
  baseUnit: string | undefined,
  _selected?: string | null,
  preferred?: VolumeUnitPreference,
) {
  return renderQuantity(value, baseUnit, preferred);
}
