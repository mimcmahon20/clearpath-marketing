"use client";

import { Check, Columns2, Flag, Info, MessageSquarePlus, SkipForward } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AdView, FoundWords, type Mark } from "@/components/ad-view";
import { useApp } from "@/components/app-state";
import { DecisionButtons, ReasonDialogs, useDecision } from "@/components/decision";
import type { DoneKind } from "@/components/decision-kinds";
import { HistoryButton } from "@/components/history";
import { AdMeta } from "@/components/icons";
import { BeforeAfter, DiffText, Empty, ErrorText, Field } from "@/components/parts";
import { Passed } from "@/components/passed";
import { pickedWords } from "@/components/pick-words";
import { Shell } from "@/components/shell";
import { earnedTip, Key, Shortcuts } from "@/components/shortcuts";
import { stampAd, unstampAd } from "@/components/stamp";
import { openQuestion, Verdicts, Where } from "@/components/verdicts";
import { addComment, askForFix, decisionState, openAd, removeComment, setSkipped, skipAd } from "@/lib/data/actions";
import { filesOf, getVersion, keptWarnings, reviewQueue, sameFiles, sentVersion, whyShown } from "@/lib/derive";
import { withBlanks } from "@/lib/partner";
import { passedChecks } from "@/lib/rules";
import { diffWords, locate } from "@/lib/text";
import { useTourStep } from "@/lib/tour/state";
import type { Ad, AdFile, Comment, Data, Finding, Version } from "@/lib/types";

const SAVED = ["Put the loan terms right next to the payment.", "Please use the current logo.", "Don’t promise approval. Say “see if you prequalify”."];

type Anchor = Comment["anchor"];
type Composer = { mode: "closed" } | { mode: "saved" } | { mode: "writing"; anchor: Anchor; text: string };

export function Review() {
  const wanted = useSearchParams().get("ad");
  // A link to another ad starts fresh on that ad.
  return <ReviewQueue key={wanted ?? ""} wanted={wanted} />;
}

function ReviewQueue({ wanted }: { wanted: string | null }) {
  const { data, now, offerUndo } = useApp();
  const touring = useTourStep() !== null;
  const router = useRouter();
  const [at, setAt] = useState(wanted);
  const [moved, setMoved] = useState(false);

  const queue = data ? reviewQueue(data, now) : [];
  // Stay on the same ad while someone reads it, even when a more urgent one comes in.
  const ad = queue.find((a) => a.id === at) ?? queue[0];
  if (data && (ad?.id ?? null) !== at) setAt(ad?.id ?? null);

  const top = () => window.scrollTo({ top: 0 });
  const go = (id: string | null) => {
    setMoved(true);
    setAt(id);
    if (wanted) router.replace("/review", { scroll: false });
    top();
  };
  const back = (id: string, kind: DoneKind) => {
    unstampAd(kind);
    router.replace(`/review?ad=${id}`, { scroll: false });
    setAt(id);
    top();
  };

  const skip = (clicked: boolean) => {
    if (!data || !ad || queue.length < 2) return;
    const before = data.settings.skipped;
    const { id, name } = ad;
    skipAd(id);
    offerUndo({
      kind: "skipped",
      text: `Skipped ${name} for now`,
      tip: clicked && earnedTip("skip") ? "Next time, press S" : undefined,
      undo: () => {
        setSkipped(before);
        back(id, "skipped");
      },
    });
    stampAd("skipped");
    go(queue.find((a) => a.id !== id)!.id);
  };

  if (!data) return <Shell side="reviewer" title="Review ads">{null}</Shell>;
  if (!ad)
    return (
      <Shell side="reviewer" title="Review ads">
        <Shortcutless />
        <Empty level="h1" title="You’re all caught up" text="New ads open here as soon as they arrive.">
          <Link className="cp-btn" href="/review/library">
            See past decisions
          </Link>
        </Empty>
      </Shell>
    );
  const place = wanted === ad.id && !(touring && ad === queue[0]) ? "picked" : moved ? "next" : "first";
  return <ReviewOne key={ad.id} data={data} ad={ad} left={queue.length} why={whyShown(data, ad, place, now)} onNext={() => go(null)} onUndo={back} onSkip={skip} />;
}

