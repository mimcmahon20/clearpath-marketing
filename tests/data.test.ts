import "fake-indexeddb/auto";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as act from "@/lib/data/actions";
import { load, wipe } from "@/lib/data/db";
import { fixedImage, LISTING_ID, refreshSamples, seed } from "@/lib/data/seed";
import { resetEverything, store } from "@/lib/data/store";
import { addDays, addMonths, DAY, toDay } from "@/lib/dates";
import { commentsOn, decisionOn, history, justDecided, keptWarnings, metrics, needsMarketer, reviewQueue, riskOf, runningOut, sentVersion, standing, waitingAds, whyShown, workingVersion } from "@/lib/derive";
import { fromComment, partnerMessage, partnerOf } from "@/lib/partner";
import { fillFix, runRules } from "@/lib/rules";
import { REVIEWER } from "@/lib/labels";
import { foldTwins } from "@/lib/check/twins";
import { shownIn } from "@/lib/text";

const data = () => store.getSnapshot().data!;
const settle = () => new Promise((r) => setTimeout(r, 60));

beforeAll(async () => {
  store.subscribe(() => {});
  await vi.waitFor(() => expect(store.getSnapshot().data).not.toBeNull());
});
beforeEach(() => resetEverything());
afterAll(() => wipe());

/** Sends an ad with these words, keeping every warning. */
function send(words: string, over: Partial<act.AdForm> = {}) {
  const id = act.saveDraft({ ...act.sampleForm("clean", addDays(toDay(Date.now()), 20)), files: [], words, ...over });
  const product = data().ads[id].product!;
  act.saveFindings(id, { key: "k", at: Date.now(), mode: "basic" }, runRules(product, [{ id: "words", text: words }]), {}, "browser");
  for (const f of workingVersion(data(), data().ads[id])!.findings) act.answerFinding(id, f.id, { kind: "kept", reason: "Because" });
  expect(act.sendAd(id)).toBe(true);
  return id;
}

function finish(id: string) {
  act.moveDeadline(id, Date.now() - 1);
  return act.finalizeDue();
}

