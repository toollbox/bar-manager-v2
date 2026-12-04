import { test, expect, type Page } from "@playwright/test";
import { fixture } from "../../scripts/test-local.mjs";
import { openDrink } from "./helpers";

// A valid 1x1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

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

test("a cocktail is created with its whole recipe in one step", async ({
  page,
}) => {
  const f = await fixture();
  try {
    expect(
      (
        await f.owner.api.rpc("seed_starter_bar", {
          target_organization_id: f.org,
          target_location_id: f.location,
        })
      ).error,
    ).toBeNull();
    await signIn(page, f.owner.email, f.owner.password);
    await page.goto("/cocktails");

    const create = page.locator("section", {
      has: page.getByRole("heading", { name: "Create a cocktail", exact: true }),
    });
    // Collapsed by default, like the editing sections on each card.
    await expect(create.locator("details[open]")).toHaveCount(0);
    await expect(create.getByLabel("Name", { exact: true })).toBeHidden();
    await create.locator("summary").first().click();
    await expect(create.getByLabel("Name", { exact: true })).toBeVisible();

    await create.getByLabel("Name", { exact: true }).fill("House Gimlet");
    await create.getByLabel("Instructions", { exact: true }).fill("Shake and strain.");

    // The glassware picker shows shapes; choosing one fills the field and closes the list.
    const glassPicker = create.getByTestId("glassware-picker");
    await expect(glassPicker.locator("summary")).toContainText("Choose glassware");
    await glassPicker.locator("summary").click();
    await expect(glassPicker.locator("label", { hasText: /^Highball$/ })).toBeVisible();
    await glassPicker.locator("label", { hasText: /^Coupe$/ }).click();
    await expect(glassPicker).not.toHaveAttribute("open", "");
    await expect(glassPicker.locator("summary")).toContainText("Coupe");

    // Row 1: gin, any brand, 60 ml.
    const rows = create.locator("fieldset > div.rounded-xl");
    await expect(rows).toHaveCount(1);
    await rows.nth(0).getByRole("combobox", { name: "Ingredient", exact: true }).selectOption({ label: "Gin" });
    await rows.nth(0).getByLabel("Amount", { exact: true }).fill("60");

    // Row 2: lime juice, 22 ml. Rows can be added and removed before saving.
    await create.getByRole("button", { name: "Add another ingredient" }).click();
    await create.getByRole("button", { name: "Add another ingredient" }).click();
    await expect(rows).toHaveCount(3);
    await create.getByRole("button", { name: "Remove ingredient 3" }).click();
    await expect(rows).toHaveCount(2);
    await rows.nth(1).getByRole("combobox", { name: "Ingredient", exact: true }).selectOption({ label: "Lime Juice" });
    await rows.nth(1).getByLabel("Amount", { exact: true }).fill("22");
    await rows.nth(1).getByPlaceholder("Freshly squeezed, chilled…").fill("Fresh");

    // A photo that is not an image is refused before anything is created.
    const photo = create.locator('input[type="file"]');
    await photo.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
    await create.getByRole("button", { name: "Create cocktail", exact: true }).click();
    await expect(create.getByText("Choose a JPG, PNG, WebP, or AVIF image.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "House Gimlet", exact: true })).toHaveCount(0);
    // Nothing typed is lost when a submit is refused.
    await expect(create.getByLabel("Name", { exact: true })).toHaveValue("House Gimlet");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).getByLabel("Amount", { exact: true })).toHaveValue("60");
    await expect(rows.nth(1).getByLabel("Amount", { exact: true })).toHaveValue("22");

    // A real photo is uploaded right after the cocktail is created.
    await photo.setInputFiles({ name: "gimlet.png", mimeType: "image/png", buffer: PNG });
    await create.getByRole("button", { name: "Create cocktail", exact: true }).click();
    await expect(
      create.getByText("House Gimlet was created with 2 ingredients.", { exact: true }),
    ).toBeVisible();
    const saved = await f.admin
      .from("cocktails")
      .select("id, image_path")
      .eq("organization_id", f.org)
      .eq("name", "House Gimlet")
      .single();
    expect(saved.error).toBeNull();
    await expect
      .poll(async () => {
        const row = await f.admin
          .from("cocktails")
          .select("image_path")
          .eq("id", saved.data?.id)
          .single();
        return row.data?.image_path ?? "";
      })
      .toMatch(new RegExp(`^${f.org}/cocktails/${saved.data?.id}/[0-9a-f-]{36}\\.png$`));
    expect(
      (
        await f.admin
          .from("cocktails")
          .select("glassware")
          .eq("id", saved.data?.id)
          .single()
      ).data?.glassware,
    ).toBe("Coupe");
    const stored = await f.admin.storage
      .from("catalog-images")
      .list(`${f.org}/cocktails/${saved.data?.id}`);
    expect(stored.data?.length).toBe(1);

    // Both lines are on the new card straight away, with the amounts as entered.
    const card = page.locator("article").filter({
      has: page.getByRole("heading", { name: "House Gimlet", exact: true }),
    });
    await expect(card.getByRole("listitem")).toHaveCount(2);
    await expect(card).toContainText("60 ml (2 fl oz) Gin");
    await expect(card).toContainText("22 ml (0.75 fl oz) Lime Juice");
    await expect(card).toContainText("Fresh");

    // The form is empty again, with a single blank ingredient row.
    await expect(create.getByLabel("Name", { exact: true })).toHaveValue("");
    await expect(rows).toHaveCount(1);

    // The same ingredient twice is refused with a clear message and saves nothing.
    await create.getByLabel("Name", { exact: true }).fill("Double Gin");
    await create.getByLabel("Instructions", { exact: true }).fill("Stir.");
    await rows.nth(0).getByRole("combobox", { name: "Ingredient", exact: true }).selectOption({ label: "Gin" });
    await rows.nth(0).getByLabel("Amount", { exact: true }).fill("30");
    await create.getByRole("button", { name: "Add another ingredient" }).click();
    await rows.nth(1).getByRole("combobox", { name: "Ingredient", exact: true }).selectOption({ label: "Gin" });
    await rows.nth(1).getByLabel("Amount", { exact: true }).fill("30");
    await create.getByRole("button", { name: "Create cocktail", exact: true }).click();
    await expect(
      create.getByText("Each ingredient can only be used once in a recipe."),
    ).toBeVisible();
    // The refused recipe stays in the form so it can be fixed.
    await expect(create.getByLabel("Name", { exact: true })).toHaveValue("Double Gin");
    await expect(rows).toHaveCount(2);
    await expect(page.getByRole("heading", { name: "Double Gin", exact: true })).toHaveCount(0);

    // Afterwards an ingredient can still be added from the card's own section.
    await expect(card.locator("details[open]")).toHaveCount(0);
    await card.locator("summary").filter({ hasText: "Add ingredient" }).click();
    await card.getByRole("combobox", { name: "Ingredient", exact: true }).selectOption({ label: "Simple Syrup" });
    await card.getByLabel("Amount", { exact: true }).fill("10");
    await card.getByRole("button", { name: "Add ingredient", exact: true }).click();
    await expect(card.getByRole("listitem")).toHaveCount(3);
  } finally {
    await f.cleanup();
  }
});