/** Undo still has its key when the last ad is done. */
function Shortcutless() {
  const { undo, clearUndo } = useApp();
  return (
    <Shortcuts
      list={[
        {
          key: "z",
          label: "Undo",
          run: () => {
            undo?.undo();
            clearUndo();
          },
        },
      ]}
    />
  );
}

function ReviewOne({ data, ad, left, why, onNext, onUndo, onSkip }: { data: Data; ad: Ad; left: number; why: string; onNext: () => void; onUndo: (id: string, kind: DoneKind) => void; onSkip: (clicked: boolean) => void }) {
  const version = sentVersion(data, ad)!;
  const files = filesOf(data, version);
  const { mine, earlier, notFixed } = decisionState(data, ad);
  const step = useTourStep();
  const [chosen, setComposer] = useState<Composer>({ mode: "closed" });
  // The tour opens the saved comments itself, and takes them away again when it ends.
  const composer: Composer = step === "comment" && chosen.mode === "closed" && !mine.length ? { mode: "saved" } : chosen;
  const [need, setNeed] = useState(false);
  const words = useRef<HTMLElement | null>(null);
  const card = useRef<HTMLElement>(null);
  const isNew = !version.openedAt;

  useEffect(() => {
    if (isNew) openAd(ad.id);
  }, [isNew, ad.id]);

  const write = (anchor: Anchor, text = "") => {
    setNeed(false);
    setComposer((c) => ({ mode: "writing", anchor, text: c.mode === "writing" && c.text ? c.text : text }));
    // Where the page is one column, the comment box is far below the ad.
    if (!step) requestAnimationFrame(() => card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const commentOnPicked = () => {
    const picked = pickedWords(words.current, version.words);
    if (!picked) return false;
    window.getSelection()?.removeAllRanges();
    write({ kind: "words", quote: picked.quote, start: picked.start });
    return true;
  };
  const save = () => {
    if (composer.mode !== "writing" || !composer.text.trim()) return;
    addComment(ad.id, composer.anchor, composer.text);
    setComposer({ mode: "closed" });
    setNeed(false);
  };
  const decision = useDecision(ad, {
    before: save,
    onNothingToChange: () => {
      setNeed(true);
      card.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    },
    onDecided: onNext,
    onUndo: (kind) => onUndo(ad.id, kind),
  });

  const old = ad.version > 1 ? getVersion(data, ad.id, ad.version - 1) : ad.renews && data.ads[ad.renews] ? sentVersion(data, data.ads[ad.renews]) : undefined;
  const kept = keptWarnings(version);
  const marks = marksOn(version, old, mine, composer, kept);
  const question = openQuestion(earlier);
  const title = notFixed ? "Not everything is fixed" : (question?.title ?? "Can this ad run?");
  const sub = question ? question.sub : notFixed ? "Send it back with your comments." : undefined;

  return (
    <Shell
      side="reviewer"
      title={ad.name}
      bar={
        <>
          <div>
            <b>{title}</b>
            {sub && <p className="cp-small cp-muted">{sub}</p>}
          </div>
          <DecisionButtons data={data} ad={ad} decision={decision} />
        </>
      }
    >
      <Shortcuts
        list={[
          ...decision.shortcuts.slice(0, 3),
          { key: "c", label: "Comment on the selected words, or on the whole ad", run: () => commentOnPicked() || write({ kind: "ad" }) },
          { key: "s", label: "Skip for now", run: () => onSkip(false) },
          decision.shortcuts[3],
          { key: "enter", label: "Add the comment you’re writing", run: save, whileTyping: true },
        ]}
      />
      <ReasonDialogs data={data} ad={ad} decision={decision} />
      <div className="cp-left app-left" data-tour="top">
        <span role="status">
          {left} {left === 1 ? "ad" : "ads"} left to review
        </span>
        <Link href="/review/all">See all ads</Link>
      </div>
      <div className="app-top" data-tour="top">
        <div>
          <h1 className="title">{ad.name}</h1>
          <AdMeta ad={ad} version from />
          <p className="app-status app-with-icon"><Info className="cp-i" aria-hidden /><span>{why}</span></p>
        </div>
        <div className="cp-row">
          <HistoryButton ad={ad} />
          {left > 1 && (
            <button type="button" className="cp-btn" onClick={(e) => onSkip(e.detail > 0)}>
              <SkipForward className="cp-i" aria-hidden />
              Skip for now
              {data.settings.shortcuts && <Key>S</Key>}
            </button>
          )}
        </div>
      </div>
      <div className="app-cols">
        <div className="app-stay" style={{ flex: "3 1 440px" }}>
          <section className="cp-card cp-stack" aria-label="The ad" data-tour="ad" data-stamp onMouseUp={() => setTimeout(commentOnPicked)}>
            <AdView ad={ad} words={version.words} files={files} marks={marks} onCommentPicture={() => write({ kind: "image" })} wordsRef={(el) => void (words.current = el)} />
            {pictured(files) ? (
              <div className="app-on-picture">
                {version.words && <p className="cp-small cp-muted">Select any words to comment on them.</p>}
                <button type="button" className="cp-btn" onClick={() => write({ kind: "image" })}>
                  <MessageSquarePlus className="cp-i" aria-hidden />
                  Comment on the image
                </button>
              </div>
            ) : (
              <p className="cp-small cp-muted">Select any words to comment.</p>
            )}
            {files.map((f) => (
              <FoundWords key={f.id} file={f} />
            ))}
          </section>
        </div>
        <div style={{ flex: "2 1 380px" }}>
          {old && <Changed ad={ad} old={old} version={version} data={data} />}
          {earlier.length > 0 && (
            <section className="cp-card cp-stack">
              <h2 className="heading">What you asked for</h2>
              <Verdicts comments={earlier} />
            </section>
          )}
          <CheckCard ad={ad} version={version} kept={kept} mine={mine} />
          <section className="cp-card cp-stack" data-tour="comments" ref={card}>
            <h2 className="heading">Your comments</h2>
            {mine.length > 0 ? (
              <div>
                {mine.map((c, i) => (
                  <article key={c.id} className="cp-comment">
                    <span className="cp-num">{i + 1}</span>
                    <Where comment={c} />
                    <p>{c.text}</p>
                    <div>
                      <button type="button" className="app-link" aria-label={`Remove comment ${i + 1}`} onClick={() => removeComment(c.id)}>
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              composer.mode === "closed" && !need && <p className="cp-muted">None yet.</p>
            )}
            {need && <ErrorText>Say what to change first. Add at least one comment.</ErrorText>}
            {composer.mode === "closed" && (
              <div className="cp-row">
                <button type="button" className="cp-btn" onClick={() => write({ kind: "ad" })}>
                  <MessageSquarePlus className="cp-i" aria-hidden />
                  Write a comment
                  {data.settings.shortcuts && <Key>C</Key>}
                </button>
                <button type="button" className="cp-btn" onClick={() => setComposer({ mode: "saved" })}>
                  Use a saved comment
                </button>
              </div>
            )}
            {composer.mode === "saved" && (
              <div className="cp-stack app-tight">
                <b>Saved comments</b>
                {SAVED.map((text, i) => (
                  <button key={text} type="button" data-tour={i ? undefined : "saved"} className="cp-btn app-saved" onClick={() => write({ kind: "ad" }, text)}>
                    {text}
                  </button>
                ))}
                <div>
                  <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setComposer({ mode: "closed" })}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {composer.mode === "writing" && (
              <div className="cp-stack app-tight">
                {composer.anchor.kind === "words" && <p className="cp-quote">“{composer.anchor.quote}”</p>}
                {composer.anchor.kind === "image" && <p className="cp-muted">On the image</p>}
                <Field label="Your comment">
                  {(p) => <textarea {...p} className="cp-input" rows={3} autoFocus={!step} maxLength={1000} value={composer.text} onChange={(e) => setComposer({ ...composer, text: e.target.value })} />}
                </Field>
                <div className="cp-row">
                  <button type="button" className="cp-btn" disabled={!composer.text.trim()} data-tour="add-comment" onClick={save}>
                    Add comment
                    {data.settings.shortcuts && <Key>⌘↵</Key>}
                  </button>
                  <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setComposer({ mode: "closed" })}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </Shell>
  );
}

const pictured = (files: AdFile[]) => files.some((f) => f.kind !== "script");

function marksOn(version: Version, old: Version | undefined, mine: Comment[], composer: Composer, kept: Finding[]): Mark[] {
  const marks: Mark[] = [];
  const on = (anchor: Anchor, n: number) => {
    if (anchor.kind === "words") marks.push({ source: "words", start: anchor.start, end: anchor.start + anchor.quote.length, n });
  };
  mine.forEach((c, i) => on(c.anchor, i + 1));
  if (composer.mode === "writing") on(composer.anchor, mine.length + 1);
  for (const f of kept) {
    const text = f.source === "words" ? version.words : null;
    const at = text && locate(text, f.quote);
    if (at) marks.push({ source: "words", ...at });
  }
  if (old) {
    let at = 0;
    for (const part of diffWords(old.words, version.words)) {
      if (part.kind === "out") continue;
      const lead = part.text.length - part.text.trimStart().length;
      if (part.kind === "in") marks.push({ source: "words", start: at + lead, end: at + part.text.trimEnd().length, fresh: true });
      at += part.text.length;
    }
  }
  return marks;
}

function Changed({ ad, old, version, data }: { ad: Ad; old: Version; version: Version; data: Data }) {
  const swapped = !sameFiles(filesOf(data, old), filesOf(data, version));
  const resent = ad.version > 1;
  return (
    <section className="cp-card cp-stack" data-tour="changed">
      <h2 className="heading">{resent ? "What changed" : "What changed since it was approved"}</h2>
      {old.words === version.words ? (
        <p>{swapped ? "The words stayed the same." : "Nothing changed. The words and files are the same."}</p>
      ) : (
        <BeforeAfter before={old.words} after={version.words} labels={resent ? [`Before (version ${old.number})`, `Now (version ${version.number})`] : ["Approved before", "Now"]} />
      )}
      {swapped && <p>The image is new.</p>}
      {resent && (
        <div>
          <Link className="cp-btn" href={`/review/ads/${ad.id}/changes`}>
            <Columns2 className="cp-i" aria-hidden />
            See both versions
          </Link>
        </div>
      )}
    </section>
  );
}

function CheckCard({ ad, version, kept, mine }: { ad: Ad; version: Version; kept: Finding[]; mine: Comment[] }) {
  const fixed = version.findings.length - kept.length;
  return (
    <section className="cp-card cp-stack">
      {kept.length ? (
        <span className="cp-status is-changes" data-tour="kept">
          <Flag className="cp-i" aria-hidden />
          The marketer kept {kept.length} {kept.length === 1 ? "warning" : "warnings"}
        </span>
      ) : (
        <span className="cp-status is-approved">
          <Check className="cp-i" aria-hidden />
          {fixed ? "The automatic check has nothing left to fix" : "The automatic check found nothing"}
        </span>
      )}
      {kept.map((f, i) => (
        <div key={f.id} className="cp-stack app-tight app-warning">
          <div data-tour={i ? undefined : "kept"}>
          <p>
            <b>{f.title}</b>
          </p>
          <p className="cp-quote">“{f.quote}”</p>
          {f.answer?.kind === "kept" && (
            <p className="cp-why">
              <b>Marketer’s reason:</b> {f.answer.reason}
            </p>
          )}
          </div>
          <p className="cp-why">
            <b>Why it matters:</b> {f.why}
          </p>
          {f.fix && (
            <div className="app-rewrite">
              <p className="cp-small cp-muted">Suggested rewrite</p>
              {f.fix.after ? (
                <p className="cp-quote">
                  <DiffText parts={diffWords(f.fix.before, withBlanks(f.fix.after))} side="after" />
                </p>
              ) : (
                <p>Take these words out.</p>
              )}
            </div>
          )}
          <div role="status">
            {mine.some((c) => c.finding === f.id) ? (
              <p className="cp-status is-sent">
                <Check className="cp-i" aria-hidden />
                Added to your comments
              </p>
            ) : (
              <button type="button" className="cp-btn" aria-label={`Ask for this fix: ${f.title}`} onClick={() => askForFix(ad.id, f)}>
                <Flag className="cp-i" aria-hidden />
                Ask for this fix
              </button>
            )}
          </div>
        </div>
      ))}
      {fixed > 0 && (
        <p className="cp-small cp-muted">
          The marketer fixed {fixed} {kept.length ? "other " : ""}
          {fixed === 1 ? "thing" : "things"} before sending.
        </p>
      )}
      {version.check && <Passed list={passedChecks(ad.product ?? "other", kept)} other={kept.length > 0} />}
      {version.check?.mode === "basic" && <p className="cp-small cp-muted">Only our fixed rules looked at this ad.</p>}
    </section>
  );
}
