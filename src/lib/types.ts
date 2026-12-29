export type Product = "loan" | "card" | "mortgage" | "other";
export type Placement = "website" | "email" | "social" | "paid" | "other";
export type PublisherKind = "clearpath" | "partner" | "other";
export type Status = "draft" | "waiting" | "changes" | "approved" | "rejected";
export type Severity = "high" | "medium";

export type RuleId =
  | "promise"
  | "payment"
  | "terms"
  | "intro"
  | "government"
  | "interest"
  | "fixed"
  | "orders"
  | "other";

/** A decision the reviewer can still take back. The marketer sees nothing until `finalizeAt`. */
export interface PendingDecision {
  kind: "approved" | "changes" | "rejected";
  reason?: string;
  at: number;
  finalizeAt: number;
}

export interface Ad {
  id: string;
  name: string;
  product: Product | null;
  productOther: string;
  placement: Placement | null;
  placementOther: string;
  publisherKind: PublisherKind | null;
  publisherName: string;
  /** Local calendar day, YYYY-MM-DD. */
  launchDate: string;
  status: Status;
  /** The newest version that was sent, or 1 for a draft that never was. */
  version: number;
  createdAt: number;
  updatedAt: number;
  pending?: PendingDecision;
  approvedAt?: number;
  /** Last local calendar day the ad can run, YYYY-MM-DD. */
  runsUntil?: string;
  rejectedReason?: string;
  /** Made by the guided tour, so only the fixed rules check it. */
  tour?: true;
  /** When the marketer said this expired ad no longer runs. */
  takenDownAt?: number;
  /** The approved ad this draft renews. */
  renews?: string;
}

/** Where a piece of an ad's text comes from: its pasted words, or one of its files. */
export type SourceId = "words" | (string & {});

export type FixField = "months" | "apr" | "later" | "years";
export type FixValues = Partial<Record<FixField, string>>;

/** `after` may hold {months}, {apr}, {later} or {years}, which only the marketer can fill in. */
export interface SuggestedFix {
  before: string;
  after: string;
  fields: FixField[];
}

export type Answer =
  | { kind: "fixed"; after: string }
  | { kind: "own" }
  | { kind: "kept"; reason: string };

export interface Finding {
  id: string;
  rule: RuleId;
  severity: Severity;
  source: SourceId;
  /** The exact words in the ad, as they are written there. */
  quote: string;
  title: string;
  why: string;
  fix: SuggestedFix | null;
  by: "rules" | "claude";
  /** The same problem in a file that shows the same words. It becomes a finding of its own once the words are fixed. */
  also?: Finding[];
  /** The finding in the words that this one was part of. */
  twinOf?: string;
  answer: Answer | null;
}

export type BasicReason = "no-key" | "limit" | "slow" | "error" | "offline" | "tour";

export interface CheckRun {
  /** Identifies exactly what was checked, so the same ad is never sent twice. */
  key: string;
  at: number;
  mode: "full" | "basic";
  reason?: BasicReason;
}

export interface Version {
  id: string;
  adId: string;
  number: number;
  words: string;
  fileIds: string[];
  findings: Finding[];
  check: CheckRun | null;
  sentAt?: number;
  /** When a reviewer first had this version open. */
  openedAt?: number;
}

export interface AdFile {
  id: string;
  name: string;
  type: string;
  size: number;
  kind: "image" | "pdf" | "script";
  /** The file itself, when a person added it. */
  blob?: Blob;
  /** A picture of the first page of a PDF. */
  preview?: Blob;
  /** Pictures of scanned pages that have no text of their own. */
  pages?: Blob[];
  /** Sample ads use pictures that ship with the app instead of a blob. */
  src?: string;
  text: string;
  /** Null until something has read the file. */
  readBy: "claude" | "browser" | "file" | "person" | null;
}

export interface Reply {
  at: number;
  text: string;
}

export interface Comment {
  id: string;
  adId: string;
  version: number;
  at: number;
  anchor: { kind: "words"; quote: string; start: number } | { kind: "image" } | { kind: "ad" };
  text: string;
  /** Only the reviewer sees a draft. It becomes real when the decision is final. */
  draft: boolean;
  /** The marketer ticked "I fixed this". */
  markedFixed: boolean;
  /** Why the marketer kept their words instead. Empty until they have typed a reason. */
  kept?: string;
  /** The automatic check's finding that the reviewer turned into this comment. */
  finding?: string;
  replies: Reply[];
  verdict: "fixed" | "not-fixed" | null;
  verdictNote: string;
}

export type EventKind = "sent" | "changes" | "approved" | "rejected";

/** The log that version history and the dashboard are worked out from. */
export interface AdEvent {
  id: string;
  adId: string;
  version: number;
  kind: EventKind;
  at: number;
  comments?: number;
  reason?: string;
  /** Who made this decision. */
  by?: string;
  /** What the automatic check found when this version was sent, and what the marketer did about it. */
  found?: { rule: RuleId; kept: boolean }[];
}

export interface Settings {
  id: "settings";
  shortcuts: boolean;
  /** Clicks on actions that also have a key, until the one tip about it is shown. */
  clicks: Record<string, number>;
  skipped: string[];
  sampleAdId: string | null;
  seededAt: number;
  /** Which set of sample ads this browser has. */
  samples?: number;
}

export interface Data {
  ads: Record<string, Ad>;
  versions: Record<string, Version>;
  files: Record<string, AdFile>;
  comments: Record<string, Comment>;
  events: Record<string, AdEvent>;
  settings: Settings;
}

export const versionId = (adId: string, number: number) => `${adId}:v${number}`;
