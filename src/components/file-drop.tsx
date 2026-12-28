"use client";

import { Upload } from "lucide-react";
import { useId, useRef, useState } from "react";
import { newId } from "@/lib/data/actions";
import { ACCEPT, FileProblem, readUpload } from "@/lib/files";
import type { AdFile } from "@/lib/types";
import { ErrorText } from "./parts";

/** Drop a file or choose one. It hands over files that opened, and says plainly why one didn't. */
export function FileDrop({ onAdd, room = 1, text = "Drop an image, PDF or script here, or", hint }: { onAdd: (files: AdFile[]) => void; room?: number; text?: string; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  const take = async (list: FileList | null) => {
    if (!list?.length || busy) return;
    const chosen = [...list];
    const errors = chosen.length > room ? [`You can add ${room === 1 ? "one file here" : `${room} more files`}. The rest were left out.`] : [];
    setBusy(true);
    const ready: AdFile[] = [];
    for (const file of chosen.slice(0, room)) {
      try {
        ready.push(await readUpload(newId(), file));
      } catch (e) {
        errors.push(e instanceof FileProblem ? e.message : `We couldn’t open “${file.name}”.`);
      }
    }
    setBusy(false);
    setProblems(errors);
    if (input.current) input.current.value = "";
    if (ready.length) onAdd(ready);
  };

  return (
    <>
      <div
        className={`cp-drop${over ? " is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files);
        }}
        aria-busy={busy}
      >
        {busy ? <span className="cp-spin" aria-hidden /> : <Upload className="cp-i" aria-hidden />}
        {busy ? (
          <div role="status">Opening your file</div>
        ) : (
          <div>
            {text}{" "}
            <button type="button" className="app-link" onClick={() => input.current?.click()}>
              choose a file
            </button>
          </div>
        )}
        {hint && <span className="cp-small cp-muted">{hint}</span>}
        <label className="app-hidden" htmlFor={id}>
          Add a file
        </label>
        <input ref={input} id={id} className="app-hidden" type="file" tabIndex={-1} accept={ACCEPT} multiple={room > 1} onChange={(e) => void take(e.target.files)} />
      </div>
      {problems.map((p) => (
        <ErrorText key={p}>{p}</ErrorText>
      ))}
    </>
  );
}
