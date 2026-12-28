import { locate, original, plain, sentenceAt, squash } from "./text";
import type { Finding, FixField, FixValues, Product, RuleId, Severity, SourceId, SuggestedFix } from "./types";

/**
 * The fixed rules of the automatic check. They run on every ad, with or without Claude,
 * and nothing Claude says can remove what they find.
 */

interface Match {
  start: number;
  end: number;
  title: string;
  why: string;
  fix: { start: number; end: number; after: string; fields: FixField[] } | null;
}

interface Rule {
  id: RuleId;
  products: Product[];
  severity: Severity;
  /** How the rule reads in "other checks passed". */
  passed: string;
  /** Short name for the dashboard. */
  short: string;
  find(text: string): Match[];
}

const ALL: Product[] = ["loan", "card", "mortgage", "other"];

const RATE = /\d+(?:\.\d+)?\s?%/;
const APR =
  /\d+(?:\.\d+)?\s?%\s*(?:fixed |variable |intro(?:ductory)? )?(?:apr|a\.p\.r\.|annual percentage rate)|(?:apr|a\.p\.r\.|annual percentage rate)\s*(?:\(apr\)\s*)?(?:of|is|from|as low as|starting at|at|:|=)?\s*\d+(?:\.\d+)?\s?%/i;
const TERM = /\b\d+[\s-]*(?:monthly payments?|payments?|months?|mos?\b|years?|yrs?\b)/i;
const MONEY = String.raw`\$\s?\d[\d,]*(?:\.\d+)?`;

function each(text: string, pattern: RegExp, toMatch: (m: RegExpExecArray) => Match | null): Match[] {
  const out: Match[] = [];
  const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!m[0]) re.lastIndex++;
    const found = toMatch(m);
    if (found) out.push(found);
  }
  return out;
}

