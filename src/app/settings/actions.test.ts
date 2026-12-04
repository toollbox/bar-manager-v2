import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, formData, OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/revalidate-workspace", () => ({ revalidateWorkspace: vi.fn() }));

const setCookie = vi.fn();
const clearCookie = vi.fn();
vi.mock("@/lib/workspace-cookies", () => ({
  LOCATION_COOKIE: "bar-location",
  ORGANIZATION_COOKIE: "bar-organization",
  setWorkspaceCookie: (...args: unknown[]) => setCookie(...args),
  clearWorkspaceCookie: (...args: unknown[]) => clearCookie(...args),
}));

const workspace = {
  role: "owner",
  from: vi.fn(),
  rpc: vi.fn(),
  locations: [{ id: UUID, name: "Main", timezone: "UTC" }],
};
vi.mock("@/data/workspace", () => ({
  requireWorkspace: async () => ({
    supabase: { from: workspace.from, rpc: workspace.rpc },
    membership: { organization_id: OTHER_UUID, role: workspace.role },
    locations: workspace.locations,
  }),
}));
vi.mock("@/data/auth", () => ({
  requireUser: async () => ({
    supabase: { from: workspace.from, rpc: workspace.rpc },
    userId: UUID,
  }),
}));

import {
  addLocation,
  revokeInvitation,
  saveDisplayName,
  saveVolumeUnit,
  selectLocation,
  setMemberName,
  setVolumeUnit,
  setSignupsEnabled,
  selectOrganization,
} from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  workspace.role = "owner";
});

describe("revokeInvitation", () => {
  it("rejects non-owners without touching the database", async () => {
    workspace.role = "manager";
    const result = await revokeInvitation({}, formData({ invitationId: UUID }));
    expect(result.error).toBe(true);
    expect(workspace.from).not.toHaveBeenCalled();
  });

  it("rejects an invalid id", async () => {
    const result = await revokeInvitation({}, formData({ invitationId: "x" }));
    expect(result).toMatchObject({ error: true, message: "Invalid invitation." });
    expect(workspace.from).not.toHaveBeenCalled();
  });

  it("deletes only pending invitations in the owner's organization", async () => {
    const q = fakeQuery({ data: [{ id: UUID }], error: null });
    workspace.from.mockReturnValue(q.query);
    const result = await revokeInvitation({}, formData({ invitationId: UUID }));
    expect(result).toEqual({ message: "Invitation revoked." });
    expect(workspace.from).toHaveBeenCalledWith("organization_invitations");
    expect(q.called("delete")).toBe(true);
    expect(q.calls).toContainEqual(["eq", ["id", UUID]]);
    expect(q.calls).toContainEqual(["eq", ["organization_id", OTHER_UUID]]);
    expect(q.calls).toContainEqual(["is", ["accepted_at", null]]);
  });

  it("reports an error when nothing matched (already used or other org)", async () => {
    workspace.from.mockReturnValue(fakeQuery({ data: [], error: null }).query);
    const result = await revokeInvitation({}, formData({ invitationId: UUID }));
    expect(result.error).toBe(true);
  });
});

describe("saveDisplayName", () => {
  it("saves a trimmed name for the signed-in user without touching the theme", async () => {
    const q = fakeQuery({ data: null, error: null });
    workspace.from.mockReturnValue(q.query);
    const result = await saveDisplayName({}, formData({ displayName: "  Roman  " }));
    expect(result).toEqual({ message: "Name saved." });
    expect(workspace.from).toHaveBeenCalledWith("user_preferences");
    expect(q.args("upsert")).toEqual([{ user_id: UUID, display_name: "Roman" }]);
  });

  it("clears the name when the field is blank", async () => {
    const q = fakeQuery({ data: null, error: null });
    workspace.from.mockReturnValue(q.query);
    const result = await saveDisplayName({}, formData({ displayName: "   " }));
    expect(q.args("upsert")).toEqual([{ user_id: UUID, display_name: null }]);
    expect(result.message).toMatch(/cleared/i);
  });

  it("rejects an over-long name without writing", async () => {
    const result = await saveDisplayName(
      {},
      formData({ displayName: "x".repeat(81) }),
    );
    expect(result.error).toBe(true);
    expect(workspace.from).not.toHaveBeenCalled();
  });

  it("reports a failed save", async () => {
    workspace.from.mockReturnValue(
      fakeQuery({ data: null, error: { message: "boom" } }).query,
    );
    const result = await saveDisplayName({}, formData({ displayName: "Roman" }));
    expect(result.error).toBe(true);
  });
});

