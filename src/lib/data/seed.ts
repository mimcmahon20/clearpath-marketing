import { addDays, addMonths, DAY, HOUR, toDay } from "../dates";
import { runRules } from "../rules";
import type { Ad, AdEvent, AdFile, Answer, Comment, Data, Finding, Placement, Product, RuleId, Version } from "../types";
import { versionId } from "../types";
import samples from "./samples.json";

/**
 * Sample ads, dated from today so the demo never looks stale.
 * Every number on the dashboard comes from these events, not from fixed figures.
 */

export type Sample = keyof typeof samples;

export function sampleFile(id: string, sample: Sample, name = `${sample}.png`): AdFile {
  const s: { lines: string[]; logo?: string } = samples[sample];
  return {
    id,
    name,
    type: "image/png",
    size: 24_000,
    kind: "image",
    src: `/samples/${sample}.png`,
    text: [...s.lines, ...(s.logo ? [s.logo] : [])].join("\n"),
    readBy: "file",
  };
}

type Kept = Partial<Record<RuleId, string>>;

interface Round {
  /** Days ago it was sent. */
  sent: number;
  words: string;
  image: Sample;
  /** Reasons for the warnings the marketer kept. */
  kept?: Kept;
  /** Problems the marketer fixed before sending. */
  fixed?: RuleId[];
  /** Days ago the reviewer decided. Left out while the ad waits. */
  decided?: number;
  asks?: { quote?: string; image?: true; text: string; fixed?: true; reply?: string }[];
  rejected?: string;
  opened?: boolean;
}

interface Spec {
  id: string;
  name: string;
  product: Product;
  placement?: Placement;
  /** Left out for ClearPath's own ads. */
  from?: string;
  creator?: true;
  /** Days from today to launch. */
  launch: number;
  rounds: Round[];
  draft?: { words: string; image: Sample };
}

export const LISTING_ID = "listing";

const LISTING = {
  id: LISTING_ID,
  name: "BestLoanList “best personal loans” listing",
  product: "loan",
  placement: "website",
  from: "BestLoanList",
  launch: 7,
} satisfies Omit<Spec, "rounds">;

const V1: Round = {
  sent: 0.12,
  words: "See if you prequalify for up to $25,000. Pay just $199 a month. Apply in minutes.",
  image: "listing-old-logo",
  kept: { payment: "The terms are on the landing page." },
  fixed: ["promise", "promise"],
};

/** The one ad that the demo controls can move to any stage. */
export function listing(stage: "waiting" | "changes" | "approved"): Spec {
  if (stage === "waiting") return { ...LISTING, rounds: [V1] };
  const asked: Round = {
    ...V1,
    sent: stage === "changes" ? 1.1 : 2.1,
    decided: stage === "changes" ? 0.2 : 1.8,
    asks: [
      {
        quote: "$199 a month",
        text: "Put the rate and number of payments right next to the payment amount. Having them on the landing page isn’t enough.",
        ...(stage === "approved" && { fixed: true as const }),
      },
      {
        image: true,
        text: "This uses our old logo. Please swap in the current one.",
        ...(stage === "approved" && { fixed: true as const }),
      },
    ],
  };
  if (stage === "changes") return { ...LISTING, rounds: [asked] };
  return {
    ...LISTING,
    rounds: [
      asked,
      {
        sent: 1.1,
        words: "See if you prequalify for up to $25,000. Pay $199 a month for 36 months at 11.99% APR. Apply in minutes.",
        image: "listing-new-logo",
        decided: 0.1,
      },
    ],
  };
}

const once = (id: string, name: string, product: Product, launch: number, sent: number, decided: number, words: string, image: Sample, more: Partial<Spec & Pick<Round, "kept" | "fixed">> = {}): Spec => {
  const { kept, fixed, ...spec } = more;
  return { id, name, product, launch, ...spec, rounds: [{ sent, decided, words, image, kept, fixed }] };
};

export const JANUARY_ID = "january-rate";

