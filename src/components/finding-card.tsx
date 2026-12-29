"use client";

import { Check, ChevronDown, Flag } from "lucide-react";
import { useState } from "react";
import { answerFinding, reopenFinding, swapFile, takeFix } from "@/lib/data/actions";
import { fillFix, stillThere } from "@/lib/rules";
import type { AdFile, Finding, FixValues, Product } from "@/lib/types";
import { FileDrop } from "./file-drop";
import { FixedImage } from "./fixed-image";
import { NumberField } from "./number-field";
import { BeforeAfter, ErrorText, Field } from "./parts";

interface Props {
  adId: string;
  finding: Finding;
  n: number;
  product: Product;
  /** The ad's words, or the words in the file this finding is about. */
  text: string;
  others: Finding[];
  file?: AdFile;
  busy: boolean;
  /** Opens the box for a reason with this already typed, for the guided tour. */
  tourReason?: string;
}

export function FindingCard(props: Props) {
  return props.finding.answer ? <Answered {...props} /> : <Open {...props} />;
}

const Why = ({ finding }: { finding: Finding }) => (
  <p className="cp-why">
    <b>Why:</b> {finding.why}
  </p>
);

function Open({ adId, finding, n, product, text, others, file, busy, tourReason }: Props) {
  const [mode, setMode] = useState<"asking" | "keeping" | "replacing">(tourReason ? "keeping" : "asking");
  const [values, setValues] = useState<FixValues>({});
  const [reason, setReason] = useState(tourReason ?? "");
  const [error, setError] = useState("");
  const { fix } = finding;
  const inFile = finding.source !== "words";
  const after = fix && fillFix(fix, values);

  const to = (next: typeof mode) => {
    setMode(next);
    setError("");
  };
  const replace = (next: AdFile) => {
    to("asking");
    swapFile(adId, finding.source, next);
  };
  const take = () => {
    if (after === null) {
      const missing = fix!.fields.filter((f) => !values[f]?.trim()).length;
      return setError(missing ? "Add the numbers above first." : "Fix the number marked above first.");
    }
    if (!takeFix(adId, finding.id, after)) setError("You’ve changed these words, so we can’t swap them for you. Choose “I fixed it myself”.");
  };
  const own = () => {
    if (stillThere(finding, product, text, others)) setError(`“${finding.quote}” still needs fixing in your ad. Edit the words first.`);
    else answerFinding(adId, finding.id, { kind: "own" });
  };
  const keep = () => {
    if (!reason.trim()) return setError("Type a reason, so the reviewer knows why.");
    answerFinding(adId, finding.id, { kind: "kept", reason: reason.trim() });
  };

  return (
    <section className="cp-finding is-open" aria-label={`Finding ${n}`} data-tour={`finding-${n}`}>
      <div className="cp-finding-body">
        <h2 className="heading">
          {n}. {finding.title}
        </h2>
        {fix && after !== null ? (
          <BeforeAfter before={fix.before} after={after} labels={["Before", "After (suggested)"]} />
        ) : (
          <div className="cp-diff">
            <div>
              <h3>Before</h3>
              <p className="cp-quote">{fix?.before ?? finding.quote}</p>
            </div>
            {fix && (
              <div>
                <h3>After (suggested)</h3>
                <p>Your words, with the {fix.fields.length === 1 ? "number" : "numbers"} you add here.</p>
              </div>
            )}
          </div>
        )}
        {fix && !inFile && fix.fields.length > 0 && (
          <div>
            <div className="app-numbers">
              {fix.fields.map((f) => (
                <NumberField key={f} field={f} value={values[f] ?? ""} onChange={(v) => (setValues((now) => ({ ...now, [f]: v })), setError(""))} />
              ))}
            </div>
            <p className="cp-small cp-muted app-under">Take {fix.fields.length === 1 ? "this" : "these"} from the official terms.</p>
          </div>
        )}
        <Why finding={finding} />
        {finding.also?.length ? <p className="cp-small cp-muted">A file with this ad says this too, so it needs the same fix.</p> : null}
        {mode === "keeping" ? (
          <div className={tourReason ? "tour-spot" : "app-plain"} data-tour="reason">
            <Field label="Why are you keeping yours?" hint="The reviewer will see this." error={error}>
              {(p) => <input {...p} className="cp-input" type="text" autoFocus={!tourReason} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.metaKey && !e.ctrlKey && keep()} />}
            </Field>
            <div className="cp-actions">
              <button type="button" className="cp-btn" data-tour="save-reason" onClick={keep}>
                Save my reason
              </button>
              <button type="button" className="cp-btn cp-btn-quiet" onClick={() => to("asking")}>
                Cancel
              </button>
            </div>
          </div>
        ) : mode === "replacing" ? (
          <>
            <FileDrop text="Drop the new file here, or" onAdd={([f]) => replace(f)} />
            <FixedImage file={file} onUse={replace} />
            <div>
              <button type="button" className="cp-btn cp-btn-quiet" onClick={() => to("asking")}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            {error && <ErrorText>{error}</ErrorText>}
            <div className="cp-actions">
              {inFile ? (
                <button type="button" className="cp-btn" disabled={busy} onClick={() => to("replacing")}>
                  Replace the {file?.kind === "pdf" ? "PDF" : file?.kind === "script" ? "script" : "image"}
                </button>
              ) : (
                <>
                  {fix && (
                    <button type="button" className="cp-btn" disabled={busy} data-tour="use-fix" onClick={take}>
                      {fix.after ? "Use this fix" : "Take them out"}
                    </button>
                  )}
                  <button type="button" className="cp-btn" disabled={busy} onClick={own}>
                    I fixed it myself
                  </button>
                </>
              )}
              <button type="button" className="cp-btn cp-btn-quiet" disabled={busy} onClick={() => to("keeping")}>
                Keep mine and say why
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Answered({ adId, finding, n, text, file, busy }: Props) {
  const answer = finding.answer!;
  const kept = answer.kind === "kept";
  const Icon = kept ? Flag : Check;
  // Nothing to take back: the words are gone from the file.
  const swapped = finding.source !== "words" && answer.kind === "own";
  return (
    <details className="cp-finding">
      <summary>
        <span className={`cp-status ${kept ? "is-changes" : "is-approved"}`}>
          <Icon className="cp-i" aria-hidden />
          {kept ? "Kept yours" : answer.kind === "own" ? "Fixed by you" : "Fixed"}
        </span>
        <b>
          {n}. {finding.title}
        </b>
        <ChevronDown className="cp-i" aria-hidden />
      </summary>
      <div className="cp-finding-body">
        {kept ? (
          <>
            <div className="cp-diff">
              <div>
                <h3>Kept as it was</h3>
                <p className="cp-quote">{finding.quote}</p>
              </div>
            </div>
            <p className="cp-why">
              <b>Your reason:</b> {answer.reason}
            </p>
          </>
        ) : answer.kind === "fixed" ? (
          <>
            <BeforeAfter before={finding.fix?.before ?? finding.quote} after={answer.after} />
            <Why finding={finding} />
          </>
        ) : (
          <div className="cp-diff">
            <div>
              <h3>Before</h3>
              <p className="cp-quote">
                <del>{finding.quote}</del>
              </p>
            </div>
            <div>
              <h3>Your ad now</h3>
              {swapped ? <p>{file ? "These words are gone from the file." : "You took this file out."}</p> : <p className="cp-quote app-lines">{text}</p>}
            </div>
          </div>
        )}
        {!swapped && (
          <div>
            <button type="button" className="cp-btn" disabled={busy} onClick={() => reopenFinding(adId, finding.id)}>
              Change my answer
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
