import { expect, test } from "@playwright/test";
import { approve, bar, noSidewaysScroll } from "./helpers";

const REASON = "Compliance has seen the landing page";

test("a warning becomes a comment in one press", async ({ page }) => {
  await page.goto("/review?ad=listing");
  await expect(page.getByText("Why it matters:")).toBeVisible();
  await expect(page.getByText("Suggested rewrite")).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "Approve" })).not.toHaveClass(/cp-btn-main/);
  await page.getByText(/other checks passed/).click();
  await expect(page.locator(".app-passed").first()).toBeVisible();
  await page.getByRole("button", { name: /^Ask for this fix/ }).click();
  await expect(page.getByText("Added to your comments")).toBeVisible();
  await expect(page.locator(".cp-comment")).toContainText("for ____ months at ____% APR");
  await expect(bar(page).getByRole("button", { name: "Request changes" })).toHaveClass(/cp-btn-main/);
  await page.getByRole("button", { name: "Remove comment 1" }).click();
  await expect(page.getByRole("button", { name: /^Ask for this fix/ })).toBeVisible();
});

test("approving over a warning takes a reason, and the record keeps it", async ({ page }) => {
  await page.goto("/review?ad=listing");
  await expect(page.getByText("Why it matters:")).toBeVisible();
  await page.keyboard.press("a");
  const popup = page.getByRole("dialog", { name: "Why is this OK to run?" });
  await expect(popup.getByText("1 warning is still open")).toBeVisible();
  await expect(popup.getByLabel("Your reason")).toHaveValue("");
  await popup.getByRole("button", { name: "Approve with this reason" }).click();
  await expect(popup.getByText("Type a reason, so the record shows why.")).toBeVisible();
  await popup.getByLabel("Your reason").fill(REASON);
  await popup.getByRole("button", { name: "Approve with this reason" }).click();
  await expect(page.getByText(/^Approved BestLoanList/)).toBeVisible();
  await expect(page.getByText("[Mocked] Email sent to marketer@clearpath.example")).toBeVisible();
  await page.goto("/review/ads/listing/record");
  await expect(page.getByText("Why it’s OK to run")).toBeVisible();
  await expect(page.getByText(REASON)).toBeVisible();
  await page.goto("/marketer?tab=approved");
  await page.getByRole("searchbox").fill("best personal loans");
  await page.getByRole("button", { name: /^View BestLoanList/ }).click();
  await expect(page.getByRole("dialog").getByText(REASON)).toBeVisible();
});

test("a marketer can keep their words, and the reviewer decides", async ({ page }) => {
  await page.goto("/marketer/ads/consolidate/fix");
  const send = page.getByRole("button", { name: "Send version 2" });
  await page.getByText("I fixed this").click();
  await expect(page.getByText("These words haven’t changed yet.")).toBeVisible();
  await page.getByText("Keep mine and say why").click();
  await expect(send).toBeDisabled();
  await page.getByLabel("Why should it stay?").fill("Our starting rate fell this month.");
  await expect(page.getByText("1 of 1 answered. You kept 1.")).toBeVisible();
  await send.click();
  await expect(page.getByRole("heading", { name: "What happens next" })).toBeVisible();
  await expect(page.getByText(/Usually by /)).toBeVisible();

  await page.goto("/review?ad=consolidate");
  await expect(page.getByText("Is their reason good enough?")).toBeVisible();
  await expect(page.getByText("Our starting rate fell this month.")).toBeVisible();
  await expect(bar(page).getByRole("button", { name: "Approve" })).toBeDisabled();
  await page.getByText("Still needs a fix", { exact: true }).click();
  await expect(bar(page).getByRole("button", { name: "Request changes" })).toHaveClass(/cp-btn-main/);
  await page.getByText("Accept their reason", { exact: true }).click();
  await approve(page);
  await expect(page.getByText(/^Approved Debt consolidation/)).toBeVisible();
});

test("a partner’s feedback comes as a message to copy", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/marketer");
  await page.getByText("Demo controls").click();
  await page.getByRole("button", { name: "Changes requested" }).click();
  await page.getByRole("button", { name: "Copy for BestLoanList" }).click();
  const popup = page.getByRole("dialog", { name: "Copy for BestLoanList" });
  await expect(popup.getByLabel("Message")).toHaveValue(/these 2 changes[\s\S]*1\. Where it says “\$199 a month”:[\s\S]*2\. On the image:/);
  await popup.getByRole("button", { name: "Copy the message" }).click();
  await expect(popup.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Please send the new version back to me.");
  // ClearPath's own ads have nobody to pass it on to.
  await page.goto("/marketer/ads/consolidate/fix");
  await expect(page.getByText("I fixed this")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Copy for/ })).toHaveCount(0);
});

test("partners can be told apart without taller rows", async ({ page }) => {
  await page.goto("/marketer?tab=approved");
  const rows = page.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  const heights = await rows.evaluateAll((all) => all.map((r) => (r as HTMLElement).offsetHeight));
  expect(Math.max(...heights)).toBeLessThanOrEqual(70);
  const all = await rows.count();
  await page.getByRole("combobox", { name: /^From/ }).click();
  await page.getByRole("option", { name: "BestLoanList" }).click();
  await expect(rows.first()).toContainText("BestLoanList");
  expect(await rows.count()).toBeLessThan(all);
  for (const row of await rows.all()) await expect(row).toContainText("BestLoanList");
});

test("an expired ad leaves the list once it is taken down", async ({ page }) => {
  await page.goto("/marketer");
  await page.getByRole("button", { name: "Renew Fall rate listing" }).click();
  await page.getByRole("button", { name: "It’s taken down" }).click();
  await expect(page.getByRole("button", { name: "Renew Fall rate listing" })).toHaveCount(0);
  await page.goto("/review/dashboard");
  await expect(page.getByRole("heading", { name: "Approvals running out" })).toBeVisible();
  await expect(page.getByText("Fall rate listing")).toHaveCount(0);
  await expect(page.getByText("Was 2.2 days the 30 days before")).toBeVisible();
});

test("the new parts fit a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/review/dashboard", "/review?ad=listing", "/marketer", "/marketer/ads/consolidate/fix"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await noSidewaysScroll(page);
  }
});

test("a tight launch date says so", async ({ page }) => {
  await page.goto("/marketer/new");
  await page.getByRole("button", { name: "Launch date" }).click();
  const day = new Date(Date.now() + 2 * 86_400_000);
  if (day.getMonth() !== new Date().getMonth()) await page.getByRole("button", { name: "Next month" }).click();
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(` ${day.getDate()}, `) }).click();
  await expect(page.getByText("That’s tight.")).toBeVisible();
  await expect(page.getByText(/front of the line/)).toBeVisible();
});
