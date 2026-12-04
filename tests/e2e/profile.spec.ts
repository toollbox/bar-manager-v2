import { test, expect } from "@playwright/test";
import { fixture } from "../../scripts/test-local.mjs";

test("a display name replaces the email in the top bar and the team list", async ({
  page,
}) => {
  const f = await fixture();
  try {
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(f.owner.email);
    await page.getByLabel("Password", { exact: true }).fill(f.owner.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);

    // Without a name the email is shown.
    const topBar = page.locator(".workspace-nav");
    await expect(topBar.getByText(f.owner.email, { exact: true })).toBeVisible();

    await page.goto("/settings");
    const profile = page.locator("section", {
      has: page.getByRole("heading", { name: "Your profile" }),
    });
    await profile.getByLabel("Your name", { exact: true }).fill("  Casey Owner  ");
    await profile.getByRole("button", { name: "Save name", exact: true }).click();
    await expect(profile.getByText("Name saved.", { exact: true })).toBeVisible();

    // The top bar now shows the name; the email stays available as a tooltip.
    const name = topBar.getByText("Casey Owner", { exact: true });
    await expect(name).toBeVisible();
    await expect(name).toHaveAttribute("title", f.owner.email);
    await expect(topBar.getByText(f.owner.email, { exact: true })).toHaveCount(0);

    // The team list shows the name with the email underneath.
    const team = page.locator("section", {
      has: page.getByRole("heading", { name: "Team members" }),
    });
    await expect(team.getByText("Casey Owner", { exact: true })).toBeVisible();
    await expect(team.getByText(f.owner.email, { exact: true })).toBeVisible();

    // The name survives a reload, and blanking it brings the email back.
    await page.reload();
    await expect(topBar.getByText("Casey Owner", { exact: true })).toBeVisible();
    await profile.getByLabel("Your name", { exact: true }).fill("");
    await profile.getByRole("button", { name: "Save name", exact: true }).click();
    await expect(profile.getByText(/Name cleared/)).toBeVisible();
    await expect(topBar.getByText(f.owner.email, { exact: true })).toBeVisible();
    await expect(topBar.getByText("Casey Owner", { exact: true })).toHaveCount(0);
  } finally {
    await f.cleanup();
  }
});

test("the optional name on the sign-up form is saved with the new account", async ({
  page,
}) => {
  const f = await fixture();
  let createdId: string | undefined;
  try {
    const email = `signup-name-${Date.now()}@example.com`;
    await page.goto("/login");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByLabel(/Your name/).fill("Jordan Newcomer");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("Sup3r-secret-pass");
    await page.getByRole("button", { name: "Create your account" }).click();
    await expect(page).toHaveURL(/onboarding/);
    const created = await f.admin
      .from("user_preferences")
      .select("user_id, display_name")
      .eq("display_name", "Jordan Newcomer")
      .single();
    expect(created.error).toBeNull();
    createdId = created.data?.user_id;
    expect(createdId).toBeTruthy();
  } finally {
    if (createdId) await f.admin.auth.admin.deleteUser(createdId);
    await f.cleanup();
  }
});

test("an owner can name a team member, and the member sees that name", async ({
  page,
  browser,
}) => {
  const f = await fixture();
  try {
    const staff = await f.user();
    const joined = await f.admin
      .from("organization_members")
      .insert({ organization_id: f.org, user_id: staff.id, role: "bartender" });
    expect(joined.error).toBeNull();

    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(f.owner.email);
    await page.getByLabel("Password", { exact: true }).fill(f.owner.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);
    await page.goto("/settings");

    // Each member row has its own name field; find the bartender's by its email.
    const row = page
      .locator("div.flex.flex-wrap.items-center.justify-between")
      .filter({ hasText: staff.email });
    await expect(row).toHaveCount(1);
    await row.getByLabel("Member name").fill("Pat Bartender");
    await row.getByRole("button", { name: "Save name", exact: true }).click();
    await expect(row.getByText("Name updated.", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Pat Bartender", { exact: true }).first(),
    ).toBeVisible();

    // The bartender sees the owner's label in their own top bar.
    const memberContext = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    try {
      const memberPage = await memberContext.newPage();
      await memberPage.goto("/login");
      await memberPage.getByLabel("Email address", { exact: true }).fill(staff.email);
      await memberPage.getByLabel("Password", { exact: true }).fill(staff.password);
      await memberPage
        .locator("form")
        .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
        .click();
      await expect(memberPage).toHaveURL(/dashboard/);
      await expect(
        memberPage
          .locator(".workspace-nav")
          .getByText("Pat Bartender", { exact: true }),
      ).toBeVisible();
      // And a non-owner has no way to edit names.
      await memberPage.goto("/settings");
      await expect(memberPage.getByLabel("Member name")).toHaveCount(0);
    } finally {
      await memberContext.close();
    }
  } finally {
    await f.cleanup();
  }
});
