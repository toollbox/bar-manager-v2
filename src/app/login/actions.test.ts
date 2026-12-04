import { beforeEach, describe, expect, it, vi } from "vitest";

import { formData } from "@/test/supabase-fake";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  },
}));

const signUp = vi.fn();
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp }, rpc }),
}));

import { signup } from "./actions";

const valid = {
  email: "new@example.com",
  password: "Passw0rd!x",
  displayName: "Casey",
};

beforeEach(() => {
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: true, error: null });
});

describe("signup", () => {
  it("validates before calling Supabase", async () => {
    const result = await signup({}, formData({ ...valid, password: "short" }));
    expect(result.errors?.password).toBeDefined();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("does not reveal that an email is already registered", async () => {
    signUp.mockResolvedValue({
      data: {},
      error: { code: "user_already_exists", message: "User already registered" },
    });
    const result = await signup({}, formData(valid));
    expect(result.message).toBe(
      "We could not create your account. Please try again.",
    );
    expect(result.message).not.toMatch(/registered|exists/i);
  });

  it("explains that sign-up is invitation-only when it is closed", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    signUp.mockResolvedValue({
      data: {},
      error: { code: "unexpected_failure", message: "Database error saving new user" },
    });
    const result = await signup({}, formData(valid));
    expect(rpc).toHaveBeenCalledWith("signups_enabled");
    expect(result.message).toMatch(/invitation only/i);
    expect(result.message).not.toMatch(/database/i);
  });

  it("still reports weak passwords when sign-up is closed", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    signUp.mockResolvedValue({
      data: {},
      error: { code: "weak_password", message: "x" },
    });
    expect((await signup({}, formData(valid))).message).toBe(
      "Choose a stronger password.",
    );
  });

  it("explains weak passwords and rate limits", async () => {
    signUp.mockResolvedValueOnce({
      data: {},
      error: { code: "weak_password", message: "x" },
    });
    expect((await signup({}, formData(valid))).message).toBe(
      "Choose a stronger password.",
    );
    signUp.mockResolvedValueOnce({
      data: {},
      error: { code: "over_email_send_rate_limit", message: "x" },
    });
    expect((await signup({}, formData(valid))).message).toMatch(/too many/i);
  });

  it("asks the user to confirm their email when no session is returned", async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    expect((await signup({}, formData(valid))).message).toBe(
      "Check your email to confirm your account.",
    );
  });

  it("sends the name in the new account's metadata", async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    await signup({}, formData({ ...valid, displayName: "  Roman  " }));
    expect(signUp).toHaveBeenCalledWith({
      email: valid.email,
      password: valid.password,
      options: { data: { display_name: "Roman" } },
    });
  });

  it("asks for a name and does not sign up without one", async () => {
    for (const displayName of ["", "   "]) {
      const result = await signup({}, formData({ ...valid, displayName }));
      expect(result.errors?.displayName?.[0]).toBe("Enter your name.");
    }
    expect(signUp).not.toHaveBeenCalled();
  });

  it("rejects a name longer than 80 characters before calling Supabase", async () => {
    const result = await signup(
      {},
      formData({ ...valid, displayName: "x".repeat(81) }),
    );
    expect(result.errors?.displayName?.[0]).toMatch(/80/);
    expect(signUp).not.toHaveBeenCalled();
  });

  it("redirects to onboarding when a session is created", async () => {
    signUp.mockResolvedValue({ data: { session: {} }, error: null });
    await expect(signup({}, formData(valid))).rejects.toThrow(
      "NEXT_REDIRECT:/onboarding",
    );
  });
});
