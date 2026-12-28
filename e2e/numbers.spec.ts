import { expect, test } from "@playwright/test";
import { checkAd } from "./helpers";

test("number boxes on the check take numbers only, and say what is wrong", async ({ page }) => {
  await checkAd(page, { name: "Numbers test", words: "Get a loan. Pay just $199 a month." });
  const months = page.getByLabel("Number of months");
  const rate = page.getByLabel("Yearly rate (APR), %");
  await months.pressSequentially("abc");
  await expect(months).toHaveValue("");
  await expect(page.getByText("Whole numbers only, like 36.")).toBeVisible();
  await expect(months).toHaveAttribute("aria-invalid", "true");
  await months.pressSequentially("900");
  await expect(page.getByText("Use 1 to 480 months.")).toBeVisible();
  await page.getByRole("button", { name: "Use this fix" }).click();
  await expect(page.getByText("Add the numbers above first.")).toBeVisible();
  await months.fill("36");
  await rate.pressSequentially("11.9x9%");
  await expect(rate).toHaveValue("11.99");
  // Scrolling over a box never changes it.
  await rate.hover();
  await page.mouse.wheel(0, 200);
  await expect(rate).toHaveValue("11.99");
  await expect(page.locator("input[type=number]")).toHaveCount(0);
  await page.getByRole("button", { name: "Use this fix" }).click();
  await expect(page.getByText("for 36 months at 11.99% APR").first()).toBeVisible();
});

test("number boxes on a fix keep the ad and the boxes in step", async ({ page }) => {
  await page.goto("/marketer");
  await page.getByText("Demo controls").click();
  await page.getByRole("button", { name: "Changes requested" }).click();
  const months = page.getByLabel("Number of months");
  const words = page.getByLabel("Words", { exact: true });
  await months.fill("36");
  await page.getByLabel("Yearly rate (APR), %").pressSequentially("11.99");
  await expect(words).toHaveValue(/for 36 months at 11\.99% APR/);
  for (const box of await page.getByText("I fixed this").all()) await box.click();
  const send = page.getByRole("button", { name: "Send version 2" });
  await expect(send).toBeEnabled();
  // The ad still holds the last good number here, so it can't be sent.
  await months.fill("900");
  await expect(page.getByText("Use 1 to 480 months.")).toBeVisible();
  await expect(page.getByText("Check the loan numbers before you send.")).toBeVisible();
  await expect(send).toBeDisabled();
  await months.fill("");
  await months.blur();
  await expect(page.getByText("Add the number of months.")).toBeVisible();
  await expect(send).toBeDisabled();
  await words.fill((await words.inputValue()).replace("36 months", "48 months"));
  await expect(months).toHaveValue("48");
  await expect(send).toBeEnabled();
});
