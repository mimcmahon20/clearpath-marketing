import { expect, test } from "@playwright/test";
import { bar, checkAd, heading } from "./helpers";

test("an ad goes from the marketer to the library, with one round of changes", async ({ page }) => {
  const id = await checkAd(page, { name: "Loop test ad", words: "See if you prequalify for a personal loan." });
  await expect(heading(page)).toHaveText("Ready to send");
  await page.getByRole("button", { name: "Send to compliance" }).click();
  await expect(page.getByText("[Mocked] Email sent to compliance@clearpath.example")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();

  await page.goto("/review/all");
  await page.getByRole("link", { name: "Open Loop test ad" }).click();
  await expect(heading(page)).toHaveText("Loop test ad");
  await bar(page).getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText("Say what to change first.")).toBeVisible();
  await page.getByRole("button", { name: "Write a comment" }).click();
  await page.getByLabel("Your comment").fill("Please add our name.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await bar(page).getByRole("button", { name: "Request changes" }).click();
  await expect(page.getByText("Asked for changes to Loop test ad")).toBeVisible();

  // The marketer hears about it only once the time to undo is over.
  await expect(page.getByText("[Mocked] Email sent to marketer@clearpath.example")).toBeVisible();
  await page.goto("/marketer");
  await page.getByRole("link", { name: "Fix Loop test ad" }).click();
  await expect(page.getByRole("button", { name: "Send version 2" })).toBeDisabled();
  await page.getByLabel("Words", { exact: true }).fill("ClearPath: see if you prequalify for a personal loan.");
  await page.getByText("I fixed this").click();
  await page.getByRole("button", { name: "Send version 2" }).click();
  await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();

  await page.goto(`/review?ad=${id}`);
  await expect(bar(page).getByRole("button", { name: "Approve" })).toBeDisabled();
  await page.getByRole("link", { name: "See both versions" }).click();
  await expect(page.locator(".cp-compare ins")).toHaveText(/ClearPath/);
  await page.getByText("Fixed", { exact: true }).click();
  await bar(page).getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("[Mocked] Email sent to marketer@clearpath.example")).toBeVisible();

  await page.goto(`/review/ads/${id}/record`);
  await expect(page.getByText("Maya Chen approved version 2")).toBeVisible();
  await expect(page.getByText("Maya Chen, compliance reviewer")).toBeVisible();
  await page.goto("/marketer/library");
  await page.getByRole("button", { name: "View Loop test ad" }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Copy the words" })).toBeVisible();
});
