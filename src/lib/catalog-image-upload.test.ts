import { beforeEach, describe, expect, it, vi } from "vitest";

const upload = vi.fn();
const remove = vi.fn();
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    storage: { from: () => ({ upload, remove }) },
  }),
}));
const updateCatalogImage = vi.fn();
vi.mock("@/app/inventory/actions", () => ({
  updateCatalogImage: (...args: unknown[]) => updateCatalogImage(...args),
}));

import { checkImageFile, uploadCatalogImage } from "./catalog-image-upload";

const ORG = "123e4567-e89b-42d3-a456-426614174000";
const COCKTAIL = "223e4567-e89b-42d3-a456-426614174001";
const png = () => new File([new Uint8Array(10)], "photo.png", { type: "image/png" });

beforeEach(() => {
  vi.clearAllMocks();
  upload.mockResolvedValue({ error: null });
  remove.mockResolvedValue({ error: null });
  updateCatalogImage.mockResolvedValue({ error: null });
});

describe("checkImageFile", () => {
  it("accepts JPG, PNG, WebP and AVIF up to 5 MB", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/avif"])
      expect(checkImageFile({ type, size: 5 * 1024 * 1024 })).toBeNull();
  });

  it("rejects other types and anything over 5 MB", () => {
    expect(checkImageFile({ type: "image/gif", size: 10 })).toMatch(/JPG, PNG, WebP, or AVIF/);
    expect(checkImageFile({ type: "text/plain", size: 10 })).toMatch(/JPG, PNG, WebP, or AVIF/);
    expect(checkImageFile({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toBe(
      "Image must be 5 MB or smaller.",
    );
  });
});

describe("uploadCatalogImage", () => {
  const args = { organizationId: ORG, entityType: "cocktails" as const, entityId: COCKTAIL };

  it("stores the file under the organization's folder and attaches it", async () => {
    expect(await uploadCatalogImage({ ...args, file: png() })).toBeNull();
    const [path, , options] = upload.mock.calls[0];
    expect(path).toMatch(new RegExp(`^${ORG}/cocktails/${COCKTAIL}/[0-9a-f-]{36}\\.png$`));
    expect(options).toMatchObject({ contentType: "image/png", upsert: false });
    expect(updateCatalogImage).toHaveBeenCalledWith("cocktails", COCKTAIL, path);
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes the previous picture only after the new one is saved", async () => {
    await uploadCatalogImage({ ...args, file: png(), currentPath: "old/path.jpg" });
    expect(remove).toHaveBeenCalledWith(["old/path.jpg"]);
  });

  it("does not touch storage for an unusable file", async () => {
    const result = await uploadCatalogImage({
      ...args,
      file: new File(["x"], "notes.txt", { type: "text/plain" }),
    });
    expect(result).toMatch(/JPG, PNG, WebP, or AVIF/);
    expect(upload).not.toHaveBeenCalled();
  });

  it("reports a failed upload without attaching anything", async () => {
    upload.mockResolvedValue({ error: { message: "nope" } });
    expect(await uploadCatalogImage({ ...args, file: png() })).toBe(
      "Upload failed. Please try another image.",
    );
    expect(updateCatalogImage).not.toHaveBeenCalled();
  });

  it("deletes the uploaded file again if it could not be attached", async () => {
    updateCatalogImage.mockResolvedValue({ error: "Could not attach the uploaded image." });
    const result = await uploadCatalogImage({
      ...args,
      file: png(),
      currentPath: "old/path.jpg",
    });
    expect(result).toBe("Could not attach the uploaded image.");
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove.mock.calls[0][0][0]).toBe(upload.mock.calls[0][0]);
  });

  it("turns an unexpected failure into a message", async () => {
    upload.mockRejectedValue(new Error("network"));
    expect(await uploadCatalogImage({ ...args, file: png() })).toMatch(/could not finish/i);
  });
});
