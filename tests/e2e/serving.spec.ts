import { test, expect } from "@playwright/test";
// The local fixture creates an isolated organization and removes it afterward.
import { fixture } from "../../scripts/test-local.mjs";

test("a shot, a can and a glass are served without a recipe", async ({
  page,
}) => {
  const f = await fixture();
  try {
    const add = async (
      [ingredient, category]: [string, string],
      [brand, name, size, stock]: [string, string, number, number],
    ) => {
      const { data } = await f.owner.api
        .from("ingredients")
        .insert({
          organization_id: f.org,
          name: ingredient,
          category,
          base_unit: "ml",
          default_unit: "ml",
        })
        .select("id")
        .single();
      const { data: id, error } = await f.owner.api.rpc(
        "create_inventory_product",
        {
          target_organization_id: f.org,
          target_location_id: f.location,
          target_ingredient_id: data!.id,
          product_brand: brand,
          product_name: name,
          product_bottle_size: size,
          opening_quantity: stock,
        },
      );
      expect(error).toBeNull();
      return async () => {
        const { data: balance } = await f.owner.api
          .from("inventory_balances")
          .select("quantity")
          .eq("inventory_product_id", id)
          .single();
        return Number(balance!.quantity);
      };
    };
    const bourbon = await add(
      ["Bourbon", "Spirit"],
      ["Maker's Mark", "Bourbon", 750, 750],
    );
    const monster = await add(
      ["Energy Drink", "Other"],
      ["Monster", "Ultra", 473, 946],
    );
    const coke = await add(
      ["Cola", "Mixer"],
      ["Coca-Cola", "Classic", 2000, 2000],
    );
    await add(["Simple Syrup", "Syrup"], ["House", "Syrup", 750, 750]);

    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill(f.owner.email);
    await page.getByLabel("Password", { exact: true }).fill(f.owner.password);
    await page
      .locator("form")
      .getByRole("button", { name: "Sign in to Bar Manager", exact: true })
      .click();
    await expect(page).toHaveURL(/dashboard/);
    await page.goto("/service");

    // Without cocktails the page opens on what can be served.
    const shots = page.getByRole("region", { name: "Shots" });
    await expect(shots.getByRole("article")).toHaveCount(1);
    await expect(shots.getByText("16 shots left")).toBeVisible();
    const sheet = page.getByRole("dialog", { name: "Serve a drink" });
    const close = sheet.getByRole("button", { name: "Close" });

    await shots.getByRole("button", { name: /Maker's Mark/ }).click();
    await sheet.getByRole("button", { name: "One more" }).click();
    await sheet.getByRole("button", { name: "Serve 2 shots" }).click();
    await expect(
      sheet.getByText("Served 2 shots of Maker's Mark Bourbon."),
    ).toBeVisible();
    expect(await bourbon()).toBeCloseTo(750 - 2 * 44.3603, 2);
    // The pop-up stays open for the next one, counting from one again.
    await sheet.getByRole("button", { name: "Other amount" }).click();
    await sheet.getByLabel("Amount per drink (ml)").fill("60");
    await sheet.getByRole("button", { name: "Serve 1 drink" }).click();
    await expect(sheet.getByText(/^Served 1 drink of/)).toBeVisible();
    expect(await bourbon()).toBeCloseTo(690 - 2 * 44.3603, 2);
    await close.click();

    // Cans and glasses; the syrup is not offered anywhere.
    await page.getByRole("tab", { name: /Cans & glasses/ }).click();
    const glasses = page.getByRole("region", { name: "Cans & glasses" });
    await expect(glasses.getByRole("article")).toHaveCount(2);
    await glasses.getByRole("button", { name: /Coca-Cola/ }).click();
    await sheet.getByRole("button", { name: "Serve 1 glass" }).click();
    await expect(sheet.getByText(/^Served 1 glass of/)).toBeVisible();
    expect(await coke()).toBeCloseTo(2000 - 236.588, 2);
    await close.click();

    // Serving the last cans takes the drink off the list and says so.
    await glasses.getByRole("button", { name: /Monster/ }).click();
    await sheet.getByRole("button", { name: "One more" }).click();
    await expect(
      sheet.getByRole("button", { name: "One more" }),
    ).toBeDisabled();
    await sheet.getByRole("button", { name: "Serve 2 cans" }).click();
    await expect(
      glasses.getByText("Served 2 cans of Monster Ultra."),
    ).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await expect(glasses.getByRole("article")).toHaveCount(1);
    expect(await monster()).toBe(0);

    await page.goto("/reports");
    await expect(page.getByText("2 × Monster Ultra (can)")).toBeVisible();
    await expect(page.getByText("1 × Coca-Cola Classic (glass)")).toBeVisible();
    await expect(
      page.getByText("2 × Maker's Mark Bourbon (shot)"),
    ).toBeVisible();
  } finally {
    await f.cleanup();
  }
});
