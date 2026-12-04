"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A cocktail's preparation steps, in a fixed-height box so cards stay tidy.
 * Longer text scrolls inside it. It can be stretched by dragging the corner
 * (desktop) or with "Show more" (also works on a touch screen).
 */
export function InstructionsBox({ text }: { text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const check = () =>
      setOverflowing(element.scrollHeight > element.clientHeight + 1);
    check();
    // Re-check when the box is resized (dragged, or the window changes).
    const observer = new ResizeObserver(check);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  function toggle() {
    // Dragging the corner sets an inline height; clear it so the toggle wins.
    if (box.current) box.current.style.height = "";
    setExpanded((current) => !current);
  }

  if (!text.trim()) return null;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Instructions
        </h3>
        {overflowing || expanded ? (
          <button
            aria-expanded={expanded}
            className="text-xs font-semibold text-secondary hover:text-foreground"
            onClick={toggle}
            type="button"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        ) : null}
      </div>
      <div
        aria-label="Instructions"
        className={`mt-1.5 resize-y overflow-auto whitespace-pre-line rounded-xl border border-border bg-surface-muted px-3.5 py-2.5 text-sm text-secondary ${
          expanded ? "h-auto" : "h-[5.5rem]"
        }`}
        ref={box}
        role="region"
        tabIndex={0}
      >
        {text}
      </div>
    </div>
  );
}
