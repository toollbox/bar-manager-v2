import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OTHER_UUID, UUID } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const rpc = vi.fn();
const workspace = { role: "owner" };
vi.mock("@/data/workspace", () => ({
  requireWorkspace: async () => ({
    supabase: { rpc },
    membership: { organization_id: OTHER_UUID, role: workspace.role },
    location: { id: UUID },
  }),
}));

import { loadStarterBar } from "./actions";
import { isStarterBarEnabled } from "@/lib/env";

beforeEach(() => {
  vi.clearAllMocks();
  workspace.role = "owner";
  rpc.mockResolvedValue({
    data: { products_created: 15, cocktails_created: 6 },
    error: null,
  });
});
afterEach(() => vi.unstubAllEnvs());

describe("isStarterBarEnabled", () => {
  it("is off unless the flag is exactly 'true'", () => {
    for (const value of [undefined, "", "false", "1", "TRUE", "yes"]) {
      vi.stubEnv("NEXT_PUBLIC_ENABLE_STARTER_BAR", value as string);
      expect(isStarterBarEnabled()).toBe(false);
    }
    vi.stubEnv("NEXT_PUBLIC_ENABLE_STARTER_BAR", "true");
    expect(isStarterBarEnabled()).toBe(true);
  });
});

describe("loadStarterBar", () => {
  it("refuses to run, and never touches the database, when the flag is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_STARTER_BAR", "");
    const result = await loadStarterBar({});
    expect(result).toEqual({
      status: "error",
      message: "Starter data is only available in development.",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("loads the starter bar for an owner when the flag is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_STARTER_BAR", "true");
    const result = await loadStarterBar({});
    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("seed_starter_bar", {
      target_organization_id: OTHER_UUID,
      target_location_id: UUID,
    });
  });

  it("still refuses non-owners when the flag is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_STARTER_BAR", "true");
    workspace.role = "manager";
    const result = await loadStarterBar({});
    expect(result.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});
