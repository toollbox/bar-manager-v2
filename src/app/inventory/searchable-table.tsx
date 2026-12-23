"use client";

import { Search, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { matchesSearch } from "@/domain/search";

type Row = {
  /** The row's element id, which links such as `#product-…` point to. */
  id: string;
  /** The words a search looks through. */
  text: string;
  cells: ReactNode;
};

/**
 * A table with a search box above it. Rows that do not match are hidden, not
 * removed, so a half-finished edit in one of them is kept.
 */
export function SearchableTable({
  label,
  placeholder,
  noun,
  head,
  rows,
}: {
  label: string;
  placeholder: string;
  noun: string;
  head: ReactNode;
  rows: Row[];
}) {
  const [query, setQuery] = useState("");
  const matches = new Set(
    rows.filter((row) => matchesSearch(row.text, query)).map((row) => row.id),
  );

  // A link to a row that the search is hiding shows the whole list again.
  useEffect(() => {
    function reveal() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (!target?.hidden || !rows.some((row) => row.id === id)) return;
      flushSync(() => setQuery(""));
      target.scrollIntoView({ block: "center" });
    }
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [rows]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-4">
        <div className="relative w-full sm:max-w-sm">
          <Search
            aria-hidden="true"
            className="absolute left-3 top-3 text-muted-foreground"
            size={18}
          />
          <input
            aria-label={label}
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-border bg-surface py-2.5 pl-10 pr-10 text-sm [&::-webkit-search-cancel-button]:hidden"
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            type="search"
            value={query}
          />
          {query ? (
            <button
              aria-label="Clear search"
              className="absolute right-2 top-2 grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-surface-subtle hover:text-foreground"
              onClick={() => setQuery("")}
              type="button"
            >
              <X size={16} />
            </button>
          ) : null}
        </div>
        <p aria-live="polite" className="text-xs text-muted-foreground">
          {query.trim() ? `${matches.size} of ${rows.length} ${noun}` : ""}
        </p>
      </div>
      {matches.size === 0 ? (
        <p className="border-t border-border-subtle px-6 py-10 text-center text-sm text-muted-foreground">
          No {noun} match “{query.trim()}”.
        </p>
      ) : null}
      <div className="overflow-x-auto" hidden={matches.size === 0}>
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted-foreground">
            {head}
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row) => (
              <tr
                className="scroll-mt-24 target:bg-accent/10"
                hidden={!matches.has(row.id)}
                id={row.id}
                key={row.id}
              >
                {row.cells}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
