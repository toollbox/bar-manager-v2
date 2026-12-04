"use client";

import { useEffect } from "react";

/**
 * Opens the collapsed section that holds the element a link points to
 * (`#product-…`), then scrolls to it. Runs on load and on every hash change.
 */
export function OpenOnTarget() {
  useEffect(() => {
    function reveal() {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      let opened = false;
      for (
        let section = target.closest("details");
        section;
        section = section.parentElement?.closest("details") ?? null
      ) {
        if (!section.open) {
          section.open = true;
          opened = true;
        }
      }
      if (opened) target.scrollIntoView({ block: "center" });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  return null;
}