describe("sample ads", () => {
  it("open with a full queue, most urgent first", () => {
    expect(reviewQueue(data(), Date.now()).map((a) => a.id)).toEqual([LISTING_ID, "home-partner", "january-rate", "card-review", "card-welcome"]);
    expect(reviewQueue(data(), Date.now()).map((a) => riskOf(data(), a))).toEqual(["High", "High", "Medium", "Medium", "Low"]);
  });

  it("only hold words that the rules agree with", () => {
    for (const ad of Object.values(data().ads)) {
      if (ad.status !== "approved") continue;
      const v = sentVersion(data(), ad)!;
      expect([ad.id, runRules(ad.product!, [{ id: "words", text: v.words }]).map((f) => f.rule)]).toEqual([ad.id, []]);
    }
  });

  it("have pictures that say nothing the rules would stop in an approved ad", () => {
    for (const ad of Object.values(data().ads)) {
      if (ad.status !== "approved") continue;
      const files = sentVersion(data(), ad)!.fileIds.map((id) => data().files[id]);
      expect([ad.id, runRules(ad.product!, files.map((f) => ({ id: f.id, text: f.text }))).map((f) => f.quote)]).toEqual([ad.id, []]);
    }
  });

  it("have words that are in the picture when it shows the whole ad, and are not when they sit beside it", () => {
    const beside = [LISTING_ID, "fall-rates", "card-review", "card-compare", "kitchen", "wedding", "car-repair", "contactless", "home-repair", "gas-points"];
    for (const v of Object.values(data().versions)) {
      const text = v.fileIds.map((id) => data().files[id].text).join("\n");
      expect([v.id, shownIn(v.words, text)]).toEqual([v.id, beside.includes(v.adId) ? (v.adId === "contactless" ? "some" : "none") : "all"]);
    }
  });

  it("have a fixed picture when theirs needs replacing, which matches the fixed words and breaks no rule", () => {
    const words: Record<string, string> = {
      "home-partner": "See if you prequalify for a ClearPath home loan. Tell us where you’d like to live and see what you could borrow today.",
      consolidate: "One payment, not five. A ClearPath personal loan could bring your debts together. See if you prequalify today.",
    };
    const files = Object.values(data().ads).map((ad) => [ad.id, data().files[sentVersion(data(), ad)?.fileIds[0] ?? ""]] as const);
    const fixable = files.filter(([, f]) => f && fixedImage(f));
    expect(fixable.map(([id]) => id).sort()).toEqual(["consolidate", "easy-cash", "home-partner", LISTING_ID]);
    const forms = (["mistakes", "trick"] as const).map((k) => [k, act.sampleForm(k, "2030-01-01").files[0]] as const);
    for (const [id, f] of [...fixable, ...forms]) {
      const fixed = fixedImage(f)!.make("new");
      expect(existsSync(`public${fixed.src}`)).toBe(true);
      expect(runRules(id === "home-partner" ? "mortgage" : "loan", [{ id: "new", text: fixed.text }])).toEqual([]);
      expect(fixedImage(fixed)).toBeNull();
      if (words[id]) expect(shownIn(words[id], fixed.text)).toBe("all");
    }
    expect(fixedImage({ ...forms[0][1], src: undefined })).toBeNull();
  });

  it("all have a picture that ships with the app", () => {
    for (const f of Object.values(data().files)) expect(existsSync(`public${f.src}`), f.src).toBe(true);
  });

  it("are replaced for a returning visitor, whose own ads stay", () => {
    const id = act.saveDraft(act.sampleForm("clean", "2030-01-01"));
    act.addComment(LISTING_ID, { kind: "ad" }, "Old comment");
    const old = structuredClone(data());
    old.settings.samples = undefined;
    old.ads["gone"] = { ...old.ads[id], id: "gone" };
    const file = old.versions[`${id}:v1`].fileIds[0];
    old.files[file].src = "/samples/generic-card.png";
    const now = refreshSamples(old, Date.now());
    expect(Object.keys(now.ads).sort()).toEqual([...Object.keys(seed(0).ads), id, "gone"].sort());
    expect(now.versions[`${id}:v1`]).toEqual(old.versions[`${id}:v1`]);
    expect(now.files[file]).toMatchObject({ id: file, src: "/samples/card-compare.jpg", text: "", readBy: null });
    expect(Object.values(now.comments).some((c) => c.text === "Old comment")).toBe(false);
    expect(refreshSamples(now, Date.now())).toBe(now);
  });

  it("place every comment on words that are in the ad", () => {
    for (const c of Object.values(data().comments)) {
      if (c.anchor.kind === "words") expect(data().versions[`${c.adId}:v${c.version}`].words.slice(c.anchor.start)).toMatch(new RegExp("^" + c.anchor.quote.replace(/[$.()]/g, "\\$&")));
    }
  });
});

it("saves to the browser and loads the same data", async () => {
  const id = send("See if you prequalify.");
  await settle();
  expect((await load())!.ads[id]).toEqual(data().ads[id]);
});

describe("the queue", () => {
  it("puts an ad that launches within 2 days before a riskier one", () => {
    const id = send("Hello.", { launchDate: addDays(toDay(Date.now()), 2) });
    expect(waitingAds(data(), Date.now())[0].id).toBe(id);
    expect(riskOf(data(), data().ads[id])).toBe("Low");
  });

  it("sends a skipped ad to the back", () => {
    act.skipAd(LISTING_ID);
    expect(reviewQueue(data(), Date.now()).at(-1)!.id).toBe(LISTING_ID);
    expect(waitingAds(data(), Date.now())[0].id).toBe(LISTING_ID);
  });
});

const OK = "Compliance has seen the landing page.";

