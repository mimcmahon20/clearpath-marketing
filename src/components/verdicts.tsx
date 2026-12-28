"use client";

import { Check } from "lucide-react";
import { setVerdict } from "@/lib/data/actions";
import type { Comment } from "@/lib/types";
import { Field } from "./parts";

export function Where({ comment }: { comment: Comment }) {
  if (comment.anchor.kind === "words") return <p className="cp-quote">“{comment.anchor.quote}”</p>;
  if (comment.anchor.kind === "image") return <p className="cp-muted">On the image</p>;
  return null;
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
          <div className="cp-choices">
            {(
              [
                ["fixed", "Fixed"],
                ["not-fixed", "Not fixed"],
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
