"use client";

import { Send } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AdView, FilePicture, PartLabel, PartNote, partsOf, whatFile } from "@/components/ad-view";
import { COMPLIANCE_EMAIL, useApp } from "@/components/app-state";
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
import { markFixed, newId, readyToSend, replyTo, sendAd, setWords, startNextVersion, swapFile } from "@/lib/data/actions";
import { store } from "@/lib/data/store";
import { commentsOn, filesOf, getVersion, sentVersion, workingVersion } from "@/lib/derive";
import { cleanValue, paymentTerms } from "@/lib/rules";
import { squash } from "@/lib/text";
import type { AdFile, Comment } from "@/lib/types";

const sameFile = (a: AdFile, b: AdFile) => a.name === b.name && a.size === b.size && a.src === b.src;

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
  const fixed = comments.filter((c) => c.markedFixed).length;
  const left = comments.length - fixed;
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
  const count = !comments.length ? "Ready to send" : left ? `${fixed} of ${comments.length} fixed. Fix ${fixed ? (left === 1 ? "the other one" : `the other ${left}`) : comments.length === 1 ? "it" : comments.length === 2 ? "both" : "them all"} to send.` : comments.length === 1 ? "Comment fixed" : comments.length === 2 ? "Both comments fixed" : `All ${comments.length} comments fixed`;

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
              <div>
                {comments.map((c, i) => (
                  <Asked key={c.id} comment={c} n={i + 1} words={version.words} busy={busy} onWords={(w) => setWords(id, w)} onBad={setBadNumbers} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Asked({ comment, n, words, busy, onWords, onBad }: { comment: Comment; n: number; words: string; busy: boolean; onWords: (words: string) => void; onBad: (bad: boolean) => void }) {
  const [reply, setReply] = useState<string | null>(null);
  const terms = useMemo(() => paymentTerms(words), [words]);
  // A comment on a payment gets the two numbers it needs, and they go straight into the ad.
  const onPayment = terms !== null && comment.anchor.kind === "words" && squash(comment.anchor.quote).includes(squash(terms.quote).replace(/^(just|only) /, ""));
  const send = () => {
    if (!reply?.trim()) return;
    replyTo(comment.id, reply);
    setReply(null);
  };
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
      <div className="cp-row app-fixed">
        <label className="cp-choice">
          <input type="checkbox" checked={comment.markedFixed} disabled={busy} onChange={(e) => markFixed(comment.id, e.target.checked)} />
          <span data-t="I fixed this">I fixed this</span>
        </label>
        {reply === null && (
          <button type="button" className="cp-btn cp-btn-quiet" aria-label={`Reply to comment ${n}`} onClick={() => setReply("")}>
            Reply
          </button>
        )}
      </div>
      {reply !== null && (
        <div className="cp-stack app-tight">
          <Field label="Your reply">{(p) => <input {...p} className="cp-input" type="text" autoFocus maxLength={500} value={reply} onChange={(e) => setReply(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.metaKey && !e.ctrlKey && send()} />}</Field>
          <div className="cp-row">
            <button type="button" className="cp-btn" onClick={send}>
              Send reply
            </button>
            <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setReply(null)}>
              Cancel
            </button>
          </div>
        </div>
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
