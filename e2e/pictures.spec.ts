import { expect, test, type Page } from "@playwright/test";

const picture = (page: Page) => page.getByRole("button", { name: /^See it larger/ }).first();
const viewer = (page: Page) => page.locator("dialog.is-full[open]");

test("a reviewer can enlarge the image, zoom, and comment on it", async ({ page }) => {
  await page.goto("/review");
  const before = (await picture(page).boundingBox())!.width;
  await picture(page).click();
  const large = viewer(page).getByRole("button", { name: /^Zoom in: / });
  const fits = (await large.boundingBox())!.width;
  expect(fits).toBeGreaterThan(before);
  await large.click();
  expect((await viewer(page).getByRole("button", { name: /^Zoom out: / }).boundingBox())!.width).toBeGreaterThan(fits * 2);
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(picture(page)).toBeFocused();

  await picture(page).click();
  await viewer(page).getByRole("button", { name: "Comment on the image" }).click();
  await expect(viewer(page)).toHaveCount(0);
  await expect(page.getByLabel("Your comment")).toBeFocused();
  await expect(page.getByText("On the image", { exact: true })).toBeVisible();
});

test("closing an image opened from the library goes back to the ad", async ({ page }) => {
  await page.goto("/marketer/library");
  await page.getByRole("button", { name: /^View / }).first().click();
  await picture(page).click();
  await expect(viewer(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Version history" })).toBeVisible();
});

test("images open on every other screen that shows one", async ({ page }) => {
  for (const path of ["/marketer/new?sample=mistakes", "/review/ads/january-rate/changes"]) {
    await page.goto(path);
    await picture(page).click();
    await expect(viewer(page), path).toBeVisible();
    await viewer(page).getByRole("button", { name: "Close" }).click();
    await expect(viewer(page)).toHaveCount(0);
  }
});
