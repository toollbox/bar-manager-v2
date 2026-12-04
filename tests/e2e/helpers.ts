import { expect, type Page } from "@playwright/test";

/**
 * Selects a drink on the Service board and returns the details panel, where
 * its recipe, bottles and pour form are shown.
 */
export async function openDrink(page: Page, name: string) {
  await page
    .getByRole("region", { name: "Service menu", exact: true })
    .getByRole("button", { name: new RegExp(name) })
    .click();
  return drinkPanel(page);
}

export function drinkPanel(page: Page) {
  return page.getByRole("complementary", {
    name: "Drink details",
    exact: true,
  });
}

/** The full card of a recipe on the Cocktails page (only the opened one has it). */
export function recipeCard(page: Page, name: string) {
  return page.locator("article").filter({
    has: page.getByRole("heading", { name, exact: true }),
  });
}

/** Opens a recipe from its tile on the Cocktails page and returns its card. */
export async function openRecipe(page: Page, name: string) {
  await page
    .getByTestId("recipe-tile")
    .filter({ has: page.getByRole("heading", { name, exact: true }) })
    .getByRole("link")
    .click();
  const card = recipeCard(page, name);
  await expect(card).toBeVisible();
  return card;
}

/**
 * Opens the collapsed sections of the Inventory page (the add forms, the
 * lists, stock movement and history). The small "Edit …" panels inside rows
 * are left alone.
 */
export async function openInventorySections(page: Page) {
  await page.evaluate(() => {
    for (const section of document.querySelectorAll("details")) {
      if (section.querySelector(":scope > summary h2")) section.open = true;
    }
  });
}
