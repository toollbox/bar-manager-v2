"use client";

import { useState } from "react";

import { ScanBarcodeButton } from "@/components/scan-barcode";

type Item = { id: string; label: string; barcode: string | null; due: boolean };

/** Scan a delivered bottle to jump to its line, ready to enter the quantity. */
export function ScanToFind({ items }: { items: Item[] }) {
  const [message, setMessage] = useState("");

  function find(barcode: string) {
    const item = items.find((candidate) => candidate.barcode === barcode);
    if (!item) {
      setMessage(
        "No product has that barcode yet. Scan it under Add Branded Product on the Inventory page to match or add it.",
      );
      return;
    }
    const card = item.due
      ? document.getElementById(`reorder-${item.id}`)
      : null;
    if (!card) {
      setMessage(
        `${item.label} is not on the reorder list. Record it under Record a stock movement on the Inventory page.`,
      );
      return;
    }
    setMessage(`Found ${item.label}.`);
    // Moving to the hash scrolls to the line and lights it up (:target).
    window.location.hash = `reorder-${item.id}`;
    card.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus({
      preventScroll: true,
    });
  }

  return (
    <>
      <ScanBarcodeButton
        className="flex h-[4.5rem] min-w-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
        label="Scan delivery"
        onBarcode={find}
      />
      {message ? (
        <p
          aria-live="polite"
          className="text-sm text-muted-foreground sm:col-span-full"
        >
          {message}
        </p>
      ) : null}
    </>
  );
}
