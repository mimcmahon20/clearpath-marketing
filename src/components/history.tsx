"use client";

import { Check, Clock, History as HistoryIcon, Pencil, X } from "lucide-react";
import { useState } from "react";
import { filesOf, getVersion, history, sameFiles, type HistoryRow } from "@/lib/derive";
import type { Ad, Data, Version } from "@/lib/types";
import { FilePicture } from "./ad-view";
import { useApp } from "./app-state";
import { Dialog } from "./dialog";
import { BeforeAfter } from "./parts";

/** Draws the line from one dot to the next: straight down, and out to the right for requested changes. */
export function Lines({ to, next, from }: { from: "main" | "side"; to: "main" | "side"; next?: boolean }) {
  return (
    <svg className={`cp-lines${next ? " is-next" : ""}`} viewBox="0 0 88 100" preserveAspectRatio="none" aria-hidden>
      <path d="M18 0V100" />
      {from === "main" && to === "side" && <path d="M18 0C18 50 66 50 66 100" />}
      {from === "side" && to === "main" && <path d="M66 0C66 50 18 50 18 100" />}
    </svg>
  );
}

function Dot({ row, status }: { row: HistoryRow; status: Ad["status"] }) {
  if (row.kind === "sent") return <span className="cp-node">{row.mark}</span>;
  if (row.kind === "changes") return <span className="cp-node is-changes">{row.mark}</span>;
  if (row.kind === "approved")
    return (
      <span className="cp-node is-approved">
        <Check className="cp-i" aria-hidden />
      </span>
    );
  if (row.kind === "rejected")
    return (
      <span className="cp-node is-rejected">
        <X className="cp-i" aria-hidden />
      </span>
    );
  const Icon = status === "changes" ? Pencil : Clock;
  return (
    <span className="cp-node is-now">
      <Icon className="cp-i" aria-hidden />
    </span>
  );
}

export function VersionHistory({ ad }: { ad: Ad }) {
  const { data, now } = useApp();
  const [shown, setShown] = useState<number | null>(null);
  if (!data) return null;
  const rows = history(data, ad, now);
  const side = (r: HistoryRow) => (r.kind === "changes" ? "side" : "main");
  return (
    <ol className="cp-history">
      {rows.map((r, i) => {
        const next = rows[i + 1];
        const before = r.compare ? getVersion(data, ad.id, r.compare - 1) : undefined;
        const after = r.compare ? getVersion(data, ad.id, r.compare) : undefined;
        return (
          <li key={r.id}>
            {next && <Lines from={side(r)} to={side(next)} next={next.kind === "now"} />}
            <Dot row={r} status={ad.status} />
            <b className={r.kind === "approved" ? "is-approved" : r.kind === "rejected" ? "is-rejected" : undefined}>{r.title}</b>
            <span className="cp-muted">{r.detail}</span>
            {before && after && (
              <>
                <br />
                <button type="button" className="app-link" aria-expanded={shown === r.compare} onClick={() => setShown(shown === r.compare ? null : r.compare!)}>
                  {shown === r.compare ? "Hide what changed" : "See what changed"}
                </button>
                {shown === r.compare && <WhatChanged data={data} before={before} after={after} />}
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The words and the pictures of two versions, wherever they differ. */
function WhatChanged({ data, before, after }: { data: Data; before: Version; after: Version }) {
  const pictures = [before, after].map((v) => ({ version: v, files: filesOf(data, v) }));
  const swapped = !sameFiles(pictures[0].files, pictures[1].files);
  const reworded = before.words !== after.words;
  if (!swapped && !reworded) return <p className="cp-muted">Nothing changed. The words and files are the same.</p>;
  return (
    <div className="app-inline-diff cp-stack app-tight">
      {reworded ? <BeforeAfter before={before.words} after={after.words} labels={[`Version ${before.number}`, `Version ${after.number}`]} /> : <p className="cp-muted">The words stayed the same. The image is new.</p>}
      {swapped && (
        <div className="app-pictures">
          {pictures.map(({ version, files }) => (
            <div key={version.id}>
              <p className="cp-small cp-muted">Image in version {version.number}</p>
              {files.length ? files.map((f) => <FilePicture key={f.id} file={f} />) : <p>No image</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HistoryDialog({ ad, onClose }: { ad: Ad | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(ad)} onClose={onClose} title="Version history" sub={ad?.name}>
      {ad && <VersionHistory ad={ad} />}
    </Dialog>
  );
}

export function HistoryButton({ ad }: { ad: Ad }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="cp-btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <HistoryIcon className="cp-i" aria-hidden />
        Version history
      </button>
      <HistoryDialog ad={open ? ad : null} onClose={() => setOpen(false)} />
    </>
  );
}
