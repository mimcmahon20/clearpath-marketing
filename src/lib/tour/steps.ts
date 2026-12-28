import { addComment, answerFinding, decide, resetJanuary, sampleForm, saveFindings, saveTourAd, sendAd, setSample, takeFix } from "../data/actions";
import { JANUARY_ID, LISTING_ID } from "../data/seed";
import { store } from "../data/store";
import { addDays, toDay } from "../dates";
import { getVersion, reviewQueue } from "../derive";
import { runRules } from "../rules";
import type { Data } from "../types";
import type { StepId, TourSide } from "./state";

export const TOUR_REASON = "The terms are on the landing page.";

export type Place = "left" | "right" | "below" | "below-end" | "above";

export interface Step {
  id: StepId;
  title: string;
  body: string;
  /** What to press. Steps without it have a Next button. */
  action?: string;
  next?: string;
  /** `data-tour` names of the parts to light up. Parts with the same name are lit as one. */
  lit: string[];
  /** The same, where the page is one column and only one part fits. */
  narrow?: string[];
  /** Parts that still work. Everything else waits until the tour ends. */
  live: string[];
  /** What "Do it for me" presses, in order. */
  press: string[];
  /** Which side of which lit part the card goes on. */
  at: [Place, number];
  /** Points at this part. */
  arrow?: string;
  /** This step opens on a page people haven't seen, so they see all of it first. */
  fresh?: true;
  path: string;
  /** Puts the sample ads in the state the step starts from, and says which page to open. */
  open: () => string;
  done?: (data: Data, path: string) => boolean;
  /** The step to go back to when someone takes the last one back. */
  undone?: (data: Data) => StepId | null;
}

const CHECK = `/marketer/ads/${LISTING_ID}/check`;
const listingAd = (data: Data) => data.ads[LISTING_ID];

function waiting() {
  setSample("waiting");
  resetJanuary();
  const first = reviewQueue(store.getSnapshot().data!, Date.now())[0];
  // Name the ad when a more urgent one of theirs is first, or when they have another one open.
  return first?.id === LISTING_ID && location.pathname !== "/review" ? "/review" : `/review?ad=${LISTING_ID}`;
}
function commented() {
  const to = waiting();
  addComment(LISTING_ID, { kind: "ad" }, "Put the loan terms right next to the payment.");
  return to;
}

/** The marketer's ad, `answers` findings into the check. */
function checked(answers: 0 | 1 | 2) {
  const form = sampleForm("tour", addDays(toDay(new Date()), 7));
  saveTourAd(form);
  const sources = [{ id: "words", text: form.words }, ...form.files.map((f) => ({ id: f.id, text: f.text }))];
  const found = runRules("loan", sources);
  saveFindings(LISTING_ID, { key: "tour", at: Date.now(), mode: "basic", reason: "tour" }, found, {}, null);
  if (answers > 0) takeFix(LISTING_ID, found[0].id, found[0].fix!.after);
  if (answers > 1) answerFinding(LISTING_ID, found[1].id, { kind: "kept", reason: TOUR_REASON });
  return CHECK;
}
const answered = (data: Data) => getVersion(data, LISTING_ID, 1)?.findings.filter((f) => f.answer).length ?? 0;