const SPECS: Spec[] = [
  listing("waiting"),
  {
    id: "home-partner",
    name: "Home loan partner page",
    product: "mortgage",
    from: "HomeRateGuide",
    launch: 9,
    rounds: [
      {
        sent: 1.9,
        words: "You’re guaranteed a home loan with ClearPath. Find out what you could borrow today.",
        image: "home-partner",
        kept: { promise: "Our partner always uses this line." },
      },
    ],
  },
  {
    id: JANUARY_ID,
    name: "January rate email",
    product: "loan",
    placement: "email",
    launch: 15,
    rounds: [
      {
        sent: 7.1,
        words: "New year, new rates. Personal loans at 11.99% APR. Check yours today.",
        image: "january-rate",
        decided: 5.9,
        asks: [{ quote: "11.99% APR", text: "Add how long the loan lasts.", fixed: true }],
      },
      { sent: 1.2, words: "New year, new rates. Personal loans at 11.99% APR for 36 months. Check yours today.", image: "january-rate", opened: true },
    ],
  },
  {
    id: "card-review",
    name: "Card review video script",
    product: "card",
    placement: "social",
    from: "A creator",
    creator: true,
    launch: 21,
    rounds: [
      {
        sent: 1.4,
        words: "I moved my balance to this card and I pay no interest. Link in bio!",
        image: "card-review",
        kept: { interest: "It’s in the video description." },
      },
    ],
  },
  {
    id: "card-welcome",
    name: "Card welcome email",
    product: "card",
    placement: "email",
    launch: 25,
    rounds: [{ sent: 1.1, words: "Thanks for choosing ClearPath. Your new card is on its way.", image: "card-welcome" }],
  },
  {
    id: "consolidate",
    name: "Debt consolidation email",
    product: "loan",
    placement: "email",
    launch: 12,
    rounds: [
      {
        sent: 2.2,
        words: "Bring your debts together into one payment. Rates have never been lower. See if you prequalify today.",
        image: "consolidate",
        decided: 0.9,
        asks: [{ quote: "Rates have never been lower.", text: "We can’t back this up. Please take it out, or say what our rates start at." }],
      },
    ],
  },
  {
    id: "prequal-landing",
    name: "Prequalification landing page",
    product: "mortgage",
    launch: 23,
    rounds: [],
    draft: { words: "Thinking about a home of your own? See if you prequalify in a few minutes.", image: "prequal-landing" },
  },

  once("card-compare", "Credit card comparison post", "card", 8, 8.2, 6.3, "Compare our cards side by side and see which one fits how you spend.", "card-compare", { placement: "social" }),
  {
    id: "prequal-email",
    name: "Prequalification email",
    product: "mortgage",
    placement: "email",
    launch: 11,
    rounds: [
      {
        sent: 14.2,
        words: "See if you prequalify for a home loan. It only takes a minute, and there’s nothing to lose.",
        image: "prequal-email",
        fixed: ["promise"],
        decided: 13,
        asks: [{ quote: "there’s nothing to lose", text: "Too strong. Say what checking does or doesn’t do to their credit score.", fixed: true }],
      },
      { sent: 11.3, words: "See if you prequalify for a home loan. Checking won’t affect your credit score.", image: "prequal-email", decided: 10.2 },
    ],
  },
  once("refinance", "Refinance landing page", "mortgage", -12, 20.4, 18.2, "Thinking about refinancing? See your options before you decide.", "refinance"),
  once("cash-back", "Cash-back card banner", "card", -20, 27.1, 25.3, "Earn 1.5% cash back on everything you buy.", "cash-back", { placement: "paid" }),
  {
    id: "first-home",
    name: "First home guide",
    product: "mortgage",
    from: "HomeRateGuide",
    launch: -30,
    rounds: [
      {
        sent: 40.3,
        words: "Buying your first home? Start with what you can afford each month, and skip the bank.",
        image: "first-home",
        decided: 39.1,
        asks: [{ quote: "skip the bank", text: "Please don’t run down other lenders.", fixed: true }],
      },
      { sent: 38.2, words: "Buying your first home? Start with what you can afford each month.", image: "first-home", decided: 37.4 },
    ],
  },
  {
    id: "holiday-loan",
    name: "Holiday loan banner",
    product: "loan",
    placement: "paid",
    launch: -60,
    rounds: [
      {
        sent: 91,
        words: "Don’t miss the holidays. Borrow today and worry later.",
        image: "holiday-loan",
        decided: 90,
        asks: [
          { quote: "worry later", text: "This makes light of borrowing. Please take it out.", fixed: true },
          { quote: "Don’t miss the holidays.", text: "Please don’t pressure people. Something calmer works.", fixed: true },
        ],
      },
      {
        sent: 89,
        words: "Plan ahead for the holidays. Get your personal loan in minutes.",
        image: "holiday-loan",
        decided: 88,
        asks: [{ quote: "Get your personal loan in minutes", text: "They can check a rate in minutes, not get a loan.", fixed: true }],
      },
      { sent: 86, words: "Plan ahead for the holidays. Check your personal loan rate in minutes.", image: "holiday-loan", decided: 84 },
    ],
  },
  once("fall-rates", "Fall rate listing", "loan", -95, 107, 105, "Personal loans at 12.49% APR for 36 months. Check yours today.", "fall-rates", { from: "BestLoanList" }),

  // Older work, so the library and the dashboard have a real month behind them.
  once("moving-costs", "Moving costs landing page", "loan", -2, 6.2, 5.1, "Moving soon? See what a personal loan could cover.", "generic-loan"),
  once("student-card", "Student card flyer", "card", -5, 12.4, 9.8, "Your first card, with no yearly fee. See if it fits you.", "generic-card", { placement: "other" }),
  once("travel-card", "Travel card search ad", "card", -4, 13.1, 11.5, "Earn points on every trip. Compare our travel card.", "generic-card", { placement: "paid" }),
  {
    ...once("kitchen", "Kitchen remodel post", "loan", -3, 15.2, 13.6, "New kitchen on your list? Pay $240 a month.", "generic-loan", { placement: "social" }),
    rounds: [
      { sent: 15.2, decided: 13.6, words: "New kitchen on your list? Pay $240 a month.", image: "generic-loan", kept: { payment: "There wasn’t room in the post." }, asks: [{ quote: "Pay $240 a month", text: "Add the rate and number of months, or take the payment out.", fixed: true }] },
      { sent: 12.1, decided: 10.9, words: "New kitchen on your list? See what a personal loan could cover.", image: "generic-loan" },
    ],
  },
  once("home-value", "Home value calculator page", "mortgage", -8, 16.3, 14.1, "Wondering what your home is worth? Start with an estimate.", "generic-home", { from: "HomeRateGuide" }),
  {
    ...once("balance-transfer", "Balance transfer email", "card", -6, 18.2, 16.9, "Move your balance and pay less while you catch up.", "generic-card", { placement: "email" }),
    rounds: [
      { sent: 18.2, decided: 16.9, words: "Move your balance and get 0% intro APR for 15 months.", image: "generic-card", kept: { intro: "The later rate is on the next page." }, asks: [{ quote: "0% intro APR for 15 months", text: "Say what the rate is after the 15 months.", fixed: true }] },
      { sent: 15.4, decided: 14.2, words: "Move your balance and get 0% intro APR for 15 months, then 19.99% APR.", image: "generic-card" },
    ],
  },
  once("wedding", "Wedding loan partner post", "loan", -9, 19.1, 17.2, "Planning a wedding? See if you prequalify for a personal loan.", "generic-loan", { from: "The Budget Bride", placement: "social", fixed: ["promise"] }),
  {
    ...once("easy-cash", "Easy cash search ad", "loan", 4, 9.3, 8.1, "", "generic-loan", { from: "QuickCash Finder", placement: "paid" }),
    rounds: [
      { sent: 9.3, decided: 8.1, words: "Guaranteed approval, even with bad credit. Cash today.", image: "generic-loan", kept: { promise: "It’s how people search." }, rejected: "This promises approval to people who may not get it. Please start from one of our approved search ads." },
    ],
  },
  once("rate-check", "Rate check button copy", "loan", -10, 21.3, 20.1, "Check your rate. It won’t affect your credit score.", "generic-loan"),
  once("autopay", "Autopay reminder email", "card", -14, 22.2, 20.6, "Set up autopay and never think about your due date again.", "generic-card", { placement: "email" }),
  {
    ...once("va-loans", "Home loans for veterans page", "mortgage", -13, 24.3, 22.1, "", "generic-home"),
    rounds: [
      { sent: 24.3, decided: 22.1, words: "You served. Now see your home loan options.", image: "generic-home", fixed: ["government"], asks: [{ image: true, text: "Please use a photo with a current uniform.", fixed: true }] },
      { sent: 21.2, decided: 19.6, words: "You served. Now see your home loan options.", image: "generic-home" },
    ],
  },
  once("car-repair", "Car repair loan post", "loan", -16, 25.4, 23.9, "Car trouble? See what a small personal loan could cover.", "generic-loan", { placement: "social" }),
  once("new-card-offer", "New card holder offer", "card", -18, 26.2, 24.1, "Get $150 back when you spend $500 in your first 90 days.", "generic-card", { placement: "email" }),
  once("budget-tips", "Budget tips newsletter", "other", -19, 27.5, 26.4, "Five small habits that make a budget stick.", "generic-loan", { placement: "email" }),
  once("closing-costs", "Closing costs explainer", "mortgage", -21, 28.6, 26.8, "What are closing costs, and who pays them? Here’s a plain guide.", "generic-home", { from: "HomeRateGuide" }),
  once("dental", "Dental work loan page", "loan", -25, 33.2, 31.9, "Need dental work? See if a personal loan fits your plans.", "generic-loan"),
  once("groceries-card", "Grocery rewards banner", "card", -28, 36.1, 34.7, "Earn 3% back on groceries, up to $6,000 a year.", "generic-card", { placement: "paid" }),
  once("downsizing", "Downsizing guide", "mortgage", -33, 41.2, 39.9, "Kids moved out? See what a smaller home could mean for you.", "generic-home"),
  once("back-to-school", "Back to school loan email", "loan", -40, 48.3, 47, "New school year, new costs. See what a personal loan could cover.", "generic-loan", { placement: "email" }),
  once("contactless", "Tap to pay card post", "card", -45, 53.4, 52.1, "Tap, pay and go. Every ClearPath card is contactless.", "generic-card", { placement: "social" }),
  once("rate-watch", "Rate watch newsletter", "mortgage", -50, 58.2, 56.6, "Rates moved this month. Here’s what that means for buyers.", "generic-home", { placement: "email" }),
  once("solar", "Solar panel loan page", "loan", -58, 66.4, 64.9, "Thinking about solar? See your options for paying for it.", "generic-loan"),
];

