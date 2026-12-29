"use client";

import { Info, Send } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AdView, FilePicture, PartLabel, PartNote, partsOf, whatFile } from "@/components/ad-view";
import { COMPLIANCE_EMAIL, useApp } from "@/components/app-state";
import { CopyForPartner } from "@/components/copy-partner";
import { FileDrop } from "@/components/file-drop";
import { FixedImage } from "@/components/fixed-image";
import { HistoryButton } from "@/components/history";
import { AdMeta } from "@/components/icons";
import { Field, MissingAd, StatusLine } from "@/components/parts";
import { NumberField } from "@/components/number-field";
import { NextSteps, SentBar } from "@/components/sent";
import { Shell } from "@/components/shell";
import { Shortcuts } from "@/components/shortcuts";
import { useCheck } from "@/components/use-check";
import { Where } from "@/components/verdicts";
import { MAX_WORDS } from "@/lib/check/shared";
import { isAnswered, keepMine, markFixed, newId, readyToSend, sendAd, setWords, startNextVersion, swapFile } from "@/lib/data/actions";
import { store } from "@/lib/data/store";
import { commentsOn, filesOf, getVersion, sameFile, sameFiles, sentVersion, workingVersion } from "@/lib/derive";
import { fromComment } from "@/lib/partner";
import { cleanValue, paymentTerms } from "@/lib/rules";
import { locate, sentenceAt, squash } from "@/lib/text";
import type { AdFile, Comment } from "@/lib/types";