describe("a decision", () => {
  it("needs a reason to approve over an open warning, and keeps it on the record", () => {
    expect(act.decide(LISTING_ID, "approved")).toBe(false);
    expect(act.decide(LISTING_ID, "approved", "  ")).toBe(false);
    expect(act.decide(LISTING_ID, "approved", OK)).toBe(true);
    finish(LISTING_ID);
    expect(decisionOn(data(), data().ads[LISTING_ID])).toMatchObject({ kind: "approved", reason: OK });
    const clean = reviewQueue(data(), Date.now()).find((a) => a.version === 1 && !keptWarnings(sentVersion(data(), a)).length)!;
    expect(act.decide(clean.id, "approved")).toBe(true);
  });

  it("can start from a warning, on the same words", () => {
    const ad = data().ads[LISTING_ID];
    const v = sentVersion(data(), ad)!;
    const [f] = keptWarnings(v);
    act.askForFix(LISTING_ID, f);
    const [c] = commentsOn(data(), LISTING_ID, 1);
    expect(c).toMatchObject({ finding: f.id, draft: true, anchor: { kind: "words", start: v.words.indexOf("$199") } });
    expect(c.text).toContain("for ____ months at ____% APR");
    expect(c.text).toContain(f.why);
    expect(act.decide(LISTING_ID, "changes")).toBe(true);
  });

  it("leaves the queue at once, but the marketer sees nothing until it is final", () => {
    expect(act.decide(LISTING_ID, "approved", OK)).toBe(true);
    expect(waitingAds(data(), Date.now()).some((a) => a.id === LISTING_ID)).toBe(false);
    expect(data().ads[LISTING_ID].status).toBe("waiting");
    expect(act.finalizeDue()).toEqual([]);
    expect(finish(LISTING_ID).map((a) => a.status)).toEqual(["approved"]);
    expect(data().ads[LISTING_ID].runsUntil).toBe(addMonths(toDay(Date.now()), 3));
    expect(finish(LISTING_ID)).toEqual([]);
  });

  it("can be undone with nothing left behind", () => {
    const before = structuredClone(data().ads[LISTING_ID]);
    act.decide(LISTING_ID, "approved", OK);
    expect(act.undoDecision(LISTING_ID)).toBe(true);
    expect(data().ads[LISTING_ID]).toEqual(before);
    expect(act.undoDecision(LISTING_ID)).toBe(false);
  });

  it("says who made it and when", () => {
    act.decide(LISTING_ID, "approved", OK);
    finish(LISTING_ID);
    expect(decisionOn(data(), data().ads[LISTING_ID])).toMatchObject({ kind: "approved", by: REVIEWER });
    expect(history(data(), data().ads[LISTING_ID], Date.now()).at(-1)!.detail).toContain(`${REVIEWER} approved version 1`);
    for (const e of Object.values(data().events)) if (e.kind !== "sent") expect(e.by, e.id).toBeTruthy();
  });

  it("sends the reviewer's comments along with a rejection", () => {
    act.addComment(LISTING_ID, { kind: "ad" }, "Wrong logo");
    act.decide(LISTING_ID, "rejected", "Can't run");
    finish(LISTING_ID);
    expect(commentsOn(data(), LISTING_ID, 1)).toMatchObject([{ text: "Wrong logo", draft: false }]);
    expect(decisionOn(data(), data().ads[LISTING_ID])).toMatchObject({ kind: "rejected", reason: "Can't run", comments: 1 });
  });

  it("is only just made for a moment, or until it is taken back", () => {
    act.decide(LISTING_ID, "approved", OK);
    const { at } = data().ads[LISTING_ID].pending!;
    expect([justDecided(data(), at + 1400), justDecided(data(), at + 1600)]).toEqual([true, false]);
    act.undoDecision(LISTING_ID);
    expect(justDecided(data(), at)).toBe(false);
  });

  it("needs a comment to request changes and a reason to reject", () => {
    expect(act.decide(LISTING_ID, "changes")).toBe(false);
    expect(act.decide(LISTING_ID, "rejected", "  ")).toBe(false);
    act.addComment(LISTING_ID, { kind: "ad" }, "Please fix");
    expect(act.decide(LISTING_ID, "changes")).toBe(true);
  });
});

