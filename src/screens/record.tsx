"use client";

import { CalendarDays, Clock, Globe, MessageSquareText, UserCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApprovalStatus } from "@/components/ad-dialog";
import { AdView, FoundWords } from "@/components/ad-view";
import { useApp } from "@/components/app-state";
import { CopyWords } from "@/components/copy-words";
import { AdMeta } from "@/components/icons";
import { VersionHistory } from "@/components/history";
import { Empty, MissingAd, StatusLine } from "@/components/parts";
import { Shell } from "@/components/shell";
import { Where } from "@/components/verdicts";
import { longDay, longTime } from "@/lib/dates";
import { commentsOn, decisionOn, filesOf, getVersion, sentVersion, standing } from "@/lib/derive";
import { allowedOn } from "@/lib/labels";
import type { Ad, Data } from "@/lib/types";

const LABEL = {
  approved: { heading: "Approval", by: "Approved by", version: "The approved version" },
  rejected: { heading: "Rejection", by: "Rejected by", version: "The rejected version" },
  changes: { heading: "Sent back", by: "Sent back by", version: "The version that was sent back" },
};

/** What was decided, by whom, when, why and how it got there: what an auditor asks for. */
export function Record() {
  const { id } = useParams<{ id: string }>();
  const { data, now } = useApp();
  const ad = data?.ads[id];
  const version = data && ad ? sentVersion(data, ad) : undefined;
  const decided = ad && ad.status !== "waiting" && ad.status !== "draft" ? decisionOn(data!, ad) : undefined;

  if (!data || !ad || !version || !decided)
    return (
      <Shell side="reviewer" title="Decision record">
        {data &&
          (ad ? (
            <Empty level="h1" title={ad.name} text="This ad has no decision yet, so there’s no record of one.">
              <Link className="cp-btn cp-btn-main" href={ad.status === "waiting" && !ad.pending ? `/review?ad=${id}` : "/review"}>
                {ad.status === "waiting" && !ad.pending ? "Review this ad" : "Go to reviewing"}
              </Link>
            </Empty>
          ) : (
            <MissingAd back="/review/library" label="See past decisions" />
          ))}
      </Shell>
    );

  const kind = decided.kind as keyof typeof LABEL;
  const files = filesOf(data, version);
  return (
    <Shell side="reviewer" title={ad.name}>
      <div className="app-top">
        <div>
          <h1 className="title">{ad.name}</h1>
          <AdMeta ad={ad} version from launches={false} />
          <p className="app-status">
            {ad.status === "approved" ? <ApprovalStatus ad={ad} /> : <StatusLine status={kind} />}
          </p>
        </div>
        <Link className="cp-btn" href="/review/library">
          See past decisions
        </Link>
      </div>
      <div className="app-cols">
        <div style={{ flex: "3 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">{LABEL[kind].version}</h2>
            <AdView ad={ad} words={version.words} files={files} />
            {version.words && ad.status === "approved" && standing(ad, now).canRun && (
              <div className="cp-row">
                <CopyWords words={version.words} main />
              </div>
            )}
            {files.map((f) => (
              <FoundWords key={f.id} file={f} />
            ))}
          </section>
          <Asked data={data} ad={ad} />
        </div>
        <div style={{ flex: "2 1 380px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">{LABEL[kind].heading}</h2>
            <dl className="app-facts">
              <div>
                <dt className="app-with-icon"><UserCheck className="cp-i" aria-hidden />{LABEL[kind].by}</dt>
                <dd>
                  {decided.by ? `${decided.by}, compliance reviewer` : "Compliance reviewer"}
                </dd>
              </div>
              <div>
                <dt className="app-with-icon"><Clock className="cp-i" aria-hidden />When</dt>
                <dd>{longTime(decided.at)}</dd>
              </div>
              {ad.status === "approved" && (
                <>
                  <div>
                    <dt className="app-with-icon"><CalendarDays className="cp-i" aria-hidden />Can run until</dt>
                    <dd>{longDay(ad.runsUntil!)}</dd>
                  </div>
                  <div>
                    <dt className="app-with-icon"><Globe className="cp-i" aria-hidden />Allowed on</dt>
                    <dd>{allowedOn(ad)}</dd>
                  </div>
                </>
              )}
              {decided.reason && (
                <div>
                  <dt className="app-with-icon"><MessageSquareText className="cp-i" aria-hidden />{ad.status === "approved" ? "Why it’s OK to run" : "Reason"}</dt>
                  <dd>{decided.reason}</dd>
                </div>
              )}
            </dl>
          </section>
          <section className="cp-card cp-stack">
            <h2 className="heading">Version history</h2>
            <VersionHistory ad={ad} />
          </section>
        </div>
      </div>
    </Shell>
  );
}

/** The warnings the marketer kept and the changes the reviewer asked for, version by version. */
function Asked({ data, ad }: { data: Data; ad: Ad }) {
  const rounds = Array.from({ length: ad.version }, (_, i) => {
    const number = i + 1;
    return {
      number,
      kept: getVersion(data, ad.id, number)?.findings.filter((f) => f.answer?.kind === "kept") ?? [],
      comments: commentsOn(data, ad.id, number),
    };
  }).filter((r) => r.kept.length || r.comments.length);
  if (!rounds.length) return null;
  return (
    <section className="cp-card cp-stack">
      <h2 className="heading">What was said along the way</h2>
      {rounds.map((r) => (
        <div key={r.number}>
          <h3 className="app-round">Version {r.number}</h3>
          {r.kept.map((f) => (
            <div key={f.id} className="app-said">
              <p>
                <b>Automatic check:</b> {f.title}
              </p>
              <p className="cp-quote">“{f.quote}”</p>
              {f.answer?.kind === "kept" && (
                <p>
                  <b>Marketer kept it:</b> {f.answer.reason}
                </p>
              )}
            </div>
          ))}
          {r.comments.map((c) => (
            <div key={c.id} className="app-said">
              <p>
                <b>Reviewer:</b> {c.text}
              </p>
              <Where comment={c} />
              {c.replies.map((x) => (
                <p key={x.at}>
                  <b>Marketer:</b> {x.text}
                </p>
              ))}
              {c.kept && (
                <p>
                  <b>Marketer kept it:</b> {c.kept}
                </p>
              )}
              {c.verdict && <p className="cp-small cp-muted">{c.kept ? (c.verdict === "fixed" ? "Reviewer accepted the reason" : "Reviewer still wanted a fix") : c.verdict === "fixed" ? "Reviewer marked it fixed" : "Reviewer marked it not fixed"}</p>}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
