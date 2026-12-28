"use client";

import { Check, ChevronDown, Info, Send } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdView, FoundWords, type Mark } from "@/components/ad-view";
import { COMPLIANCE_EMAIL, useApp } from "@/components/app-state";
import { FindingCard } from "@/components/finding-card";
import { HistoryButton } from "@/components/history";
import { AdMeta } from "@/components/icons";
import { ErrorText, MissingAd, Steps } from "@/components/parts";
import { NextSteps, SentBar } from "@/components/sent";
import { Shell } from "@/components/shell";
import { earnedTip, Key, Shortcuts } from "@/components/shortcuts";
import { useCheck } from "@/components/use-check";
import { useTourStep } from "@/lib/tour/state";
import { MAX_WORDS } from "@/lib/check/shared";
import { readyToSend, sendAd, setFileText, setWords } from "@/lib/data/actions";
import { filesOf, sentVersion, workingVersion } from "@/lib/derive";
import { passedChecks } from "@/lib/rules";
import { TOUR_REASON } from "@/lib/tour/steps";
import { locate } from "@/lib/text";
import type { BasicReason, Finding } from "@/lib/types";

const WHY_BASIC: Record<BasicReason, string> = {
  tour: "For the tour, only our fixed rules read this ad. Claude reads your own ads too.",
  "no-key": "The full check isn’t set up here, so only our fixed rules looked at your ad.",
  limit: "The full check is busy right now, so only our fixed rules looked at your ad.",
  slow: "The full check took too long, so only our fixed rules looked at your ad.",
  offline: "You’re offline, so only our fixed rules looked at your ad.",
  error: "The full check didn’t answer, so only our fixed rules looked at your ad.",
};

export function marksFor(findings: Finding[], texts: Record<string, string>, include: (f: Finding) => boolean, numbered = true): Mark[] {
  return findings.flatMap((f, i) => {
    const at = include(f) && texts[f.source] ? locate(texts[f.source], f.quote) : null;
    return at ? [{ source: f.source, ...at, ...(numbered && { n: i + 1 }) }] : [];
  });
}

