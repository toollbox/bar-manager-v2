import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, formData, OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/revalidate-workspace", () => ({ revalidateWorkspace: vi.fn() }));
vi.mock("@/data/measurement", () => ({
  getIngredientUnit: vi.fn(),
  getProductMeasurement: vi.fn(),
}));

const from = vi.fn();
const rpc = vi.fn();
const requireRole = vi.fn();
vi.mock("@/data/auth", () => ({
  MANAGER_ROLES: ["owner", "manager"],
  requireRole: (...args: unknown[]) => requireRole(...args),
}));

import { getIngredientUnit } from "@/data/measurement";
import {
  createInventoryProduct,
  removeCatalogImage,
  setCatalogActive,
  updateCatalogImage,
} from "./actions";

const prefix = `${OTHER_UUID}/ingredients/${UUID}/`;

beforeEach(() => {
  vi.clearAllMocks();
  requireRole.mockResolvedValue({
    supabase: { from, rpc },
    membership: { organization_id: OTHER_UUID, role: "manager" },
  });
});

describe("updateCatalogImage", () => {
  it("accepts one plain file name in the item's folder", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    const path = `${prefix}${OTHER_UUID}.webp`;
    await expect(updateCatalogImage("ingredients", UUID, path)).resolves.toEqual({
      error: null,
    });
    expect(q.args("update")).toEqual([{ image_path: path }]);
  });

  it.each([
    ["a path traversal segment", `${prefix}../other/x.png`],
    ["a nested folder", `${prefix}sub/x.png`],
    ["a double dot in the name", `${prefix}a..b.png`],
    ["a hidden file", `${prefix}.env`],
    ["an empty file name", prefix],
    ["another organization's prefix", `${UUID}/ingredients/${UUID}/x.png`],
    ["another entity type", `${OTHER_UUID}/products/${UUID}/x.png`],
  ])("rejects %s", async (_label, path) => {
    await expect(updateCatalogImage("ingredients", UUID, path)).resolves.toEqual({
      error: "Invalid image path.",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects an invalid entity id or type before the role check", async () => {
    await expect(updateCatalogImage("ingredients", "x", "p")).resolves.toEqual({
      error: "Invalid catalog item.",
    });
    expect(requireRole).not.toHaveBeenCalled();
  });

  it("propagates the permission error for non-managers", async () => {
    requireRole.mockRejectedValue(new Error("no permission"));
    await expect(
      updateCatalogImage("ingredients", UUID, `${prefix}x.png`),
    ).rejects.toThrow("no permission");
  });
});

describe("removeCatalogImage", () => {
  it("clears the picture in this workspace, then deletes the file", async () => {
    const path = `${prefix}photo.jpg`;
    const read = fakeQuery({ data: { image_path: path }, error: null });
    const write = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValueOnce(read.query).mockReturnValueOnce(write.query);
    const remove = vi.fn().mockResolvedValue({ error: null });
    requireRole.mockResolvedValue({
      supabase: { from, storage: { from: () => ({ remove }) } },
      membership: { organization_id: OTHER_UUID, role: "manager" },
    });
    await expect(removeCatalogImage("ingredients", UUID)).resolves.toEqual({
      error: null,
    });
    expect(write.args("update")).toEqual([{ image_path: null }]);
    expect(write.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
    expect(remove).toHaveBeenCalledWith([path]);
  });

  it("keeps the file when the item could not be changed", async () => {
    from
      .mockReturnValueOnce(
        fakeQuery({ data: { image_path: "x" }, error: null }).query,
      )
      .mockReturnValueOnce(
        fakeQuery({ data: null, error: { message: "no" } }).query,
      );
    const result = await removeCatalogImage("products", UUID);
    expect(result.error).toBe("Could not remove the photo.");
  });
});

describe("setCatalogActive", () => {
  it("rejects an unknown table and a bad id", async () => {
    const result = await setCatalogActive(
      "organizations" as "ingredients",
      UUID,
      false,
      {},
    );
    expect(result.status).toBe("error");
    expect(from).not.toHaveBeenCalled();
  });
});

describe("createInventoryProduct", () => {
  const fields = {
    ingredientId: UUID,
    locationId: OTHER_UUID,
    brand: "Smirnoff",
    name: "No. 21",
    stockUnit: "ml",
    bottleSizeUnit: "ml",
    openingQuantity: "0",
    openingQuantityUnit: "ml",
    reorderPoint: "0",
    reorderPointUnit: "ml",
    targetStock: "0",
    targetStockUnit: "ml",
    imageUrl: "https://example.com/a.png",
    injected: "ignored",
  };

  it("saves the image URL in the same RPC call as the product", async () => {
    vi.mocked(getIngredientUnit).mockResolvedValue("ml");
    rpc.mockResolvedValue({ data: UUID, error: null });
    const result = await createInventoryProduct({}, formData(fields));
    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0][1]).toMatchObject({
      product_image_url: "https://example.com/a.png",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("returns one error and creates nothing when the RPC fails", async () => {
    vi.mocked(getIngredientUnit).mockResolvedValue("ml");
    rpc.mockResolvedValue({ data: null, error: { message: "fail" } });
    const result = await createInventoryProduct({}, formData(fields));
    expect(result).toMatchObject({
      status: "error",
      message: "Could not add this branded product.",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects a non-https image URL before any database call", async () => {
    const result = await createInventoryProduct(
      {},
      formData({ ...fields, imageUrl: "http://example.com/a.png" }),
    );
    expect(result.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});
