import { expect, test } from "@playwright/test";
import { bar } from "./helpers";

test("the header says how many ads wait on each person", async ({ page }) => {
  await page.goto("/marketer");
  const needs = Number((await page.getByRole("tab", { name: /^Needs you/ }).innerText()).match(/\d+/)![0]);
  await expect(page.getByRole("link", { name: `My submissions, ${needs} need you` })).toBeVisible();
  // It follows the ads, not the page.
  await page.getByText("Demo controls").click();
  await page.getByRole("button", { name: "Changes requested" }).click();
  await expect(page.locator(".app-count")).toHaveText(String(needs + 1));

  await page.goto("/review");
  const left = Number((await page.getByText(/ads left to review/).innerText()).match(/\d+/)![0]);
  await expect(page.locator(".app-count")).toHaveText(String(left));
  await bar(page).getByRole("button", { name: "Approve" }).click();
  await expect(page.locator(".app-count")).toHaveText(String(left - 1));
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".app-count")).toHaveText(String(left));
});
