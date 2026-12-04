import type { Page } from "@playwright/test";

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
  return page.getByRole("complementary", { name: "Drink details", exact: true });
}
