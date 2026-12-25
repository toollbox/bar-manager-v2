"use client";

import { ImageUp, LoaderCircle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { removeCatalogImage } from "@/app/inventory/actions";
import { TakePhotoButton } from "@/components/take-photo";
import { getStorageImageUrl } from "@/lib/catalog-images";
import { uploadCatalogImage } from "@/lib/catalog-image-upload";
import type { IconLabel } from "@/lib/ingredient-icons";

export function CatalogImage({
  organizationId,
  entityType,
  entityId,
  currentPath,
  imageUrl,
  fallbackUrl,
  fallbackLabel,
  alt,
  compact = false,
  canUpload = true,
  aspect = "landscape",
  fit = "cover",
}: {
  organizationId: string;
  entityType: "ingredients" | "products" | "cocktails";
  entityId: string;
  currentPath?: string | null;
  imageUrl?: string | null;
  fallbackUrl: string;
  /** A name written on the fallback icon's empty label. */
  fallbackLabel?: IconLabel;
  alt: string;
  compact?: boolean;
  canUpload?: boolean;
  aspect?: "landscape" | "portrait" | "square";
  fit?: "cover" | "contain";
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const src =
    (currentPath && getStorageImageUrl(currentPath)) || imageUrl || fallbackUrl;

  const buttonClass = `${compact ? "text-xs" : "w-full rounded-xl border border-border px-3 py-2 text-sm"} inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-semibold text-secondary hover:bg-surface-muted disabled:opacity-60`;

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    setError(null);
    const problem = await uploadCatalogImage({
      organizationId,
      entityType,
      entityId,
      file,
      currentPath,
    });
    setUploading(false);
    if (problem) setError(problem);
    else router.refresh();
  }

  async function remove() {
    if (!confirm("Remove this photo? It cannot be brought back.")) return;
    setUploading(true);
    setError(null);
    try {
      const result = await removeCatalogImage(entityType, entityId);
      if (result.error) setError(result.error);
      else router.refresh();
    } catch {
      setError("Could not remove the photo. Refresh and try again.");
    }
    setUploading(false);
  }

  return (
    <div className={compact ? "flex items-center gap-3" : "space-y-3"}>
      <div
        aria-label={alt}
        className={`relative overflow-hidden bg-surface-subtle ${compact ? "size-16 shrink-0 rounded-xl" : `${aspect === "portrait" ? "aspect-[4/5]" : aspect === "square" ? "aspect-square" : "aspect-[4/3]"} w-full rounded-2xl`}`}
        role="img"
        style={{
          backgroundImage: `${fit === "cover" && !compact ? "linear-gradient(to top, rgba(28,25,23,.12), transparent 55%), " : ""}url("${src.replaceAll('"', "%22")}")`,
          backgroundPosition: "center",
          // The small tile shows all of a tall bottle photo instead of its middle.
          backgroundSize:
            currentPath || imageUrl ? (compact ? "contain" : "cover") : fit,
          backgroundRepeat: "no-repeat",
        }}
      >
        {fallbackLabel && src === fallbackUrl ? (
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full"
            viewBox="0 0 200 200"
          >
            {fallbackLabel.lines.map((line, index) => (
              <text
                fill="#4A3426"
                fontFamily="Arial Rounded MT Bold, Arial, sans-serif"
                fontSize={fallbackLabel.size}
                fontWeight="700"
                key={index}
                textAnchor="middle"
                x={line.x}
                y={line.y}
              >
                {line.text}
              </text>
            ))}
          </svg>
        ) : null}
        {uploading ? (
          <span className="absolute inset-0 grid place-items-center bg-black/55 text-overlay-foreground">
            <LoaderCircle className="animate-spin" size={20} />
          </span>
        ) : null}
      </div>
      {canUpload ? (
        <div className={compact ? "min-w-0" : ""}>
          {canUpload ? (
            <>
              <input
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="hidden"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  void upload(file);
                }}
                ref={inputRef}
                type="file"
              />
              <div
                className={
                  compact
                    ? "flex flex-col items-start gap-2"
                    : "grid grid-cols-2 gap-2"
                }
              >
                <TakePhotoButton
                  className={buttonClass}
                  disabled={uploading}
                  iconSize={compact ? 14 : 16}
                  onPhoto={(photo) => void upload(photo)}
                />
                <button
                  className={buttonClass}
                  disabled={uploading}
                  onClick={() => inputRef.current?.click()}
                  type="button"
                >
                  <ImageUp size={compact ? 14 : 16} />{" "}
                  {currentPath ? "Replace" : "Upload image"}
                </button>
                {currentPath ? (
                  <button
                    className={`${buttonClass} ${compact ? "" : "col-span-2"}`}
                    disabled={uploading}
                    onClick={() => void remove()}
                    type="button"
                  >
                    <Trash2 size={compact ? 14 : 16} /> Remove photo
                  </button>
                ) : null}
              </div>
              {error ? (
                <p className="mt-1 text-xs text-danger">{error}</p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
