"use client";

import { BookOpen, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { recipesHref } from "@/app/cocktails/recipe-query";

/**
 * A search box that updates the address as you type (after a short pause), so
 * the server finds the matches and the result can be bookmarked or shared.
 * Searching always returns to the first page and closes any opened recipe.
 */
export function RecipeSearch({ defaultValue }: { defaultValue: string }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(defaultValue);

  useEffect(() => () => clearTimeout(timer.current), []);

  function go(next: string) {
    const q = next.trim();
    if (q === latest.current) return;
    latest.current = q;
    router.replace(recipesHref({ q }), { scroll: false });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        clearTimeout(timer.current);
        go(value);
      }}
      role="search"
    >
      <label className="block text-xs font-semibold text-secondary">
        <span className="flex items-center gap-1.5">
          <BookOpen aria-hidden="true" size={14} />
          Search recipes
        </span>
        <div className="relative mt-1.5">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-3 text-muted-foreground"
            size={18}
          />
          <input
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-border py-2.5 pl-10 pr-10 text-sm font-normal [&::-webkit-search-cancel-button]:hidden"
            name="q"
            onChange={(event) => {
              setValue(event.target.value);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => go(event.target.value), 300);
            }}
            placeholder="Name, ingredient, or brand…"
            type="search"
            value={value}
          />
          {value ? (
            <button
              aria-label="Clear search"
              className="absolute right-2 top-2 grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
              onClick={() => {
                clearTimeout(timer.current);
                setValue("");
                go("");
              }}
              type="button"
            >
              <X size={16} />
            </button>
          ) : null}
        </div>
      </label>
    </form>
  );
}
