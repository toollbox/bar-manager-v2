import { beforeEach, describe, expect, it, vi } from "vitest";

import { fakeQuery, UUID, OTHER_UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));

const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});
vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));

const selectedOrganization = vi.fn<() => string | undefined>();
vi.mock("@/lib/workspace-cookies", () => ({
  ORGANIZATION_COOKIE: "bar-organization",
  readWorkspaceCookie: async () => selectedOrganization(),
}));

const state = {
  claims: { sub: UUID } as { sub?: string; email?: string } | null,
  memberships: [] as Array<{ organization_id: string; role: string }>,
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getClaims: async () => ({
        data: state.claims ? { claims: state.claims } : null,
        error: state.claims ? null : { message: "no session" },
      }),
    },
    from: () => fakeQuery({ data: state.memberships, error: null }).query,
  }),
}));

import {
  ALL_ROLES,
  MANAGER_ROLES,
  getMembership,
  requireRole,
} from "./auth";

beforeEach(() => {
  redirect.mockClear();
  selectedOrganization.mockReturnValue(undefined);
  state.claims = { sub: UUID };
  state.memberships = [{ organization_id: OTHER_UUID, role: "manager" }];
});

describe("requireRole", () => {
  it("allows a member whose role is in the list", async () => {
    const result = await requireRole(MANAGER_ROLES, "manage inventory");
    expect(result.membership.role).toBe("manager");
    expect(result.userId).toBe(UUID);
  });

  it("rejects a bartender from manager-only actions", async () => {
    state.memberships = [{ organization_id: OTHER_UUID, role: "bartender" }];
    await expect(requireRole(MANAGER_ROLES, "manage recipes")).rejects.toThrow(
      "You do not have permission to manage recipes.",
    );
  });

  it("lets a bartender through when every role is allowed", async () => {
    state.memberships = [{ organization_id: OTHER_UUID, role: "bartender" }];
    await expect(requireRole(ALL_ROLES, "make drinks")).resolves.toBeDefined();
  });

  it("rejects a user with no membership", async () => {
    state.memberships = [];
    await expect(requireRole(ALL_ROLES, "make drinks")).rejects.toThrow(
      "permission",
    );
  });

  it("redirects an unauthenticated user to /login", async () => {
    state.claims = null;
    await expect(requireRole(ALL_ROLES, "make drinks")).rejects.toThrow(
      "NEXT_REDIRECT:/login",
    );
  });
});

describe("getMembership", () => {
  it("prefers the organization chosen by cookie", async () => {
    state.memberships = [
      { organization_id: UUID, role: "owner" },
      { organization_id: OTHER_UUID, role: "bartender" },
    ];
    selectedOrganization.mockReturnValue(OTHER_UUID);
    expect((await getMembership(UUID))?.role).toBe("bartender");
  });

  it("falls back to the first membership when the cookie is stale", async () => {
    state.memberships = [{ organization_id: UUID, role: "owner" }];
    selectedOrganization.mockReturnValue("00000000-0000-4000-8000-000000000000");
    expect((await getMembership(UUID))?.role).toBe("owner");
  });
});