it("goes all the way round: changes, fix, still not fixed, fix, approved", () => {
  const id = send("Pay $50 a month.");
  act.addComment(id, { kind: "words", quote: "$50 a month", start: 4 }, "Add the terms");
  act.addComment(id, { kind: "image" }, "Old logo");
  act.decide(id, "changes");
  finish(id);
  expect(data().ads[id].status).toBe("changes");
  expect(commentsOn(data(), id, 1).every((c) => !c.draft)).toBe(true);

  const again = (words: string) => {
    act.startNextVersion(id);
    act.setWords(id, words);
    const v = workingVersion(data(), data().ads[id])!;
    act.saveFindings(id, { key: "k", at: 1, mode: "basic" }, runRules("loan", [{ id: "words", text: words }]), {}, "browser");
    // The reason given for the same words last time is not asked for again.
    expect(workingVersion(data(), data().ads[id])!.findings.every((f) => f.answer?.kind === "kept")).toBe(true);
    expect(act.sendAd(id)).toBe(true);
    return v.number;
  };
  expect(again("Hi. Pay $50 a month.")).toBe(2);
  expect(sentVersion(data(), data().ads[id])!.words).toBe("Hi. Pay $50 a month.");
  expect(data().versions[`${id}:v1`].words).toBe("Pay $50 a month.");

  expect(act.decide(id, "approved")).toBe(false);
  const [one, two] = commentsOn(data(), id, 1);
  act.setVerdict(two.id, "fixed");
  act.setVerdict(one.id, "not-fixed", "Still no terms");
  expect(act.decide(id, "approved")).toBe(false);
  expect(act.decide(id, "changes")).toBe(true);
  finish(id);
  const carried = commentsOn(data(), id, 2);
  expect(carried).toHaveLength(1);
  expect(carried[0]).toMatchObject({ text: "Still no terms", anchor: { kind: "words", start: 8 }, draft: false, verdict: null });

  expect(again("Hi there.")).toBe(3);
  act.setVerdict(carried[0].id, "fixed");
  expect(act.decide(id, "approved")).toBe(true);
  finish(id);
  expect(history(data(), data().ads[id], Date.now()).map((h) => h.title)).toEqual([
    "Version 1 sent",
    "Changes requested",
    "Version 2 sent",
    "Changes requested",
    "Version 3 sent",
    "Approved",
  ]);
});

it("lets the marketer keep their words, and the reviewer have the last word", () => {
  const id = send("See if you prequalify today.");
  act.addComment(id, { kind: "words", quote: "today", start: 22 }, "Take this out");
  act.decide(id, "changes");
  finish(id);
  act.startNextVersion(id);
  const [c] = commentsOn(data(), id, 1);
  act.keepMine(c.id, " ");
  expect(act.isAnswered(data().comments[c.id])).toBe(false);
  act.keepMine(c.id, "It really is today");
  expect(act.isAnswered(data().comments[c.id])).toBe(true);
  act.saveFindings(id, { key: "k2", at: 1, mode: "basic" }, [], {}, "browser");
  expect(act.sendAd(id)).toBe(true);
  expect(whyShown(data(), data().ads[id], "next", Date.now())).toContain("kept their words and gave a reason");
  expect(act.decide(id, "approved")).toBe(false);
  act.setVerdict(c.id, "not-fixed");
  expect(act.decide(id, "changes")).toBe(true);
  finish(id);
  // It goes back as a fresh comment, without the old answer.
  const [again] = commentsOn(data(), id, 2);
  expect(again).toMatchObject({ text: "Take this out", markedFixed: false });
  expect(again.kept).toBeUndefined();
});