test("the glassware picker works when editing, and keeps older free-text values", async ({
  page,
}) => {
  const f = await fixture();
  try {
    expect(
      (
        await f.owner.api.rpc("seed_starter_bar", {
          target_organization_id: f.org,
          target_location_id: f.location,
        })
      ).error,
    ).toBeNull();
    // An older cocktail whose glass was typed as free text that is not in the list.
    expect(
      (
        await f.admin
          .from("cocktails")
          .update({ glassware: "Tiki skull" })
          .eq("organization_id", f.org)
          .eq("name", "Mojito")
      ).error,
    ).toBeNull();
    await signIn(page, f.owner.email, f.owner.password);
    await page.goto("/cocktails");

    const cardOf = (name: string) =>
      page.locator("article").filter({
        has: page.getByRole("heading", { name, exact: true }),
      });
    const pickerIn = (name: string) => cardOf(name).getByTestId("glassware-picker");
    const openEdit = (name: string) =>
      cardOf(name).locator("summary").filter({ hasText: "Edit cocktail details" }).click();

    // Starter value "Coupe" is recognised and pre-selected.
    await openEdit("Margarita");
    await expect(pickerIn("Margarita").locator("summary")).toContainText("Coupe");
    await pickerIn("Margarita").locator("summary").click();
    await pickerIn("Margarita").locator("label", { hasText: /^Margarita$/ }).click();
    await cardOf("Margarita").getByRole("button", { name: "Save details" }).click();
    await expect(cardOf("Margarita").getByText("Cocktail details updated.")).toBeVisible();
    expect(
      (
        await f.admin
          .from("cocktails")
          .select("glassware")
          .eq("organization_id", f.org)
          .eq("name", "Margarita")
          .single()
      ).data?.glassware,
    ).toBe("Margarita");

    // A value outside the list is shown as custom and survives saving unchanged.
    await openEdit("Mojito");
    await expect(pickerIn("Mojito").locator("summary")).toContainText("Tiki skull (custom)");
    await cardOf("Mojito").getByRole("button", { name: "Save details" }).click();
    await expect(cardOf("Mojito").getByText("Cocktail details updated.")).toBeVisible();
    expect(
      (
        await f.admin
          .from("cocktails")
          .select("glassware")
          .eq("organization_id", f.org)
          .eq("name", "Mojito")
          .single()
      ).data?.glassware,
    ).toBe("Tiki skull");

    // The Service panel shows the glass with the recipe.
    await page.goto("/service");
    const panel = await openDrink(page, "Moscow Mule");
    await expect(panel.getByText("Copper mug", { exact: true })).toBeVisible();
    await expect(panel.locator("span.text-xs:visible", { hasText: "Garnish: Lime wheel" })).toBeVisible();
    await page.goto("/cocktails");
    await openEdit("Mojito");

    // Choosing "No glassware" clears it.
    await pickerIn("Mojito").locator("summary").click();
    await pickerIn("Mojito").locator("label", { hasText: "No glassware specified" }).click();
    await cardOf("Mojito").getByRole("button", { name: "Save details" }).click();
    await expect(cardOf("Mojito").getByText("Cocktail details updated.")).toBeVisible();
    expect(
      (
        await f.admin
          .from("cocktails")
          .select("glassware")
          .eq("organization_id", f.org)
          .eq("name", "Mojito")
          .single()
      ).data?.glassware,
    ).toBeNull();
  } finally {
    await f.cleanup();
  }
});

