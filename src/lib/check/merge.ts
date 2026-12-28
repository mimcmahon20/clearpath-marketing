import { z } from "zod";
import { RULES, runRules, type Source } from "../rules";
import { locate, plain, squash } from "../text";
import type { Finding, Product, RuleId } from "../types";

/** What we ask Claude for. */
export const ClaudeAnswer = z.object({
  files: z.array(z.object({ id: z.string(), text: z.string() })),
  findings: z.array(
    z.object({
      source: z.string(),
      quote: z.string(),
      rule: z.enum(["promise", "payment", "terms", "intro", "government", "interest", "fixed", "orders", "other"]),
      title: z.string(),
      why: z.string(),
      suggestion: z.string().nullable(),
    }),
  ),
});
export type ClaudeAnswer = z.infer<typeof ClaudeAnswer>;

const numbers = (s: string) => new Set(plain(s).text.match(/\d+(?:[.,]\d+)*/g) ?? []);

/** True when a suggestion holds a rate, amount or date that the ad itself never gave. */
export function inventsNumbers(suggestion: string, ad: string): boolean {
  const known = numbers(ad);
  return [...numbers(suggestion)].some((n) => !known.has(n)) || /[[\]{}]|_{2,}/.test(suggestion);
}

const clip = (s: string, n: number) => {
  const text = s.trim().replace(/\s+/g, " ");
  return text.length > n ? text.slice(0, n - 1).trimEnd() + "…" : text;
};

/**
 * Adds what Claude found to what the fixed rules found. Claude can add, never remove.
 * Anything it can't point to in the ad's own words is dropped.
 */
export function mergeFindings(product: Product, sources: Source[], answer: ClaudeAnswer): Finding[] {
  const findings = runRules(product, sources);
  const all = sources.map((s) => s.text).join("\n");
  const spans = new Map<string, { start: number; end: number; rule?: RuleId }[]>();
  const spanOf = (source: Source, quote: string) => locate(source.text, quote);
  for (const f of findings) {
    const source = sources.find((s) => s.id === f.source)!;
    // The words themselves are taken, and so is the rest of the sentence for the same kind of problem.
    const quote = spanOf(source, f.quote);
    const sentence = f.fix ? spanOf(source, f.fix.before) : null;
    spans.set(f.source, [...(spans.get(f.source) ?? []), ...(quote ? [quote] : []), ...(sentence ? [{ ...sentence, rule: f.rule }] : [])]);
  }

  answer.findings.forEach((c, i) => {
    const source = sources.find((s) => s.id === c.source);
    if (!source || !c.quote.trim() || c.quote.length > 600) return;
    const at = spanOf(source, c.quote);
    if (!at) return;
    const taken = spans.get(source.id) ?? [];
    if (taken.some((t) => (!t.rule || t.rule === c.rule) && at.start < t.end && t.start < at.end)) return;
    const rule = RULES.find((r) => r.id === c.rule);
    if (rule && !rule.products.includes(product)) return;
    spans.set(source.id, [...taken, at]);

    const quote = source.text.slice(at.start, at.end);
    const after = c.suggestion?.trim().replace(/\s+/g, " ") ?? "";
    const usable =
      after !== "" &&
      squash(after) !== squash(quote) &&
      !inventsNumbers(after, all) &&
      runRules(product, [{ id: source.id, text: after }]).length === 0;
    findings.push({
      id: `claude:${source.id}:${i}`,
      rule: c.rule,
      severity: rule?.severity ?? "medium",
      source: source.id,
      quote,
      title: clip(c.title, 80) || "These words could mislead",
      why: clip(c.why, 260),
      fix: usable ? { before: quote, after, fields: [] } : null,
      by: "claude",
      answer: null,
    });
  });
  return findings;
}
