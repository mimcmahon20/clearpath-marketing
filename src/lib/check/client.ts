import { savedCheck, saveCheck } from "../data/db";
import { picturesOf, readPictures, shrink } from "../files";
import { runRules } from "../rules";
import { foldTwins } from "./twins";
import type { AdFile, BasicReason, CheckRun, Finding, Product } from "../types";
import { CHECK_TIMEOUT_MS, MAX_IMAGES, type CheckRequest, type CheckResponse } from "./shared";

export interface CheckResult {
  run: CheckRun;
  findings: Finding[];
  texts: Record<string, string>;
  readBy: AdFile["readBy"];
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function keyOf(product: Product, words: string, files: AdFile[]): Promise<string> {
  // crypto.subtle needs a secure page. Without it, every check is simply a new one.
  if (!crypto.subtle) return crypto.randomUUID();
  const parts = [product, words];
  for (const f of files) {
    if (f.readBy) parts.push(f.text);
    else for (const p of await picturesOf(f)) parts.push(hex(await crypto.subtle.digest("SHA-256", await p.arrayBuffer())));
  }
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts))));
}

async function askServer(product: Product, words: string, files: AdFile[]): Promise<CheckResponse> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { mode: "basic", reason: "offline" };
  let room = MAX_IMAGES;
  const body: CheckRequest = { product, words, files: [] };
  for (const f of files) {
    const pictures = f.readBy ? [] : (await picturesOf(f)).slice(0, room);
    room -= pictures.length;
    body.files.push({
      id: f.id,
      name: f.name,
      text: f.readBy ? f.text : null,
      images: await Promise.all(pictures.map(async (p) => ({ type: "image/jpeg" as const, data: await shrink(p) }))),
    });
  }
  try {
    const response = await fetch("/api/check", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS + 5_000),
    });
    if (response.status === 429) return { mode: "basic", reason: "limit" };
    if (response.status === 504) return { mode: "basic", reason: "slow" };
    return (await response.json()) as CheckResponse;
  } catch (error) {
    const slow = error instanceof Error && error.name === "TimeoutError";
    return { mode: "basic", reason: slow ? "slow" : "error" };
  }
}

/** Checks one ad. It always gives an answer: with Claude when it can, with the fixed rules alone when it can't. */
export async function checkAd(product: Product, words: string, files: AdFile[]): Promise<CheckResult> {
  const key = await keyOf(product, words, files).catch(() => crypto.randomUUID());
  // File ids differ between ads, so saved results name files by their place in the list.
  const toPlace = (id: string) => (id === "words" ? id : `file${files.findIndex((f) => f.id === id)}`);
  const fromPlace = (place: string) => (place === "words" ? place : files[Number(place.slice(4))].id);
  const rename = (f: Finding, to: (id: string) => string): Finding => ({
    ...f,
    source: to(f.source),
    id: files.reduce((id, x, i) => id.replace(to === toPlace ? x.id : `file${i}`, to === toPlace ? `file${i}` : x.id), f.id),
    ...(f.also && { also: f.also.map((t) => rename(t, to)) }),
  });

  const saved = await savedCheck(key).catch(() => undefined);
  if (saved)
    return {
      run: { key, at: saved.at, mode: "full" },
      findings: saved.findings.map((f) => rename(f, fromPlace)),
      texts: Object.fromEntries(Object.entries(saved.texts).map(([k, v]) => [fromPlace(k), v])),
      readBy: "claude",
    };

  const answer = await askServer(product, words, files).catch((): CheckResponse => ({ mode: "basic", reason: "error" }));
  const at = Date.now();
  if (answer.mode === "full") {
    const findings = foldTwins(answer.findings, words);
    await saveCheck({
      key,
      at,
      findings: findings.map((f) => rename(f, toPlace)),
      texts: Object.fromEntries(Object.entries(answer.texts).map(([k, v]) => [toPlace(k), v])),
    }).catch(() => {});
    return { run: { key, at, mode: "full" }, findings, texts: answer.texts, readBy: "claude" };
  }

  return { ...(await checkByRules(product, words, files, answer.reason ?? "error")), run: { key, at, mode: "basic", reason: answer.reason ?? "error" } };
}

/** The fixed rules alone, without asking Claude. */
export async function checkByRules(product: Product, words: string, files: AdFile[], reason: BasicReason): Promise<CheckResult> {
  const texts: Record<string, string> = {};
  for (const f of files) texts[f.id] = f.readBy ? f.text : await readPictures(await picturesOf(f)).catch(() => "");
  const sources = [{ id: "words", text: words }, ...files.map((f) => ({ id: f.id, text: texts[f.id] }))];
  return { run: { key: crypto.randomUUID(), at: Date.now(), mode: "basic", reason }, findings: foldTwins(runRules(product, sources), words), texts, readBy: "browser" };
}
