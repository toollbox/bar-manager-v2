import { describe, expect, it } from "vitest";

import { organizationSchema, signupSchema } from "@/domain/auth";

describe("authentication input", () => {
  it("rejects weak passwords", () => {
    expect(
      signupSchema.safeParse({ email: "owner@example.com", password: "short" })
        .success,
    ).toBe(false);
  });

  it("accepts a strong email and password with a name", () => {
    const parsed = signupSchema.safeParse({
      email: "owner@example.com",
      password: "cocktail42",
      displayName: "  Casey  ",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.displayName).toBe("Casey");
  });

  it("requires a name at registration", () => {
    for (const displayName of [undefined, "", "   "]) {
      const parsed = signupSchema.safeParse({
        email: "owner@example.com",
        password: "cocktail42",
        displayName,
      });
      expect(parsed.success).toBe(false);
    }
  });

  it("rejects a name over 80 characters", () => {
    expect(
      signupSchema.safeParse({
        email: "owner@example.com",
        password: "cocktail42",
        displayName: "x".repeat(81),
      }).success,
    ).toBe(false);
  });
});

describe("organization input", () => {
  it("requires a bar, location, and timezone", () => {
    expect(
      organizationSchema.safeParse({
        organizationName: "Northstar Hospitality",
        locationName: "Downtown Bar",
        timezone: "America/Chicago",
      }).success,
    ).toBe(true);
  });
});
