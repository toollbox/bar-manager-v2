import { setVolumeUnit } from "@/app/settings/actions";
import type { VolumeUnitPreference } from "@/domain/units";

const OPTIONS = [
  ["ml", "ml"],
  ["fl_oz", "fl oz"],
] as const;

/** The site-wide ml / fl oz switch, styled as one pill. */
export function VolumeUnitToggle({
  current,
}: {
  current: VolumeUnitPreference;
}) {
  return (
    <form
      action={setVolumeUnit}
      aria-label="Volume units"
      className="inline-flex h-9 shrink-0 items-center rounded-full border border-border bg-surface p-0.5"
    >
      {OPTIONS.map(([value, label]) => (
        <button
          aria-pressed={current === value}
          className={`h-full whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors ${
            current === value
              ? "bg-primary text-primary-foreground"
              : "text-secondary hover:bg-surface-subtle"
          }`}
          key={value}
          name="volumeUnit"
          value={value}
        >
          {label}
        </button>
      ))}
    </form>
  );
}
