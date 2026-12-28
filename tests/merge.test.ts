import { expect, it } from "vitest";
import { mergeFindings } from "@/lib/check/merge";

const words = "New rates, just $199 a month, before rates explode.";
const claude = (rule: "payment" | "other" | "orders", quote: string, suggestion: string | null = null) => ({ source: "words", quote, rule, title: "Title", why: "a reason.", suggestion });
const merge = (...findings: ReturnType<typeof claude>[]) => mergeFindings("loan", [{ id: "words", text: words }], { files: [], findings });

it("keeps every rule's finding, whatever Claude says", () => {
  expect(merge().map((f) => [f.by, f.quote])).toEqual([["rules", "$199 a month"]]);
});

it("adds a different problem from the same sentence", () => {
  expect(merge(claude("other", "before rates explode")).map((f) => f.by)).toEqual(["rules", "claude"]);
});

it("doesn't report the same problem twice", () => {
  expect(merge(claude("payment", "just $199"), claude("payment", "a month, before"), claude("other", "$199 a month"))).toHaveLength(1);
});

it("drops quotes that aren't in the ad, and suggestions with numbers that aren't", () => {
  expect(merge(claude("other", "not in the ad"))).toHaveLength(1);
  expect(merge(claude("other", "before rates explode", "from 3.99%"))[1].fix).toBeNull();
});
