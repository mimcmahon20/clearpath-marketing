"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { copyToDraft, markTakenDown } from "@/lib/data/actions";
import { shortDay } from "@/lib/dates";
import { fromComment } from "@/lib/partner";
import { commentsOn, decisionOn, filesOf, sentVersion, standing } from "@/lib/derive";
import { publisherLabel } from "@/lib/labels";
import type { Ad } from "@/lib/types";
import { AdView } from "./ad-view";
import { useApp } from "./app-state";
import { CopyForPartner } from "./copy-partner";
import { CopyWords } from "./copy-words";
import { Dialog } from "./dialog";
import { VersionHistory } from "./history";
import { StatusLine } from "./parts";
import { Where } from "./verdicts";

export function ApprovalStatus({ ad }: { ad: Ad }) {
  const { now } = useApp();
  const s = standing(ad, now);
  if (!s.canRun) return <StatusLine status="rejected" text={`Expired ${shortDay(ad.runsUntil!, now)}`} />;
  if (s.tone) return <StatusLine status="changes" text={`Expires soon, on ${shortDay(ad.runsUntil!, now)}`} />;
  return <StatusLine status="approved" />;
}

/** The ad itself, opened from a list: picture, words, dates and history. */
export function AdDialog({ ad, onClose, marketer }: { ad: Ad | null; onClose: () => void; marketer?: boolean }) {
  const { data, now, say } = useApp();
  const router = useRouter();
  const version = data && ad ? sentVersion(data, ad) : undefined;
  if (!data || !ad || !version)
    return (
      <Dialog open={false} onClose={onClose} title="">
        {null}
      </Dialog>
    );
  const approved = ad.status === "approved";
  const state = approved ? standing(ad, now) : null;
  const comments = ad.status === "rejected" ? commentsOn(data, ad.id, ad.version).filter((c) => !c.draft) : [];
  const why = approved ? decisionOn(data, ad)?.reason : undefined;
  const again = (renews: boolean) => router.push(`/marketer/new?ad=${copyToDraft(ad.id, renews)}`);

  return (
    <Dialog open onClose={onClose} title={ad.name}>
      <div className="cp-stack">
        {approved && (
          <p>
            <ApprovalStatus ad={ad} />
          </p>
        )}
        {ad.status === "rejected" && (
          <div>
            <StatusLine status="rejected" />
            <p>
              <b>Reviewer’s reason:</b> {ad.rejectedReason}
            </p>
            {comments.length > 0 && (
              <div className="app-comments">
                {comments.map((c, i) => (
                  <article key={c.id} className="cp-comment">
                    <span className="cp-num">{i + 1}</span>
                    <Where comment={c} />
                    <p>{c.text}</p>
                  </article>
                ))}
              </div>
            )}
            {marketer && ad.rejectedReason && <CopyForPartner ad={ad} points={comments.map(fromComment)} rejected={ad.rejectedReason} />}
          </div>
        )}
        {why && (
          <p>
            <b>Why the reviewer approved it with a warning open:</b> {why}
          </p>
        )}
        <AdView ad={ad} words={version.words} files={filesOf(data, version)} />
        {state && (state.canRun || marketer) && (
          <div className="cp-row">
            {marketer && state.tone && !ad.takenDownAt && (
              <button type="button" className="cp-btn cp-btn-main" onClick={() => again(true)}>
                <RefreshCw className="cp-i" aria-hidden />
                Renew this ad
              </button>
            )}
            {marketer && !state.canRun && !ad.takenDownAt && (
              <button
                type="button"
                className="cp-btn"
                onClick={() => {
                  markTakenDown(ad.id);
                  say(`Marked ${ad.name} as taken down`);
                  onClose();
                }}
              >
                It’s taken down
              </button>
            )}
            {state.canRun && version.words && <CopyWords words={version.words} main={!marketer || !state.tone} />}
          </div>
        )}
        {ad.status === "rejected" && marketer && (
          <div className="cp-row">
            <button type="button" className="cp-btn cp-btn-main" onClick={() => again(false)}>
              Start a new version
            </button>
          </div>
        )}
        {approved && (
          <dl className="app-facts is-row">
            <div>
              <dt>Published by</dt>
              <dd>{publisherLabel(ad)}</dd>
            </div>
            <div>
              <dt>Approved</dt>
              <dd>{shortDay(ad.approvedAt!, now)}</dd>
            </div>
            <div>
              <dt>Can run until</dt>
              <dd>{shortDay(ad.runsUntil!, now)}</dd>
            </div>
          </dl>
        )}
        <h3 className="app-sub">Version history</h3>
        <VersionHistory ad={ad} />
      </div>
    </Dialog>
  );
}
