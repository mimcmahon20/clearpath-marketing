import { expect, test, type Page } from "@playwright/test";
import { approve, bar, checkAd, heading, noSidewaysScroll } from "./helpers";

const card = (page: Page) => page.getByRole("dialog", { name: /./ }).and(page.locator(".tour-card, .tour-end"));
const at = (page: Page, title: string) => expect(card(page).getByRole("heading", { name: title })).toBeVisible();
const go = (page: Page, name: string) => card(page).getByRole("button", { name }).click();

/** The lit part and the card are both on the screen, and the card covers none of it. */
async function clear(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const c = document.querySelector(".tour-card")!.getBoundingClientRect();
        const lit = [...document.querySelectorAll<HTMLElement>(".tour-ring")].filter((r) => r.style.display !== "none").map((r) => r.getBoundingClientRect());
        const covered = lit.some((r) => Math.min(c.right, r.right) - Math.max(c.left, r.left) > 1 && Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top) > 1);
        return lit.length > 0 && !covered && c.top >= 0 && c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight + 1;
      }),
    )
    .toBe(true);
  await noSidewaysScroll(page);
}

test("the reviewer tour works with the real buttons", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Show me how it works as a reviewer" }).click();
  await at(page, "The most urgent ad opens first");
  await expect(page.getByText(/^Shown first because/)).toBeVisible();
  await clear(page);
  await go(page, "Next");
  await at(page, "The automatic check read it before you");
  await clear(page);
  await go(page, "Next");
  await at(page, "Say what to change");
  await clear(page);
  await page.getByRole("button", { name: "Put the loan terms right next to the payment." }).click();
  await page.getByRole("button", { name: "Add comment" }).click();
  await at(page, "Send it back in one click");
  await clear(page);
  await bar(page).getByRole("button", { name: "Request changes" }).click();
  await at(page, "The next ad is already open");
  await clear(page);
  // Taking it back goes back a step, and the time to undo waits while the tour explains it.
  await page.getByRole("button", { name: "Undo" }).click();
  await at(page, "Send it back in one click");
  await bar(page).getByRole("button", { name: "Request changes" }).click();
  await at(page, "The next ad is already open");
  await page.waitForTimeout(11_000);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await go(page, "Next");
  await at(page, "Second rounds are quick");
  await expect(heading(page)).toHaveText("January rate email");
  await clear(page);
  await go(page, "Finish");
  await at(page, "That’s the reviewer’s side");
  await card(page).getByRole("link", { name: "Dashboard" }).click();
  await expect(heading(page)).toHaveText("Dashboard");
  await expect(page.locator(".tour")).toHaveCount(0);
});

test("the marketer tour works with the real buttons", async ({ page }) => {
  let asked = 0;
  page.on("request", (r) => r.url().endsWith("/api/check") && asked++);
  await page.goto("/?tour=marketer");
  await at(page, "Every ad starts here");
  await clear(page);
  await page.getByRole("link", { name: "New request" }).click();
  await at(page, "Tell us about the ad once");
  await clear(page);
  await page.getByRole("button", { name: "Check my ad" }).click();
  await at(page, "Problems show up in seconds");
  await clear(page);
  await page.getByRole("button", { name: "Use this fix" }).first().click();
  await at(page, "The check advises. You answer.");
  await clear(page);
  await page.getByRole("button", { name: "Save my reason" }).click();
  await at(page, "Now you can send it");
  await clear(page);
  await page.getByRole("button", { name: "Send to compliance" }).click();
  await at(page, "You always know whose turn it is");
  await clear(page);
  await go(page, "Skip to their answer");
  await at(page, "The reviewer asked for 2 changes");
  await clear(page);
  await go(page, "Finish");
  await at(page, "That’s the marketer’s side");
  await go(page, "Fix this ad yourself");
  await page.getByText("I fixed this").first().click();
  await expect(page.getByText("1 of 2 answered.")).toBeVisible();
  expect(asked).toBe(0);
});

test("“Do it for me” gets through both tours, and someone’s own ad is left alone", async ({ page }) => {
  const id = await checkAd(page, { name: "My own ad", words: "See if you prequalify for a personal loan." });
  await expect(heading(page)).toHaveText("Ready to send");
  await page.locator(".cp-demo summary").click();
  await page.getByRole("button", { name: "As a marketer" }).click();
  for (const title of ["Every ad starts here", "Tell us about the ad once", "Problems show up in seconds", "The check advises. You answer.", "Now you can send it"]) {
    await at(page, title);
    await go(page, "Do it for me");
  }
  await at(page, "You always know whose turn it is");
  await go(page, "Skip to their answer");
  await go(page, "Finish");
  await go(page, "See the reviewer’s side");
  await at(page, "The most urgent ad opens first");
  await go(page, "Next");
  await at(page, "The automatic check read it before you");
  await go(page, "Next");
  for (const title of ["Say what to change", "Send it back in one click"]) {
    await at(page, title);
    await go(page, "Do it for me");
  }
  await at(page, "The next ad is already open");
  await go(page, "Next");
  await go(page, "Finish");
  await go(page, "Keep reviewing");
  await page.goto(`/marketer/ads/${id}/check`);
  await expect(heading(page)).toHaveText("Ready to send");
  await expect(page.getByText("My own ad")).toBeVisible();
});

test("nothing outside the lit part works until the tour ends", async ({ page, isMobile }) => {
  await page.goto("/?tour=reviewer");
  // The whole page shows first, with nothing dimmed.
  await expect(page.locator('.tour[data-phase="wait"]')).toBeAttached();
  await expect(heading(page)).toHaveText(/BestLoanList/);
  await at(page, "The most urgent ad opens first");
  await bar(page).getByRole("button", { name: "Approve" }).click({ force: true });
  await page.keyboard.press("a");
  await page.keyboard.press("s");
  await page.getByRole("link", { name: "See all ads" }).click({ force: true });
  await at(page, "The most urgent ad opens first");
  await expect(heading(page)).toHaveText(/BestLoanList/);
  // Tab goes round the card only.
  if (!isMobile) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(card(page).getByRole("button", { name: "Next" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(card(page).getByRole("button", { name: "End tour" })).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".tour")).toHaveCount(0);
  await expect(heading(page)).toHaveText(/BestLoanList/);
  await approve(page, "key");
  await expect(page.getByText(/^Approved BestLoanList/)).toBeVisible();
});

test("every step opens again after a reload, and ends where it is", async ({ page }) => {
  test.setTimeout(120_000);
  const steps = { reviewer: ["queue", "read", "comment", "decide", "undo", "again", "end"], marketer: ["start", "about", "fix", "keep", "send", "wait", "asked", "end"] };
  await page.goto("/");
  for (const [side, ids] of Object.entries(steps))
    for (const step of ids) {
      await page.evaluate((v) => sessionStorage.setItem("clearpath-tour", v), JSON.stringify({ side, step, open: false }));
      await page.reload();
      await expect(page.locator(`.tour[data-step="${step}"][data-phase="card"]`), step).toBeAttached();
      if (step !== "end") await clear(page);
      const url = page.url();
      await page.keyboard.press("Escape");
      await expect(page.locator(".tour")).toHaveCount(0);
      expect(page.url()).toBe(url);
    }
});