export function FixScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, say } = useApp();
  const { busy, run } = useCheck(id);
  const [swapping, setSwapping] = useState<string | null>(null);
  const [badNumbers, setBadNumbers] = useState(false);

  const ad = data?.ads[id];
  const start = Boolean(data && ad?.status === "changes" && !workingVersion(data, ad));
  useEffect(() => {
    if (start) startNextVersion(id);
  }, [start, id]);

  const sent = ad?.status === "waiting";
  const version = !data || !ad ? undefined : sent ? sentVersion(data, ad) : workingVersion(data, ad);
  const known = Boolean(ad && (ad.status === "changes" || sent));

  if (!data || !ad || !version)
    return (
      <Shell side="marketer" title="Fix and resend">
        {data && !known && <MissingAd ad={ad} back={ad ? `/marketer?tab=${ad.status}` : "/marketer"} label="Go to my submissions" />}
      </Shell>
    );

  const files = filesOf(data, version);
  const before = filesOf(data, getVersion(data, id, version.number - 1));
  const comments = commentsOn(data, id, version.number - 1).filter((c) => !c.draft);
  const total = comments.length;
  const kept = comments.filter((c) => c.kept?.trim()).length;
  const left = comments.filter((c) => !isAnswered(c)).length;
  const tooLong = version.words.length > MAX_WORDS;
  const ready = !left && !badNumbers && !busy && !tooLong && Boolean(version.words.trim() || files.length);

  const send = async () => {
    if (!ready) return;
    await run();
    const { data: after } = store.getSnapshot();
    const v = after && workingVersion(after, after.ads[id]);
    if (v && readyToSend(v) && sendAd(id)) {
      say(`[Mocked] Email sent to ${COMPLIANCE_EMAIL}`, true);
      window.scrollTo({ top: 0 });
    } else if (v) router.push(`/marketer/ads/${id}/check`);
  };

  const replace = (oldId: string, file: AdFile) => {
    swapFile(id, oldId, file);
    setSwapping(null);
  };

  const n = version.number;
  const parts = partsOf(ad, version.words, files);
  const rest = left < total ? (left === 1 ? "the other one" : `the other ${left}`) : total === 1 ? "it" : total === 2 ? "both" : "them all";
  const count = !total ? "Ready to send" : left ? `${total - left} of ${total} answered. Answer ${rest} to send.` : kept ? `${total} of ${total} answered. You kept ${kept}.` : total === 1 ? "Comment fixed" : total === 2 ? "Both comments fixed" : `All ${total} comments fixed`;
  const old = getVersion(data, id, n - 1)!;
  // A fix leaves a trace: a new image, or different words where the reviewer pointed.
  const looksSame = (c: Comment) => {
    if (c.anchor.kind === "image") return sameFiles(before, files);
    if (c.anchor.kind === "ad") return old.words === version.words && sameFiles(before, files);
    const { start, end } = sentenceAt(old.words, c.anchor.start, c.anchor.start + c.anchor.quote.length);
    return Boolean(locate(version.words, old.words.slice(start, end)));
  };

  return (
    <Shell
      side="marketer"
      title={ad.name}
      bar={
        sent ? (
          <SentBar />
        ) : (
          <>
            <div>
              <b role="status">{busy ? "Running the automatic check" : badNumbers ? "Check the loan numbers before you send." : count}</b>
              <p className="cp-small cp-muted">The automatic check runs again when you send.</p>
            </div>
            <button type="button" className={`cp-btn${ready || busy ? " cp-btn-main" : ""}`} disabled={!ready && !busy} aria-busy={busy} title="Ctrl or ⌘ + Enter" onClick={() => void send()}>
              {busy ? <span className="cp-spin" aria-hidden /> : <Send className="cp-i" aria-hidden />}
              Send version {n}
            </button>
          </>
        )
      }
    >
      {!sent && <Shortcuts list={[{ key: "enter", label: `Send version ${n}`, run: () => void send(), whileTyping: true }]} />}
      <div className="app-top">
        <div>
          <h1 className="title">{ad.name}</h1>
          <AdMeta ad={ad} version />
          <p className="app-status">
            {sent ? (
              <span className="cp-status is-sent">
                <Send className="cp-i" aria-hidden />
                Sent to compliance
              </span>
            ) : (
              <StatusLine status="changes" />
            )}
          </p>
        </div>
        <HistoryButton ad={ad} />
      </div>
      <div className="app-cols">
        <div className="app-stay" style={{ flex: "3 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">Your ad (version {n})</h2>
            {sent ? (
              <AdView ad={ad} words={version.words} files={files} />
            ) : (
              <>
                {parts && <PartLabel>{parts.file}</PartLabel>}
                {files.map((f, i) => {
                  const old = before[i];
                  const changed = old && !sameFile(old, f);
                  return (
                    <div key={f.id} className="cp-stack app-tight">
                      <FilePicture file={f} />
                      {swapping === f.id ? (
                        <>
                          <FileDrop text="Drop the new file here, or" onAdd={([file]) => replace(f.id, file)} />
                          <FixedImage file={f} onUse={(file) => replace(f.id, file)} />
                          <div>
                            <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setSwapping(null)}>
                              Cancel
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="cp-row">
                          <button type="button" className="cp-btn" disabled={busy} onClick={() => setSwapping(f.id)}>
                            Replace the {whatFile(f)}
                          </button>
                          {changed && (
                            <button type="button" className="cp-btn cp-btn-quiet" disabled={busy} onClick={() => swapFile(id, f.id, { ...old, id: newId() })}>
                              Put the old one back
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                {!files.length && (swapping === "new" ? <FileDrop onAdd={([file]) => (swapFile(id, null, file), setSwapping(null))} /> : null)}
                <Field label="Words" hint={parts?.words} error={tooLong ? `The most we can check at once is ${MAX_WORDS.toLocaleString("en-US")} characters.` : undefined}>
                  {(p) => <textarea {...p} className="cp-input app-words" rows={5} disabled={busy} value={version.words} onChange={(e) => setWords(id, e.target.value)} />}
                </Field>
                {parts?.note && <PartNote>{parts.note}</PartNote>}
                {!files.length && swapping === null && (
                  <div>
                    <button type="button" className="cp-btn" onClick={() => setSwapping("new")}>
                      Add an image
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
        <div style={{ flex: "2 1 380px" }}>
          {sent ? (
            <NextSteps ad={ad} version={version} />
          ) : (
            <section className="cp-card cp-stack" data-tour="asked">
              <h2 className="heading">What the reviewer asked for</h2>
              <CopyForPartner ad={ad} points={comments.map(fromComment)} />
              <div>
                {comments.map((c, i) => (
                  <Asked key={c.id} comment={c} n={i + 1} words={version.words} same={looksSame(c)} busy={busy} onWords={(w) => setWords(id, w)} onBad={setBadNumbers} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Asked({ comment, n, words, same, busy, onWords, onBad }: { comment: Comment; n: number; words: string; /** Nothing has changed where this comment points. */ same: boolean; busy: boolean; onWords: (words: string) => void; onBad: (bad: boolean) => void }) {
  const terms = useMemo(() => paymentTerms(words), [words]);
  // A comment on a payment gets the two numbers it needs, and they go straight into the ad.
  const onPayment = terms !== null && comment.anchor.kind === "words" && squash(comment.anchor.quote).includes(squash(terms.quote).replace(/^(just|only) /, ""));
  const keeping = comment.kept !== undefined;
  return (
    <article className="cp-comment">
      <span className="cp-num">{n}</span>
      <Where comment={comment} />
      <p>{comment.text}</p>
      {onPayment && <Terms start={terms} onPut={(m, a) => onWords(terms.put(m, a))} busy={busy} onBad={onBad} />}
      {comment.replies.map((r) => (
        <p key={r.at}>
          <b>You:</b> {r.text}
        </p>
      ))}
      <div className="cp-choices" role="radiogroup" aria-label={`Your answer to comment ${n}`}>
        <label className="cp-choice">
          <input type="radio" name={`answer-${comment.id}`} checked={comment.markedFixed} disabled={busy} onChange={() => markFixed(comment.id)} />
          <span data-t="I fixed this">I fixed this</span>
        </label>
        <label className="cp-choice">
          <input type="radio" name={`answer-${comment.id}`} checked={keeping} disabled={busy} onChange={() => keepMine(comment.id, "")} />
          <span data-t="Keep mine and say why">Keep mine and say why</span>
        </label>
      </div>
      {comment.markedFixed && same && (
        <p className="app-with-icon app-same" role="status">
          <Info className="cp-i" aria-hidden />
          <span>{comment.anchor.kind === "image" ? "The image hasn’t changed yet." : comment.anchor.kind === "words" ? "These words haven’t changed yet." : "Your ad hasn’t changed yet."}</span>
        </p>
      )}
      {keeping && (
        <Field label="Why should it stay?" hint="The reviewer decides after reading this.">
          {(p) => <textarea {...p} className="cp-input" rows={3} autoFocus={!comment.kept} disabled={busy} maxLength={500} value={comment.kept} onChange={(e) => keepMine(comment.id, e.target.value)} />}
        </Field>
      )}
    </article>
  );
}

function Terms({ start, onPut, busy, onBad }: { start: { months: string; apr: string }; onPut: (months: string, apr: string) => void; busy: boolean; onBad: (bad: boolean) => void }) {
  const [months, setMonths] = useState(start.months);
  const [apr, setApr] = useState(start.apr);
  const [seen, setSeen] = useState(start);
  // The words can be edited by hand too, and then the boxes follow them.
  if (seen.months !== start.months || seen.apr !== start.apr) {
    setSeen(start);
    if (cleanValue("months", months) !== start.months) setMonths(start.months);
    if (cleanValue("apr", apr) !== start.apr) setApr(start.apr);
  }
  // Both boxes may stay empty, but what is typed in them must be what the ad says.
  const begun = Boolean(months || apr || start.months);
  const bad = begun && (cleanValue("months", months) === null || cleanValue("apr", apr) === null);
  useEffect(() => {
    onBad(bad);
    return () => onBad(false);
  }, [bad, onBad]);
  const put = (m: string, a: string) => {
    const [cm, ca] = [cleanValue("months", m), cleanValue("apr", a)];
    if (cm && ca) onPut(cm, ca);
  };
  return (
    <>
      <div className="app-numbers">
        <NumberField field="months" disabled={busy} value={months} onChange={(v) => (setMonths(v), put(v, apr))} needed={begun} />
        <NumberField field="apr" disabled={busy} value={apr} onChange={(v) => (setApr(v), put(months, v))} needed={begun} />
      </div>
      <p className="cp-small cp-muted">These go straight into your ad.</p>
    </>
  );
}
