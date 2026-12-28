import { squash } from "../text";
import type { Finding } from "../types";

/**
 * When a file shows the ad's own words, a problem in them is there twice. It is reported once, in the words,
 * and comes up again for the file only after the words are fixed and the file isn't.
 */

const inside = (a: string, b: string) => squash(a).includes(squash(b)) || squash(b).includes(squash(a));

export function foldTwins(findings: Finding[], words: string): Finding[] {
  const out = findings.filter((f) => f.source === "words");
  for (const f of findings) {
    if (f.source === "words") continue;
    const i = f.answer || f.twinOf ? -1 : out.findIndex((w) => w.source === "words" && (!w.answer || w.answer.kind === "kept") && (w.rule === f.rule || w.by === "claude" || f.by === "claude") && inside(w.quote, f.quote));
    if (i >= 0) out[i] = { ...out[i], also: [...(out[i].also ?? []), f] };
    // Claude reports a problem once, and may have picked the file.
    else if (f.by === "claude" && !f.answer && !f.twinOf && squash(words).includes(squash(f.quote))) out.push({ ...f, id: `words:${f.id}`, source: "words", also: [f] });
    else out.push(f);
  }
  return out;
}

/** Brings a file's twin up when its words were fixed, and takes it away again when they are put back. */
export function surfaceTwins(findings: Finding[]): Finding[] {
  const fixed = (f: Finding) => f.answer !== null && f.answer.kind !== "kept";
  const out = findings.filter((f) => !f.twinOf || f.answer || findings.some((w) => w.id === f.twinOf && fixed(w)));
  for (const w of findings)
    if (fixed(w))
      for (const t of w.also ?? [])
        if (!out.some((f) => f.id === t.id)) out.push({ ...t, twinOf: w.id, title: "The file still says this", why: "you fixed these words in the text, and the file has to match." });
  return out;
}

/** Forgets the twins in a file that was taken out or read again. */
export const dropTwins = (findings: Finding[], fileId: string) => findings.map((f) => (f.also ? { ...f, also: f.also.filter((t) => t.source !== fileId) } : f));
