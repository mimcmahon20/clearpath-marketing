import { expect, test } from "@playwright/test";

const use = "Use a fixed image";

test("a sample ad's image can be replaced with a fixed one, or an upload", async ({ page }) => {
  await page.goto("/marketer/ads/consolidate/fix");
  await expect(page.getByRole("button", { name: use })).toHaveCount(0);
  await page.getByRole("button", { name: "Replace the image" }).click();
  await expect(page.getByRole("button", { name: "choose a file" })).toBeVisible();
  await page.getByRole("button", { name: use }).click();
  await page.getByLabel("Words", { exact: true }).fill("One payment, not five. A ClearPath personal loan could bring your debts together. See if you prequalify today.");
  await expect(page.getByText("The whole ad")).toBeVisible();
  // It is fixed now, so there is nothing more to offer.
  await page.getByRole("button", { name: "Replace the image" }).click();
  await expect(page.getByRole("button", { name: use })).toHaveCount(0);
  await page.locator("input[type=file]").setInputFiles("public/samples/clean.jpg");
  await expect(page.getByRole("button", { name: "Replace the image" })).toBeVisible();
});
