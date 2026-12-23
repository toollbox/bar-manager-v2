"use client";

import { Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Plenty for a catalog picture, and far below the upload limit.
const MAX_HEIGHT = 1280;
// Bottles are tall, so photos are too: the middle of a wide camera is kept.
const WIDTH_TO_HEIGHT = 3 / 4;

/** A button that opens the camera and hands over the photo once accepted. */
export function TakePhotoButton({
  onPhoto,
  className,
  disabled = false,
  iconSize = 16,
}: {
  onPhoto: (photo: File) => void;
  className: string;
  disabled?: boolean;
  iconSize?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className={className}
        disabled={disabled}
        onClick={() => setOpen(true)}
        type="button"
      >
        <Camera size={iconSize} /> Take photo
      </button>
      {open
        ? createPortal(
            <CameraSheet
              onClose={() => setOpen(false)}
              onPhoto={(photo) => {
                setOpen(false);
                onPhoto(photo);
              }}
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
    return "Camera access was blocked. Allow the camera for this site in your browser settings, or upload an image instead.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No camera was found. Upload an image instead.";
  return "The camera could not start. Upload an image instead.";
}

function CameraSheet({
  onPhoto,
  onClose,
}: {
  onPhoto: (photo: File) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [taken, setTaken] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    const release = () => stream?.getTracks().forEach((track) => track.stop());
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        // Browsers only give the camera to secure (https or localhost) pages.
        setProblem(
          "The camera needs a secure (https) page. Upload an image instead.",
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        // Closed while the camera was starting.
        if (closed || !videoRef.current) release();
        else videoRef.current.srcObject = stream;
      } catch (error) {
        if (!closed) setProblem(cameraProblem(error));
      }
    }
    void start();
    return () => {
      closed = true;
      release();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const url = taken?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  function take() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    // The same centred cut-out that the preview shows (object-cover).
    const width = Math.min(
      video.videoWidth,
      video.videoHeight * WIDTH_TO_HEIGHT,
    );
    const height = width / WIDTH_TO_HEIGHT;
    const canvas = document.createElement("canvas");
    canvas.height = Math.round(Math.min(height, MAX_HEIGHT));
    canvas.width = Math.round(canvas.height * WIDTH_TO_HEIGHT);
    canvas
      .getContext("2d")
      ?.drawImage(
        video,
        (video.videoWidth - width) / 2,
        (video.videoHeight - height) / 2,
        width,
        height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setProblem("The photo could not be taken. Upload an image instead.");
          return;
        }
        setTaken({
          file: new File([blob], "photo.jpg", { type: "image/jpeg" }),
          url: URL.createObjectURL(blob),
        });
      },
      "image/jpeg",
      0.88,
    );
  }

  const primary =
    "h-11 flex-1 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60";
  return (
    <div
      aria-label="Take a photo"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"
      role="dialog"
    >
      <div className="max-h-full w-full max-w-sm overflow-y-auto rounded-2xl bg-surface shadow-xl">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="font-semibold">Take a photo</h2>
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
          <p className="mx-5 mb-5 rounded-xl bg-warning-soft px-3.5 py-2.5 text-sm text-warning">
            {problem}
          </p>
        ) : (
          <>
            <div className="relative mx-5 aspect-[3/4] overflow-hidden rounded-xl bg-black">
              <video
                aria-label="Camera view"
                autoPlay
                className="size-full object-cover"
                muted
                onLoadedData={() => setReady(true)}
                playsInline
                ref={videoRef}
              />
              {taken ? (
                // A local preview of the photo, which next/image cannot load.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt="The photo you took"
                  className="absolute inset-0 size-full object-cover"
                  src={taken.url}
                />
              ) : null}
            </div>
            <div className="flex gap-2 px-5 py-4">
              {taken ? (
                <>
                  <button
                    className="h-11 flex-1 rounded-xl border border-border px-4 text-sm font-semibold text-secondary hover:bg-surface-muted"
                    onClick={() => setTaken(null)}
                    type="button"
                  >
                    Retake
                  </button>
                  <button
                    className={primary}
                    onClick={() => onPhoto(taken.file)}
                    type="button"
                  >
                    Use photo
                  </button>
                </>
              ) : (
                <button
                  className={primary}
                  disabled={!ready}
                  onClick={take}
                  type="button"
                >
                  {ready ? "Take photo" : "Starting the camera…"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
