// Draws the sample ads' pictures into public/samples and writes what they say to src/lib/data/samples.json.
// Run it after changing sample-ads.mjs: NODE_USE_ENV_PROXY=1 node scripts/make-samples.mjs [name ...]
import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { ADS, STYLES } from "./sample-ads.mjs";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public/samples");
const listFile = path.join(root, "src/lib/data/samples.json");
const cache = path.join(os.tmpdir(), "clearpath-photos");
await Promise.all([out, cache].map((d) => mkdir(d, { recursive: true })));

const font = async (name) => `data:font/woff2;base64,${(await readFile(path.join(root, `src/app/fonts/${name}.woff2`))).toString("base64")}`;
const faces = `@font-face { font-family: P; src: url(${await font("PublicSans")}); font-weight: 100 900 } @font-face { font-family: S; src: url(${await font("SourceSerif4")}); font-weight: 200 900 }`;

const PHOTOS = JSON.parse(await readFile(path.join(root, "scripts/sample-photos.json"), "utf8"));
async function photo(name) {
  const { id, set } = PHOTOS[name];
  const file = path.join(cache, `${id}.jpg`);
  let bytes = await readFile(file).catch(() => null);
  if (!bytes) {
    const answer = await fetch(`https://open-images-dataset.s3.amazonaws.com/${set}/${id}.jpg`);
    if (!answer.ok) throw new Error(`Couldn't get the photo "${name}": ${answer.status}`);
    bytes = Buffer.from(await answer.arrayBuffer());
    await writeFile(file, bytes);
  }
  return `data:image/jpeg;base64,${bytes.toString("base64")}`;
}

const only = process.argv.slice(2);
const samples = only.length ? JSON.parse(await readFile(listFile, "utf8")) : {};
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, executablePath: process.env.PW_CHROMIUM });
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
for (const [name, html] of Object.entries(ADS)) {
  if (only.length && !only.includes(name)) continue;
  let body = html;
  for (const [all, key] of html.matchAll(/photo:(\w+)/g)) body = body.replaceAll(all, await photo(key));
  await page.setContent(`<style>${faces}${STYLES}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  const ad = page.locator("body > div");
  const spills = await ad.evaluate((el) => [...el.querySelectorAll(".copy, .offer-main, .offer-side, .quick, .button")].filter((e) => e.scrollHeight > e.clientHeight + 6 || e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.tagName));
  if (spills.length) console.warn(`${name}: the words don't fit in ${spills.join(", ")}`);
  const words = await ad.evaluate((el) => {
    const seal = el.querySelector("textPath")?.textContent;
    return [...el.innerText.split("\n"), ...(seal ? [seal] : [])].map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  });
  const file = path.join(out, `${name}.jpg`);
  await ad.screenshot({ path: file, type: "jpeg", quality: 82 });
  samples[name] = { size: (await stat(file)).size, words };
}
await browser.close();
const ordered = Object.fromEntries(Object.keys(ADS).map((name) => [name, samples[name]]));
await writeFile(listFile, JSON.stringify(ordered, null, 2) + "\n");

const used = Object.entries(PHOTOS).filter(([key]) => Object.values(ADS).some((html) => html.includes(`photo:${key})`)));
await writeFile(
  path.join(out, "CREDITS.md"),
  `# Photo credits\n\nThe brands, partners and people in the sample ads are made up. The photos in them are real, come from Flickr through Google's Open Images, and are used under CC BY 2.0. Each one was cropped, and some have words over them. The photographers have no link to this project.\n\n${used
    .map(([, p]) => `- [${p.title.replace(/[[\]]/g, "") || "Untitled"}](${p.page}) by ${p.author}, [CC BY 2.0](${p.license})`)
    .join("\n")}\n`,
);
const keep = new Set([...Object.keys(ADS).map((n) => `${n}.jpg`), "CREDITS.md"]);
for (const f of await readdir(out)) if (!keep.has(f)) await rm(path.join(out, f));
