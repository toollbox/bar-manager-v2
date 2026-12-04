"use client";

import { GlassWater, Search, X } from "lucide-react";
import { useState, type ReactNode } from "react";

type ServiceDrink = {
  id: string;
  name: string;
  canMake: boolean;
  maxServings: number;
  /** Name of the first ingredient that cannot be poured, when unavailable. */
  missing: string | null;
  searchText: string;
  baseSpirits: { id: string; name: string }[];
  image: ReactNode;
  details: ReactNode;
};

// At or below this many possible servings a drink is flagged as running low.
const LOW_SERVINGS = 3;

function normalizeSearch(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function StatusBadge({ drink }: { drink: ServiceDrink }) {
  if (!drink.canMake)
    return (
      <span className="rounded-full bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger">
        Unavailable
      </span>
    );
  const low = drink.maxServings <= LOW_SERVINGS;
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${low ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}
    >
      {low ? "Low · " : ""}
      {drink.maxServings} left
    </span>
  );
}

export function ServiceMenu({ drinks }: { drinks: ServiceDrink[] }) {
  const [search, setSearch] = useState("");
  const [baseSpirit, setBaseSpirit] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = drinks.find((drink) => drink.id === selectedId) ?? null;
  const spirits = Array.from(
    new Map(
      drinks.flatMap((drink) =>
        drink.baseSpirits.map((spirit) => [spirit.id, spirit] as const),
      ),
    ).values(),
  ).sort((a, b) => a.name.localeCompare(b.name));
  const terms = normalizeSearch(search).trim().split(/\s+/).filter(Boolean);
  const matches = (drink: ServiceDrink) =>
    terms.every((term) => normalizeSearch(drink.searchText).includes(term)) &&
    (!baseSpirit ||
      (baseSpirit === "none"
        ? drink.baseSpirits.length === 0
        : drink.baseSpirits.some((spirit) => spirit.id === baseSpirit)));
  const resultCount = drinks.filter(matches).length;

  return (
    <section aria-label="Service menu" className="mt-5">
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <label className="flex-1 text-xs font-semibold text-secondary">
            Search drinks
            <div className="relative mt-1.5">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-3 text-muted-foreground"
                size={18}
              />
              <input
                className="h-11 w-full rounded-xl border border-border py-2.5 pl-10 pr-3 text-sm font-normal"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, ingredient, or brand…"
                type="search"
                value={search}
              />
            </div>
          </label>
          <label className="text-xs font-semibold text-secondary sm:w-52">
            Base spirit
            <select
              className="mt-1.5 h-11 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm font-normal"
              onChange={(event) => setBaseSpirit(event.target.value)}
              value={baseSpirit}
            >
              <option value="">All base spirits</option>
              {spirits.map((spirit) => (
                <option key={spirit.id} value={spirit.id}>
                  {spirit.name}
                </option>
              ))}
              {drinks.some((drink) => drink.baseSpirits.length === 0) ? (
                <option value="none">No spirit ingredient</option>
              ) : null}
            </select>
          </label>
          {search || baseSpirit ? (
            <button
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-secondary hover:bg-surface-subtle"
              onClick={() => {
                setSearch("");
                setBaseSpirit("");
              }}
              type="button"
            >
              Clear filters
            </button>
          ) : null}
        </div>
        <p aria-live="polite" className="mt-3 text-xs text-muted-foreground">
          {resultCount} of {drinks.length} drinks · Tap a drink to see the
          recipe and pour options.
        </p>
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {drinks.map((drink) => {
              const isSelected = drink.id === selectedId;
              return (
                <article
                  className={`overflow-hidden rounded-2xl border bg-surface transition-colors ${
                    isSelected
                      ? "border-primary ring-2 ring-primary/25"
                      : drink.canMake
                        ? "border-border hover:border-border-strong"
                        : "border-border opacity-70 hover:opacity-100"
                  }`}
                  hidden={!matches(drink)}
                  key={drink.id}
                >
                  <button
                    aria-pressed={isSelected}
                    className="block w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                    onClick={() =>
                      setSelectedId((current) =>
                        current === drink.id ? null : drink.id,
                      )
                    }
                    type="button"
                  >
                    <div className="relative">
                      {drink.image}
                      <span className="absolute right-2 top-2">
                        <StatusBadge drink={drink} />
                      </span>
                    </div>
                    <div className="px-3 pb-3 pt-2.5">
                      <h2 className="truncate font-semibold">{drink.name}</h2>
                      <p
                        className={`mt-0.5 truncate text-xs ${drink.canMake ? "text-muted-foreground" : "text-danger"}`}
                      >
                        {drink.canMake
                          ? drink.baseSpirits.map((s) => s.name).join(" · ") ||
                            "Ready to pour"
                          : drink.missing
                            ? `Needs ${drink.missing}`
                            : "Cannot make right now"}
                      </p>
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
          {resultCount === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-border-strong bg-surface p-8 text-center">
              <p className="font-semibold">No matching drinks</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a different search or clear the filters.
              </p>
            </div>
          ) : null}
        </div>

        <aside
          aria-label="Drink details"
          className={`${selected ? "fixed inset-x-0 bottom-[4.75rem] z-30 max-h-[72vh] min-[480px]:bottom-0 min-[480px]:left-[5.5rem]" : "hidden"} overflow-y-auto rounded-t-3xl border border-border bg-surface shadow-lg lg:sticky lg:top-4 lg:bottom-auto lg:left-auto lg:block lg:max-h-[calc(100vh-2rem)] lg:rounded-2xl lg:shadow-none`}
        >
          {selected ? (
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-lg font-semibold">
                  {selected.name}
                </p>
                <StatusBadge drink={selected} />
              </div>
              <button
                aria-label="Close drink details"
                className="grid size-10 shrink-0 place-items-center rounded-xl text-secondary hover:bg-surface-subtle lg:hidden"
                onClick={() => setSelectedId(null)}
                type="button"
              >
                <X size={20} />
              </button>
            </div>
          ) : (
            <div className="px-6 py-14 text-center">
              <GlassWater
                aria-hidden="true"
                className="mx-auto text-muted-foreground"
                size={30}
              />
              <p className="mt-3 font-semibold">Pick a drink</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Its recipe, the bottles it uses, and the pour form appear here.
              </p>
            </div>
          )}
          {drinks.map((drink) => (
            <div hidden={drink.id !== selectedId} key={drink.id}>
              {drink.details}
            </div>
          ))}
        </aside>
      </div>
    </section>
  );
}