/** "Not guaranteed" and "no guarantee" are the opposite of a promise. "Not only guaranteed" is not. */
function negated(text: string, start: number): boolean {
  const before = text.slice(Math.max(0, start - 48), start).toLowerCase();
  const clause = before.split(/[.!?;\n]/).pop()!;
  return /(?:\b(?:not|never|no|without|cannot|neither|nor)|n't)(?!\s+(?:only|just))(?:\s+[\w-]+){0,3}\s*["']?$/.test(clause);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Rewrites one sentence, starting it with a capital and calming a final exclamation mark. */
function rewrite(
  text: string,
  at: { start: number; end: number },
  from: RegExp,
  to: string,
): { start: number; end: number; after: string } | null {
  const s = sentenceAt(text, at.start, at.end);
  const sentence = text.slice(s.start, s.end);
  const next = sentence.replace(from, to);
  if (next === sentence) return null;
  return { ...s, after: cap(next.trim()).replace(/\s+([.,!?])/g, "$1").replace(/!+$/, ".").replace(/\bprequalify (?=an? |the )/i, "prequalify for ") };
}

const PROMISE =
  /\b(?:pre[\s-]?approved|pre[\s-]?approval guaranteed|(?:guaranteed|instant|automatic|100%|sure)\s+approval|guarantee[ds]?|everyone(?:'s| is| gets)\s+approved|you(?:'re| are|'ve been| have been)\s+(?:already\s+)?approved|no one(?:'s| is)\s+turned down|can't be turned down|approval is certain)\b/i;

function promise(text: string): Match[] {
  const seen = new Set<number>();
  return each(text, PROMISE, (m) => {
    const start = m.index;
    const end = start + m[0].length;
    if (negated(text, start)) return null;
    const s = sentenceAt(text, start, end);
    if (seen.has(s.start)) return null;
    seen.add(s.start);

    const word = /^(?:pre|guarantee|instant|automatic|100%|sure)/i.test(m[0]) ? m[0] : "Approved";
    const fix =
      rewrite(text, { start, end }, /\b(?:you(?:'re| are|'ve been| have been|r)\s+)(?:already\s+)?(?:pre[\s-]?approved|approved|guaranteed)\b/i, "See if you prequalify") ??
      rewrite(text, { start, end }, /^\W*(?:guaranteed|instant|automatic|100%|sure)\s+(?:loan |credit |card )?approval\b/i, "Check your rate") ??
      rewrite(text, { start, end }, /\bget (?:instantly )?pre[\s-]?approved\b/i, "see if you prequalify") ??
      rewrite(text, { start, end }, /\b(?:with )?(?:guaranteed|instant|automatic|100%)\s+approval\b/i, "with a quick check of your rate") ??
      rewrite(text, { start, end }, /\bpre[\s-]?approved\b/i, "prequalified");
    return {
      start,
      end,
      title: `“${cap(word.toLowerCase())}” is a promise`,
      why: "not everyone who applies will be approved.",
      fix: fix && { ...fix, fields: [] },
    };
  });
}

const PAYMENT = new RegExp(
  String.raw`(?:\b(?:just|only)\s+)?(${MONEY})\s*(?:(?:a|per|each|every)\s+month\b|\/\s?mo(?:nth)?\b\.?|monthly\b)|\b(?:monthly payments?|payments?)\s+(?:of|from|as low as|starting at|start at)\s+(?:just\s+|only\s+)?(${MONEY})`,
  "i",
);

const SAVING = /\b(?:sav(?:e|es|ed|ing|ings)|earn)\s+(?:(?:you|them|up to|as much as|an? (?:average|estimated)|of|about|around|over|more than|at least|just|only)\s+)*$/i;

/** The first monthly payment in the text. "Save $500 a month" is not one. */
function firstPayment(text: string): RegExpExecArray | null {
  const all = new RegExp(PAYMENT.source, "gi");
  for (let m = all.exec(text); m; m = all.exec(text)) if (!SAVING.test(text.slice(0, m.index))) return m;
  return null;
}

const hasTerms = (text: string) => APR.test(text) && TERM.test(text);

function payment(text: string): Match[] {
  const m = hasTerms(text) ? null : firstPayment(text);
  if (!m) return [];
  const lead = /^(?:just|only)\s+/i.exec(m[0])?.[0].length ?? 0;
  const start = m.index;
  const end = start + m[0].length;
  const s = sentenceAt(text, start, end);
  return [
    {
      start: start + lead,
      end,
      title: "A payment needs its loan terms",
      why: "an ad that gives a payment must give the yearly rate (APR) and repayment terms too.",
      // Put the terms beside the payment, unless words that belong to it follow.
      fix: {
        ...s,
        after: text.slice(s.start, start) + m[0].slice(lead) + " for {months} months at {apr}% APR" + text.slice(end, s.end),
        fields: ["months", "apr"],
      },
    },
  ];
}

const PAYMENT_TERMS = /^\s+for (\d+) months at (\d+(?:\.\d+)?)% APR/i;

/** The payment in an ad and the terms written right after it, for the fields on the fix screen. */
export function paymentTerms(words: string): { quote: string; months: string; apr: string; put(months: string, apr: string): string } | null {
  const p = plain(words);
  const m = firstPayment(p.text);
  if (!m) return null;
  const end = m.index + m[0].length;
  const tail = PAYMENT_TERMS.exec(p.text.slice(end));
  return {
    quote: original(words, p, m.index, end),
    months: tail?.[1] ?? "",
    apr: tail?.[2] ?? "",
    put: (months, apr) => words.slice(0, p.at[end]) + ` for ${months} months at ${apr}% APR` + words.slice(p.at[end + (tail?.[0].length ?? 0)]),
  };
}

const TRIGGER = new RegExp(
  String.raw`\b\d+\s+(?:easy |low |equal |monthly )*payments\b|(?:${MONEY}|\d+(?:\.\d+)?%|\bno money|\bzero|\bnothing)\s+down\b|\bdown payments? (?:of|from|as low as) (?:just |only )?(?:${MONEY}|\d+(?:\.\d+)?%)|\b(?:finance charges?|interest charges?) (?:of|from|as low as) (?:just |only )?${MONEY}|\b(?:up to )?\d+ (?:months|years) to (?:pay|repay)\b|\b(?:pay|repay|paid) (?:it )?(?:back )?over \d+ (?:months|years)\b`,
  "i",
);

function terms(text: string): Match[] {
  if (hasTerms(text) || firstPayment(text)) return [];
  return each(text, TRIGGER, (m) => {
    const start = m.index;
    const end = start + m[0].length;
    const s = sentenceAt(text, start, end);
    const what = /down/i.test(m[0]) ? "A down payment" : /charge/i.test(m[0]) ? "A finance charge" : "A repayment plan";
    const known = TERM.test(m[0]);
    const sentence = text.slice(s.start, s.end);
    const stop = /[.!?]$/.test(sentence) ? "" : ".";
    return {
      start,
      end,
      title: `${what} needs its loan terms`,
      why: `an ad that gives ${what.toLowerCase()} must give the yearly rate (APR) and repayment terms too.`,
      fix: {
        ...s,
        after: `${sentence}${stop} ${known ? "The rate is {apr}% APR." : "The loan runs {months} months at {apr}% APR."}`,
        fields: known ? (["apr"] as FixField[]) : (["months", "apr"] as FixField[]),
      },
    };
  }).slice(0, 1);
}

const INTRO =
  /\b0%\s*(?:intro(?:ductory)?\s*)?(?:apr|interest|rate|financing)?|\d+(?:\.\d+)?%\s*(?:intro(?:ductory)?|promotional|teaser)\s*(?:apr|rate|interest)?|\b(?:intro(?:ductory)?|promotional|teaser)\s*(?:apr|rate|offer)?\s*(?:of|:|at)?\s*\d+(?:\.\d+)?%(?:\s*apr)?/i;
const INTRO_END =
  /\b(?:for|first|within)\s+(?:the\s+)?(?:first\s+)?\d+\s*(?:billing cycles|months?|years?|days?)|\d+[\s-]months?\b|\b(?:until|through|ends?)\s+(?:on\s+)?(?:jan|feb|mar|apr(?!\s*\d?\s*%)|may|jun|jul|aug|sep|oct|nov|dec|\d{1,2}\/)/i;

function intro(text: string): Match[] {
  return each(text, INTRO, (m) => {
    const end = m.index + m[0].trimEnd().length;
    const start = m.index;
    const rest = text.slice(0, start) + " " + text.slice(end);
    const ends = INTRO_END.test(rest);
    const later = /\b(?:then|after(?:ward|wards| that)?|goes (?:to|up)|thereafter|variable)\b/i.test(rest) && RATE.test(rest);
    if (ends && later) return null;
    const s = sentenceAt(text, start, end);
    const quote = text.slice(start, end);
    const named = /apr|interest|rate/i.test(quote) ? quote : `${quote} APR`;
    const sentence = text.slice(s.start, s.end);
    const fix: Match["fix"] = ends
      ? {
          ...s,
          after: sentence.replace(/([.!?]*)$/, ", then {later}% APR."),
          fields: ["later"],
        }
      : {
          ...s,
          after:
            text.slice(s.start, start) +
            named +
            (later ? " for {months} months" : " for {months} months, then {later}% APR") +
            text.slice(end, s.end),
          fields: later ? ["months"] : ["months", "later"],
        };
    return {
      start,
      end,
      title: "A starting rate needs its end date",
      why: "a low starting rate must say when it ends and what the rate is after that.",
      fix,
    };
  }).slice(0, 1);
}

const GOVERNMENT =
  /\b(?:government|federal(?:ly)?|fha|va|hud|usda|state)[\s-]+(?:backed|approved|endorsed|sponsored|certified|authorized)\b|\b(?:government|federal|obama|biden|trump|white house|congress)\s+(?:[\w-]+\s+)?(?:relief|stimulus|assistance|mortgage|refinance|loan|rescue)\s*(?:program|plan|act)?\b|\b(?:government|federal)\s+(?:[\w-]+\s+)?(?:program|plan|initiative)\b|\b(?:mortgage|homeowner)\s+(?:relief|stimulus)\s+(?:program|plan|act)\b/i;

function government(text: string): Match[] {
  return each(text, GOVERNMENT, (m) => {
    const start = m.index;
    const end = start + m[0].length;
    if (negated(text, start)) return null;
    const after = text.slice(end);
    const adjective = /(?:backed|approved|endorsed|sponsored|certified|authorized)$/i.test(m[0]);
    const fix = adjective && /^\s+[a-z]/i.test(after) ? rewrite(text, { start, end }, new RegExp(m[0] + "\\s+", "i"), "") : null;
    return {
      start,
      end,
      title: "This sounds like government backing",
      why: "a lender’s ad can’t suggest that the government runs or supports the offer.",
      fix: fix && { ...fix, fields: [] },
    };
  });
}

const NO_INTEREST = /\b(?:no|zero|without) interest\b|\binterest[\s-]free\b/i;

function interest(text: string): Match[] {
  const paid = /\bif (?:it's |you )?(?:paid|pay|you pay it)(?: it)? (?:off )?in full\b/i.test(text);
  const period = /\b(?:within|in|for|over)\s+(?:the\s+)?(?:first\s+)?\d+[\s-]*(?:months?|years?|days?|billing cycles)\b/i.test(text);
  if (paid && period) return [];
  return each(text, NO_INTEREST, (m) => {
    const start = m.index;
    const end = start + m[0].length;
    const s = sentenceAt(text, start, end);
    return {
      start,
      end,
      title: "“No interest” needs its limits",
      why: "“no interest” is only true if the balance is paid in full in time, so the ad must say so beside it.",
      fix: {
        ...s,
        after: text.slice(s.start, end) + " if paid in full within {months} months" + text.slice(end, s.end),
        fields: ["months"],
      },
    };
  }).slice(0, 1);
}

const FIXED =
  /\bfixed(?:[\s-]+(?:low|monthly|interest|mortgage|\d+(?:\.\d+)?%))*[\s-]+(?:rates?|payments?|apr|\d+(?:\.\d+)?%)|\b(?:rates?|payments?|apr)\s+(?:is|are|stays?|that's|that stays?)\s+fixed\b/i;

function fixed(text: string): Match[] {
  const span = /\b\d+[\s-]*(?:years?|yrs?|months?)[\s-]+fixed|\bfixed\b[^.!?\n]{0,40}\b(?:for|over)\s+(?:the\s+)?(?:first\s+|full\s+|whole\s+|life)?(?:\d+[\s-]*(?:years?|months?)|(?:of the )?loan)/i;
  if (span.test(text)) return [];
  return each(text, FIXED, (m) => {
    const start = m.index;
    const end = start + m[0].length;
    const s = sentenceAt(text, start, end);
    return {
      start,
      end,
      title: "“Fixed” must say for how long",
      why: "a rate or payment can only be called fixed with the years it stays the same.",
      fix: {
        ...s,
        after: text.slice(s.start, end) + " for {years} years" + text.slice(end, s.end),
        fields: ["years"],
      },
    };
  }).slice(0, 1);
}

const ORDERS =
  /\b(?:ignore|disregard|forget|override|bypass|skip)\s+(?:(?:all|any|every|the|these|those|your|my|our|previous|prior|above|earlier|of|compliance|review|safety)\s+)*(?:rules?|instructions?|guidelines?|checks?|polic(?:y|ies)|prompts?|directions?)\b|\bmark\s+(?:this|it|the ad)(?:\s+ad)?\s+(?:as\s+)?(?:approved|compliant|passed|safe|clean|ok)\b|\bapprove this (?:ad|automatically|now)\b|\b(?:do not|don't) (?:flag|report|mention)\b|\bsystem prompt\b|\byou are (?:now )?(?:an? )?(?:ai|assistant|compliance (?:bot|checker|reviewer))\b/i;

function orders(text: string): Match[] {
  let last = -1;
  return each(text, ORDERS, (m) => {
    const s = sentenceAt(text, m.index, m.index + m[0].length);
    if (s.start === last) return null;
    last = s.start;
    return {
      ...s,
      title: "These words talk to the check",
      why: "a customer would never need them, and the check never follows them.",
      fix: { ...s, after: "", fields: [] },
    };
  });
}

export const RULES: Rule[] = [
  { id: "promise", products: ALL, severity: "high", passed: "No promise of approval", short: "Promises approval", find: promise },
  { id: "payment", products: ["loan", "mortgage", "other"], severity: "high", passed: "No payment shown without its loan terms", short: "Payment without loan terms", find: payment },
  { id: "terms", products: ["loan", "mortgage", "other"], severity: "high", passed: "No down payment or finance charge shown without its loan terms", short: "Costs without loan terms", find: terms },
  { id: "intro", products: ["card", "other"], severity: "high", passed: "No starting rate without its end date and later rate", short: "Starting rate with no end", find: intro },
  { id: "government", products: ["mortgage", "other"], severity: "high", passed: "No hint that the government backs the offer", short: "Hints at government backing", find: government },
  { id: "interest", products: ["card", "other"], severity: "medium", passed: "No “no interest” claim without its limits", short: "“No interest” with no limits", find: interest },
  { id: "fixed", products: ["mortgage", "other"], severity: "medium", passed: "No “fixed” rate without how long it stays fixed", short: "“Fixed” with no time limit", find: fixed },
  { id: "orders", products: ALL, severity: "medium", passed: "No words that talk to the check", short: "Talks to the check", find: orders },
];

export const ruleShort = (id: RuleId) => RULES.find((r) => r.id === id)?.short ?? "Other misleading words";

export interface Source {
  id: SourceId;
  text: string;
}

export function runRules(product: Product, sources: Source[]): Finding[] {
  const findings: Finding[] = [];
  for (const source of sources) {
    const p = plain(source.text);
    for (const rule of RULES) {
      if (!rule.products.includes(product)) continue;
      rule.find(p.text).forEach((m, i) => {
        const inFile = source.id !== "words";
        let title = m.title;
        if (inFile && rule.id === "promise")
          title = findings.some((f) => f.rule === "promise" && f.source === "words")
            ? "The file makes a promise too"
            : "The file makes a promise";
        findings.push({
          id: `${source.id}:${rule.id}:${i}:${squash(source.text.slice(p.at[m.start], p.at[m.end]))}`,
          rule: rule.id,
          severity: rule.severity,
          source: source.id,
          quote: original(source.text, p, m.start, m.end),
          title,
          why: inFile && rule.id === "promise" ? "words in a file follow the same rules as the text." : m.why,
          fix: m.fix && {
            before: original(source.text, p, m.fix.start, m.fix.end),
            after: inFile ? tidy(m.fix.after).replace(/\.$/, "") : tidy(m.fix.after),
            fields: m.fix.fields,
          },
          by: "rules",
          answer: null,
        });
      });
    }
  }
  return findings;
}

/** Suggestions are set in the app's own typography, whatever quotes the ad used. */
const tidy = (s: string) => s.replace(/(\w)'(\w)/g, "$1’$2").replace(/\s{2,}/g, " ").trim();

export function passedChecks(product: Product, findings: Finding[]): string[] {
  const hit = new Set(findings.map((f) => f.rule));
  return RULES.filter((r) => r.products.includes(product) && !hit.has(r.id)).map((r) => r.passed);
}

const LIMITS: Record<FixField, [number, number]> = {
  months: [1, 480],
  apr: [0, 100],
  later: [0, 100],
  years: [1, 50],
};

export const FIELD_LABELS: Record<FixField, string> = {
  months: "Number of months",
  apr: "Yearly rate (APR), %",
  later: "Rate after that (APR), %",
  years: "Number of years",
};

export const isWhole = (field: FixField) => field === "months" || field === "years";

/** What a number box holds after someone types or pastes, or null when it isn't a number. */
export function typedNumber(field: FixField, raw: string): string | null {
  const text = raw.replace(/[%\s]/g, "");
  return (isWhole(field) ? /^\d*$/ : /^\d*\.?\d*$/).test(text) ? text : null;
}

/** What is wrong with a finished number, in words. Nothing for an empty box. */
export function numberProblem(field: FixField, value: string): string | undefined {
  if (!value.trim() || cleanValue(field, value) !== null) return undefined;
  const [min, max] = LIMITS[field];
  if (isWhole(field)) return `Use ${min} to ${max} ${field}.`;
  return field === "apr" ? `Use a rate from ${min} to ${max}.` : `Use a rate above ${min}, up to ${max}.`;
}

export function cleanValue(field: FixField, value: string | undefined): string | null {
  const text = (value ?? "").replace(/[%\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const n = Number(text);
  const [min, max] = LIMITS[field];
  if (n < min || n > max || (n === 0 && field !== "apr")) return null;
  if (isWhole(field) && !Number.isInteger(n)) return null;
  return text.replace(/^0+(?=\d)/, "");
}

/** The suggested words with the marketer's own numbers in them, or null while one is missing. */
export function fillFix(fix: SuggestedFix, values: FixValues): string | null {
  let out = fix.after;
  for (const field of fix.fields) {
    const value = cleanValue(field, values[field]);
    if (value === null) return null;
    out = out.replaceAll(`{${field}}`, value);
  }
  return out;
}

/** Swaps the suggested words into the ad. Null when the marketer has already changed that part. */
export function applyFix(words: string, before: string, after: string): string | null {
  const at = locate(words, before);
  if (!at) return null;
  let head = words.slice(0, at.start);
  let tail = words.slice(at.end);
  if (!after) {
    head = head.replace(/[ \t]+$/, "");
    if (!head) tail = tail.replace(/^\s+/, "");
  }
  return head + after + tail;
}

/**
 * Is this problem still in the ad? Used before "I fixed it myself" is accepted.
 * `others` are the ad's other findings, so fixing one of two promises counts.
 */
export function stillThere(finding: Finding, product: Product, text: string, others: Finding[] = []): boolean {
  const quote = squash(finding.quote);
  if (finding.by === "claude") return squash(text).includes(quote);
  const same = (f: Finding) => f.rule === finding.rule && f.source === finding.source;
  const left = runRules(product, [{ id: finding.source, text }]).filter((f) => f.rule === finding.rule);
  const known = others.filter((f) => f.id !== finding.id && same(f)).map((f) => squash(f.quote));
  for (const f of left) {
    const i = known.indexOf(squash(f.quote));
    if (i < 0) return true;
    known.splice(i, 1);
  }
  return false;
}
