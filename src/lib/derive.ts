import { DAY, daysUntil, shortDay } from "./dates";
import { ruleShort } from "./rules";
import type { Ad, AdEvent, AdFile, Comment, Data, RuleId, Version } from "./types";
import { versionId } from "./types";

export const DECISION_MS = 10_000;
export const SOON_DAYS = 30;
export const URGENT_DAYS = 2;

export const getVersion = (data: Data, adId: string, number: number): Version | undefined =>
  data.versions[versionId(adId, number)];

/** The version the reviewer and the library see: the last one that was sent. */
export const sentVersion = (data: Data, ad: Ad): Version | undefined => {
  const v = getVersion(data, ad.id, ad.version);
  return v?.sentAt ? v : undefined;
};

/** The version the marketer is working on, if there is one. */
export function workingVersion(data: Data, ad: Ad): Version | undefined {
  if (ad.status === "draft") return getVersion(data, ad.id, ad.version);
  if (ad.status === "changes") return getVersion(data, ad.id, ad.version + 1);
  return undefined;
}

export const filesOf = (data: Data, version: Version | undefined): AdFile[] =>
  (version?.fileIds ?? []).map((id) => data.files[id]).filter(Boolean);

export const sameFile = (a: AdFile, b: AdFile) => a.name === b.name && a.size === b.size && a.src === b.src;
export const sameFiles = (a: AdFile[], b: AdFile[]) => a.length === b.length && a.every((f, i) => sameFile(f, b[i]));

export function commentsOn(data: Data, adId: string, version: number): Comment[] {
  return Object.values(data.comments)
    .filter((c) => c.adId === adId && c.version === version)
    .sort((a, b) => a.at - b.at);
}

export const eventsOf = (data: Data, adId: string): AdEvent[] =>
  Object.values(data.events)
    .filter((e) => e.adId === adId)
    .sort((a, b) => a.at - b.at || a.version - b.version);

/** The final decision on an ad's newest version, if there is one. */
export const decisionOn = (data: Data, ad: Ad): AdEvent | undefined => data.events[`${versionId(ad.id, ad.version)}:decision`];

const SECOND_PRESS_MS = 1500;

/** True for a moment after a decision, while the next ad has only just come up. Taking the decision back ends it. */
export const justDecided = (data: Data, now: number) => Object.values(data.ads).some((ad) => ad.pending && now - ad.pending.at < SECOND_PRESS_MS);

export type Risk = "High" | "Medium" | "Low";

export function riskOf(data: Data, ad: Ad): Risk {
  const kept = (sentVersion(data, ad)?.findings ?? []).filter((f) => f.answer?.kind === "kept");
  if (kept.some((f) => f.severity === "high")) return "High";
  if (kept.length || eventsOf(data, ad.id).some((e) => e.kind === "changes")) return "Medium";
  return "Low";
}

const RISK_ORDER: Record<Risk, number> = { High: 0, Medium: 1, Low: 2 };

export function byUrgency(data: Data, now: number) {
  const key = (ad: Ad) => [
    daysUntil(ad.launchDate, now) <= URGENT_DAYS ? 0 : 1,
    RISK_ORDER[riskOf(data, ad)],
    daysUntil(ad.launchDate, now),
    sentVersion(data, ad)?.sentAt ?? 0,
  ];
  return (a: Ad, b: Ad) => {
    const x = key(a);
    const y = key(b);
    const i = x.findIndex((v, k) => v !== y[k]);
    return i < 0 ? 0 : x[i] - y[i];
  };
}

/** Statuses that wait on the marketer: finish it, or fix it. */
export const NEEDS_MARKETER: readonly Ad["status"][] = ["draft", "changes"];
export const needsMarketer = (data: Data) => Object.values(data.ads).filter((ad) => NEEDS_MARKETER.includes(ad.status));

