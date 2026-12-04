import { updateCatalogImage } from "@/app/inventory/actions";
import { createClient } from "@/lib/supabase/client";

export const IMAGE_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/avif", "avif"],
]);
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_ACCEPT = Array.from(IMAGE_TYPES.keys()).join(",");

/** A message if the file cannot be used as a catalog picture, else null. */
export function checkImageFile(file: { type: string; size: number }) {
  if (!IMAGE_TYPES.has(file.type))
    return "Choose a JPG, PNG, WebP, or AVIF image.";
  if (file.size > MAX_IMAGE_BYTES) return "Image must be 5 MB or smaller.";
  return null;
}

/**
 * Uploads a picture for an existing catalog item and attaches it. Returns an
 * error message, or null on success. A previous picture, if any, is removed
 * only after the new one is saved.
 */
export async function uploadCatalogImage({
  organizationId,
  entityType,
  entityId,
  file,
  currentPath,
}: {
  organizationId: string;
  entityType: "ingredients" | "products" | "cocktails";
  entityId: string;
  file: File;
  currentPath?: string | null;
}): Promise<string | null> {
  const problem = checkImageFile(file);
  if (problem) return problem;
  try {
    const supabase = createClient();
    const extension = IMAGE_TYPES.get(file.type);
    const path = `${organizationId}/${entityType}/${entityId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("catalog-images")
      .upload(path, file, {
        cacheControl: "31536000",
        contentType: file.type,
        upsert: false,
      });
    if (uploadError) return "Upload failed. Please try another image.";

    const result = await updateCatalogImage(entityType, entityId, path);
    if (result.error) {
      await supabase.storage.from("catalog-images").remove([path]);
      return result.error;
    }
    if (currentPath) {
      await supabase.storage.from("catalog-images").remove([currentPath]);
    }
    return null;
  } catch {
    return "Upload could not finish. Refresh to check the picture and try again.";
  }
}