export const TOURS: Record<TourSide, Step[]> = {
  reviewer: [
    {
      id: "queue",
      title: "The most urgent ad opens first",
      body: "No inbox and no spreadsheet to sort. The line under the ad’s name says why this one came up.",
      lit: ["top"],
      live: [],
      press: [],
      at: ["below", 0],
      arrow: "top",
      fresh: true,
      path: "/review",
      open: waiting,
    },
    {
      id: "read",
      title: "The automatic check read it before you",
      body: "Yellow words need a look. Here the marketer kept a warning, and you can see their reason.",
      lit: ["ad", "kept"],
      narrow: ["kept"],
      live: [],
      press: [],
      at: ["below", 1],
      path: "/review",
      open: waiting,
    },
    {
      id: "comment",
      title: "Say what to change",
      body: "Comments you write often are saved, so you don’t retype them. You can also select words in the ad to comment on them.",
      action: "Choose the first saved comment, then “Add comment”",
      lit: ["comments"],
      live: ["comments"],
      press: ["saved", "add-comment"],
      at: ["left", 0],
      arrow: "comments",
      path: "/review",
      open: waiting,
      done: (data) => Object.values(data.comments).some((c) => c.adId === LISTING_ID && c.draft),
    },
    {
      id: "decide",
      title: "Send it back in one click",
      body: "You left a comment, so Request changes is now the main button. Without comments, it’s Approve.",
      action: "Choose “Request changes”",
      lit: ["bar"],
      live: ["request-changes"],
      press: ["request-changes"],
      at: ["above", 0],
      arrow: "request-changes",
      path: "/review",
      open: commented,
      done: (data) => Boolean(listingAd(data)?.pending),
    },
    {
      id: "undo",
      title: "The next ad is already open",
      body: "You have 10 seconds to undo. The marketer hears nothing until then. The tour has paused the time for you.",
      lit: ["top", "toast"],
      live: ["toast"],
      press: [],
      at: ["below-end", 0],
      fresh: true,
      path: "/review",
      open: () => {
        commented();
        decide(LISTING_ID, "changes");
        return "/review";
      },
      undone: (data) => (listingAd(data)?.status === "waiting" && !listingAd(data).pending ? "decide" : null),
    },
    {
      id: "again",
      title: "Second rounds are quick",
      body: "This ad came back fixed. Read only what changed, mark your comment as Fixed, and approve it.",
      next: "Finish",
      lit: ["changed"],
      live: [],
      press: [],
      at: ["left", 0],
      arrow: "changed",
      fresh: true,
      path: "/review",
      open: () => {
        resetJanuary();
        return `/review?ad=${JANUARY_ID}`;
      },
    },
  ],
  marketer: [
    {
      id: "start",
      title: "Every ad starts here",
      body: "Not in an email. This page shows what needs you, what’s with compliance and what’s approved.",
      action: "Choose “New request”",
      lit: ["new-request"],
      live: ["new-request"],
      press: ["new-request"],
      at: ["below-end", 0],
      fresh: true,
      path: "/marketer",
      open: () => {
        setSample("waiting");
        return "/marketer";
      },
      done: (_, path) => path === "/marketer/new",
    },
    {
      id: "about",
      title: "Tell us about the ad once",
      body: "We filled in a sample. The product decides which rules are checked, and the launch date puts urgent ads first.",
      action: "Choose “Check my ad”",
      lit: ["about", "check-ad"],
      live: ["about", "check-ad"],
      press: ["check-ad"],
      at: ["right", 0],
      fresh: true,
      path: "/marketer/new",
      open: () => {
        setSample("waiting");
        return "/marketer/new?sample=tour";
      },
      done: (data, path) => path === CHECK && Boolean(listingAd(data)?.tour),
    },
    {
      id: "fix",
      title: "Problems show up in seconds",
      body: "“Pre-approved” is a promise ClearPath can’t make. The check shows safer words, and why.",
      action: "Choose “Use this fix”",
      lit: ["finding-1"],
      live: ["finding-1"],
      press: ["use-fix"],
      at: ["left", 0],
      arrow: "finding-1",
      fresh: true,
      path: CHECK,
      open: () => checked(0),
      done: (data) => answered(data) > 0,
    },
    {
      id: "keep",
      title: "The check advises. You answer.",
      body: "Sometimes you have a reason to keep your words. We typed one for you, and the reviewer will see it.",
      action: "Choose “Save my reason”",
      lit: ["finding-2"],
      live: ["finding-2"],
      press: ["save-reason"],
      at: ["left", 0],
      arrow: "reason",
      path: CHECK,
      open: () => checked(1),
      done: (data) => answered(data) > 1,
    },
    {
      id: "send",
      title: "Now you can send it",
      body: "Sending unlocks once everything has an answer, so reviewers never chase missing details.",
      action: "Choose “Send to compliance”",
      lit: ["bar"],
      live: ["send"],
      press: ["send"],
      at: ["above", 0],
      arrow: "send",
      path: CHECK,
      open: () => checked(2),
      done: (data) => listingAd(data)?.status === "waiting",
    },
    {
      id: "wait",
      title: "You always know whose turn it is",
      body: "No need to email and ask. You hear as soon as the reviewer decides.",
      next: "Skip to their answer",
      lit: ["next-steps"],
      live: [],
      press: [],
      at: ["left", 0],
      arrow: "next-steps",
      fresh: true,
      path: CHECK,
      open: () => {
        checked(2);
        sendAd(LISTING_ID);
        return CHECK;
      },
    },
    {
      id: "asked",
      title: "The reviewer asked for 2 changes",
      body: "All the feedback is in one list. Fix each one, tick it off and send version 2. The reviewer then checks only what changed.",
      next: "Finish",
      lit: ["asked"],
      live: [],
      press: [],
      at: ["left", 0],
      arrow: "asked",
      fresh: true,
      path: `/marketer/ads/${LISTING_ID}/fix`,
      open: () => {
        setSample("changes");
        return `/marketer/ads/${LISTING_ID}/fix`;
      },
    },
  ],
};
