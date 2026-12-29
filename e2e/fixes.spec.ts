import { chromium, expect, test } from "@playwright/test";
import { approve, bar, checkAd, heading } from "./helpers";

const SECOND = "This is the next ad, so your second press did nothing.";

test("a second press never decides the next ad", async ({ page }) => {
  await page.goto("/review?ad=card-welcome");
  const left = page.locator(".app-count");
  const first = await heading(page).innerText();
  const before = Number(await left.innerText());
  await page.keyboard.press("a");
  await page.waitForTimeout(150);
  await page.keyboard.press("a");
  await expect(page.getByText(SECOND)).toBeVisible();
  await expect(left).toHaveText(String(before - 1));
  await page.keyboard.press("z");
  await expect(heading(page)).toHaveText(first);
  await expect(left).toHaveText(String(before));

  await bar(page).getByRole("button", { name: "Approve" }).dblclick();
  await expect(left).toHaveText(String(before - 1));
  // Once there has been time to see the ad, the key works again.
  await page.waitForTimeout(1600);
  await approve(page, "key");
  await expect(left).toHaveText(String(before - 2));
});

test("undo reaches every decision that still has time", async ({ page }) => {
  await page.goto("/review");
  const left = page.locator(".app-count");
  const first = await heading(page).innerText();
  const before = Number(await left.innerText());
  await approve(page, "key");
  await page.waitForTimeout(1600);
  const second = await heading(page).innerText();
  await approve(page, "key");
  await expect(page.getByText(`Approved ${second}`)).toBeVisible();
  await page.keyboard.press("z");
  await expect(heading(page)).toHaveText(second);
  await expect(page.getByText(`Approved ${first}`)).toBeVisible();
  await page.keyboard.press("z");
  await expect(heading(page)).toHaveText(first);
  await expect(left).toHaveText(String(before));
  await expect(page.getByRole("button", { name: "Undo" })).toHaveCount(0);
});

test("a reason can be typed straight away, and a rejected ad stays findable with its comments", async ({ page }) => {
  await page.goto("/review");
  const name = await heading(page).innerText();
  await page.keyboard.press("c");
  await page.getByLabel("Your comment").fill("The logo is out of date.");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.press("x");
  await expect(page.getByLabel("Your reason")).toBeFocused();
  await expect(page.getByText("The marketer will see this and your comment.")).toBeVisible();
  await page.keyboard.type("Not allowed at all");
  await expect(page.getByLabel("Your reason")).toHaveValue("Not allowed at all");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText(`Rejected ${name}`)).toBeVisible();
  await expect(page.getByText("[Mocked] Email sent to marketer@clearpath.example")).toBeVisible();

  await page.getByRole("link", { name: "Past decisions" }).click();
  await page.getByRole("searchbox").fill("not allowed");
  await page.getByRole("link", { name: `Open ${name}` }).click();
  await expect(page.getByText("Maya Chen, compliance reviewer")).toBeVisible();
  await expect(page.getByText("The logo is out of date.")).toBeVisible();

  await page.goto("/marketer?tab=rejected");
  await page.getByRole("button", { name: `View ${name}` }).click();
  await expect(page.getByRole("dialog").getByText("The logo is out of date.")).toBeVisible();
});

test("past decisions can be narrowed to one kind", async ({ page }) => {
  await page.goto("/review/library");
  await page.getByRole("combobox", { name: "Decision" }).or(page.getByRole("button", { name: /^Decision/ })).first().click();
  await page.getByRole("option", { name: "Rejected" }).click();
  await expect(page.getByRole("link", { name: "Open QuickCash Finder banner" })).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
});

test("a picture that changed shows on the record", async ({ page }) => {
  await page.goto("/review/ads/va-loans/record");
  await page.getByRole("button", { name: "See what changed" }).click();
  await expect(page.getByText("Image in version 1")).toBeVisible();
  await expect(page.locator(".app-pictures img")).toHaveCount(2);
});

