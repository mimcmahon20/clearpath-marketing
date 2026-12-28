import { expect, test } from "@playwright/test";
import { bar, checkAd, heading } from "./helpers";

test("Claude adds to what the fixed rules find", async ({ page }) => {
  await checkAd(page, { name: "Two finders", words: "You’re pre-approved. Act now to see your options." });
  await expect(heading(page)).toHaveText("We found 2 things to look at");
  await expect(page.getByRole("heading", { name: "“Pre-approved” is a promise" })).toBeVisible();
  await page.getByRole("region", { name: "Finding 2" }).getByRole("button", { name: "Use this fix" }).click();
  await expect(page.locator(".cp-ad-words")).toContainText("Take your time to see your options.");
});

test("what Claude makes up never reaches the marketer", async ({ page }) => {
  await checkAd(page, { name: "Made up", words: "See our low rates. [made up]" });
  await expect(heading(page)).toHaveText("We found 1 thing to look at");
  await expect(page.getByText("Made-up quote")).toHaveCount(0);
  // The quote is real, but the suggested rate is not in the ad, so no fix is offered.
  await expect(page.getByText("4.99%")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Use this fix" })).toHaveCount(0);
});

for (const [name, note] of [
  ["busy", "The full check is busy right now"],
  ["spent", "The full check is busy right now"],
  ["garbled", "The full check didn’t answer"],
  ["cut off", "The full check didn’t answer"],
  ["slow", "The full check took too long"],
])
  test(`the fixed rules finish the check when Claude is ${name}`, async ({ page }) => {
    await checkAd(page, { name: `Claude is ${name}`, words: `You’re pre-approved. [${name}]` });
    await expect(heading(page)).toHaveText("We found 1 thing to look at", { timeout: 45_000 });
    await expect(page.getByText(note)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try the full check again" })).toBeVisible();
  });

test("nothing is sent until every finding has an answer", async ({ page }) => {
  await checkAd(page, { name: "Answers", words: "You’re pre-approved for up to $25,000! Pay just $199 a month." });
  const send = bar(page).getByRole("button", { name: "Send to compliance" });
  await expect(heading(page)).toHaveText("We found 2 things to look at");
  await expect(send).toBeDisabled();

  const first = page.getByRole("region", { name: "Finding 1" });
  await first.getByRole("button", { name: "I fixed it myself" }).click();
  await expect(first.getByText("still needs fixing in your ad")).toBeVisible();
  await first.getByRole("button", { name: "Use this fix" }).click();

  const second = page.getByRole("region", { name: "Finding 2" });
  await second.getByRole("button", { name: "Use this fix" }).click();
  await expect(second.getByText("Add the numbers above first.")).toBeVisible();
  await second.getByRole("button", { name: "Keep mine and say why" }).click();
  await second.getByRole("button", { name: "Save my reason" }).click();
  await expect(second.getByText("Type a reason")).toBeVisible();
  await second.getByLabel("Why are you keeping yours?").fill("The terms are on the landing page.");
  await second.getByRole("button", { name: "Save my reason" }).click();
  await expect(heading(page)).toHaveText("Ready to send");
  await expect(send).toBeEnabled();

  // Enter on a focused control must not send the ad.
  await page.locator("details.cp-finding summary").first().focus();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText("Ready to send");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();
});
