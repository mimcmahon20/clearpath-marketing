"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { partnerMessage, partnerOf, type Point } from "@/lib/partner";
import type { Ad } from "@/lib/types";
import { useApp } from "./app-state";
import { CopyWords } from "./copy-words";
import { Dialog } from "./dialog";

/** Partners don't use this app, so someone here passes the feedback on. Shows nothing for ClearPath's own ads. */
export function CopyForPartner({ ad, points, rejected }: { ad: Ad; points: Point[]; /** Why the ad can't run at all. */ rejected?: string }) {
  const { now } = useApp();
  const [open, setOpen] = useState(false);
  const partner = partnerOf(ad);
  if (!partner || (!points.length && !rejected)) return null;
  return (
    <>
      <div>
        <button type="button" className="cp-btn" onClick={() => setOpen(true)}>
          <Copy className="cp-i" aria-hidden />
          Copy for {partner}
        </button>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Copy for ${partner}`} sub="Paste it into an email or message. Change anything you like first.">
        <Message start={partnerMessage(ad, points, now, rejected)} />
      </Dialog>
    </>
  );
}

function Message({ start }: { start: string }) {
  const [text, setText] = useState(start);
  return (
    <div className="cp-stack">
      <textarea className="cp-input app-message" aria-label="Message" rows={14} data-focus value={text} onChange={(e) => setText(e.target.value)} />
      <div>
        <CopyWords words={text} label="Copy the message" main />
      </div>
    </div>
  );
}