export function CheckScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, say } = useApp();
  const { busy, run } = useCheck(id);
  const [draft, setDraft] = useState<string | null>(null);
  const touring = useTourStep() === "keep";

  const ad = data?.ads[id];
  const working = data && ad ? workingVersion(data, ad) : undefined;
  const sent = ad?.status === "waiting";
  const version = sent ? sentVersion(data!, ad) : working;
  const unchecked = Boolean(working && !working.check);

  useEffect(() => {
    if (unchecked) void run();
  }, [unchecked, run]);

  const lost = data && !version;
  useEffect(() => {
    if (lost && ad?.status === "changes") router.replace(`/marketer/ads/${id}/fix`);
  }, [lost, ad, id, router]);

  if (!data || !ad || !version)
    return (
      <Shell side="marketer" title="Automatic check">
        {lost && ad?.status !== "changes" && <MissingAd ad={ad} back={ad ? `/marketer?tab=${ad.status}` : "/marketer"} label="Go to my submissions" />}
      </Shell>
    );

  const files = filesOf(data, version);
  const texts: Record<string, string> = { words: version.words, ...Object.fromEntries(files.map((f) => [f.id, f.text])) };
  const { findings, check } = version;
  const product = ad.product ?? "other";
  const left = findings.filter((f) => !f.answer).length;
  const first = !check && !findings.length;
  const ready = readyToSend(version) && draft === null && !busy;
  const again = ad.version > 1 || ad.status === "changes";

  const send = () => {
    if (!ready || !sendAd(id)) return;
    const tip = earnedTip("send") ? " Next time, press Ctrl or ⌘ and Enter." : "";
    say(`[Mocked] Email sent to ${COMPLIANCE_EMAIL}.${tip}`, true);
    window.scrollTo({ top: 0 });
  };
  const saveWords = () => {
    const words = draft!.trim();
    if ((!words && !files.length) || words.length > MAX_WORDS) return;
    setWords(id, words);
    setDraft(null);
  };

  const title = sent
    ? "Sent to compliance"
    : first || (busy && !left)
      ? "Checking your ad"
      : left
        ? `We found ${left}${left < findings.length ? " more" : ""} ${left === 1 ? "thing" : "things"} to look at`
        : "Ready to send";
  const barTitle = first || (busy && !left)
    ? "Checking your ad"
    : draft !== null
      ? "Save your words before you send"
      : left
        ? `${findings.length - left} of ${findings.length} answered. Answer ${left === findings.length ? (left === 1 ? "it" : "all of them") : left === 1 ? "the last one" : `the other ${left}`} to send.`
        : findings.length
          ? `${findings.length === 1 ? "The one finding is" : `All ${findings.length}`} answered`
          : "Nothing to fix";

  return (
    <Shell
      side="marketer"
      title={title}
      bar={
        sent ? (
          <SentBar />
        ) : (
          <>
            <div>
              <b role="status">{barTitle}</b>
              <p className="cp-small cp-muted">This check gives advice. A person in compliance always decides.</p>
            </div>
            <Link className="cp-btn" href={again ? `/marketer/ads/${id}/fix` : `/marketer/new?ad=${id}`}>
              Back to edit
            </Link>
            <button type="button" className={`cp-btn${ready ? " cp-btn-main" : ""}`} disabled={!ready} data-tour="send" onClick={send} title="Ctrl or ⌘ + Enter">
              <Send className="cp-i" aria-hidden />
              {again ? `Send version ${version.number}` : "Send to compliance"}
            </button>
          </>
        )
      }
    >
      {!sent && <Shortcuts list={[{ key: "enter", label: "Send to compliance", run: draft === null ? send : saveWords, whileTyping: true }]} />}
      {!again && <Steps now={sent ? 4 : 2} />}
      <div className="app-top">
        <div>
          <h1 className="title">{again && sent ? ad.name : title}</h1>
          <AdMeta ad={ad} name={!again || !sent} />
          {again && sent && (
            <p className="app-status">
              <span className="cp-status is-sent">
                <Send className="cp-i" aria-hidden />
                Sent to compliance
              </span>
            </p>
          )}
        </div>
        {again && <HistoryButton ad={ad} />}
      </div>
      <div className="app-cols">
        <div className="app-stay" style={{ flex: "9 1 400px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">Your ad{again ? ` (version ${version.number})` : ""}</h2>
            <AdView
              ad={ad}
              words={version.words}
              files={files}
              marks={sent ? [] : marksFor(findings, texts, (f) => !f.answer)}
              slot={
                draft !== null ? (
                  <>
                    <label className="cp-field">
                      <span className="cp-legend">Edit the words</span>
                      <textarea className="cp-input app-words" rows={5} autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
                    </label>
                    {draft.length > MAX_WORDS && <ErrorText>That’s more than {MAX_WORDS.toLocaleString("en-US")} characters.</ErrorText>}
                    <div className="cp-row">
                      <button type="button" className="cp-btn" onClick={saveWords}>
                        Save the words
                        <Key>⌘↵</Key>
                      </button>
                      <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setDraft(null)}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : undefined
              }
            />
            {!sent && draft === null && (
              <div>
                <button type="button" className="cp-btn" disabled={busy} onClick={() => setDraft(version.words)}>
                  {version.words ? "Edit the words" : "Add words"}
                </button>
              </div>
            )}
            {!sent && files.map((f) => <FoundWords key={f.id} file={f} onCorrect={(text) => setFileText(id, f.id, text)} />)}
          </section>
        </div>
        <div style={{ flex: "11 1 440px" }}>
          {sent ? (
            <NextSteps ad={ad} version={version} />
          ) : first ? (
            <section className="cp-card app-checking" role="status">
              <span className="cp-spin" aria-hidden />
              <div>
                <b>Reading your ad</b>
                <p className="cp-muted">{files.some((f) => f.readBy === null) ? "This takes a little longer with an image." : "This takes a few seconds."}</p>
              </div>
            </section>
          ) : (
            <>
              {busy && (
                <p className="app-checking" role="status">
                  <span className="cp-spin" aria-hidden />
                  <b>Checking the new version</b>
                </p>
              )}
              {!busy && check?.mode === "basic" && (
                <div className="app-note">
                  <Info className="cp-i" aria-hidden />
                  <p>
                    {WHY_BASIC[check.reason ?? "error"]}{" "}
                    {check.reason !== "no-key" && check.reason !== "tour" && (
                      <button type="button" className="app-link" onClick={() => void run()}>
                        Try the full check again
                      </button>
                    )}
                  </p>
                </div>
              )}
              {findings.map((f, i) => (
                <FindingCard
                  key={touring && !f.answer ? `${f.id}:tour` : f.id}
                  tourReason={touring ? TOUR_REASON : undefined}
                  adId={id}
                  finding={f}
                  n={i + 1}
                  product={product}
                  text={texts[f.source] ?? ""}
                  file={files.find((x) => x.id === f.source)}
                  others={findings}
                  busy={busy || draft !== null}
                />
              ))}
              {check && <Passed list={passedChecks(product, findings.filter((f) => !f.answer || f.answer.kind === "kept"))} other={findings.length > 0} />}
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}

function Passed({ list, other }: { list: string[]; other: boolean }) {
  if (!list.length) return null;
  return (
    <details className="cp-finding">
      <summary>
        <b>
          {list.length} {other ? "other " : ""}
          {list.length === 1 ? "check" : "checks"} passed
        </b>
        <ChevronDown className="cp-i" aria-hidden />
      </summary>
      {/* The list sits in its own box: lists have no padding of their own here. */}
      <div className="cp-finding-body">
        <ul className="cp-stack app-tight">
          {list.map((text) => (
            <li key={text} className="cp-status is-approved app-passed">
              <Check className="cp-i" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
