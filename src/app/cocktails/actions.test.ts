import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, formData, OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/revalidate-workspace", () => ({ revalidateWorkspace: vi.fn() }));
vi.mock("@/data/measurement", () => ({ getIngredientUnit: vi.fn() }));

const from = vi.fn();
const requireRole = vi.fn();
vi.mock("@/data/auth", () => ({
  MANAGER_ROLES: ["owner", "manager"],
  requireRole: (...args: unknown[]) => requireRole(...args),
}));

import { archiveCocktail, deleteRecipeLine, updateCocktail } from "./actions";

const details = {
  name: "Negroni",
  instructions: "Stir with ice.",
};

beforeEach(() => {
  vi.clearAllMocks();
  requireRole.mockResolvedValue({
    supabase: { from },
    membership: { organization_id: OTHER_UUID, role: "manager" },
  });
});

describe("updateCocktail", () => {
  it("requires the manager roles", async () => {
    from.mockReturnValue(fakeQuery({ data: { id: UUID }, error: null }).query);
    await updateCocktail(UUID, {}, formData(details));
    expect(requireRole).toHaveBeenCalledWith(["owner", "manager"], "manage recipes");
  });

  it("propagates the permission error for bartenders", async () => {
    requireRole.mockRejectedValue(new Error("no permission"));
    await expect(updateCocktail(UUID, {}, formData(details))).rejects.toThrow(
      "no permission",
    );
    expect(from).not.toHaveBeenCalled();
  });

  it("rejects a non-uuid id without querying", async () => {
    const result = await updateCocktail("nope", {}, formData(details));
    expect(result).toMatchObject({ status: "error", message: "Cocktail not found." });
    expect(from).not.toHaveBeenCalled();
  });

  it("no longer reports success when no row matched", async () => {
    from.mockReturnValue(fakeQuery({ data: null, error: null }).query);
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result).toMatchObject({ status: "error", message: "Cocktail not found." });
  });

  it("scopes the update to the organization and reports success", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result.status).toBe("success");
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });

  it("maps a duplicate name to a friendly message", async () => {
    from.mockReturnValue(
      fakeQuery({ data: null, error: { code: "23505", message: "dup" } }).query,
    );
    const result = await updateCocktail(UUID, {}, formData(details));
    expect(result.message).toBe("That cocktail name is already in use.");
  });
});

describe("deleteRecipeLine", () => {
  it("rejects a non-uuid id without querying", async () => {
    const result = await deleteRecipeLine({}, formData({ id: "nope" }));
    expect(result.status).toBe("error");
    expect(from).not.toHaveBeenCalled();
  });

  it("deletes within the organization", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    const result = await deleteRecipeLine({}, formData({ id: UUID }));
    expect(result.status).toBe("success");
    expect(q.called("delete")).toBe(true);
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
  });
});

describe("archiveCocktail", () => {
  it("ignores a non-uuid id instead of throwing", async () => {
    await expect(archiveCocktail(formData({ id: "nope" }))).resolves.toBeUndefined();
    expect(from).not.toHaveBeenCalled();
  });

  it("archives by setting is_active to false", async () => {
    const q = fakeQuery({ data: { id: UUID }, error: null });
    from.mockReturnValue(q.query);
    await archiveCocktail(formData({ id: UUID }));
    expect(q.args("update")).toEqual([{ is_active: false }]);
  });
});
