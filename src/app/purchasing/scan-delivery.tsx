"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  lookupBarcode,
  type BarcodeLookup,
} from "@/app/inventory/barcode-actions";
import { BarcodeMatch } from "@/app/inventory/barcode-match";
import { ReceiveForm } from "@/app/purchasing/receive-form";
import { renderStock } from "@/components/quantity";
import { ScanBarcodeButton } from "@/components/scan-barcode";
import { useVolumeUnit } from "@/components/volume-unit-context";
import { formatQuantity, type BaseUnit } from "@/domain/units";

type Item = {
  id: string;
  label: string;
  barcode: string | null;
  /** On the reorder list below, with its own form. */
  due: boolean;
  quantity: number;
  bottleSize: number | null;
  baseUnit: BaseUnit;
  stockUnit: string;
};

type Match = Exclude<BarcodeLookup, { status: "invalid" | "existing" }>;

/**
 * Scan a delivered bottle to add it to stock. A product on the reorder list
 * jumps to its card; any other product gets a form here. A barcode nobody has
 * yet can be saved to a product first.
 */
export function ScanDelivery({
  items,
  locationId,
  locationName,
}: {
  items: Item[];
  locationId: string;
  locationName: string;
}) {
  const volumeUnit = useVolumeUnit();
  const [message, setMessage] = useState<{
    text: string;
    tone?: "success";
    inventoryLink?: boolean;
  } | null>(null);
  const [receivingId, setReceivingId] = useState<string | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [looking, startLookup] = useTransition();
  const receiving = items.find((item) => item.id === receivingId);

  function find(barcode: string) {
    setMessage(null);
    setMatch(null);
    setReceivingId(null);
    const item = items.find((candidate) => candidate.barcode === barcode);
    if (!item) {
      startLookup(async () => {
        try {
          applyLookup(await lookupBarcode(barcode));
        } catch {
          setMessage({ text: "Could not look up the barcode. Try again." });
        }
      });
      return;
    }
    const card = item.due
      ? document.getElementById(`reorder-${item.id}`)
      : null;
    if (!card) {
      setReceivingId(item.id);
      return;
    }
    setMessage({ text: `Found ${item.label}.` });
    // Moving to the hash scrolls to the line and lights it up (:target).
    window.location.hash = `reorder-${item.id}`;
    card.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus({
      preventScroll: true,
    });
  }

  function applyLookup(result: BarcodeLookup) {
    if (result.status === "invalid") {
      setMessage({ text: "That is not a valid barcode." });
    } else if (result.status === "existing") {
      // Saved after this page was loaded, or archived.
      if (items.some((item) => item.id === result.product.id))
        setReceivingId(result.product.id);
      else
        setMessage({
          text: result.product.active
            ? `${result.product.label} was just added. Reload this page and scan it again.`
            : `${result.product.label} is archived. Restore it under Archived catalog first.`,
          inventoryLink: !result.product.active,
        });
    } else if (result.candidates.length > 0) {
      setMatch(result);
    } else {
      askToAdd(result);
    }
  }

  function askToAdd(result: Match) {
    const name =
      result.status === "found"
        ? [result.brand, result.name].filter(Boolean).join(" ")
        : "";
    setMessage({
      text: `${name ? `This looks like ${name}, which` : "This bottle"} is not in your inventory yet. Scan it under Add Branded Product to add it with its opening stock.`,
      inventoryLink: true,
    });
  }

  return (
    <>
      <ScanBarcodeButton
        className="flex h-[4.5rem] min-w-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
        label="Scan delivery"
        onBarcode={find}
      />
      {looking ? (
        <p className="text-sm text-muted-foreground sm:col-span-full">
          Looking it up…
        </p>
      ) : null}
      {message ? (
        <p
          aria-live="polite"
          className={`text-sm sm:col-span-full ${message.tone === "success" ? "rounded-xl bg-success-soft px-3.5 py-2.5 text-success" : "text-muted-foreground"}`}
        >
          {message.text}
          {message.inventoryLink ? (
            <>
              {" "}
              <Link className="font-semibold underline" href="/inventory">
                Go to Inventory
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
      {match ? (
        <div className="sm:col-span-full">
          <BarcodeMatch
            barcode={match.barcode}
            candidates={match.candidates}
            key={match.barcode}
            onDismiss={() => {
              setMatch(null);
              askToAdd(match);
            }}
            onLinked={(result) => {
              setMatch(null);
              setMessage({ text: result.message ?? "Barcode saved." });
              setReceivingId(result.productId ?? null);
            }}
            size={match.status === "found" ? match.size : null}
          />
        </div>
      ) : null}
      {receiving ? (
        <section
          aria-label="Scanned delivery"
          className="rounded-2xl border border-accent bg-surface p-5 ring-4 ring-accent/20 sm:col-span-full"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Add to {locationName}
              </p>
              <h2 className="mt-1 font-semibold">{receiving.label}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                On hand:{" "}
                {renderStock(
                  receiving.quantity,
                  receiving.baseUnit,
                  receiving.stockUnit,
                  volumeUnit,
                )}
              </p>
            </div>
            <button
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-surface-muted"
              onClick={() => setReceivingId(null)}
              type="button"
            >
              <X size={18} />
            </button>
          </div>
          <ReceiveForm
            // Starts again when the bottle size was just corrected.
            key={`${receiving.id}-${receiving.bottleSize}`}
            locationId={locationId}
            notes="Received from a scanned delivery"
            onReceived={(text) => {
              setReceivingId(null);
              setMessage({
                text: `${receiving.label}: ${text}`,
                tone: "success",
              });
            }}
            productId={receiving.id}
            stockUnit={receiving.stockUnit}
            suggestedQuantity={receiving.bottleSize ?? 0}
            unit={receiving.baseUnit}
          />
          {receiving.bottleSize ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Starts at one bottle (
              {formatQuantity(
                receiving.bottleSize,
                receiving.baseUnit,
                volumeUnit,
              )}
              ). Change it if more arrived.
            </p>
          ) : null}
        </section>
      ) : null}
    </>
  );
}