test("a half-filled request survives a reload and leaving", async ({ page }) => {
  await page.goto("/marketer/new");
  const words = page.getByLabel("Paste the words");
  await words.click();
  await page.keyboard.type("See if you prequalify.");
  // Saving must not take the keyboard away in the middle of a word.
  await expect(words).toBeFocused();
  await expect(words).toHaveValue("See if you prequalify.");
  await expect(page.getByText("Draft saved.")).toBeVisible();
  await page.getByText("Credit card", { exact: true }).click();
  await page.locator("input[type=file]").setInputFiles("public/samples/clean.jpg");
  await expect(page.getByText("clean.jpg")).toBeVisible();
  await page.reload();
  await expect(words).toHaveValue("See if you prequalify.");
  await expect(page.getByRole("radio", { name: "Credit card" })).toBeChecked();
  await expect(page.getByText("clean.jpg")).toBeVisible();
  await expect(page.getByLabel("Name of the ad")).toHaveValue("");
  await page.getByRole("link", { name: "My submissions" }).click();
  await page.getByRole("link", { name: "Finish Ad with no name yet" }).click();
  await expect(words).toHaveValue("See if you prequalify.");
  // A new request starts empty, and the draft is still there.
  await page.getByRole("link", { name: "My submissions" }).click();
  await page.getByRole("link", { name: "New request" }).click();
  await expect(words).toHaveValue("");
  await expect(page.getByText("Draft saved.")).toHaveCount(0);
});

test("a sample can be filled in again after it was changed", async ({ page }) => {
  await page.goto("/marketer/new?sample=clean");
  const name = page.getByLabel("Name of the ad");
  await name.fill("Changed");
  await expect(page).toHaveURL(/\?ad=/);
  await page.getByText("Demo controls").click();
  await page.getByRole("link", { name: "Clean ad" }).click();
  await expect(name).toHaveValue("Yard project banner");
});

test("a reason stays when a new image is added", async ({ page }) => {
  const captions = (text: string) => ({ name: "video.srt", mimeType: "application/x-subrip", buffer: Buffer.from(`1\n00:00:01,000 --> 00:00:03,000\n${text}\n`) });
  await checkAd(page, { name: "Keeps", words: "Hello.", files: [captions("You're guaranteed a loan today.")] });
  await expect(heading(page)).toHaveText("We found 1 thing to look at");
  await page.getByRole("button", { name: "Keep mine and say why" }).click();
  await page.getByLabel("Why are you keeping yours?").fill("Legal agreed to it.");
  await page.getByRole("button", { name: "Save my reason" }).click();
  await expect(heading(page)).toHaveText("Ready to send");
  await page.getByRole("link", { name: "Back to edit" }).click();
  await page.getByRole("button", { name: "Remove video.srt" }).click();
  await page.locator("input[type=file]").setInputFiles(captions("Hi there. You're guaranteed a loan today."));
  await page.getByRole("button", { name: "Check my ad" }).click();
  await expect(heading(page)).toHaveText("Ready to send");
  await expect(page.getByText("Kept yours")).toHaveCount(1);
  await expect(page.getByText("Fixed by you")).toHaveCount(0);
});

test("the page behind a popup stays put, and nothing shifts", async ({ baseURL }, info) => {
  // Headless browsers hide scrollbars unless told not to, and the scrollbar is what could shift the page.
  const browser = await chromium.launch({ ...info.project.use.launchOptions, channel: info.project.use.channel, ignoreDefaultArgs: ["--hide-scrollbars"] });
  const page = await browser.newPage({ baseURL, viewport: { width: 1100, height: 600 } });
  const place = () => page.evaluate(() => [scrollY, document.querySelector("h1")!.getBoundingClientRect().left, document.querySelector("main")!.clientWidth]);
  await page.goto("/review");
  await heading(page).waitFor();
  expect(await page.evaluate(() => innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(0);
  await page.mouse.move(550, 300);
  await page.mouse.wheel(0, 100);
  await expect.poll(async () => (await place())[0]).toBe(100);
  for (const open of ["?", "x"]) {
    const before = await place();
    await page.keyboard.press(open);
    await expect(page.locator("dialog[open]")).toBeVisible();
    for (const [x, y] of [[550, 300], [20, 300]]) {
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, 300);
    }
    await page.waitForTimeout(300);
    expect(await place()).toEqual(before);
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(await place()).toEqual(before);
  }
  await browser.close();
});