test("instructions show on the card in a fixed-size box that can be expanded", async ({
  page,
}) => {
  const f = await fixture();
  try {
    expect(
      (
        await f.owner.api.rpc("seed_starter_bar", {
          target_organization_id: f.org,
          target_location_id: f.location,
        })
      ).error,
    ).toBeNull();
    const steps = Array.from({ length: 14 }, (_, i) => `Step ${i + 1}: stir gently.`).join("\n");
    expect(
      (
        await f.admin
          .from("cocktails")
          .update({ instructions: steps })
          .eq("organization_id", f.org)
          .eq("name", "Mojito")
      ).error,
    ).toBeNull();
    await signIn(page, f.owner.email, f.owner.password);
    await page.goto("/cocktails");

    const cardOf = (name: string) =>
      page.locator("article").filter({
        has: page.getByRole("heading", { name, exact: true }),
      });

    // Short instructions are visible right away, without opening the editor,
    // and need no "Show more".
    const short = cardOf("Gin and Tonic");
    await expect(short.locator("details[open]")).toHaveCount(0);
    await expect(short.getByRole("region", { name: "Instructions" })).toContainText(
      "Build over ice and stir once.",
    );
    await expect(short.getByRole("button", { name: /Show (more|less)/ })).toHaveCount(0);

    // Long instructions sit in a box of fixed height, scroll inside it, and can
    // be expanded and collapsed.
    const long = cardOf("Mojito");
    const box = long.getByRole("region", { name: "Instructions" });
    const toggle = long.getByRole("button", { name: /Show (more|less)/ });
    await expect(box).toContainText("Step 1: stir gently.");
    const closed = (await box.boundingBox())!.height;
    expect(closed).toBeLessThan(120);
    expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await expect(toggle).toHaveText("Show more");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.click();
    await expect(toggle).toHaveText("Show less");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect((await box.boundingBox())!.height).toBeGreaterThan(closed + 100);
    await expect(box).toContainText("Step 14: stir gently.");

    await toggle.click();
    await expect(toggle).toHaveText("Show more");
    await expect.poll(async () => (await box.boundingBox())!.height).toBeLessThan(120);
  } finally {
    await f.cleanup();
  }
});
