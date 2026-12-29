"use client";

import { Check, Flag, X } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";
import { decide, decisionState, undoDecision } from "@/lib/data/actions";
import { store } from "@/lib/data/store";
import { justDecided } from "@/lib/derive";
import type { Ad, Data } from "@/lib/types";
import { useApp } from "./app-state";
import type { DoneKind } from "./decision-kinds";
import { Dialog } from "./dialog";
import { Field } from "./parts";
import { stampAd } from "./stamp";
import { earnedTip, Key, type Shortcut } from "./shortcuts";

type Kind = Exclude<DoneKind, "skipped">;

const DONE: Record<Kind, (name: string) => string> = {
  approved: (n) => `Approved ${n}`,
  changes: (n) => `Asked for changes to ${n}`,
  rejected: (n) => `Rejected ${n}`,
};
const KEYS: Record<Kind, string> = { approved: "A", changes: "R", rejected: "X" };

interface Options {
  /** Puts away an unfinished comment first, so it isn't lost. */
  before?: () => void;
  /** Called when changes are asked for without saying which. */
  onNothingToChange?: () => void;
  onDecided: () => void;
  onUndo: (kind: Kind) => void;
}

/** The three decisions, their keys, and the message with Undo that follows. */
export function useDecision(ad: Ad | undefined, { before, onNothingToChange, onDecided, onUndo }: Options) {
  const { offerUndo, undo, clearUndo, say } = useApp();
  /** The decision whose reason is being typed. */
  const [asking, setAsking] = useState<"approved" | "rejected" | null>(null);

  const make = (kind: Kind, clicked: boolean, reason?: string) => {
    if (!ad) return;
    // A second press of the same key or button must not decide the next ad. A typed reason comes first where one is needed, so that can't slip.
    if (!reason && justDecided(store.getSnapshot().data!, Date.now())) return say("This is the next ad, so your second press did nothing.");
    if (kind !== "approved") before?.();
    const { data } = store.getSnapshot();
    const state = decisionState(data!, data!.ads[ad.id]);
    if (kind === "approved" && state.canApprove && state.warnings.length && !reason) return setAsking("approved");
    if (!decide(ad.id, kind, reason)) {
      if (kind === "changes" && !state.canAsk) onNothingToChange?.();
      return;
    }
    const unsent = kind === "approved" && state.mine.length > 0;
    const tip = clicked && earnedTip(kind) ? `Next time, press ${KEYS[kind]}` : undefined;
    offerUndo({
      adId: ad.id,
      kind,
      text: DONE[kind](ad.name),
      tip: unsent ? `Your ${state.mine.length === 1 ? "comment wasn’t" : "comments weren’t"} sent.` : tip,
      undo: () => {
        if (undoDecision(ad.id)) onUndo(kind);
      },
    });
    setAsking(null);
    stampAd(kind);
    onDecided();
  };

  const shortcuts: Shortcut[] = [
    { key: "a", label: "Approve", run: () => make("approved", false) },
    { key: "r", label: "Request changes", run: () => make("changes", false) },
    { key: "x", label: "Reject", run: () => ad && setAsking("rejected") },
    {
      key: "z",
      label: "Undo",
      run: () => {
        undo?.undo();
        clearUndo();
      },
    },
  ];
  return { make, asking, setAsking, shortcuts };
}

type Decision = ReturnType<typeof useDecision>;

export function DecisionButtons({ data, ad, decision, strict }: { data: Data; ad: Ad; decision: Decision; strict?: boolean }) {
  const { canApprove, canAsk, warnings } = decisionState(data, ad);
  const on = data.settings.shortcuts;
  const clicked = (e: MouseEvent) => e.detail > 0;
  return (
    <>
      <button type="button" className="cp-btn cp-btn-reject app-decide" onClick={() => decision.setAsking("rejected")}>
        <X className="cp-i" aria-hidden />
        Reject
        {on && <Key>X</Key>}
      </button>
      <button type="button" className={`cp-btn app-decide${canAsk ? " cp-btn-main" : ""}`} disabled={strict && !canAsk} data-tour="request-changes" onClick={(e) => decision.make("changes", clicked(e))}>
        <Flag className="cp-i" aria-hidden />
        Request changes
        {on && <Key>R</Key>}
      </button>
      <button type="button" className={`cp-btn app-decide${canApprove && !canAsk && !warnings.length ? " cp-btn-main" : ""}`} disabled={!canApprove} onClick={(e) => decision.make("approved", clicked(e))}>
        <Check className="cp-i" aria-hidden />
        Approve
        {on && <Key>A</Key>}
      </button>
    </>
  );
}

/** Asks for the reason behind a rejection, or behind an approval over an open warning. */
export function ReasonDialogs({ data, ad, decision }: { data: Data; ad: Ad | undefined; decision: Decision }) {
  if (!ad) return null;
  const { mine, notFixed, warnings } = decisionState(data, ad);
  const comments = mine.length + notFixed;
  const close = () => decision.setAsking(null);
  return (
    <>
      <Dialog open={decision.asking === "rejected"} onClose={close} title="Why can’t this ad run?" sub={ad.name}>
        <ReasonForm
          hint={comments ? `The marketer will see this and your ${comments === 1 ? "comment" : `${comments} comments`}.` : "The marketer will see this."}
          missing="Type a reason, so the marketer knows what to do."
          onSend={(reason, clicked) => decision.make("rejected", clicked, reason)}
          button={{ look: "cp-btn-reject", label: "Reject this ad" }}
        />
      </Dialog>
      <Dialog open={decision.asking === "approved"} onClose={close} title="Why is this OK to run?" sub={ad.name}>
        <ReasonForm
          hint="Kept in the approval record. The marketer sees it too."
          missing="Type a reason, so the record shows why."
          onSend={(reason, clicked) => decision.make("approved", clicked, reason)}
          button={{ look: "cp-btn-main", label: "Approve with this reason" }}
          onCancel={close}
        >
          <div className="cp-status is-changes app-open-warnings">
            <Flag className="cp-i" aria-hidden />
            {warnings.length === 1 ? (
              <span>1 warning is still open: {warnings[0].title}</span>
            ) : (
              <div>
                {warnings.length} warnings are still open:
                <ul>
                  {warnings.map((f) => (
                    <li key={f.id}>{f.title}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </ReasonForm>
      </Dialog>
    </>
  );
}

interface FormProps {
  hint: string;
  missing: string;
  button: { look: string; label: string };
  onSend: (reason: string, clicked: boolean) => void;
  onCancel?: () => void;
  children?: ReactNode;
}

function ReasonForm({ hint, missing, button, onSend, onCancel, children }: FormProps) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const send = (clicked: boolean) => (reason.trim() ? onSend(reason, clicked) : setTried(true));
  return (
    <div className="cp-stack">
      {children}
      <Field label="Your reason" hint={hint} error={tried && !reason.trim() ? missing : undefined}>
        {(p) => (
          <textarea
            {...p}
            className="cp-input"
            rows={3}
            data-focus
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                send(false);
              }
            }}
          />
        )}
      </Field>
      <div className="cp-row">
        <button type="button" className={`cp-btn ${button.look}`} onClick={(e) => send(e.detail > 0)}>
          {button.label}
          <Key>⌘↵</Key>
        </button>
        {onCancel && (
          <button type="button" className="cp-btn cp-btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
