"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { GlassIcon } from "@/components/glass-icon";
import { findGlass, GLASS_GROUPS } from "@/domain/glassware";

/**
 * A glassware field that shows each glass's shape. It submits the chosen glass
 * name under `name`, exactly like the text box it replaces, so forms and server
 * code are unchanged. A value that is not in the list (older free text) is kept
 * and shown as "custom" until a glass from the list is chosen.
 */
export function GlasswarePicker({
  defaultValue = "",
  name = "glassware",
}: {
  defaultValue?: string | null;
  name?: string;
}) {
  const saved = (defaultValue ?? "").trim();
  const initial = findGlass(saved)?.name ?? saved;
  const [value, setValue] = useState(initial);
  const root = useRef<HTMLDetailsElement>(null);
  const selected = findGlass(value);

  // Reset with the enclosing form, and close when clicking elsewhere.
  useEffect(() => {
    const form = root.current?.closest("form");
    const reset = () => setValue(initial);
    form?.addEventListener("reset", reset);
    const outside = (event: PointerEvent) => {
      const details = root.current;
      if (details?.open && !details.contains(event.target as Node))
        details.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      form?.removeEventListener("reset", reset);
      document.removeEventListener("pointerdown", outside);
    };
  }, [initial]);

  function choose(next: string) {
    setValue(next);
    if (root.current) root.current.open = false;
  }

  const tile =
    "flex h-full cursor-pointer flex-col items-center gap-1 rounded-lg border border-border bg-surface px-1 py-1.5 text-center text-[11px] text-secondary transition hover:border-border-strong peer-checked:border-primary peer-checked:bg-accent-soft peer-checked:text-foreground peer-checked:ring-2 peer-checked:ring-primary/25 peer-focus-visible:ring-2 peer-focus-visible:ring-primary";

  return (
    <details
      className="group relative mt-1.5"
      data-testid="glassware-picker"
      onKeyDown={(event) => {
        if (event.key === "Escape" && root.current?.open) {
          root.current.open = false;
          root.current.querySelector("summary")?.focus();
        }
      }}
      ref={root}
    >
      <summary className="flex h-11 cursor-pointer list-none items-center gap-3 rounded-xl border border-border bg-surface px-3.5 text-sm font-normal text-foreground outline-none transition focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/10 [&::-webkit-details-marker]:hidden">
        <span className="grid h-8 w-7 shrink-0 place-items-center text-secondary">
          <GlassIcon glass={selected} height={30} />
        </span>
        <span className="min-w-0 flex-1 truncate">
          <span className="sr-only">Glassware: </span>
          {value ? (
            <>
              {selected?.name ?? value}
              {!selected ? (
                <span className="text-muted-foreground"> (custom)</span>
              ) : null}
            </>
          ) : (
            <span className="text-muted-foreground">Choose glassware</span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
          size={18}
        />
      </summary>
      <div className="absolute right-0 z-30 mt-2 max-h-[min(75vh,44rem)] w-[min(48rem,calc(100vw-3rem))] overflow-y-auto rounded-2xl border border-border bg-surface p-3 shadow-lg">
        <fieldset>
          <legend className="sr-only">Glassware</legend>
          <div className="mb-3 flex flex-wrap gap-2">
            <label>
              <input
                checked={value === ""}
                className="peer sr-only"
                name={name}
                onChange={() => choose("")}
                type="radio"
                value=""
              />
              <span className={`${tile} !flex-row justify-center px-3 py-2`}>
                No glassware specified
              </span>
            </label>
            {value && !selected ? (
              <label>
                <input
                  checked
                  className="peer sr-only"
                  name={name}
                  onChange={() => choose(value)}
                  type="radio"
                  value={value}
                />
                <span className={`${tile} !flex-row justify-center px-3 py-2`}>
                  {value} (custom)
                </span>
              </label>
            ) : null}
          </div>
          {GLASS_GROUPS.map((group) => (
            <div className="mb-3 last:mb-0" key={group.title}>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {group.title}
              </p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-1.5">
                {group.glasses.map((glass) => (
                  <label key={glass.name} title={glass.hint}>
                    <input
                      checked={value === glass.name}
                      className="peer sr-only"
                      name={name}
                      onChange={() => choose(glass.name)}
                      type="radio"
                      value={glass.name}
                    />
                    <span className={tile}>
                      <GlassIcon glass={glass} height={34} />
                      <span className="leading-tight">{glass.name}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {selected ? (
            <p className="mt-3 border-t border-border-subtle pt-2.5 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {selected.name}:
              </span>{" "}
              {selected.hint}
            </p>
          ) : null}
        </fieldset>
      </div>
    </details>
  );
}
