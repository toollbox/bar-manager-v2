import { chromium, expect, test } from "@playwright/test";
// The local fixture creates an isolated organization and removes it afterward.
import { fixture } from "../../scripts/test-local.mjs";

test("a photo is taken tall with the camera, and can be removed", async ({
  baseURL,
}) => {
  const f = await fixture();
  const camera = await chromium.launch({
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const { error } = await f.owner.api.from("ingredients").insert({
      organization_id: f.org,
      name: "Gin",
      category: "Spirit",
      base_unit: "ml",
      default_unit: "ml",
    });
    expect(error).toBeNull();
    const savedPath = async () =>
      (
        await f.owner.api
          .from("ingredients")
          .select("image_path")
          .eq("organization_id", f.org)
          .single()
      ).data?.image_path;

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
    const list = page.locator("#ingredients-list");
    await list.locator("> summary").click();
    await expect(
      list.getByRole("button", { name: "Remove photo" }),
    ).toBeHidden();

    await list.getByRole("button", { name: "Take photo" }).click();
    const sheet = page.getByRole("dialog", { name: "Take a photo" });
    const shutter = sheet.getByRole("button", { name: "Take photo" });
    await shutter.click();
    await sheet.getByRole("button", { name: "Retake" }).click();
    await shutter.click();
    const shape = await sheet
      .getByAltText("The photo you took")
      .evaluate(async (image: HTMLImageElement) => {
        await image.decode();
        return image.naturalWidth / image.naturalHeight;
      });
    expect(shape).toBeCloseTo(3 / 4, 2);
    await sheet.getByRole("button", { name: "Use photo" }).click();

    const remove = list.getByRole("button", { name: "Remove photo" });
    await expect(remove).toBeVisible();
    expect(await savedPath()).toMatch(/\.jpg$/);
    page.on("dialog", (dialog) => dialog.accept());
    await remove.click();
    await expect(remove).toBeHidden();
    expect(await savedPath()).toBeNull();

    // A new cocktail can be given a photo from the camera as well.
    await page.goto("/cocktails");
    const create = page.locator("form").filter({
      has: page.getByRole("button", { name: "Create cocktail", exact: true }),
    });
    await page.evaluate(() => {
      for (const section of document.querySelectorAll("details"))
        section.open = true;
    });
    await create.getByLabel("Name", { exact: true }).fill("Camera Gin");
    await create.getByLabel("Instructions", { exact: true }).fill("Pour.");
    await create
      .getByRole("combobox", { name: "Ingredient", exact: true })
      .selectOption({ label: "Gin" });
    await create.getByLabel("Amount", { exact: true }).fill("50");
    await create.getByRole("button", { name: "Take photo" }).click();
    await shutter.click();
    await sheet.getByRole("button", { name: "Use photo" }).click();
    await expect(create.getByAltText("Chosen photo")).toBeVisible();
    await create.getByRole("button", { name: "Create cocktail" }).click();
    await expect(create.getByText(/Camera Gin was created/)).toBeVisible();
    await expect(create.getByAltText("Chosen photo")).toBeHidden();
    const { data: cocktail } = await f.owner.api
      .from("cocktails")
      .select("image_path")
      .eq("organization_id", f.org)
      .single();
    expect(cocktail?.image_path).toMatch(/\.jpg$/);
  } finally {
    await camera.close();
    await f.cleanup();
  }
});
