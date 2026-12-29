export type DoneKind = "approved" | "changes" | "rejected" | "skipped";

export const DONE_LABEL: Record<DoneKind, string> = {
  approved: "Approved",
  changes: "Changes requested",
  rejected: "Rejected",
  skipped: "Skipped for now",
};

/** The same Lucide icons as the buttons, as plain paths, because the stamp is drawn outside React. */
export const DONE_PATHS: Record<DoneKind, string[]> = {
  approved: ["M20 6 9 17l-5-5"],
  changes: ["M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"],
  rejected: ["M18 6 6 18", "m6 6 12 12"],
  skipped: ["M21 4v16", "M6.029 4.285A2 2 0 0 0 3 6v12a2 2 0 0 0 3.029 1.715l9.997-5.998a2 2 0 0 0 .003-3.432z"],
};

/** Shows in the message with Undo which decision it is about. */
export const DoneIcon = ({ kind }: { kind: DoneKind }) => (
  <span className="app-done" data-done={kind} aria-hidden>
    <svg className="cp-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {DONE_PATHS[kind].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  </span>
);
