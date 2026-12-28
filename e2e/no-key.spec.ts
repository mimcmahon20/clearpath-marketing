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

// These need the picture to be read, which the stand-in for Claude can't do.
test("the fixed image settles what the check found in the old one", async ({ page }) => {
  await page.goto("/marketer/new?sample=mistakes");
  await page.getByRole("button", { name: "Check my ad" }).click();
  await expect(page.getByRole("heading", { name: "The file makes a promise too" })).toBeVisible({ timeout: 40_000 });
  await page.getByRole("button", { name: "Replace the image" }).click();
  await page.getByRole("button", { name: "Use a fixed image" }).click();
  await expect(heading(page)).toHaveText("We found 2 more things to look at");
});

test("someone's own image gets no fixed one", async ({ page }) => {
  await checkAd(page, { name: "Mine", words: "See if you prequalify.", files: ["public/samples/listing-guaranteed.jpg"] });
  await page.getByRole("button", { name: "Replace the image" }).click({ timeout: 40_000 });
  await expect(page.getByRole("button", { name: "choose a file" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Use a fixed image" })).toHaveCount(0);
});