describe("a partner's message", () => {
  it("names partners only, and never ClearPath", () => {
    expect(partnerOf(data().ads[LISTING_ID])).toBe("BestLoanList");
    expect(partnerOf({ publisherKind: "clearpath", publisherName: "" })).toBeNull();
  });
  it("lists every comment", () => {
    act.addComment(LISTING_ID, { kind: "image" }, "Old logo");
    act.addComment(LISTING_ID, { kind: "ad" }, "Say our name");
    const text = partnerMessage(data().ads[LISTING_ID], commentsOn(data(), LISTING_ID, 1).map(fromComment), Date.now());
    expect(text).toContain("these 2 changes");
    expect(text).toContain("1. On the image:\nOld logo");
    expect(text).toContain("2. About the whole ad:\nSay our name");
  });
});

describe("the dashboard", () => {
  it("shows reviews getting faster than the month before", () => {
    const m = metrics(data(), Date.now());
    expect(m.days!).toBeLessThan(m.before.days!);
    expect(m.rounds!).toBeLessThan(m.before.rounds!);
    expect(m.firstTime!).toBeGreaterThan(m.before.firstTime!);
    expect(m.weeks).toHaveLength(8);
    expect(m.weeks.every((w) => w.days !== null)).toBe(true);
  });
  it("lists approvals running out until they are renewed or taken down", () => {
    const ending = runningOut(data(), Date.now());
    expect(ending.length).toBeGreaterThan(1);
    expect(needsMarketer(data(), Date.now()).map((a) => a.id)).toEqual(expect.arrayContaining(ending.map((a) => a.id)));
    act.markTakenDown(ending[0].id);
    expect(runningOut(data(), Date.now()).map((a) => a.id)).not.toContain(ending[0].id);
  });
});

describe("a problem in the words and in the picture of them", () => {
  const words = "You’re pre-approved for a loan. Apply today.";
  const start = () => {
    const file = { ...act.sampleForm("tour", "2030-01-01").files[0], id: "pic", text: words };
    const id = act.saveDraft({ ...act.sampleForm("mistakes", "2030-01-01"), files: [file], words });
    const found = foldTwins(runRules("loan", [{ id: "words", text: words }, { id: "pic", text: words }]), words);
    act.saveFindings(id, { key: "k", at: 1, mode: "basic" }, found, {}, "browser");
    return { id, v: () => workingVersion(data(), data().ads[id])! };
  };
  it("is one finding, and one reason keeps both", () => {
    const { id, v } = start();
    expect(v().findings.map((f) => [f.source, f.also?.length])).toEqual([["words", 1]]);
    act.answerFinding(id, v().findings[0].id, { kind: "kept", reason: "Because" });
    expect(act.readyToSend(v())).toBe(true);
  });
  it("comes up for the picture once the words are fixed, and goes when they are put back", () => {
    const { id, v } = start();
    const [f] = v().findings;
    act.takeFix(id, f.id, f.fix!.after);
    expect(v().findings.map((x) => [x.source, x.answer?.kind ?? "open"])).toEqual([["words", "fixed"], ["pic", "open"]]);
    act.reopenFinding(id, f.id);
    expect(v().findings.map((x) => [x.source, x.answer?.kind ?? "open"])).toEqual([["words", "open"]]);
    act.takeFix(id, f.id, f.fix!.after);
    const file = act.sampleForm("tour", "2030-01-01").files[0];
    act.swapFile(id, "pic", file);
    // Nobody has looked at the new picture yet, so nothing is called fixed.
    expect(v().findings.map((x) => x.answer?.kind ?? "open")).toEqual(["fixed", "open"]);
    act.saveFindings(id, { key: "k2", at: 2, mode: "basic" }, [], {}, "browser");
    expect(v().findings.map((x) => x.answer?.kind ?? "open")).toEqual(["fixed", "own"]);
  });
  it("says how much of the words a picture shows", () => {
    expect(shownIn(words, "ClearPath\nYou're pre-approved\nfor a loan\nApply today")).toBe("all");
    expect(shownIn("See if you prequalify. Pick an amount that suits you.", "Pick an amount\nthat suits you")).toBe("some");
    expect(shownIn(words, "Personal loans\nCheck your rate")).toBe("none");
  });
});

