"use client";

import { ImageUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { TakePhotoButton } from "@/components/take-photo";
import { IMAGE_ACCEPT } from "@/lib/catalog-image-upload";

const button =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-secondary hover:bg-surface-muted";

/**
 * An optional photo in a form that creates something: taken with the camera or
 * picked from a file. Either way it ends up in one file input called `name`.
 */
export function PhotoField({ name, note }: { name: string; note?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<{
    name: string;
    url: string | null;
  } | null>(null);

  function show(file: File | undefined) {
    setPicked(
      file
        ? {
            name: file.name,
            url: file.type.startsWith("image/")
              ? URL.createObjectURL(file)
              : null,
          }
        : null,
    );
  }

  // The form clears the file input when it resets; clear the preview with it.
  useEffect(() => {
    const form = inputRef.current?.form;
    const reset = () => setPicked(null);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);

  const url = picked?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  return (
    <div className="text-sm font-medium text-secondary">
      Photo{" "}
      <span className="font-normal text-muted-foreground">(optional)</span>
      <input
        accept={IMAGE_ACCEPT}
        aria-label="Photo"
        className="hidden"
        name={name}
        onChange={(event) => show(event.currentTarget.files?.[0])}
        ref={inputRef}
        type="file"
      />
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <TakePhotoButton
          className={button}
          iconSize={17}
          onPhoto={(photo) => {
            if (!inputRef.current) return;
            const files = new DataTransfer();
            files.items.add(photo);
            inputRef.current.files = files.files;
            show(photo);
          }}
        />
        <button
          className={button}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          <ImageUp size={17} /> Upload image
        </button>
      </div>
      {picked ? (
        <div className="mt-2 flex items-center gap-3">
          {picked.url ? (
            // A local preview of the photo, which next/image cannot load.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt="Chosen photo"
              className="h-20 w-16 shrink-0 rounded-lg bg-surface-subtle object-contain"
              src={picked.url}
            />
          ) : null}
          <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
            {picked.name}
          </span>
          <button
            aria-label="Remove chosen photo"
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-surface-muted"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              setPicked(null);
            }}
            type="button"
          >
            <X size={16} />
          </button>
        </div>
      ) : null}
      {note ? (
        <span className="mt-1.5 block text-xs font-normal text-muted-foreground">
          {note}
        </span>
      ) : null}
    </div>
  );
}
