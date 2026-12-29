import { addDays, addMonths, DAY, HOUR, toDay } from "../dates";
import { COLLEAGUE, REVIEWER } from "../labels";
import { runRules } from "../rules";
import type { Ad, AdEvent, AdFile, Answer, Comment, Data, Finding, Placement, Product, RuleId, Version } from "../types";
import { versionId } from "../types";
import samples from "./samples.json";

/**
 * Sample ads, dated from today so the demo never looks stale.
 * Every number on the dashboard comes from these events, not from fixed figures.
 */

export type Sample = keyof typeof samples;

export function sampleFile(id: string, sample: Sample, name = `${sample}.jpg`): AdFile {
  const s = samples[sample];
  return {
    id,
    name,
    type: "image/jpeg",
    size: s.size,
    kind: "image",
    src: `/samples/${sample}.jpg`,
    text: s.words.join("\n"),
    readBy: "file",
  };
}

/** Pictures that need replacing, and the corrected one for each. */
const FIXED: Partial<Record<Sample, Sample>> = {
  "listing-old-logo": "listing-new-logo",
  "listing-guaranteed": "listing-new-logo",
  "home-partner": "home-partner-fixed",
  consolidate: "consolidate-fixed",
  "easy-cash": "easy-cash-fixed",
  trick: "trick-fixed",
};

