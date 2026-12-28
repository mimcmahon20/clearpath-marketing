"use client";

import { CalendarDays, Globe, UserCheck } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ApprovalStatus } from "@/components/ad-dialog";
import { AdView, FoundWords } from "@/components/ad-view";
import { useApp } from "@/components/app-state";
import { CopyWords } from "@/components/copy-words";
import { AdMeta } from "@/components/icons";
import { VersionHistory } from "@/components/history";
import { Empty, MissingAd } from "@/components/parts";
import { Shell } from "@/components/shell";
import { Where } from "@/components/verdicts";
import { longDay } from "@/lib/dates";
import { commentsOn, filesOf, getVersion, sentVersion, standing } from "@/lib/derive";
import { allowedOn } from "@/lib/labels";
import type { Ad, Data } from "@/lib/types";

/** What was approved, by whom, for how long and how it got there: what an auditor asks for. */
export function Record() {
  const { id } = useParams<{ id: string }>();
  const { data, now } = useApp();
  const ad = data?.ads[id];
  const version = data && ad ? sentVersion(data, ad) : undefined;

  if (!data || !ad || !version || ad.status !== "approved")
    return (
      <Shell side="reviewer" title="Approval record">
        {data &&
          (ad ? (
            <Empty level="h1" title={ad.name} text="This ad isn’t approved, so it has no approval record.">
              <Link className="cp-btn cp-btn-main" href={ad.status === "waiting" && !ad.pending ? `/review?ad=${id}` : "/review"}>
                {ad.status === "waiting" && !ad.pending ? "Review this ad" : "Go to reviewing"}
              </Link>
            </Empty>
          ) : (
            <MissingAd back="/review/library" label="See the approved library" />
          ))}
      </Shell>
    );

  const files = filesOf(data, version);
  return (
    <Shell side="reviewer" title={ad.name}>
      <div className="app-top">
        <div>
          <h1 className="title">{ad.name}</h1>
          <AdMeta ad={ad} version from launches={false} />
          <p className="app-status">
            <ApprovalStatus ad={ad} />
          </p>
        </div>
        <Link className="cp-btn" href="/review/library">
          See the approved library
        </Link>
      </div>
      <div className="app-cols">
        <div style={{ flex: "3 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">The approved version</h2>
            <AdView ad={ad} words={version.words} files={files} />
            {version.words && standing(ad, now).canRun && (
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
            <h2 className="heading">Approval</h2>
            <dl className="app-facts">
              <div>
                <dt className="app-with-icon"><UserCheck className="cp-i" aria-hidden />Approved by</dt>
                <dd>Compliance reviewer, {longDay(ad.approvedAt!)}</dd>
              </div>
              <div>
                <dt className="app-with-icon"><CalendarDays className="cp-i" aria-hidden />Can run until</dt>
                <dd>{longDay(ad.runsUntil!)}</dd>
              </div>
              <div>
                <dt className="app-with-icon"><Globe className="cp-i" aria-hidden />Allowed on</dt>
                <dd>{allowedOn(ad)}</dd>
              </div>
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
              {c.verdict && <p className="cp-small cp-muted">{c.verdict === "fixed" ? "Reviewer marked it fixed" : "Reviewer marked it not fixed"}</p>}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
