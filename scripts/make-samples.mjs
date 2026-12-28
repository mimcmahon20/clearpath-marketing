// Draws the sample ads' pictures into public/samples. Run it after changing samples.json.
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const root = path.resolve(import.meta.dirname, "..");
const samples = JSON.parse(await readFile(path.join(root, "src/lib/data/samples.json"), "utf8"));
const font = (await readFile(path.join(root, "src/app/fonts/PublicSans.woff2"))).toString("base64");
const out = path.join(root, "public/samples");
await mkdir(out, { recursive: true });

const TONES = { petrol: "#0b4f5f", forest: "#1d5138", navy: "#24407a", plum: "#6a2f5b" };
const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 420 } });
for (const [name, { tone, lines, logo }] of Object.entries(samples)) {
  await page.setContent(`<style>
    @font-face { font-family: P; src: url(data:font/woff2;base64,${font}); font-weight: 100 900 }
    body { margin: 0; height: 420px; box-sizing: border-box; padding: 0 64px; display: grid; align-content: center; gap: 12px;
      background: ${TONES[tone]}; color: #fff; font: 800 68px/84px P; letter-spacing: -.01em; position: relative; overflow: hidden }
    p { margin: 0; position: relative } p + p { font-weight: 600; font-size: 52px; line-height: 64px; opacity: .94 }
    i { position: absolute; right: -90px; bottom: -170px; width: 460px; height: 460px; border-radius: 50%; background: #fff; opacity: .07 }
    b { position: absolute; right: 40px; top: 32px; font: 700 28px/40px P; border: 2px solid #fff; border-radius: 8px; padding: 2px 16px }
  </style><i></i>${lines.map((l) => `<p>${l}</p>`).join("")}${logo ? `<b>${logo}</b>` : ""}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
}
await browser.close();
