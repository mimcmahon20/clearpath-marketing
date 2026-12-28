"use client";
/* eslint-disable @next/next/no-img-element -- these are the marketer's own files, held in the browser */

import { ChevronDown, FileText, Info } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { wordsLabel } from "@/lib/labels";
import { shownIn } from "@/lib/text";
import type { Ad, AdFile, SourceId } from "@/lib/types";

export interface Mark {
  source: SourceId;
  start: number;
  end: number;
  n?: number;
  /** New words since the last version, instead of words that need a look. */
  fresh?: boolean;
}

/** Ad words with some of them marked. Where marks overlap, the earlier one in the list wins. */
export function MarkedText({ text, marks }: { text: string; marks: Mark[] }) {
  const kept: Mark[] = [];
  for (const m of marks) if (m.end > m.start && !kept.some((k) => m.start < k.end && k.start < m.end)) kept.push(m);
  kept.sort((a, b) => a.start - b.start);
  const out: ReactNode[] = [];
  let at = 0;
  const words = (from: number, to: number) => (
    <span key={`t${from}`} data-start={from}>
      {text.slice(from, to)}
    </span>
  );
  for (const m of kept) {
    if (m.start > at) out.push(words(at, m.start));
    out.push(
      m.fresh ? (
        <ins key={m.start}>{words(m.start, m.end)}</ins>
      ) : (
        <mark key={m.start} className="cp-mark">
          {words(m.start, m.end)}
          {m.n && <sup>{m.n}</sup>}
        </mark>
      ),
    );
    at = m.end;
  }
  if (at < text.length) out.push(words(at, text.length));
  return <>{out}</>;
}

/** The marked lines of a picture. The picture itself shows the rest. */
function MarkedLines({ text, marks }: { text: string; marks: Mark[] }) {
  let at = 0;
  const lines = text.split("\n").map((line) => {
    const start = at;
    at += line.length + 1;
    return { line, start, marks: marks.filter((m) => m.start < start + line.length && m.end > start) };
  });
  return lines
    .filter((l) => l.marks.length)
    .map((l) => (
      <Fragment key={l.start}>
        <MarkedText text={l.line} marks={l.marks.map((m) => ({ ...m, start: Math.max(0, m.start - l.start), end: Math.min(l.line.length, m.end - l.start) }))} />
        {"\n"}
      </Fragment>
    ));
}

// One address per file for as long as the page is open. A file's contents never change under one id.
const urls = new Map<string, string>();

export function fileUrl(file: AdFile): string | null {
  if (file.src) return file.src;
  const picture = file.preview ?? (file.kind === "image" ? file.blob : undefined);
  if (!picture) return null;
  let url = urls.get(file.id);
  if (!url) urls.set(file.id, (url = URL.createObjectURL(picture)));
  return url;
}

export const whatFile = (file: AdFile) => (file.kind === "image" ? "image" : file.kind === "pdf" ? "PDF" : "script");

export function FilePicture({ file, onClick }: { file: AdFile; onClick?: () => void }) {
  const url = fileUrl(file);
  const said = file.text.replace(/\s*\n\s*/g, ". ");
  if (!url)
    return (
      <p className="app-file">
        <FileText className="cp-i" aria-hidden />
        <b>{file.name}</b>
      </p>
    );
  const img = <img src={url} alt={said ? `Ad ${whatFile(file)} with the words: ${said}` : `Ad ${whatFile(file)}`} />;
  return onClick ? (
    <button type="button" className="app-picture" onClick={onClick} aria-label={`Comment on the ${whatFile(file)}${said ? `, which says: ${said}` : ""}`}>
      {img}
    </button>
  ) : (
    <div className="app-picture">{img}</div>
  );
}

