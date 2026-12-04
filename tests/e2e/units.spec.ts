import { test, expect, type Page } from "@playwright/test";
import { fixture } from "../../scripts/test-local.mjs";
import { openInventorySections, openRecipe } from "./helpers";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page
    .locator("form")
    .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
    .click();
  await expect(page).toHaveURL(/dashboard/);
}

test("the site shows ml or fl oz everywhere, from Settings or the top bar", async ({
  page,
}) => {
  const f = await fixture();
  try {
    const loaded = await f.owner.api.rpc("seed_starter_bar", {
      target_organization_id: f.org,
      target_location_id: f.location,
    });
    expect(loaded.error).toBeNull();
    await signIn(page, f.owner.email, f.owner.password);

    const toggle = page.getByRole("form", { name: "Volume units" });
    const lines = page
      .locator("article")
      .filter({
        has: page.getByRole("heading", { name: "Gin and Tonic", exact: true }),
      })
      .getByRole("listitem");
    // The two recipe lines have no fixed order, so pick each by what it says.
    const ginLine = lines.filter({ hasText: "Bombay" });
    const tonicLine = lines.filter({ hasText: "Tonic Water" });

    // Default: millilitres first, ounces in parentheses, rounded, no "≈".
    await page.goto("/cocktails");
    await openRecipe(page, "Gin and Tonic");
    await expect(
      toggle.getByRole("button", { name: "ml", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(ginLine).toContainText("50 ml (1.7 fl oz) Gin");
    await expect(tonicLine).toContainText("120 ml (4 fl oz) Tonic Water");
    await expect(page.locator("article").first()).not.toContainText("≈");

    // The second unit is in a lighter color than the first.
    const lighter = await ginLine
      .locator("span", { hasText: "(1.7 fl oz)" })
      .evaluate((el) => {
        const own = getComputedStyle(el).color;
        const parent = getComputedStyle(el.parentElement as HTMLElement).color;
        return own !== parent;
      });
    expect(lighter).toBe(true);

    // The top-bar toggle flips the whole site and sticks across pages.
    await toggle.getByRole("button", { name: "fl oz", exact: true }).click();
    await expect(ginLine).toContainText("1.7 fl oz (50 ml) Gin");
    await expect(tonicLine).toContainText("4 fl oz (120 ml) Tonic Water");
    await page.goto("/inventory");
    await openInventorySections(page);
    await expect(
      page.getByRole("row").filter({ hasText: "Smirnoff" }).first(),
    ).toContainText(/fl oz \(\d[\d,.]* ml\)/);
    await page.goto("/service");
    await expect(
      toggle.getByRole("button", { name: "fl oz", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");

    // Settings shows and changes the same setting.
    await page.goto("/settings");
    const units = page.locator("section", {
      has: page.getByRole("heading", { name: "Units", exact: true }),
    });
    await expect(
      units.getByRole("radio", { name: /Fluid ounces/ }),
    ).toBeChecked();
    await units.getByRole("radio", { name: /Milliliters/ }).check();
    await units
      .getByRole("button", { name: "Save units", exact: true })
      .click();
    await expect(units.getByText(/now shown in milliliters/i)).toBeVisible();
    await page.goto("/cocktails");
    await openRecipe(page, "Gin and Tonic");
    await expect(ginLine).toContainText("50 ml (1.7 fl oz) Gin");
    await expect(
      toggle.getByRole("button", { name: "ml", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  } finally {
    await f.cleanup();
  }
});
