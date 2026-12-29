import { publisherLabel } from "./labels";
import type { Ad, Comment, Finding } from "./types";
import { shortDay } from "./dates";

/** Who to pass feedback on to. Null for ClearPath's own ads. */
export const partnerOf = (ad: Pick<Ad, "publisherKind" | "publisherName">): string | null =>
  ad.publisherKind && ad.publisherKind !== "clearpath" && ad.publisherName.trim() ? publisherLabel(ad) : null;

export interface Point {
  /** Where in the ad, such as “$199 a month” or the image. */
  where: string;
  text: string;
  suggestion?: string;
}

const words = (quote: string) => `Where it says “${quote.trim()}”`;

export const fromComment = (c: Comment): Point => ({
  where: c.anchor.kind === "words" ? words(c.anchor.quote) : c.anchor.kind === "image" ? "On the image" : "About the whole ad",
  text: c.text,
});

/** The suggested words with a blank wherever only the marketer knows the number. */
export const withBlanks = (after: string) => after.replace(/\{\w+\}/g, "____");

export const fromFinding = (f: Finding): Point => ({
  where: words(f.quote),
  text: `${f.title}. Why: ${f.why}`,
  ...(f.fix?.after && { suggestion: withBlanks(f.fix.after) }),
});

/** A message about an ad, ready to paste into an email to the partner who made it. */
export function partnerMessage(ad: Ad, points: Point[], now: number, rejected?: string): string {
  const n = points.length;
  const name = /[“"]/.test(ad.name) ? ad.name : `“${ad.name}”`;
  const list = points.map((p, i) => `${n > 1 ? `${i + 1}. ` : ""}${p.where}:\n${p.text}${p.suggestion ? `\nYou could write: “${p.suggestion.trim()}”` : ""}`);
  const intro = rejected
    ? `Our compliance team can’t approve ${name}, so please don’t run it. Their reason:\n${rejected}`
    : `Please make ${n === 1 ? "this change" : `these ${n} changes`} to ${name}${ad.launchDate ? ` before it runs on ${shortDay(ad.launchDate, now)}` : " before it runs"}.`;
  return ["Hi,", intro, ...(rejected && n ? ["They also said:"] : []), ...list, rejected ? "Thank you!" : "Please send the new version back to me. Thank you!"].join("\n\n");
}
