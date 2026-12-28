import { expect, test } from "@playwright/test";
import { checkAd, heading } from "./helpers";

test("without a key, the fixed rules and the browser's own reader do the check", async ({ page }) => {
  await page.goto("/marketer/new?sample=mistakes");
  await page.getByRole("button", { name: "Check my ad" }).click();
  await expect(heading(page)).toHaveText("We found 3 things to look at", { timeout: 40_000 });
  await expect(page.getByText("The full check isn’t set up here")).toBeVisible();
  await expect(page.getByRole("heading", { name: "The file makes a promise too" })).toBeVisible();
});

test("captions are read like the ad's own words", async ({ page }) => {
  const captions = "1\n00:00:01,000 --> 00:00:03,000\nYou're guaranteed a loan today.\n";
  await checkAd(page, { name: "Captions", words: "", files: [{ name: "video.srt", mimeType: "application/x-subrip", buffer: Buffer.from(captions) }] });
  await expect(heading(page)).toHaveText("We found 1 thing to look at");
  await expect(page.locator(".cp-mark")).toContainText("guaranteed");
});