describe("volume unit", () => {
  it("saves the chosen unit for the signed-in user without touching other preferences", async () => {
    const q = fakeQuery({ data: null, error: null });
    workspace.from.mockReturnValue(q.query);
    const result = await saveVolumeUnit({}, formData({ volumeUnit: "fl_oz" }));
    expect(result.message).toMatch(/fluid ounces/i);
    expect(workspace.from).toHaveBeenCalledWith("user_preferences");
    expect(q.args("upsert")).toEqual([{ user_id: UUID, volume_unit: "fl_oz" }]);
  });

  it("accepts ml and rejects anything else", async () => {
    const q = fakeQuery({ data: null, error: null });
    workspace.from.mockReturnValue(q.query);
    expect((await saveVolumeUnit({}, formData({ volumeUnit: "ml" }))).message).toMatch(
      /milliliters/i,
    );
    workspace.from.mockClear();
    for (const bad of ["", "oz", "gallons", "null"]) {
      const result = await saveVolumeUnit({}, formData({ volumeUnit: bad }));
      expect(result.error).toBe(true);
    }
    expect(workspace.from).not.toHaveBeenCalled();
  });

  it("reports a failed save", async () => {
    workspace.from.mockReturnValue(
      fakeQuery({ data: null, error: { message: "boom" } }).query,
    );
    const result = await saveVolumeUnit({}, formData({ volumeUnit: "ml" }));
    expect(result.error).toBe(true);
  });

  it("the top-bar toggle saves a valid unit and ignores an invalid one", async () => {
    const q = fakeQuery({ data: null, error: null });
    workspace.from.mockReturnValue(q.query);
    await setVolumeUnit(formData({ volumeUnit: "fl_oz" }));
    expect(q.args("upsert")).toEqual([{ user_id: UUID, volume_unit: "fl_oz" }]);
    workspace.from.mockClear();
    await expect(setVolumeUnit(formData({ volumeUnit: "bogus" }))).resolves.toBeUndefined();
    expect(workspace.from).not.toHaveBeenCalled();
  });
});

describe("setMemberName", () => {
  it("lets an owner name a member through the database function", async () => {
    workspace.rpc.mockResolvedValue({ data: null, error: null });
    const result = await setMemberName(
      {},
      formData({ userId: UUID, displayName: "  Pat Bartender  " }),
    );
    expect(result.message).toBe("Name updated.");
    expect(workspace.rpc).toHaveBeenCalledWith("set_member_display_name", {
      target_organization_id: OTHER_UUID,
      target_user_id: UUID,
      new_name: "Pat Bartender",
    });
  });

  it("clears the label when the name is blank", async () => {
    workspace.rpc.mockResolvedValue({ data: null, error: null });
    const result = await setMemberName({}, formData({ userId: UUID, displayName: " " }));
    expect(workspace.rpc).toHaveBeenCalledWith("set_member_display_name", {
      target_organization_id: OTHER_UUID,
      target_user_id: UUID,
      new_name: "",
    });
    expect(result.message).toMatch(/cleared/i);
  });

  it("refuses non-owners without calling the database", async () => {
    workspace.role = "manager";
    const result = await setMemberName(
      {},
      formData({ userId: UUID, displayName: "Pat" }),
    );
    expect(result).toMatchObject({ error: true, message: "Only owners can edit team members." });
    expect(workspace.rpc).not.toHaveBeenCalled();
  });

  it("validates the member id and the name length", async () => {
    expect(
      (await setMemberName({}, formData({ userId: "nope", displayName: "Pat" }))).error,
    ).toBe(true);
    expect(
      (
        await setMemberName(
          {},
          formData({ userId: UUID, displayName: "x".repeat(81) }),
        )
      ).error,
    ).toBe(true);
    expect(workspace.rpc).not.toHaveBeenCalled();
  });

  it("reports a database refusal", async () => {
    workspace.rpc.mockResolvedValue({ data: null, error: { message: "Member not found" } });
    const result = await setMemberName({}, formData({ userId: UUID, displayName: "Pat" }));
    expect(result.error).toBe(true);
  });
});

