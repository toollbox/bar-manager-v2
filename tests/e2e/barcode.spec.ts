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

test("a scanned delivery adds stock for a product that is not on the reorder list", async ({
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
    const { data: ingredient } = await f.owner.api
      .from("ingredients")
      .insert({
        organization_id: f.org,
        name: "Gin",
        category: "Spirit",
        base_unit: "ml",
        default_unit: "ml",
      })
      .select("id")
      .single();
    // No stock and zero targets: never on the reorder list.
    const { data: product, error } = await f.owner.api
      .from("inventory_products")
      .insert({
        organization_id: f.org,
        ingredient_id: ingredient!.id,
        brand: "Beefeater",
        name: "London Dry",
        bottle_size: 750,
        stock_unit: "ml",
      })
      .select("id")
      .single();
    expect(error).toBeNull();
    const { data: bar } = await f.owner.api
      .from("locations")
      .select("id")
      .eq("organization_id", f.org)
      .single();
    const placed = await f.owner.api
      .from("location_products")
      .insert({ location_id: bar!.id, inventory_product_id: product!.id });
    expect(placed.error).toBeNull();
    const onHand = async () => {
      const { data } = await f.owner.api
        .from("inventory_balances")
        .select("quantity")
        .eq("inventory_product_id", product!.id);
      return (data ?? []).reduce((sum, row) => sum + Number(row.quantity), 0);
    };
    const scan = async (code: string) => {
      await page.getByRole("button", { name: "Scan delivery" }).click();
      const sheet = page.getByRole("dialog", { name: "Scan a barcode" });
      await sheet.getByLabel("Or type the digits").fill(code);
      await sheet.getByRole("button", { name: "Look up" }).click();
    };

    await page.goto("/purchasing");
    await expect(page.locator("article")).toHaveCount(0);

    // A new barcode is saved to the product, then the bottle can be received.
    await scan(BARCODE);
    const match = page.getByRole("group", {
      name: "Match the barcode to a product",
    });
    await match
      .getByLabel("Products without a barcode")
      .selectOption({ label: "Beefeater London Dry · Gin" });
    await match.getByLabel(/Bottle size on the label/).fill("1750");
    await match.getByRole("button", { name: "Save barcode to it" }).click();
    const delivery = page.getByRole("region", { name: "Scanned delivery" });
    const quantity = delivery.getByLabel("Quantity received", { exact: true });
    await expect(quantity).toHaveValue("1750");
    expect(await onHand()).toBe(0);
    await delivery.getByRole("button", { name: "Receive" }).click();
    await expect(
      page.getByText(/Beefeater London Dry: Movement recorded/),
    ).toBeVisible();
    await expect(delivery).toBeHidden();
    expect(await onHand()).toBe(1750);

    // From then on a scan opens the form at once.
    await scan(BARCODE);
    await expect(delivery.getByText(/On hand: 1,750 ml/)).toBeVisible();
    await quantity.fill("3500");
    await delivery.getByRole("button", { name: "Receive" }).click();
    await expect(delivery).toBeHidden();
    expect(await onHand()).toBe(5250);

    // With nothing left to match, it says where to add the bottle.
    await scan(OTHER_BARCODE);
    await expect(page.getByText(/is not in your inventory yet/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Go to Inventory" }),
    ).toBeVisible();
  } finally {
    await f.cleanup();
  }
});
