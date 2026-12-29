"use client";

import { Check, Flag } from "lucide-react";
import { setVerdict } from "@/lib/data/actions";
import type { Comment } from "@/lib/types";
import { Field } from "./parts";

export function Where({ comment }: { comment: Comment }) {
  if (comment.anchor.kind === "words") return <p className="cp-quote">“{comment.anchor.quote}”</p>;
  if (comment.anchor.kind === "image") return <p className="cp-muted">On the image</p>;
  return null;
}

/** What the bar asks while some comments have no answer from the reviewer yet. */
export function openQuestion(comments: Comment[]): { title: string; sub: string } | null {
  const open = comments.filter((c) => !c.verdict);
  if (!open.length) return null;
  const kept = open.filter((c) => c.kept).length;
  if (kept === open.length) return { title: kept === 1 ? "Is their reason good enough?" : "Are their reasons good enough?", sub: `Accept ${kept === 1 ? "their reason" : "each reason"}, or say it still needs a fix.` };
  return { title: "Did they fix what you asked for?", sub: kept ? "Answer each comment first." : `Mark ${comments.length === 1 ? "your comment" : "each comment"} as Fixed or Not fixed first.` };
}

/** What the reviewer asked for last time, each to be marked Fixed or Not fixed. */
export function Verdicts({ comments }: { comments: Comment[] }) {
  return (
    <div className="app-asked">
      {comments.map((c, i) => (
        <fieldset key={c.id} className="cp-comment">
          <legend className="app-hidden">
            Comment {i + 1}: {c.text}
          </legend>
          <span className="cp-num" aria-hidden>
            {i + 1}
          </span>
          <div aria-hidden>
            <Where comment={c} />
            <p>{c.text}</p>
          </div>
          {c.replies.map((r) => (
            <p key={r.at}>
              <b>Marketer:</b> {r.text}
            </p>
          ))}
          {c.markedFixed && (
            <p className="cp-status is-sent">
              <Check className="cp-i" aria-hidden />
              Marketer says it’s fixed
            </p>
          )}
          {c.kept && (
            <>
              <p className="cp-status is-changes">
                <Flag className="cp-i" aria-hidden />
                The marketer kept it
              </p>
              <p>
                <b>Their reason:</b> {c.kept}
              </p>
            </>
          )}
          <div className="cp-choices">
            {(
              [
                ["fixed", c.kept ? "Accept their reason" : "Fixed"],
                ["not-fixed", c.kept ? "Still needs a fix" : "Not fixed"],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="cp-choice">
                <input type="radio" name={`verdict-${c.id}`} checked={c.verdict === value} onChange={() => setVerdict(c.id, value)} />
                <span data-t={label}>{label}</span>
              </label>
            ))}
          </div>
          {c.verdict === "not-fixed" && (
            <Field label="What still needs to change?" hint="Leave it empty to send the same comment again.">
              {(p) => <input {...p} className="cp-input" type="text" maxLength={500} value={c.verdictNote} onChange={(e) => setVerdict(c.id, "not-fixed", e.target.value)} />}
            </Field>
          )}
        </fieldset>
      ))}
    </div>
  );
}