/** Ads that need a decision, most urgent first. One the reviewer just decided is already gone. */
export function waitingAds(data: Data, now: number): Ad[] {
  return Object.values(data.ads)
    .filter((ad) => ad.status === "waiting" && !ad.pending)
    .sort(byUrgency(data, now));
}

/** The same, with skipped ads at the back in the order they were skipped. */
export function reviewQueue(data: Data, now: number): Ad[] {
  const skipped = data.settings.skipped;
  const all = waitingAds(data, now);
  return [
    ...all.filter((ad) => !skipped.includes(ad.id)),
    ...skipped.flatMap((id) => all.filter((ad) => ad.id === id)),
  ];
}

const inDays = (n: number) =>
  n < 0 ? `was due to launch ${-n === 1 ? "yesterday" : `${-n} days ago`}` : n === 0 ? "launches today" : n === 1 ? "launches tomorrow" : `launches in ${n} days`;

/** One plain sentence on why this ad is the one on screen. */
export function whyShown(data: Data, ad: Ad, place: "first" | "next" | "picked", now: number): string {
  const risk = riskOf(data, ad);
  const v = sentVersion(data, ad);
  const n = daysUntil(ad.launchDate, now);
  const kept = v?.findings.filter((f) => f.answer?.kind === "kept").length ?? 0;
  const reasons = [
    n <= 7 && `it ${inDays(n)}`,
    kept > 0 && `the marketer kept ${kept === 1 ? "a warning" : `${kept} warnings`}`,
  ].filter(Boolean);
  if (data.settings.skipped.includes(ad.id) && place !== "picked") return "You skipped this one earlier.";
  if (ad.version > 1) {
    const asked = commentsOn(data, ad.id, ad.version - 1).length;
    return `You asked for ${asked} ${asked === 1 ? "change" : "changes"} last time. ${whatIsNew(data, ad)}`;
  }
  if (place === "picked") return cap(`${inDays(n)}, ${risk.toLowerCase()} risk.`);
  if (reasons.length) return `Shown ${place} because ${reasons.join(" and ")}.`;
  if (risk === "Low" && place === "next") return "Low risk, so it comes after the others.";
  return `Shown ${place} because it ${inDays(n)}.`;
}

