/**
 * Plain text for the rules to search, with a way back to the original.
 * Ads hide problems in curly quotes, odd dashes, invisible characters and look-alike letters,
 * whether by accident or on purpose.
 */
export interface Plain {
  text: string;
  /** For each character of `text`, where it starts in the original. One extra entry marks the end. */
  at: number[];
}

const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/;

const LOOKALIKE: Record<string, string> = {
  а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y", і: "i", ј: "j", ѕ: "s", һ: "h", ԁ: "d", ո: "n",
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", І: "I",
  α: "a", ο: "o", ν: "v", Α: "A", Ο: "O",
};

export function plain(original: string): Plain {
  let text = "";
  const at: number[] = [];
  let i = 0;
  for (const char of original) {
    if (!INVISIBLE.test(char)) {
      let out = LOOKALIKE[char] ?? char.normalize("NFKC");
      if (/[‘’‛′`´]/.test(out)) out = "'";
      else if (/[“”„‟″]/.test(out)) out = '"';
      else if (/[‐‑‒–—―−]/.test(out)) out = "-";
      else if (/\s/.test(out)) out = out === "\n" ? "\n" : " ";
      for (let k = 0; k < out.length; k++) at.push(i);
      text += out;
    }
    i += char.length;
  }
  at.push(original.length);
  return { text, at };
}

/** The original words between two positions of the plain text. */
export function original(source: string, p: Plain, start: number, end: number): string {
  return source.slice(p.at[start], p.at[end]);
}

/** Lowercase, plain, single-spaced: for asking whether some words are still in an ad. */
export function squash(text: string): string {
  return plain(text).text.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Finds words in a text the way a person would, and says where they sit in the original. */
export function locate(source: string, words: string): { start: number; end: number } | null {
  const exact = source.indexOf(words);
  if (exact >= 0 && words) return { start: exact, end: exact + words.length };
  const needle = plain(words).text.trim();
  if (!needle) return null;
  const hay = plain(source);
  const pattern = needle.split(/\s+/).map(escapeRegExp).join("\\s+");
  const m = new RegExp(pattern, "i").exec(hay.text);
  return m ? { start: hay.at[m.index], end: hay.at[m.index + m[0].length] } : null;
}

const bare = (s: string) => ` ${squash(s).replace(/[^\p{L}\p{N}$%]+/gu, " ").trim()} `;

/** Whether a file shows an ad's words: all of them, some whole sentences, or none. */
export function shownIn(words: string, file: string): "all" | "some" | "none" {
  const there = bare(file);
  if (!words.trim() || !there.trim()) return "none";
  if (there.includes(bare(words))) return "all";
  const sentences = words.split(/(?<=[.!?])\s+|\n+/).map(bare).filter((s) => s.trim());
  const shown = sentences.filter((s) => there.includes(s));
  if (shown.length === sentences.length) return "all";
  return shown.some((s) => s.trim().split(" ").length >= 4) ? "some" : "none";
}

export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The sentence around a position, without the spaces around it. */
export function sentenceAt(text: string, start: number, end: number): { start: number; end: number } {
  const stops = /[.!?]+["')\]]*(?=\s|$)|\n+/g;
  let from = 0;
  let to = text.length;
  for (let m = stops.exec(text); m; m = stops.exec(text)) {
    const stop = m.index + m[0].length;
    if (stop <= start) from = stop;
    else if (stop >= end) {
      to = m[0].includes("\n") ? m.index : stop;
      break;
    }
  }
  while (from < to && /\s/.test(text[from])) from++;
  while (to > from && /\s/.test(text[to - 1])) to--;
  return { start: from, end: to };
}

export interface DiffPart {
  kind: "same" | "out" | "in";
  text: string;
}

/** Word by word: what was taken out and what was put in. */
export function diffWords(before: string, after: string): DiffPart[] {
  const split = (s: string) => s.match(/\s+|[^\s.,!?;:]+(?:[.,](?=\S)[^\s.,!?;:]+)*|[.,!?;:]+/g) ?? [];
  const a = split(before);
  const b = split(after);
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const parts: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], text: string) => {
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push("same", a[i]);
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || table[i + 1][j] >= table[i][j + 1])) push("out", a[i++]);
    else push("in", b[j++]);
  }
  return smooth(parts);
}

/** Joins changes that only a space holds apart, so a new phrase reads as one change. */
function smooth(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = [];
  let took = "";
  let put = "";
  const flush = () => {
    if (took) out.push({ kind: "out", text: took });
    if (put) out.push({ kind: "in", text: put });
    took = "";
    put = "";
  };
  parts.forEach((p, i) => {
    if (p.kind === "out") took += p.text;
    else if (p.kind === "in") put += p.text;
    else if (/^\s+$/.test(p.text) && (took || put) && i < parts.length - 1) {
      took += p.text;
      put += p.text;
    } else {
      flush();
      out.push({ ...p });
    }
  });
  flush();
  return out;
}