describe("a new file for an ad with a kept warning", () => {
  const line = "No impact to your credit score";
  const start = (by: "rules" | "claude") => {
    const pic = (id: string, text: string) => ({ ...act.sampleForm("tour", "2030-01-01").files[0], id, text });
    const id = act.saveDraft({ ...act.sampleForm("mistakes", "2030-01-01"), files: [pic("one", line)], words: "Hello." });
    const found = (source: string, quote = line) => ({ id: `${by}:${source}:0`, rule: "other" as const, severity: "medium" as const, source, quote, title: "T", why: "W", fix: null, by, answer: null });
    const check = (n: number, list: ReturnType<typeof found>[]) => act.saveFindings(id, { key: `k${n}`, at: n, mode: "basic" }, list, {}, "browser");
    check(1, [found("one")]);
    act.answerFinding(id, `${by}:one:0`, { kind: "kept", reason: "It is a soft check" });
    const answers = () => workingVersion(data(), data().ads[id])!.findings.map((f) => f.answer);
    return { id, pic, found, check, answers };
  };
  const kept = { kind: "kept", reason: "It is a soft check" };

  it.each(["rules", "claude"] as const)("keeps the reason while the same words are there (%s)", (by) => {
    const { id, pic, found, check, answers } = start(by);
    act.swapFile(id, "one", pic("two", `New. ${line}`));
    expect(answers()).toEqual([kept]);
    check(2, [found("two")]);
    expect(answers()).toEqual([kept]);
  });
  it("keeps the reason when Claude quotes a little more, or misses it this time", () => {
    const { id, pic, found, check, answers } = start("claude");
    act.swapFile(id, "one", pic("two", `${line}!`));
    check(2, [found("two", `${line}!`)]);
    expect(answers()).toEqual([kept]);
    check(3, []);
    expect(answers()).toEqual([kept]);
  });
  it("says fixed only once the check finds the words gone", () => {
    const { id, pic, check, answers } = start("claude");
    act.swapFile(id, "one", pic("two", "Something else"));
    expect(answers()).toEqual([kept]);
    check(2, []);
    expect(answers()).toEqual([{ kind: "own" }]);
  });
  it("keeps the reason when the file is changed on the form", () => {
    const { id, pic, found, check, answers } = start("claude");
    act.saveDraft({ ...act.sampleForm("mistakes", "2030-01-01"), files: [pic("two", line)], words: "Hello." }, id);
    expect(act.readyToSend(workingVersion(data(), data().ads[id]))).toBe(false);
    check(2, [found("two")]);
    expect(answers()).toEqual([kept]);
  });
});

describe("answering findings", () => {
  const draft = (words: string) => {
    const id = act.saveDraft({ ...act.sampleForm("mistakes", "2030-01-01"), files: [], words });
    act.saveFindings(id, { key: "k", at: 1, mode: "basic" }, runRules("loan", [{ id: "words", text: words }]), {}, "browser");
    return { id, v: () => workingVersion(data(), data().ads[id])! };
  };
  const words = "You’re pre-approved for up to $25,000! Pay just $199 a month. Apply in minutes.";

  it("swaps a fix in, and puts the marketer's words back when they change their mind", () => {
    const { id, v } = draft(words);
    const [one, two] = v().findings;
    expect(act.takeFix(id, one.id, one.fix!.after)).toBe(true);
    expect(act.takeFix(id, two.id, fillFix(two.fix!, { months: "36", apr: "11.99" })!)).toBe(true);
    expect(act.readyToSend(v())).toBe(true);
    act.reopenFinding(id, one.id);
    expect(v().words).toContain("You’re pre-approved for up to $25,000!");
    expect(v().findings.map((f) => f.answer?.kind ?? "open")).toEqual(["open", "fixed"]);
    expect(act.sendAd(id)).toBe(false);
  });

  it("opens a finding again when its problem comes back, and adds a new problem", () => {
    const { id, v } = draft(words);
    const [one] = v().findings;
    act.takeFix(id, one.id, one.fix!.after);
    act.setWords(id, v().words + " Guaranteed approval!");
    expect(v().findings.map((f) => [f.rule, Boolean(f.answer)])).toEqual([
      ["promise", true],
      ["payment", false],
      ["promise", false],
    ]);
    act.setWords(id, words);
    expect(v().findings.filter((f) => f.rule === "promise" && !f.answer).length).toBeGreaterThan(0);
  });

  it("asks again when the words behind a kept warning change", () => {
    const { id, v } = draft("Pay $199 a month.");
    act.answerFinding(id, v().findings[0].id, { kind: "kept", reason: "Because" });
    act.setWords(id, "Pay $299 a month.");
    expect(v().findings.map((f) => [f.quote, f.answer])).toEqual([["$299 a month", null]]);
  });

  it("won't send an ad that was changed after its check", () => {
    const { id, v } = draft("Hello.");
    expect(act.readyToSend(v())).toBe(true);
    act.saveDraft({ ...act.sampleForm("mistakes", "2030-01-01"), files: [], words: "Hello again." }, id);
    expect(act.sendAd(id)).toBe(false);
  });
});

