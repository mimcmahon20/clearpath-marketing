import { expect, test } from "@playwright/test";
import { bar, heading } from "./helpers";

test("a decision can be undone, and only then is it still open", async ({ page }) => {
  await page.goto("/review");
  const name = await heading(page).innerText();
  await page.keyboard.press("a");
  await expect(page.getByText(`Approved ${name}`)).toBeVisible();
  await expect(heading(page)).not.toHaveText(name);
  await page.keyboard.press("z");
  await expect(heading(page)).toHaveText(name);
  await page.waitForTimeout(11_000);
  await expect(page.getByText("[Mocked]")).toHaveCount(0);
  await expect(heading(page)).toHaveText(name);
});

test("a decision stands when the tab is closed", async ({ context, page }) => {
  await page.goto("/review");
  const name = await heading(page).innerText();
  await bar(page).getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(`Approved ${name}`)).toBeVisible();
  await page.close();
  const next = await context.newPage();
  await next.goto("/marketer?tab=approved");
  await next.getByRole("searchbox").fill(name);
  await expect(next.getByRole("button", { name, exact: true })).toBeVisible();
});

test("the time to undo waits while someone points at the message", async ({ page }) => {
  await page.goto("/review");
  await bar(page).getByRole("button", { name: "Approve" }).click();
  await page.locator(".cp-toast").hover();
  await page.waitForTimeout(12_000);
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
  await page.mouse.move(5, 300);
  await expect(page.getByText("[Mocked] Email sent to marketer@clearpath.example")).toBeVisible();
});

test("selected words become a numbered comment", async ({ page }) => {
  await page.goto("/review");
  await page.locator(".cp-ad-words [data-start]").first().dblclick({ position: { x: 60, y: 14 } });
  await page.getByLabel("Your comment").fill("Say this more simply.");
  await page.keyboard.press("Control+Enter");
  await expect(page.locator(".cp-ad-words sup")).toHaveText("1");
  await page.keyboard.press("x");
  await page.getByRole("button", { name: "Reject this ad" }).click();
  await expect(page.getByText("Type a reason")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".cp-ad-words sup")).toHaveText("1");
});

test("each action is stamped on the ad, and nobody has to wait for it", async ({ page }) => {
  await page.goto("/review");
  const first = await heading(page).innerText();
  // Keeps every stamp that was drawn, since each one is gone in about half a second.
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { stamps: string[] }).stamps = []);
    new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => n instanceof HTMLElement && n.classList.contains("app-stamp") && seen.push(n.innerText)))).observe(document.body, { childList: true });
  });
  const stamps = () => page.evaluate(() => (window as unknown as { stamps: string[] }).stamps);
  await page.keyboard.press("a");
  await page.keyboard.press("s");
  await page.keyboard.press("x");
  await page.getByLabel("Your reason").fill("This offer has ended.");
  await page.keyboard.press("Control+Enter");
  expect(await stamps()).toEqual(["Approved", "Skipped for now", "Rejected"]);
  await expect(page.locator(".app-sheet, .app-stamp")).toHaveCount(0);
  await page.keyboard.press("z");
  await expect.poll(async () => (await stamps()).length).toBe(4);
  await expect(page.locator(".app-sheet, .app-stamp")).toHaveCount(0);
  await expect(heading(page)).not.toHaveText(first);
});

test("with less motion asked for, there is no stamp", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/review");
  const name = await heading(page).innerText();
  await page.keyboard.press("a");
  await expect(page.locator(".app-stamp")).toHaveCount(0);
  await expect(page.getByText(`Approved ${name}`)).toBeVisible();
  await expect(page.locator(".app-sheet")).toHaveCount(0);
});
