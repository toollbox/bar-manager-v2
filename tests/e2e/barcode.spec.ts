import { test, expect } from "@playwright/test";
// The local fixture creates an isolated organization and removes it afterward.
import { fixture } from "../../scripts/test-local.mjs";
import { browserSeeingBarcode } from "./fake-camera";
import { openInventorySections } from "./helpers";

// Codes starting with 2 are for use inside a store, so no lookup knows them.
const BARCODE = "2000000000015";
const OTHER_BARCODE = "2000000000022";

test("a scanned barcode is saved to a product already in the list", async ({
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
    await page.getByRole("button", { name: "Load starter bar" }).click();
    await expect(page.getByText(/Starter bar loaded/)).toBeVisible();
    await page.goto("/inventory");
    await openInventorySections(page);

    const saved = async () =>
      (
        await f.owner.api
          .from("inventory_products")
          .select("barcode, bottle_size")
          .eq("organization_id", f.org)
          .eq("brand", "Smirnoff")
          .single()
      ).data;
    const type = async (code: string) => {
      const sheet = page.getByRole("dialog", { name: "Scan a barcode" });
      await sheet.getByLabel("Or type the digits").fill(code);
      await sheet.getByRole("button", { name: "Look up" }).click();
    };

    // A new barcode offers the products that have none yet.
    await page.getByRole("button", { name: "Scan barcode" }).click();
    await type(BARCODE);
    const match = page.getByRole("group", {
      name: "Match the barcode to a product",
    });
    await match
      .getByLabel("Products without a barcode")
      .selectOption({ label: "Smirnoff No. 21 Vodka · Vodka" });
    const size = match.getByLabel(/Bottle size on the label/);
    await expect(size).toHaveValue("750");
    await size.fill("700");
    await match.getByRole("button", { name: "Save barcode to it" }).click();
    await expect(
      page.getByText("Barcode saved to Smirnoff No. 21 Vodka."),
    ).toBeVisible();
    await expect(match).toBeHidden();
    expect(await saved()).toEqual({ barcode: BARCODE, bottle_size: 700 });

    // The same bottle is recognised from now on.
    await page.getByRole("button", { name: "Scan barcode" }).click();
    await type(BARCODE);
    await expect(
      page.getByText("Smirnoff No. 21 Vodka is already in your inventory."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Scan to select" }).click();
    await type(BARCODE);
    await expect(
      page.getByText("Selected Smirnoff No. 21 Vodka."),
    ).toBeVisible();

    // The Edit panel shows the barcode and can change it.
    const row = page
      .getByRole("row")
      .filter({ hasText: "Smirnoff No. 21 Vodka" });
    await row.getByText("Edit product & stock targets").click();
    const field = row.getByLabel("Barcode", { exact: true });
    await expect(field).toHaveValue(BARCODE);
    await row.getByRole("button", { name: "Scan", exact: true }).click();
    await type(OTHER_BARCODE);
    await expect(field).toHaveValue(OTHER_BARCODE);
    await row.getByRole("button", { name: "Save product" }).click();
    await expect(
      row.getByText("Product and location stock targets saved."),
    ).toBeVisible();
    expect((await saved())?.barcode).toBe(OTHER_BARCODE);

    // The same brand and name cannot be added a second time.
    const add = page.locator("form").filter({
      has: page.getByRole("button", { name: "Add branded product" }),
    });
    await add
      .locator('select[name="ingredientId"]')
      .selectOption({ label: "Vodka · ml" });
    await add.getByLabel("Brand", { exact: true }).fill("smirnoff");
    await add.getByLabel("Product name", { exact: true }).fill("no. 21 vodka");
    await add.getByRole("button", { name: "Add branded product" }).click();
    await expect(
      add.getByText(/Smirnoff No. 21 Vodka is already in your inventory/),
    ).toBeVisible();
  } finally {
    await f.cleanup();
  }
});

test("the camera shows its picture until it reads a barcode", async ({
  browser,
  baseURL,
}, testInfo) => {
  const f = await fixture();
  const camera = await browserSeeingBarcode(
    browser,
    BARCODE,
    testInfo.outputPath("camera.mjpeg"),
  );
  try {
    const { error } = await f.owner.api.from("ingredients").insert({
      organization_id: f.org,
      name: "Vodka",
      category: "Spirit",
      base_unit: "ml",
      default_unit: "ml",
    });
    expect(error).toBeNull();
    const page = await camera.newPage({ baseURL });
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(f.owner.email);
    await page.getByLabel("Password", { exact: true }).fill(f.owner.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);
    await page.goto("/inventory");
    await openInventorySections(page);
    await page.getByRole("button", { name: "Scan barcode" }).click();
    await expect
      .poll(() =>
        page
          .getByLabel("Camera view")
          .evaluate((video: HTMLVideoElement) => video.videoWidth),
      )
      .toBeGreaterThan(0);
    await expect(
      page.getByRole("dialog", { name: "Scan a barcode" }),
    ).toBeHidden();
    await expect(
      page.getByText(`Barcode ${BARCODE}`, { exact: true }),
    ).toBeVisible();
  } finally {
    await camera.close();
    await f.cleanup();
  }
});