it("renews an approved ad as a new draft and leaves the old one alone", () => {
  const before = structuredClone(data().ads["holiday-loan"]);
  const id = act.copyToDraft("holiday-loan", true);
  expect(data().ads[id]).toMatchObject({ status: "draft", version: 1, renews: "holiday-loan", launchDate: "" });
  expect(workingVersion(data(), data().ads[id])!.words).toContain("Plan ahead for the holidays");
  expect(data().ads["holiday-loan"]).toEqual(before);
});

describe("approvals", () => {
  const now = Date.now();
  const ad = (days: number) => ({ ...data().ads["refinance"], runsUntil: addDays(toDay(now), days) });
  it.each([
    [0, "Expires soon", true],
    [30, "Expires soon", true],
    [31, "Can run", true],
    [-1, "Expired", false],
  ])("with %i days left: %s", (days, text, canRun) => expect(standing(ad(days), now)).toMatchObject({ text, canRun }));
  it("end on the last day of a shorter month", () => {
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-12-30", 3)).toBe("2027-03-30");
  });
});

it("works out the dashboard from events alone", () => {
  const now = Date.now();
  const blank = { ...seed(now), ads: {}, versions: {}, comments: {}, events: {} };
  const event = (adId: string, version: number, kind: "sent" | "changes" | "approved", ago: number, found: { rule: "promise" | "payment"; kept: boolean }[] = []) =>
    [`${adId}:v${version}:${kind === "sent" ? "sent" : "decision"}`, { id: "", adId, version, kind, at: now - ago * DAY, found }] as const;
  const m = metrics(
    {
      ...blank,
      events: Object.fromEntries([
        event("a", 1, "sent", 5, [{ rule: "promise", kept: false }, { rule: "payment", kept: true }]),
        event("a", 1, "approved", 4),
        event("b", 1, "sent", 10, [{ rule: "promise", kept: false }]),
        event("b", 1, "changes", 7),
        event("b", 2, "sent", 6),
        event("b", 2, "approved", 4),
        event("old", 1, "sent", 50, [{ rule: "promise", kept: false }]),
        event("old", 1, "approved", 40),
      ]),
    },
    now,
  );
  expect(m.days).toBeCloseTo(2);
  expect(m.rounds).toBe(1.5);
  expect(m.firstTime).toBe(0.5);
  expect(m.problems.map((p) => [p.rule, p.count])).toEqual([["promise", 2], ["payment", 1]]);
});

it("gives one tip after three clicks and never again", () => {
  expect([1, 2, 3, 4, 5].map(() => act.countClick("approve"))).toEqual([false, false, true, false, false]);
  act.setShortcuts(false);
  expect([1, 2, 3].map(() => act.countClick("skip"))).toEqual([false, false, false]);
});