describe("setSignupsEnabled", () => {
  it("passes the requested value to the database function", async () => {
    workspace.rpc.mockResolvedValue({ data: false, error: null });
    const result = await setSignupsEnabled({}, formData({ enabled: "false" }));
    expect(workspace.rpc).toHaveBeenCalledWith("set_signups_enabled", {
      enabled: false,
    });
    expect(result.error).toBeUndefined();
    expect(result.message).toMatch(/closed/i);
  });

  it("treats anything other than 'true' as closing sign-ups", async () => {
    workspace.rpc.mockResolvedValue({ data: false, error: null });
    await setSignupsEnabled({}, formData({ enabled: "yes" }));
    expect(workspace.rpc).toHaveBeenCalledWith("set_signups_enabled", {
      enabled: false,
    });
  });

  it("reports the database's refusal for non-admins", async () => {
    workspace.rpc.mockResolvedValue({
      data: null,
      error: { message: "Only an instance admin can change sign-up settings" },
    });
    const result = await setSignupsEnabled({}, formData({ enabled: "true" }));
    expect(result.error).toBe(true);
    expect(result.message).toMatch(/instance admin/i);
  });
});

describe("selectLocation", () => {
  it("sets the cookie for a known location", async () => {
    await selectLocation(formData({ locationId: UUID }));
    expect(setCookie).toHaveBeenCalledWith("bar-location", UUID);
  });

  it("ignores an unknown location instead of throwing", async () => {
    await expect(
      selectLocation(formData({ locationId: OTHER_UUID })),
    ).resolves.toBeUndefined();
    expect(setCookie).not.toHaveBeenCalled();
  });
});

describe("selectOrganization", () => {
  it("ignores a non-uuid id without querying", async () => {
    await selectOrganization(formData({ organizationId: "nope" }));
    expect(workspace.from).not.toHaveBeenCalled();
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("ignores an organization the user does not belong to", async () => {
    workspace.from.mockReturnValue(fakeQuery({ data: null, error: null }).query);
    await selectOrganization(formData({ organizationId: UUID }));
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("selects a member organization and resets the location", async () => {
    workspace.from.mockReturnValue(
      fakeQuery({ data: { organization_id: UUID }, error: null }).query,
    );
    await selectOrganization(formData({ organizationId: UUID }));
    expect(setCookie).toHaveBeenCalledWith("bar-organization", UUID);
    expect(clearCookie).toHaveBeenCalledWith("bar-location");
  });
});

describe("addLocation", () => {
  it("rejects non-owners", async () => {
    workspace.role = "manager";
    const result = await addLocation(
      {},
      formData({ name: "Uptown", timezone: "UTC" }),
    );
    expect(result.message).toBe("Only owners can add locations.");
    expect(workspace.rpc).not.toHaveBeenCalled();
  });

  it("rejects a blank timezone before calling the database", async () => {
    const result = await addLocation(
      {},
      formData({ name: "Uptown", timezone: "   " }),
    );
    expect(result.error).toBe(true);
    expect(workspace.rpc).not.toHaveBeenCalled();
  });

  it("creates and selects the location", async () => {
    workspace.rpc.mockResolvedValue({ data: OTHER_UUID, error: null });
    const result = await addLocation(
      {},
      formData({ name: "Uptown", timezone: "America/Chicago" }),
    );
    expect(result.message).toBe("Location created and selected.");
    expect(setCookie).toHaveBeenCalledWith("bar-location", OTHER_UUID);
  });
});
