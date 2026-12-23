"use client";

import { Keyboard, ScanBarcode, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cleanBarcode } from "@/domain/barcode";

type Props = {
  /** Called once with the digits of a scanned or typed barcode. */
  onBarcode: (barcode: string) => void;
  label?: string;
  className?: string;
};

/**
 * A button that opens the camera to read a product barcode. Typed or pasted
 * digits work too, and so does a USB scanner (it types the digits for you).
 */
export function ScanBarcodeButton({
  onBarcode,
  label = "Scan barcode",
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className={
          className ??
          "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
        }
        onClick={() => setOpen(true)}
        type="button"
      >
        <ScanBarcode size={17} /> {label}
      </button>
      {open
        ? // Outside the page's own forms: a form cannot sit inside another form.
          createPortal(
            <ScannerSheet
              onBarcode={(barcode) => {
                setOpen(false);
                onBarcode(barcode);
              }}
              onClose={() => setOpen(false)}
            />,
            document.body,
          )
        : null}
    </>
  );
}

function cameraProblem(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Camera access was blocked. Allow the camera for this site in your browser settings, or type the barcode below.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No camera was found. Type the barcode below instead.";
  return "The camera could not start. Type the barcode below instead.";
}

function ScannerSheet({
  onBarcode,
  onClose,
}: {
  onBarcode: (barcode: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState(false);
  // Always call the newest handler without restarting the camera.
  const handler = useRef(onBarcode);
  useEffect(() => {
    handler.current = onBarcode;
  });

  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | undefined;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        // Browsers only give the camera to secure (https or localhost) pages.
        setProblem(
          "The camera needs a secure (https) page. Type the barcode below instead.",
        );
        return;
      }
      try {
        const [
          { BrowserMultiFormatReader },
          { BarcodeFormat, DecodeHintType },
        ] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
        ]);
        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 120,
        });
        if (stopped) return;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
          },
        });
        const release = () =>
          stream.getTracks().forEach((track) => track.stop());
        // Closed while the camera was starting (React also starts effects twice
        // in development). Let go of this camera only: the video element may
        // already be showing the next one.
        if (stopped) {
          release();
          return;
        }
        stop = release;
        const controls = await reader.decodeFromStream(
          stream,
          videoRef.current ?? undefined,
          // The first frame can already hold a barcode, before `controls` below
          // is set, so stop with the controls given here.
          (result, _error, scan) => {
            const barcode = cleanBarcode(result?.getText());
            if (barcode && !stopped) {
              stopped = true;
              scan.stop();
              handler.current(barcode);
            }
          },
        );
        stop = () => controls.stop();
        if (stopped) controls.stop();
      } catch (error) {
        if (!stopped) setProblem(cameraProblem(error));
      }
    }
    void start();
    return () => {
      stopped = true;
      stop?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function submitTyped() {
    const barcode = cleanBarcode(typed);
    if (!barcode) {
      setTypedError(true);
      return;
    }
    onBarcode(barcode);
  }

  return (
    <div
      aria-label="Scan a barcode"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      role="dialog"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-xl">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-semibold">Scan a barcode</h2>
          <button
            aria-label="Close"
            className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-surface-muted"
            onClick={onClose}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        {problem ? (
          <p className="mx-5 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-warning">
            {problem}
          </p>
        ) : (
          <div className="relative mx-5 aspect-[4/3] overflow-hidden rounded-xl bg-black">
            <video
              aria-label="Camera view"
              className="size-full object-cover"
              muted
              playsInline
              ref={videoRef}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[12%] top-1/2 h-0.5 -translate-y-1/2 bg-accent shadow-[0_0_8px_var(--color-accent)]"
            />
          </div>
        )}
        {!problem ? (
          <p className="mx-5 mt-2 text-xs text-muted-foreground">
            Hold the barcode flat inside the frame, in good light.
          </p>
        ) : null}
        <form
          className="px-5 pb-5 pt-4"
          onSubmit={(event) => {
            event.preventDefault();
            submitTyped();
          }}
        >
          <label className="block text-sm font-medium text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Keyboard size={15} /> Or type the digits
            </span>
            <div className="mt-1.5 flex gap-2">
              <input
                autoComplete="off"
                className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3.5 text-sm outline-none focus:border-accent focus:ring-4 focus:ring-accent/10"
                inputMode="numeric"
                onChange={(event) => {
                  setTyped(event.target.value);
                  setTypedError(false);
                }}
                placeholder="5000299225004"
                value={typed}
              />
              <button
                className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
                type="submit"
              >
                Look up
              </button>
            </div>
          </label>
          {typedError ? (
            <p className="mt-2 text-sm text-danger">
              A barcode has 8, 12, 13 or 14 digits.
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
