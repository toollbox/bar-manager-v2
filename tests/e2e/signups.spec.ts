import { test, expect } from "@playwright/test";
import { fixture } from "../../scripts/test-local.mjs";

test("an instance admin can close and reopen sign-ups from Settings", async ({
  page,
  browser,
}) => {
  const f = await fixture();
  const original = await f.admin
    .from("app_settings")
    .select("signups_enabled")
    .single();
  expect(original.error).toBeNull();
  try {
    const admin = await f.admin
      .from("instance_admins")
      .upsert(
        { user_id: f.owner.id },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    expect(admin.error).toBeNull();
    const open = await f.admin
      .from("app_settings")
      .update({ signups_enabled: true })
      .eq("singleton", true);
    expect(open.error).toBeNull();

    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(f.owner.email);
    await page.getByLabel("Password", { exact: true }).fill(f.owner.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);

    await page.goto("/settings");
    const access = page.locator("section", {
      has: page.getByRole("heading", { name: "Account access" }),
    });
    await expect(access).toContainText("open to anyone");
    await access.getByRole("button", { name: "Close sign-ups" }).click();
    await expect(access).toContainText("invitation-only");
    await expect(access).toContainText("Sign-ups are closed");

    // A visitor now sees the invitation-only note on the sign-up tab.
    const visitor = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    try {
      const login = await visitor.newPage();
      await login.goto("/login");
      await login.getByRole("button", { name: "Create account" }).click();
      await expect(login.getByText("Sign-ups are by invitation only")).toBeVisible();
    } finally {
      await visitor.close();
    }

    await access.getByRole("button", { name: "Open sign-ups" }).click();
    await expect(access).toContainText("open to anyone");
    const visitorAgain = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    try {
      const login = await visitorAgain.newPage();
      await login.goto("/login");
      await login.getByRole("button", { name: "Create account" }).click();
      await expect(login.getByText("Use at least 8 characters")).toBeVisible();
      await expect(login.getByText("invitation only")).toHaveCount(0);
    } finally {
      await visitorAgain.close();
    }
  } finally {
    await f.admin
      .from("app_settings")
      .update({ signups_enabled: original.data?.signups_enabled ?? true })
      .eq("singleton", true);
    await f.cleanup();
  }
});

test("a regular member does not see the sign-up control", async ({ page }) => {
  const f = await fixture();
  try {
    // Make sure the member is not the first account on an empty instance.
    await f.admin
      .from("instance_admins")
      .upsert(
        { user_id: f.owner.id },
        { onConflict: "user_id", ignoreDuplicates: true },
      );
    const member = await f.user();
    const created = await member.api.rpc("create_organization", {
      organization_name: `Test bar ${Date.now()}`,
      first_location_name: "Member main",
      location_timezone: "America/Chicago",
    });
    expect(created.error).toBeNull();
    f.organizations.push(created.data);
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(member.email);
    await page.getByLabel("Password", { exact: true }).fill(member.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Account access" })).toHaveCount(0);
  } finally {
    await f.cleanup();
  }
});
