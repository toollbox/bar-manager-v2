"use client";

import { useState, type ReactNode } from "react";

type Tab = { id: string; label: string; count: number; content: ReactNode };

/** Switches the Service page between cocktails, shots, and cans and glasses. */
export function ServiceTabs({ tabs, first }: { tabs: Tab[]; first: string }) {
  const [current, setCurrent] = useState(first);
  return (
    <div className="mt-5">
      <div
        aria-label="Kinds of drinks"
        className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1 sm:inline-grid"
        role="tablist"
      >
        {tabs.map((tab) => (
          <button
            aria-controls={`drinks-${tab.id}`}
            aria-selected={tab.id === current}
            className={`min-h-11 rounded-xl px-2 py-2 text-sm font-semibold sm:px-5 ${tab.id === current ? "bg-primary text-primary-foreground" : "text-secondary hover:bg-surface-subtle"}`}
            id={`tab-${tab.id}`}
            key={tab.id}
            onClick={() => setCurrent(tab.id)}
            role="tab"
            type="button"
          >
            {tab.label}{" "}
            <span className="font-normal opacity-75">{tab.count}</span>
          </button>
        ))}
      </div>
      {/* Hidden, not removed, so a search or half-made drink is kept. */}
      {tabs.map((tab) => (
        <div
          aria-labelledby={`tab-${tab.id}`}
          hidden={tab.id !== current}
          id={`drinks-${tab.id}`}
          key={tab.id}
          role="tabpanel"
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
