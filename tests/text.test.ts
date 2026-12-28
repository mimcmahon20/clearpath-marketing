import { describe, expect, it } from "vitest";
import { diffWords, locate, plain } from "@/lib/text";

const before = "See if you prequalify for up to $25,000. Pay just $199 a month. Apply in minutes.";
const after = "See if you prequalify for up to $25,000. Pay $199 a month for 36 months at 11.99% APR. Apply in minutes.";

describe("diffWords", () => {
  it("marks only what changed", () => {
    const parts = diffWords(before, after).filter((p) => p.kind !== "same");
    expect(parts.map((p) => [p.kind, p.text.trim()])).toEqual([
      ["out", "just"],
      ["in", "for 36 months at 11.99% APR"],
    ]);
  });
  it("rebuilds both texts", () => {
    for (const [a, b] of [[before, after], [after, before], ["", after], [before, ""], ["a b c", "a x c"], ["One. Two!", "Two! Three?"]]) {
      const parts = diffWords(a, b);
      expect(parts.filter((p) => p.kind !== "in").map((p) => p.text).join("")).toBe(a);
      expect(parts.filter((p) => p.kind !== "out").map((p) => p.text).join("")).toBe(b);
    }
  });
});

it("finds words across quotes, spacing and capitals", () => {
  const text = "Hi.  You’re\npre-approved now.";
  const at = locate(text, "you're pre-approved")!;
  expect(text.slice(at.start, at.end)).toBe("You’re\npre-approved");
  expect(locate(text, "nothing like it")).toBeNull();
});

it("maps every plain character back to the original", () => {
  const text = "a\u200bb – “c” 😀 d";
  const p = plain(text);
  expect(p.at).toHaveLength(p.text.length + 1);
  const i = p.text.indexOf("d");
  expect(text.slice(p.at[i], p.at[i + 1])).toBe("d");
});
