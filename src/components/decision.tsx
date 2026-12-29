"use client";

import { Check, Flag, X } from "lucide-react";
import { useState, type MouseEvent } from "react";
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
  const [rejecting, setRejecting] = useState(false);

  const make = (kind: Kind, clicked: boolean, reason?: string) => {
    if (!ad) return;
    // A second press of the same key or button must not decide the next ad. A rejection is typed first, so it can't slip.
    if (kind !== "rejected" && justDecided(store.getSnapshot().data!, Date.now())) return say("This is the next ad, so your second press did nothing.");
    if (kind !== "approved") before?.();
    const { data } = store.getSnapshot();
    const state = decisionState(data!, data!.ads[ad.id]);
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
    setRejecting(false);
    stampAd(kind);
    onDecided();
  };

  const shortcuts: Shortcut[] = [
    { key: "a", label: "Approve", run: () => make("approved", false) },
    { key: "r", label: "Request changes", run: () => make("changes", false) },
    { key: "x", label: "Reject", run: () => ad && setRejecting(true) },
    {
      key: "z",
      label: "Undo",
      run: () => {
        undo?.undo();
        clearUndo();
      },
    },
  ];
  return { make, rejecting, setRejecting, shortcuts };
}

type Decision = ReturnType<typeof useDecision>;

export function DecisionButtons({ data, ad, decision, strict }: { data: Data; ad: Ad; decision: Decision; strict?: boolean }) {
  const { canApprove, canAsk } = decisionState(data, ad);
  const on = data.settings.shortcuts;
  const clicked = (e: MouseEvent) => e.detail > 0;
  return (
    <>
      <button type="button" className="cp-btn cp-btn-reject app-decide" onClick={() => decision.setRejecting(true)}>
        <X className="cp-i" aria-hidden />
        Reject
        {on && <Key>X</Key>}
      </button>
      <button type="button" className={`cp-btn app-decide${canAsk ? " cp-btn-main" : ""}`} disabled={strict && !canAsk} data-tour="request-changes" onClick={(e) => decision.make("changes", clicked(e))}>
        <Flag className="cp-i" aria-hidden />
        Request changes
        {on && <Key>R</Key>}
      </button>
      <button type="button" className={`cp-btn app-decide${canApprove && !canAsk ? " cp-btn-main" : ""}`} disabled={!canApprove} onClick={(e) => decision.make("approved", clicked(e))}>
        <Check className="cp-i" aria-hidden />
        Approve
        {on && <Key>A</Key>}
      </button>
    </>
  );
}

export function RejectDialog({ data, ad, decision }: { data: Data; ad: Ad | undefined; decision: Decision }) {
  const state = ad && decisionState(data, ad);
  const comments = state ? state.mine.length + state.notFixed : 0;
  return (
    <Dialog open={Boolean(ad) && decision.rejecting} onClose={() => decision.setRejecting(false)} title="Why can’t this ad run?" sub={ad?.name}>
      <RejectForm comments={comments} onReject={(reason, clicked) => decision.make("rejected", clicked, reason)} />
    </Dialog>
  );
}

function RejectForm({ comments, onReject }: { comments: number; onReject: (reason: string, clicked: boolean) => void }) {
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const send = (clicked: boolean) => (reason.trim() ? onReject(reason, clicked) : setTried(true));
  return (
    <div className="cp-stack">
      <Field label="Your reason" hint={comments ? `The marketer will see this and your ${comments === 1 ? "comment" : `${comments} comments`}.` : "The marketer will see this."} error={tried && !reason.trim() ? "Type a reason, so the marketer knows what to do." : undefined}>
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
        <button type="button" className="cp-btn cp-btn-reject" onClick={(e) => send(e.detail > 0)}>
          Reject this ad
          <Key>⌘↵</Key>
        </button>
      </div>
    </div>
  );
}
