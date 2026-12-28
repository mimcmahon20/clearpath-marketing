"use client";

import { Check, CircleAlert, CircleX, Clock, Flag, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import type { DiffPart } from "@/lib/text";
import { diffWords } from "@/lib/text";
import type { Ad } from "@/lib/types";

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <span className="cp-error" role="alert">
    <CircleAlert className="cp-i" aria-hidden />
    <span>{children}</span>
  </span>
);

/** The red star shows only while the field is still empty. */
export const Need = ({ when }: { when: boolean }) =>
  when ? (
    <>
      {" "}
      <span className="app-need" aria-hidden>
        *
      </span>
    </>
  ) : null;

export function Field({ label, hint, need = false, error, children }: { label: string; hint?: string; need?: boolean; error?: string; children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  const about = [hint && `${id}h`, error && `${id}e`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="cp-field">
      <label htmlFor={id}>
        {label}
        <Need when={need} />
      </label>
      {hint && (
        <span className="cp-small cp-muted" id={`${id}h`}>
          {hint}
        </span>
      )}
      {children({ id, "aria-describedby": about, ...(error && { "aria-invalid": true as const }) })}
      {error && (
        <span id={`${id}e`}>
          <ErrorText>{error}</ErrorText>
        </span>
      )}
    </div>
  );
}

export function Radios<T extends string>({ legend, name, options, value, onPick, need, error, children }: { legend: string; name: string; options: [T, string][]; value: T | null; onPick: (v: T) => void; need: boolean; error?: string; children?: ReactNode }) {
  return (
    <fieldset role="radiogroup" aria-required="true" aria-label={legend}>
      <legend className="cp-legend">
        {legend}
        <Need when={need} />
      </legend>
      <div className="cp-choices">
        {options.map(([key, label]) => (
          <label className="cp-choice" key={key}>
            <input type="radio" name={name} checked={value === key} onChange={() => onPick(key)} />
            <span data-t={label}>{label}</span>
          </label>
        ))}
      </div>
      {children}
      {error && <ErrorText>{error}</ErrorText>}
    </fieldset>
  );
}

const STATUS: Record<Exclude<Ad["status"], "draft">, [LucideIcon, string, string]> = {
  waiting: [Clock, "is-waiting", "With compliance"],
  changes: [Flag, "is-changes", "Changes requested"],
  approved: [Check, "is-approved", "Approved"],
  rejected: [CircleX, "is-rejected", "Rejected"],
};

export function StatusLine({ status, text }: { status: keyof typeof STATUS; text?: string }) {
  const [Icon, cls, label] = STATUS[status];
  return (
    <span className={`cp-status ${cls}`}>
      <Icon className="cp-i" aria-hidden />
      {text ?? label}
    </span>
  );
}

const TRIM = /^(\s*)([\s\S]*?)(\s*)$/;

/** Changed words with their spaces left outside, so underlines start and end on letters. */
export function DiffText({ parts, side }: { parts: DiffPart[]; side: "before" | "after" }) {
  const drop = side === "before" ? "in" : "out";
  return parts
    .filter((p) => p.kind !== drop)
    .map((p, i) => {
      if (p.kind === "same") return <span key={i}>{p.text}</span>;
      const [, lead, text, tail] = TRIM.exec(p.text)!;
      const Tag = side === "before" ? "del" : "ins";
      return (
        <span key={i}>
          {lead}
          {text && <Tag>{text}</Tag>}
          {tail}
        </span>
      );
    });
}

export function BeforeAfter({ before, after, labels = ["Before", "After"] }: { before: string; after: string; labels?: [string, string] }) {
  const parts = diffWords(before, after);
  return (
    <div className="cp-diff">
      <div>
        <h3>{labels[0]}</h3>
        <p className="cp-quote">
          <DiffText parts={parts} side="before" />
        </p>
      </div>
      <div>
        <h3>{labels[1]}</h3>
        {after ? (
          <p className="cp-quote">
            <DiffText parts={parts} side="after" />
          </p>
        ) : (
          <p>These words are taken out.</p>
        )}
      </div>
    </div>
  );
}

const STEPS = ["Add your ad", "Automatic check", "Sent to compliance"];

/** `now` is 1 to 3, or 4 when all three are done. */
export function Steps({ now }: { now: 1 | 2 | 3 | 4 }) {
  return (
    <ol className="cp-steps" aria-label="Steps">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < now;
        const here = n === now;
        return (
          <li key={label} className={`cp-step${done ? " is-done" : here ? " is-now" : ""}`} aria-current={here ? "step" : undefined}>
            <span className="cp-dot">{done ? <Check className="cp-i" aria-hidden /> : n}</span>
            <div>
              <b>{label}</b>
              <small>{done ? "Done" : here ? "You are here" : "Still to do"}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Empty({ title, text, children, level: H = "h2" }: { title: string; text: string; children?: ReactNode; level?: "h1" | "h2" }) {
  return (
    <div className="cp-card cp-empty">
      <H className="heading">{title}</H>
      <p className="cp-muted">{text}</p>
      {children && <div className="cp-actions">{children}</div>}
    </div>
  );
}

/** For links to an ad that is gone, or that has moved on to a step with nothing to do here. */
export function MissingAd({ ad, back, label }: { ad?: Ad; back: string; label: string }) {
  if (ad)
    return (
      <Empty level="h1" title={ad.name} text={ad.status === "approved" ? "This ad was approved. There’s nothing left to do here." : ad.status === "rejected" ? "A reviewer said this ad can’t run." : "There’s nothing to do here yet."}>
        <Link className="cp-btn cp-btn-main" href={back}>
          {label}
        </Link>
      </Empty>
    );
  return (
    <Empty level="h1" title="We can’t find this ad" text="It may have been removed, or the link is from another browser.">
      <Link className="cp-btn cp-btn-main" href={back}>
        {label}
      </Link>
    </Empty>
  );
}