/** The corrected picture for a sample ad's file. Null for anything else, such as someone's own upload. */
export function fixedImage(file: AdFile): { src: string; words: string; make: (id: string) => AdFile } | null {
  const fixed = FIXED[/^\/samples\/([\w-]+)\.jpg$/.exec(file.src ?? "")?.[1] as Sample];
  return fixed ? { src: `/samples/${fixed}.jpg`, words: samples[fixed].words.join(" "), make: (id) => sampleFile(id, fixed, file.name.replace(/(\.\w+)?$/, "-fixed$1")) } : null;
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

/** Goes up when the sample ads change, so browsers that hold the old ones get the new ones. */
export const SAMPLES = 5;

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
        words: "You’ve been pre-approved for a ClearPath home loan! Tell us where you’d like to live and see what you could borrow today.",
        image: "home-partner",
        kept: { promise: "HomeRateGuide uses this line for every lender on its site." },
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
        words: "New year, new rates. Personal loans at 11.99% APR. Tell us what you need and check your rate in about two minutes. It won’t affect your credit score.",
        image: "january-rate-v1",
        decided: 5.9,
        asks: [{ quote: "11.99% APR", text: "Add how long the loan lasts.", fixed: true }],
      },
      { sent: 1.2, words: "New year, new rates. Personal loans at 11.99% APR for 36 months. Tell us what you need and check your rate in about two minutes. It won’t affect your credit score.", image: "january-rate", opened: true },
    ],
  },
  {
    id: "card-review",
    name: "Card review video",
    product: "card",
    placement: "social",
    from: "Sam Saves Money",
    creator: true,
    launch: 21,
    rounds: [
      {
        sent: 1.4,
        words: "Last month I moved my balance over to the ClearPath card, and I pay no interest. I wish I’d done it sooner. Full review in the video, link in my bio. This is an ad.",
        image: "card-review",
        kept: { interest: "I explain how it works in the video." },
      },
    ],
  },
  {
    id: "card-welcome",
    name: "Card welcome email",
    product: "card",
    placement: "email",
    launch: 25,
    rounds: [{ sent: 1.1, words: "Welcome to ClearPath. Your new card is in the mail and should reach you in 7 to 10 days. When it does, turn it on in the app and add it to your phone.", image: "card-welcome" }],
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
        words: "One payment, not five. A ClearPath personal loan could bring your debts together. Rates have never been lower. See if you prequalify today.",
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
    draft: { words: "Want a home of your own? Tell us about your income and savings, and find out what you could afford. It takes a few minutes and won’t affect your credit score.", image: "prequal-landing" },
  },

  once("card-compare", "Credit card comparison post", "card", 8, 8.2, 6.3, "Do you want cash back, travel points or a lower rate? Compare our three cards side by side and see which one fits how you spend.", "card-compare", { placement: "social" }),
  {
    id: "prequal-email",
    name: "Prequalification email",
    product: "mortgage",
    placement: "email",
    launch: 11,
    rounds: [
      {
        sent: 14.2,
        words: "See if you prequalify for a home loan. Answer a few questions about your income and the home you want. It only takes a minute, and there’s nothing to lose.",
        image: "prequal-email-v1",
        fixed: ["promise"],
        decided: 13,
        asks: [{ quote: "there’s nothing to lose", text: "Too strong. Say what checking does or doesn’t do to their credit score.", fixed: true }],
      },
      { sent: 11.3, words: "See if you prequalify for a home loan. Answer a few questions about your income and the home you want. Checking won’t affect your credit score.", image: "prequal-email", decided: 10.2 },
    ],
  },
  once("refinance", "Refinance landing page", "mortgage", -12, 20.4, 18.2, "Is it time to refinance? Put your current loan next to today’s options, including the closing costs, before you decide.", "refinance"),
  once("cash-back", "Cash-back card banner", "card", -20, 27.1, 25.3, "Earn 1.5% cash back on everything you buy. Coffee, gas, the phone bill. No yearly fee.", "cash-back", { placement: "paid" }),
  {
    id: "first-home",
    name: "First home guide",
    product: "mortgage",
    from: "HomeRateGuide",
    launch: -30,
    rounds: [
      {
        sent: 42.5,
        words: "Buying your first home? Start with what you can afford each month. Our guide covers saving up, making an offer and closing day, so you can skip the bank.",
        image: "first-home-v1",
        decided: 40.3,
        asks: [{ quote: "skip the bank", text: "Please don’t run down other lenders.", fixed: true }],
      },
      { sent: 39.3, words: "Buying your first home? Start with what you can afford each month. Our guide covers saving up, making an offer and closing day.", image: "first-home", decided: 37.3 },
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
        words: "Don’t miss the holidays. Travel, gifts and hosting add up, so borrow today and worry later.",
        image: "holiday-loan-v1",
        decided: 90,
        asks: [
          { quote: "worry later", text: "This makes light of borrowing. Please take it out.", fixed: true },
          { quote: "Don’t miss the holidays.", text: "Please don’t pressure people. Something calmer works.", fixed: true },
        ],
      },
      {
        sent: 89,
        words: "Plan ahead for the holidays. Travel, gifts and hosting add up. Get your personal loan in minutes.",
        image: "holiday-loan-v2",
        decided: 88,
        asks: [{ quote: "Get your personal loan in minutes", text: "They can check a rate in minutes, not get a loan.", fixed: true }],
      },
      { sent: 86, words: "Plan ahead for the holidays. Travel, gifts and hosting add up. Check your personal loan rate in minutes.", image: "holiday-loan", decided: 84 },
    ],
  },
  once("fall-rates", "Fall rate listing", "loan", -95, 107, 105, "ClearPath personal loans, $1,000 to $25,000, at 12.49% APR for 36 months. Check your rate without affecting your credit score.", "fall-rates", { from: "BestLoanList" }),

  // Older work, so the library and the dashboard have a real month behind them.
  once("moving-costs", "Moving costs landing page", "loan", -2, 6.2, 5.1, "Moving soon? The truck, the deposit and the new couch all come due at once. See what a personal loan could cover.", "moving-costs"),
  once("student-card", "Student card flyer", "card", -5, 12.4, 9.8, "Your first credit card, with no yearly fee. Set a spending alert, pay on time and start building your credit history.", "student-card", { placement: "other" }),
  once("travel-card", "Travel card banner", "card", -4, 13.1, 11.5, "Earn points on every trip. Get 2 points for every $1 you spend on flights, hotels and trains, and 1 point on everything else.", "travel-card", { placement: "paid" }),
  {
    ...once("kitchen", "Kitchen remodel post", "loan", -3, 15.2, 13.6, "New kitchen on your list? Counters, cabinets, done. Pay $240 a month.", "kitchen", { placement: "social" }),
    rounds: [
      { sent: 15.2, decided: 13.6, words: "New kitchen on your list? Counters, cabinets, done. Pay $240 a month.", image: "kitchen", kept: { payment: "There wasn’t room in the post." }, asks: [{ quote: "Pay $240 a month", text: "Add the rate and number of months, or take the payment out.", fixed: true }] },
      { sent: 12.1, decided: 10.9, words: "New kitchen on your list? Counters, cabinets, done. See what a personal loan could cover.", image: "kitchen" },
    ],
  },
  once("home-value", "Home value calculator page", "mortgage", -8, 16.3, 14.1, "What is your home worth? Type in your address for an estimate based on recent sales nearby. An estimate is not an appraisal.", "home-value", { from: "HomeRateGuide" }),
  {
    ...once("balance-transfer", "Balance transfer email", "card", -6, 18.2, 16.9, "", "balance-transfer", { placement: "email" }),
    rounds: [
      { sent: 18.2, decided: 16.9, words: "Carrying a balance on another card? Move it and get 0% intro APR for 15 months.", image: "balance-transfer-v1", kept: { intro: "The later rate is on the next page." }, asks: [{ quote: "0% intro APR for 15 months", text: "Say what the rate is after the 15 months.", fixed: true }] },
      { sent: 15.4, decided: 14.2, words: "Carrying a balance on another card? Move it and get 0% intro APR for 15 months, then 19.99% APR. A 3% transfer fee applies.", image: "balance-transfer" },
    ],
  },
  once("wedding", "Wedding loan partner post", "loan", -9, 19.1, 17.2, "Seven ways to pay for a wedding, from a long engagement to a small loan. If you want to borrow, see if you prequalify for a ClearPath personal loan. This post is an ad.", "wedding", { from: "The Budget Bride", placement: "social", fixed: ["promise"] }),
  {
    ...once("easy-cash", "QuickCash Finder banner", "loan", 4, 9.3, 8.1, "", "easy-cash", { from: "QuickCash Finder", placement: "paid" }),
    rounds: [
      { sent: 9.3, decided: 8.1, words: "Guaranteed approval! Even with bad credit! Get your cash today, no questions asked.", image: "easy-cash", kept: { promise: "This line gets us the most clicks." }, rejected: "This promises approval to people who may not get it, and the banner looks nothing like ClearPath. Please start from one of our approved banners." },
    ],
  },
  once("rate-check", "Rate check page", "loan", -10, 21.3, 20.1, "Check your rate in about two minutes. Pick an amount, tell us what it’s for, and see your options. It won’t affect your credit score.", "rate-check"),
  once("autopay", "Autopay reminder email", "card", -14, 22.2, 20.6, "Forgot a due date? It happens. Set up autopay, pick the day that suits you, and we’ll take care of the rest. You can turn it off at any time.", "autopay", { placement: "email" }),
  {
    ...once("va-loans", "Home loans for veterans page", "mortgage", -13, 24.3, 22.1, "", "va-loans"),
    rounds: [
      { sent: 24.3, decided: 22.1, words: "Home loans for veterans. You served. Now see your options. We’ll walk you through the papers you need and what each one is for.", image: "va-loans-seal", fixed: ["government"], asks: [{ image: true, text: "The seal makes this look like a government office. Please use a plain photo instead.", fixed: true }] },
      { sent: 21.2, decided: 19.6, words: "Home loans for veterans. You served. Now see your options. We’ll walk you through the papers you need and what each one is for.", image: "va-loans" },
    ],
  },
  once("car-repair", "Car repair loan post", "loan", -16, 25.4, 23.9, "Car trouble never comes at a good time. Get a quote from your mechanic first, then see what a small personal loan could cover.", "car-repair", { placement: "social" }),
  once("new-card-offer", "New card holder offer", "card", -18, 26.2, 24.1, "Get $150 back when you spend $500 in your first 90 days. We’ll add it to your account within two statements.", "new-card-offer", { placement: "email" }),
  once("budget-tips", "Budget tips newsletter", "other", -19, 27.5, 26.4, "Five small habits that make a budget stick. This month: name every account after what it’s for, and check in for ten minutes on Sundays.", "budget-tips", { placement: "email" }),
  once("closing-costs", "Closing costs explainer", "mortgage", -21, 28.6, 26.8, "What are closing costs, and who pays them? A plain guide to the fees on your closing papers, and which ones you can ask the seller to cover.", "closing-costs", { from: "HomeRateGuide" }),
  once("dental", "Dental work loan page", "loan", -25, 33.8, 31.9, "Need dental work? Ask your dentist about a payment plan first. Then see if a personal loan fits your plans.", "dental"),
  once("groceries-card", "Grocery rewards banner", "card", -28, 36.6, 34.7, "Earn 3% back on groceries. On up to $6,000 a year, and 1% after that.", "groceries-card", { placement: "paid" }),
  once("downsizing", "Downsizing guide", "mortgage", -33, 42.1, 39.9, "Kids moved out? A smaller home can mean lower bills and less to clean. See what it could mean for you.", "downsizing"),
  once("back-to-school", "Back to school loan email", "loan", -40, 49.2, 47, "New school year, new costs. Laptops, uniforms and a bigger backpack add up. See what a personal loan could cover.", "back-to-school", { placement: "email" }),
  once("contactless", "Tap to pay card post", "card", -45, 54.5, 52.1, "Tap, pay and go. Every ClearPath card is contactless, and works on buses and trains in most big cities.", "contactless", { placement: "social" }),
  once("rate-watch", "Rate watch newsletter", "mortgage", -50, 59.1, 56.6, "Rates moved this month. Here’s what that means for buyers, and three questions to ask before you lock yours in.", "rate-watch", { placement: "email" }),
  // The month before the last 30 days, so the dashboard has something to compare with.
  once("alerts", "Spending alerts email", "card", -38, 46.5, 44.2, "Know where your money goes. Turn on spending alerts, pick an amount, and we’ll text you when a purchase goes over it.", "alerts", { placement: "email" }),
  {
    id: "home-repair",
    name: "Home repair listing",
    product: "loan",
    from: "BestLoanList",
    launch: -46,
    rounds: [
      { sent: 56.6, decided: 54.1, words: "Leaky roof? ClearPath is the best lender for home repairs. Check your rate in minutes.", image: "home-repair", asks: [{ quote: "the best lender for home repairs", text: "We can’t prove “best.” Say what the loan could pay for instead.", fixed: true }] },
      { sent: 52.7, decided: 50.4, words: "Leaky roof? A ClearPath personal loan could cover repairs from $1,000 to $25,000. Check your rate in minutes.", image: "home-repair" },
    ],
  },
  {
    id: "down-payment",
    name: "Down payment guide",
    product: "mortgage",
    from: "HomeRateGuide",
    launch: -40,
    rounds: [
      { sent: 50.5, decided: 48.2, words: "How much should you put down? Put down less and move in sooner. Our guide walks you through it.", image: "down-payment-v1", asks: [{ quote: "Put down less and move in sooner.", text: "This only tells the good side. Say what a smaller down payment costs later.", fixed: true }] },
      { sent: 45.4, decided: 43.3, words: "How much should you put down? A smaller down payment can mean paying more each month. Our guide shows both sides.", image: "down-payment" },
    ],
  },
  {
    id: "gas-points",
    name: "Gas points post",
    product: "card",
    placement: "social",
    launch: -32,
    rounds: [
      { sent: 43.2, decided: 41.1, words: "Road trip coming up? Our travel card pays for your gas. Earn 2 points for every $1 at the pump.", image: "gas-points", asks: [{ quote: "pays for your gas", text: "It doesn’t pay for gas. Just say what people earn.", fixed: true }] },
      { sent: 38.2, decided: 36.2, words: "Road trip coming up? Earn 2 points for every $1 you spend on gas with our travel card.", image: "gas-points" },
    ],
  },
  {
    id: "loan-calculator",
    name: "Loan calculator page",
    product: "loan",
    launch: -27,
    rounds: [
      { sent: 35.6, decided: 33.6, words: "What would a loan cost you? Move the slider, pick a term and see your exact rate. No surprises.", image: "loan-calculator-v1", asks: [{ quote: "your exact rate", text: "The calculator only gives an estimate. Please say so.", fixed: true }] },
      { sent: 32.6, decided: 30.8, words: "What would a loan cost you? Move the slider, pick a term and see an estimate. Your own rate may be different.", image: "loan-calculator" },
    ],
  },
  once("solar", "Solar panel loan page", "loan", -58, 66.4, 64.9, "Thinking about solar? Get two or three quotes, ask about tax credits, then see your options for paying for it.", "solar"),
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
    const file = sampleFile(`${spec.id}-f${number}`, image, spec.id === LISTING_ID ? "listing-image.jpg" : undefined);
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
      by: spec.product === "mortgage" ? COLLEAGUE : REVIEWER,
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
    settings: { id: "settings", shortcuts: true, clicks: {}, skipped: [], sampleAdId: LISTING_ID, seededAt: now, samples: SAMPLES },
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