function answered(finding: Finding, reasons: Kept): Finding {
  const reason = reasons[finding.rule];
  const answer: Answer = reason ? { kind: "kept", reason } : { kind: "own" };
  return { ...finding, answer };
}

export interface Rows {
  ad: Ad;
  versions: Version[];
  files: AdFile[];
  comments: Comment[];
  events: AdEvent[];
}

/** Turns one sample into the same records that real use would leave behind. */
export function build(spec: Spec, now: number): Rows {
  const today = toDay(now);
  const ago = (days: number) => Math.round(now - days * DAY);
  const versions: Version[] = [];
  const files: AdFile[] = [];
  const comments: Comment[] = [];
  const events: AdEvent[] = [];

  const add = (number: number, words: string, image: Sample) => {
    const file = sampleFile(`${spec.id}-f${number}`, image, spec.id === LISTING_ID ? "listing-image.png" : undefined);
    files.push(file);
    const version: Version = { id: versionId(spec.id, number), adId: spec.id, number, words, fileIds: [file.id], findings: [], check: null };
    versions.push(version);
    return version;
  };

  spec.rounds.forEach((r, i) => {
    const number = i + 1;
    const v = add(number, r.words, r.image);
    v.sentAt = ago(r.sent);
    v.findings = runRules(spec.product, [{ id: "words", text: r.words }]).map((f) => answered(f, r.kept ?? {}));
    v.check = { key: `sample-${v.id}`, at: v.sentAt, mode: "full" };
    if (r.opened) v.openedAt = ago(Math.max(0.05, r.sent - 1));
    events.push({
      id: `${v.id}:sent`,
      adId: spec.id,
      version: number,
      kind: "sent",
      at: v.sentAt,
      found: [
        ...v.findings.map((f) => ({ rule: f.rule, kept: f.answer?.kind === "kept" })),
        ...(r.fixed ?? []).map((rule) => ({ rule, kept: false })),
      ],
    });
    if (r.decided === undefined) return;
    const at = ago(r.decided);
    v.openedAt = Math.max(v.sentAt, at - 2 * HOUR);
    r.asks?.forEach((ask, k) =>
      comments.push({
        id: `${v.id}:c${k + 1}`,
        adId: spec.id,
        version: number,
        at: at - (r.asks!.length - k) * 60_000,
        anchor: ask.image ? { kind: "image" } : ask.quote ? { kind: "words", quote: ask.quote, start: r.words.indexOf(ask.quote) } : { kind: "ad" },
        text: ask.text,
        draft: false,
        markedFixed: Boolean(ask.fixed),
        replies: ask.reply ? [{ at: at + HOUR, text: ask.reply }] : [],
        verdict: ask.fixed && spec.rounds[i + 1]?.decided !== undefined ? "fixed" : null,
        verdictNote: "",
      }),
    );
    events.push({
      id: `${v.id}:decision`,
      adId: spec.id,
      version: number,
      kind: r.rejected ? "rejected" : r.asks ? "changes" : "approved",
      at,
      ...(r.asks && { comments: r.asks.length }),
      ...(r.rejected && { reason: r.rejected }),
    });
  });
  if (spec.draft) add(1, spec.draft.words, spec.draft.image);

  const last = events.at(-1);
  const status: Ad["status"] = !last ? "draft" : last.kind === "sent" ? "waiting" : last.kind;
  const first = versions[0].sentAt ?? ago(0.3);
  const ad: Ad = {
    id: spec.id,
    name: spec.name,
    product: spec.product,
    productOther: spec.product === "other" ? "Newsletter" : "",
    placement: spec.placement ?? "website",
    placementOther: spec.placement === "other" ? "Printed flyer" : "",
    publisherKind: spec.creator ? "other" : spec.from ? "partner" : "clearpath",
    publisherName: spec.from ?? "",
    launchDate: addDays(today, spec.launch),
    status,
    version: Math.max(1, spec.rounds.length),
    createdAt: first - HOUR,
    updatedAt: last?.at ?? first,
    ...(status === "approved" && { approvedAt: last!.at, runsUntil: addMonths(toDay(last!.at), 3) }),
    ...(status === "rejected" && { rejectedReason: last!.reason }),
  };
  return { ad, versions, files, comments, events };
}

/** A sample ad as it was on the first visit. */
export const sampleSpec = (id: string): Spec => SPECS.find((s) => s.id === id)!;

export function seed(now: number): Data {
  const data: Data = {
    ads: {},
    versions: {},
    files: {},
    comments: {},
    events: {},
    settings: { id: "settings", shortcuts: true, clicks: {}, skipped: [], sampleAdId: LISTING_ID, seededAt: now },
  };
  for (const spec of SPECS) {
    const rows = build(spec, now);
    data.ads[rows.ad.id] = rows.ad;
    for (const v of rows.versions) data.versions[v.id] = v;
    for (const f of rows.files) data.files[f.id] = f;
    for (const c of rows.comments) data.comments[c.id] = c;
    for (const e of rows.events) data.events[e.id] = e;
  }
  return data;
}
