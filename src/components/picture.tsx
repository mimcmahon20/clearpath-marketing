"use client";
/* eslint-disable @next/next/no-img-element -- these are the marketer's own files, held in the browser */

import { Maximize2, MessageSquarePlus, ZoomIn, ZoomOut } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { AdFile } from "@/lib/types";
import { Dialog } from "./dialog";

/** A file's picture. Pressing it shows it as large as the screen allows, and pressing it again zooms in. */
export function Picture({ file, url, alt, small, onComment }: { file: AdFile; url: string; alt: string; small?: boolean; onComment?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={`app-picture${small ? " is-small" : ""}`} aria-haspopup="dialog" onClick={() => setOpen(true)} aria-label={`See it larger: ${alt}`}>
        <img src={url} alt="" />
        <span className="app-larger" aria-hidden>
          <Maximize2 className="cp-i" />
        </span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={file.kind === "pdf" ? "First page of the PDF" : "Image"} sub={file.name} full>
        <Large url={url} alt={alt} onComment={onComment} />
      </Dialog>
    </>
  );
}

function Large({ url, alt, onComment }: { url: string; alt: string; onComment?: () => void }) {
  const [ratio, setRatio] = useState(1.5);
  /** The point of the picture to keep in the middle, from 0 to 1 each way. Null while all of it shows. */
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !zoom) return;
    el.scrollTo({ left: zoom.x * el.scrollWidth - el.clientWidth / 2, top: zoom.y * el.scrollHeight - el.clientHeight / 2, behavior: "instant" });
  }, [zoom]);
  const middle = { x: 0.5, y: 0.5 };

  return (
    <>
      <div ref={box} className="app-large">
        <button
          type="button"
          className={zoom ? "is-zoomed" : undefined}
          style={{ "--ratio": ratio } as CSSProperties}
          aria-label={`${zoom ? "Zoom out" : "Zoom in"}: ${alt}`}
          onClick={(e) => {
            if (zoom) return setZoom(null);
            const r = e.currentTarget.getBoundingClientRect();
            // A key press has no point to zoom in on.
            setZoom(e.detail ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } : middle);
          }}
        >
          <img src={url} alt="" onLoad={(e) => e.currentTarget.naturalHeight && setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
        </button>
      </div>
      <div className="app-large-foot">
        <button type="button" className="cp-btn" onClick={() => setZoom(zoom ? null : middle)}>
          {zoom ? <ZoomOut className="cp-i" aria-hidden /> : <ZoomIn className="cp-i" aria-hidden />}
          {zoom ? "Zoom out" : "Zoom in"}
        </button>
        {onComment && (
          <button
            type="button"
            className="cp-btn"
            onClick={(e) => {
              // Closed first, so the comment box can take the focus.
              e.currentTarget.closest("dialog")?.close();
              onComment();
            }}
          >
            <MessageSquarePlus className="cp-i" aria-hidden />
            Comment on the image
          </button>
        )}
      </div>
    </>
  );
}