const RENAMED: Record<string, Sample> = { "generic-loan": "rate-check", "generic-card": "card-compare", "generic-home": "prequal-landing" };

/** Swaps in the newest sample ads for a returning visitor. Ads that people made themselves stay as they are. */
export function refreshSamples(old: Data, now: number): Data {
  if (old.settings.samples === SAMPLES) return old;
  const fresh = seed(now);
  const mine = <T extends { adId: string }>(rows: Record<string, T>) => Object.fromEntries(Object.entries(rows).filter(([, r]) => !fresh.ads[r.adId]));
  const versions = mine(old.versions);
  const files: Data["files"] = {};
  for (const id of Object.values(versions).flatMap((v) => v.fileIds)) {
    const file = old.files[id];
    const name = file?.src && /([\w-]+)\.(?:png|jpg)$/.exec(file.src)?.[1];
    const sample = name && (RENAMED[name] ?? (name in samples ? (name as Sample) : null));
    if (file) files[id] = sample ? { ...sampleFile(id, sample), readBy: file.readBy, text: file.readBy ? samples[sample].words.join("\n") : "" } : file;
  }
  return {
    ads: { ...Object.fromEntries(Object.entries(old.ads).filter(([id]) => !fresh.ads[id])), ...fresh.ads },
    versions: { ...versions, ...fresh.versions },
    files: { ...files, ...fresh.files },
    comments: { ...mine(old.comments), ...fresh.comments },
    events: { ...mine(old.events), ...fresh.events },
    settings: { ...old.settings, skipped: old.settings.skipped.filter((id) => !fresh.ads[id]), sampleAdId: fresh.settings.sampleAdId, seededAt: now, samples: SAMPLES },
  };
}