function whatIsNew(data: Data, ad: Ad): string {
  const [old, v] = [getVersion(data, ad.id, ad.version - 1), sentVersion(data, ad)];
  if (sameFiles(filesOf(data, old), filesOf(data, v))) return old?.words === v?.words ? "Nothing is new." : "Only the underlined words are new.";
  return old?.words === v?.words ? "Only the image is new." : "The underlined words and the image are new.";
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface HistoryRow {
  id: string;
  kind: "sent" | "changes" | "approved" | "rejected" | "now";
  /** What the dot says. */
  mark: string;
  title: string;
  detail: string;
  /** Offers "See what changed" for this version. */
  compare?: number;
}

function sentDetail(e: AdEvent, data: Data): string {
  if (e.version > 1) {
    const asked = commentsOn(data, e.adId, e.version - 1);
    if (asked.length) return asked.length === 1 ? "Comment marked fixed" : asked.length === 2 ? "Both comments marked fixed" : `All ${asked.length} comments marked fixed`;
  }
  const found = e.found ?? [];
  const kept = found.filter((f) => f.kept).length;
  if (kept) return `Marketer kept ${kept} ${kept === 1 ? "warning" : "warnings"}`;
  if (found.length) return `Marketer fixed ${found.length} ${found.length === 1 ? "thing" : "things"}`;
  return "Automatic check found nothing";
}

export function history(data: Data, ad: Ad, now: number): HistoryRow[] {
  const rows: HistoryRow[] = eventsOf(data, ad.id).map((e) => {
    const day = shortDay(e.at, now);
    const who = e.by ?? "Reviewer";
    if (e.kind === "sent")
      return { id: e.id, kind: "sent", mark: `v${e.version}`, title: `Version ${e.version} sent`, detail: `${day} · ${sentDetail(e, data)}`, ...(e.version > 1 && { compare: e.version }) };
    if (e.kind === "changes")
      return { id: e.id, kind: "changes", mark: String(e.comments ?? 0), title: "Changes requested", detail: `${day} · ${who} left ${e.comments} ${e.comments === 1 ? "comment" : "comments"}` };
    if (e.kind === "approved") return { id: e.id, kind: "approved", mark: "", title: "Approved", detail: `${day} · ${who} approved version ${e.version}` };
    return { id: e.id, kind: "rejected", mark: "", title: "Rejected", detail: `${day} · ${who} rejected version ${e.version}${e.comments ? ` and left ${e.comments} ${e.comments === 1 ? "comment" : "comments"}` : ""}` };
  });
  const open = sentVersion(data, ad);
  if (ad.status === "waiting" && open)
    rows.push({
      id: "now",
      kind: "now",
      mark: "",
      title: open.openedAt ? "In review" : "Waiting for a reviewer",
      detail: `Since ${shortDay(open.openedAt ?? open.sentAt!, now)}`,
    });
  if (ad.status === "changes")
    rows.push({ id: "now", kind: "now", mark: "", title: "With the marketer to fix", detail: `Version ${ad.version + 1} isn’t sent yet` });
  return rows;
}

export interface Standing {
  text: string;
  tone: "" | "is-changes" | "is-rejected";
  canRun: boolean;
}

/** Whether an approved ad can still run today. */
export function standing(ad: Ad, now: number): Standing {
  const left = daysUntil(ad.runsUntil!, now);
  if (left < 0) return { text: "Expired", tone: "is-rejected", canRun: false };
  if (left <= SOON_DAYS) return { text: "Expires soon", tone: "is-changes", canRun: true };
  return { text: "Can run", tone: "", canRun: true };
}

export interface Metrics {
  decided: number;
  /** Average time from sent to decided, in days. */
  days: number | null;
  rounds: number | null;
  firstTime: number | null;
  atRisk: Ad[];
  waiting: { reviewer: number; inReview: number; marketer: number };
  problems: { rule: RuleId; label: string; count: number }[];
}

export const PERIOD_DAYS = 30;

/** Everything on the dashboard, worked out from the log of what happened. */
export function metrics(data: Data, now: number): Metrics {
  const since = now - PERIOD_DAYS * DAY;
  const events = Object.values(data.events);
  const recent = events.filter((e) => e.at >= since && e.at <= now);

  const decisions = recent.filter((e) => e.kind !== "sent");
  const times = decisions.flatMap((d) => {
    const sent = data.events[`${versionId(d.adId, d.version)}:sent`];
    return sent ? [d.at - sent.at] : [];
  });
  const mean = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

  const finished = decisions.filter((e) => e.kind === "approved" || e.kind === "rejected");
  const rounds = mean(finished.map((e) => e.version));
  const passed = finished.filter((e) => e.kind === "approved" && e.version === 1).length;

  const counts = new Map<RuleId, number>();
  for (const e of recent) for (const f of e.found ?? []) counts.set(f.rule, (counts.get(f.rule) ?? 0) + 1);

  const ads = Object.values(data.ads);
  const sent = ads.filter((a) => a.status === "waiting");
  return {
    decided: decisions.length,
    days: times.length ? mean(times)! / DAY : null,
    rounds,
    firstTime: finished.length ? passed / finished.length : null,
    atRisk: ads
      .filter((a) => (a.status === "waiting" || a.status === "changes") && daysUntil(a.launchDate, now) <= 7)
      .sort((a, b) => a.launchDate.localeCompare(b.launchDate)),
    waiting: {
      reviewer: sent.filter((a) => !sentVersion(data, a)?.openedAt).length,
      inReview: sent.filter((a) => sentVersion(data, a)?.openedAt).length,
      marketer: ads.filter((a) => a.status === "changes").length,
    },
    problems: [...counts]
      .map(([rule, count]) => ({ rule, label: ruleShort(rule), count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 5),
  };
}