/** Says what the image and the words are to each other, so nobody has to wonder why they differ. */
export function partsOf(ad: Pick<Ad, "placement">, words: string, files: AdFile[]) {
  const seen = files.filter((f) => f.kind !== "script");
  if (!words.trim() || !seen.length) return null;
  const what = seen.length > 1 ? "files" : whatFile(seen[0]);
  // Until something has read the file, we can't tell.
  if (seen.some((f) => f.readBy === null)) return { file: `The ${what}`, words: "The words", note: null };
  const shown = shownIn(words, seen.map((f) => f.text).join("\n"));
  if (shown === "all") return { file: "The whole ad", words: `The words in the ${what}`, note: null };
  // The browser's own reader misses words, so it can't say that some are missing.
  const unsure = seen.some((f) => f.readBy === "browser");
  // A post often repeats its image's headline.
  const partly = shown === "some" && ad.placement !== "social";
  return {
    file: `The ${what}`,
    words: unsure || partly ? "The ad’s words" : wordsLabel(ad.placement).replace("image", what),
    note: partly && !unsure ? `The ${what} ${seen.length > 1 ? "show" : "shows"} some of these words, but not all. If it should match the text, it needs replacing.` : null,
  };
}

export const PartNote = ({ children }: { children: ReactNode }) => (
  <div className="app-note">
    <Info className="cp-i" aria-hidden />
    <p>{children}</p>
  </div>
);

export const PartLabel = ({ children }: { children: ReactNode }) => <p className="cp-small cp-muted app-part">{children}</p>;

/** One ad as a borrower would see it: its files, then its words. */
export function AdView({ ad, words, files, marks = [], onPicture, wordsRef, slot }: { ad: Pick<Ad, "placement">; words: string; files: AdFile[]; marks?: Mark[]; onPicture?: () => void; wordsRef?: (el: HTMLElement | null) => void; slot?: ReactNode }) {
  const parts = partsOf(ad, words, files);
  return (
    <>
      {files.map((f, i) => {
        const mine = marks.filter((m) => m.source === f.id);
        return (
          <Fragment key={f.id}>
            {parts && i === 0 && <PartLabel>{parts.file}</PartLabel>}
            <FilePicture file={f} onClick={onPicture} />
            {(mine.length > 0 || f.kind === "script") && f.text && (
              <p className="cp-quote app-lines">
                {f.kind === "script" ? <MarkedText text={f.text} marks={mine} /> : <MarkedLines text={f.text} marks={mine} />}
              </p>
            )}
          </Fragment>
        );
      })}
      {parts && !slot && <PartLabel>{parts.words}</PartLabel>}
      {slot ??
        (words && (
          <p className="cp-ad-words app-lines" ref={wordsRef}>
            <MarkedText text={words} marks={marks.filter((m) => m.source === "words")} />
          </p>
        ))}
      {parts?.note && !slot && <PartNote>{parts.note}</PartNote>}
    </>
  );
}

/** What we read in a file, with a way to put it right. */
export function FoundWords({ file, onCorrect }: { file: AdFile; onCorrect?: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (file.readBy === null || file.kind === "script") return null;
  return (
    <details className="cp-finding">
      <summary>
        <b>Words we found in the {whatFile(file)}</b>
        <ChevronDown className="cp-i" aria-hidden />
      </summary>
      <div className="cp-finding-body">
        {draft === null ? (
          <>
            {file.text ? <p className="cp-quote app-lines">{file.text}</p> : <p className="cp-muted">We didn’t find any words.</p>}
            {onCorrect && (
              <div>
                <button type="button" className="cp-btn" onClick={() => setDraft(file.text)}>
                  Correct these words
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <label className="cp-field">
              <span className="cp-small cp-muted">Type exactly what the {whatFile(file)} says.</span>
              <textarea className="cp-input app-words" rows={4} value={draft} aria-label={`Words in the ${whatFile(file)}`} onChange={(e) => setDraft(e.target.value)} />
            </label>
            <div className="cp-row">
              <button
                type="button"
                className="cp-btn"
                onClick={() => {
                  onCorrect?.(draft.trim());
                  setDraft(null);
                }}
              >
                Save the words
              </button>
              <button type="button" className="cp-btn cp-btn-quiet" onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
