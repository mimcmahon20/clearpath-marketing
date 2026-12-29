import { expect, test } from "@playwright/test";
import { heading, noSidewaysScroll } from "./helpers";

const SCREENS = ["/", "/marketer", "/marketer?tab=waiting", "/marketer?tab=approved", "/marketer?tab=rejected", "/marketer/new", "/marketer/library", "/review", "/review/all", "/review?ad=january-rate", "/review/ads/january-rate/changes", "/review/library", "/review/ads/easy-cash/record", "/review/ads/va-loans/record", "/review/ads/consolidate/record", "/review/dashboard", "/marketer/ads/nothing/check"];

for (const scheme of ["light", "dark"] as const)
  test(`every screen opens cleanly in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(heading(page), path).toBeVisible();
      await noSidewaysScroll(page);
    }
    expect(errors).toEqual([]);
  });
