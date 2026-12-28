"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { countClick, setShortcuts } from "@/lib/data/actions";
import { useApp } from "./app-state";
import { Dialog } from "./dialog";

/** A small key label. Hidden on touch screens, where there is no key to press. */
export const Key = ({ children }: { children: ReactNode }) => (
  <kbd className="app-key" aria-hidden>
    {children}
  </kbd>
);

/** Counts a click on something that has a key. True once, when it is time to mention the key. Touch screens have none. */
export const earnedTip = (action: string) => window.matchMedia("(hover: hover)").matches && countClick(action);

export interface Shortcut {
  key: string;
  label: string;
  run: () => void;
  /** Works while typing too, such as Cmd or Ctrl with Enter. */
  whileTyping?: boolean;
}

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el instanceof HTMLInputElement && !/^(radio|checkbox|button|submit)$/.test(el.type)));

/** Listens for this page's keys and shows the list of them when someone presses "?". */
export function Shortcuts({ list }: { list: Shortcut[] }) {
  const { data } = useApp();
  const on = data?.settings.shortcuts ?? false;
  const [open, setOpen] = useState(false);
  const latest = useRef({ list, on });
  useEffect(() => {
    latest.current = { list, on };
  });

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || document.querySelector("dialog[open]")) return;
      const send = (e.metaKey || e.ctrlKey) && e.key === "Enter";
      // Enter by itself belongs to whatever has focus.
      if (!send && (e.key === "Enter" || e.metaKey || e.ctrlKey || e.altKey)) return;
      const inField = typing(e.target);
      if (e.key === "?" && !inField) {
        e.preventDefault();
        setOpen(true);
        return;
      }
      if (!latest.current.on) return;
      const name = send ? "enter" : e.key.toLowerCase();
      const hit = latest.current.list.find((s) => s.key === name && (!inField || s.whileTyping));
      if (!hit) return;
      e.preventDefault();
      hit.run();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts">
      <div className="cp-stack">
        <dl className="app-keys">
          {[...list, { key: "?", label: "Show this list" }].map((s) => (
            <div key={s.key}>
              <dt>{s.label}</dt>
              <dd>
                <Key>{s.key === "enter" ? "Ctrl or ⌘ + Enter" : s.key.toUpperCase()}</Key>
              </dd>
            </div>
          ))}
        </dl>
        <label className="cp-choice">
          <input type="checkbox" checked={on} onChange={(e) => setShortcuts(e.target.checked)} />
          <span data-t="Use keyboard shortcuts">Use keyboard shortcuts</span>
        </label>
      </div>
    </Dialog>
  );
}
