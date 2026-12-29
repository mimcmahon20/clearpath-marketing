"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { FilePicture, PartLabel, partsOf } from "@/components/ad-view";
import { useApp } from "@/components/app-state";
import { DecisionButtons, ReasonDialogs, useDecision } from "@/components/decision";
import { HistoryButton } from "@/components/history";
import { AdMeta } from "@/components/icons";
import { DiffText, MissingAd } from "@/components/parts";
import { Shell } from "@/components/shell";
import { Shortcuts } from "@/components/shortcuts";
import { openQuestion, Verdicts } from "@/components/verdicts";
import { decisionState, openAd } from "@/lib/data/actions";
import { filesOf, getVersion, keptWarnings, sentVersion } from "@/lib/derive";
import { diffWords } from "@/lib/text";
import type { Version } from "@/lib/types";

export function Changes() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data } = useApp();
  const ad = data?.ads[id];
  const after = data && ad ? sentVersion(data, ad) : undefined;
  const before = data && ad && ad.version > 1 ? getVersion(data, id, ad.version - 1) : undefined;
  const open = ad?.status === "waiting" && !ad.pending;
  const unread = Boolean(open && after && !after.openedAt);
  useEffect(() => {
    if (unread) openAd(id);
  }, [unread, id]);
  const decision = useDecision(open ? ad : undefined, {
    onDecided: () => router.push("/review"),
    onUndo: () => router.push(`/review/ads/${id}/changes`),
  });

  if (!data || !ad || !after || !before)
    return (
      <Shell side="reviewer" title="Compare versions">
        {data && <MissingAd ad={ad} back={ad && open ? `/review?ad=${id}` : "/review"} label="Go to reviewing" />}
      </Shell>
    );

  const { earlier, mine, notFixed } = decisionState(data, ad);
  const parts = diffWords(before.words, after.words);
  const question = openQuestion(earlier);
  const title = notFixed ? "Not everything is fixed" : question ? question.title : earlier.some((c) => c.kept) ? "Every comment is settled" : "Everything you asked for is fixed";
  const kept = keptWarnings(after).length;
  const sub = question
    ? question.sub
    : notFixed || mine.length
      ? "Send it back with your comments."
      : kept
        ? `The marketer kept ${kept} ${kept === 1 ? "warning" : "warnings"} from the automatic check.`
        : "The automatic check found nothing new.";

  const side = (v: Version, label: string, which: "before" | "after") => {
    const about = partsOf(ad, v.words, filesOf(data, v));
    return (
    <div>
      <h2 className="heading">
        {label} (version {v.number})
      </h2>
      {about && <PartLabel>{about.file}</PartLabel>}
      {filesOf(data, v).map((f) => (
        <FilePicture key={f.id} file={f} />
      ))}
      {about && <PartLabel>{about.words}</PartLabel>}
      {v.words && (
        <p className="cp-ad-words app-lines">
          <DiffText parts={parts} side={which} />
        </p>
      )}
    </div>
    );
  };

  return (
    <Shell
      side="reviewer"
      title={ad.name}
      bar={
        open ? (
          <>
            <div>
              <b>{title}</b>
              <p className="cp-small cp-muted">{sub}</p>
            </div>
            <DecisionButtons data={data} ad={ad} decision={decision} strict />
          </>
        ) : undefined
      }
    >
      <Shortcuts list={decision.shortcuts} />
      <ReasonDialogs data={data} ad={open ? ad : undefined} decision={decision} />
      <div className="app-top">
        <div>
          <h1 className="title">{ad.name}</h1>
          <AdMeta ad={ad} version from />
        </div>
        <div className="cp-row">
          <HistoryButton ad={ad} />
          <Link className="cp-btn" href={open ? `/review?ad=${id}` : "/review"}>
            Back to reviewing
          </Link>
        </div>
      </div>
      <div className="cp-compare" data-stamp>
        {side(before, "Before", "before")}
        {side(after, "After", "after")}
      </div>
      {open && earlier.length > 0 && (
        <section className="cp-card cp-stack">
          <h2 className="heading">What you asked for</h2>
          <Verdicts comments={earlier} />
        </section>
      )}
    </Shell>
  );
}
