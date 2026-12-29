import { expect, type Page } from "@playwright/test";

/** Fills in New request and runs the check. Leaves the page on the check's result. */
export async function checkAd(page: Page, ad: { name: string; words: string; files?: string[] | { name: string; mimeType: string; buffer: Buffer }[] }) {
  await page.goto("/marketer/new");
  await page.getByLabel("Name of the ad").fill(ad.name);
  await page.getByText("Personal loan", { exact: true }).click();
  await page.getByText("Website", { exact: true }).click();
  await page.getByText("ClearPath", { exact: true }).click();
  await page.getByRole("button", { name: "Launch date" }).click();
  await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("dialog").getByRole("button", { name: / 15, / }).click();
  await page.getByLabel("Paste the words").fill(ad.words);
  if (ad.files) await page.locator("input[type=file]").setInputFiles(ad.files as string[]);
  await page.getByRole("button", { name: "Check my ad" }).click();
  await page.waitForURL(/\/check$/);
  return page.url().match(/ads\/([^/]+)\//)![1];
}

export const heading = (page: Page) => page.getByRole("heading", { level: 1 });
export const bar = (page: Page) => page.locator(".cp-bar");

export async function noSidewaysScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
}

/** Approves the open ad with a click or the key. With a warning still open, that takes a reason. */
export async function approve(page: Page, how: "click" | "key" = "click") {
  await expect(page.getByText("Your comments", { exact: true })).toBeVisible();
  const warned = await page.getByText(/^The marketer kept \d/).count();
  if (how === "key") await page.keyboard.press("a");
  else await bar(page).getByRole("button", { name: "Approve" }).click();
  if (!warned) return;
  await expect(page.getByRole("dialog", { name: "Why is this OK to run?" })).toBeVisible();
  await expect(page.getByLabel("Your reason")).toBeFocused();
  await page.keyboard.type("A colleague checked this");
  await page.keyboard.press("Control+Enter");
}
