import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/revalidate-workspace", () => ({ revalidateWorkspace: vi.fn() }));
vi.mock("@/data/measurement", () => ({ getProductMeasurement: vi.fn() }));

const from = vi.fn();
const requireRole = vi.fn();
vi.mock("@/data/auth", () => ({
  MANAGER_ROLES: ["owner", "manager"],
  requireRole: (...args: unknown[]) => requireRole(...args),
}));

import { getProductMeasurement } from "@/data/measurement";
import { linkBarcode, lookupBarcode } from "./barcode-actions";

const barcode = "5000299225004";

beforeEach(() => {
  vi.clearAllMocks();
  requireRole.mockResolvedValue({
    supabase: { from },
    membership: { organization_id: OTHER_UUID, role: "manager" },
  });
  vi.mocked(getProductMeasurement).mockResolvedValue({
    baseUnit: "ml",
    stockUnit: "ml",
    cost: null,
  });
});

describe("linkBarcode", () => {
  it("saves the barcode and size only to a product without a barcode", async () => {
    const q = fakeQuery({
      data: { id: UUID, brand: "Monin", name: "Agave" },
      error: null,
    });
    from.mockReturnValue(q.query);
    const result = await linkBarcode({
      productId: UUID,
      barcode: "5000299-225004",
      size: { amount: 750, unit: "ml" },
    });
    expect(result).toMatchObject({ status: "success", productId: UUID });
    expect(q.args("update")).toEqual([{ barcode, bottle_size: 750 }]);
    expect(q.args("is")).toEqual(["barcode", null]);
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });

  it("keeps the saved size when none is given", async () => {
    const q = fakeQuery({
      data: { id: UUID, brand: "Monin", name: "Agave" },
      error: null,
    });
    from.mockReturnValue(q.query);
    await linkBarcode({ productId: UUID, barcode });
    expect(q.args("update")).toEqual([{ barcode }]);
  });

  it("does not replace a barcode the product already has", async () => {
    from.mockReturnValue(fakeQuery({ data: null, error: null }).query);
    const result = await linkBarcode({ productId: UUID, barcode });
    expect(result.message).toContain("already has a barcode");
  });

  it("names the product a barcode already belongs to", async () => {
    from
      .mockReturnValueOnce(
        fakeQuery({ data: null, error: { code: "23505" } }).query,
      )
      .mockReturnValueOnce(
        fakeQuery({
          data: {
            id: OTHER_UUID,
            brand: "Smirnoff",
            name: "No. 21",
            variant: null,
            is_active: true,
          },
          error: null,
        }).query,
      );
    const result = await linkBarcode({ productId: UUID, barcode });
    expect(result).toMatchObject({
      status: "error",
      message: "That barcode already belongs to Smirnoff No. 21.",
    });
  });

  it("rejects a bad barcode, size or unit without writing", async () => {
    for (const input of [
      { productId: UUID, barcode: "123" },
      { productId: "x", barcode },
      { productId: UUID, barcode, size: { amount: 0, unit: "ml" as const } },
      { productId: UUID, barcode, size: { amount: 5, unit: "g" as const } },
    ])
      expect((await linkBarcode(input)).status).toBe("error");
    expect(from).not.toHaveBeenCalled();
  });
});

describe("lookupBarcode", () => {
  const fetchMock = vi.fn();
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });
  const gin = {
    items: [
      {
        brand: "Beefeater",
        title: "Beefeater London Dry Gin 1.75 L",
        category: "Spirits > Gin",
      },
    ],
  };
  const askedHosts = () =>
    fetchMock.mock.calls.map(([url]) => new URL(String(url)).host);

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    from.mockImplementation((table: string) =>
      table === "ingredients"
        ? fakeQuery({
            data: [{ id: UUID, name: "Gin", base_unit: "ml" }],
            error: null,
          }).query
        : fakeQuery({ data: null, error: null }).query,
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("does not ask the second service when the first names the brand", async () => {
    fetchMock.mockResolvedValueOnce(
      json({ status: 1, product: { brands: "Monin", product_name: "Agave" } }),
    );
    expect(await lookupBarcode(barcode)).toMatchObject({
      status: "found",
      source: "Open Food Facts",
      brand: "Monin",
    });
    expect(askedHosts()).toEqual(["world.openfoodfacts.org"]);
  });

  it("asks UPCitemdb when the first has nothing or no brand", async () => {
    for (const first of [
      () => json({}, 404),
      () => json({ status: 1, product: { product_name: "Whiskey" } }),
      () => json({}, 500),
    ]) {
      fetchMock.mockResolvedValueOnce(first()).mockResolvedValueOnce(json(gin));
      expect(await lookupBarcode(barcode)).toMatchObject({
        status: "found",
        source: "UPCitemdb",
        brand: "Beefeater",
        name: "London Dry Gin",
        size: { amount: 1750, baseUnit: "ml" },
        ingredientId: UUID,
      });
    }
  });

  it("keeps a vague first answer when the second has nothing", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ status: 1, product: { product_name: "Whiskey" } }),
      )
      .mockResolvedValueOnce(json({ items: [] }));
    expect(await lookupBarcode(barcode)).toMatchObject({
      status: "found",
      source: "Open Food Facts",
      name: "Whiskey",
    });
  });

  it("tells not found apart from a service that did not answer", async () => {
    fetchMock
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(json({ items: [] }));
    expect((await lookupBarcode(barcode)).status).toBe("unknown");
    // The daily limit is used up.
    fetchMock
      .mockResolvedValueOnce(json({}, 404))
      .mockResolvedValueOnce(json({ code: "EXCEED_LIMIT" }, 429));
    expect((await lookupBarcode(barcode)).status).toBe("unavailable");
  });

  it("never sends a shop's own code to UPCitemdb", async () => {
    fetchMock.mockResolvedValueOnce(json({}, 404));
    expect((await lookupBarcode("2000000000015")).status).toBe("unknown");
    expect(askedHosts()).toEqual(["world.openfoodfacts.org"]);
  });
});
