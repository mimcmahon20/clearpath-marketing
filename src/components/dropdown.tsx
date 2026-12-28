"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export function Dropdown<T extends string>({ label, options, value, onPick, end }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void; end?: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const chosen = Math.max(0, options.findIndex(([k]) => k === value));
  const [at, setAt] = useState(chosen);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", when: 0 });

  useEffect(() => {
    if (open) list.current?.children[at]?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  const show = () => {
    setAt(chosen);
    setOpen(true);
  };
  const pick = (i: number) => {
    onPick(options[i][0]);
    setOpen(false);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      if (open) setAt((at + step + options.length) % options.length);
      else show();
    } else if (!open) return;
    else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(at);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setAt(e.key === "Home" ? 0 : options.length - 1);
    } else if (e.key.length === 1) {
      const now = e.timeStamp;
      typed.current = { text: (now - typed.current.when < 600 ? typed.current.text : "") + e.key.toLowerCase(), when: now };
      const i = options.findIndex(([, l]) => l.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setAt(i);
    }
  };

  return (
    <div className="cp-select">
      <button
        type="button"
        className="cp-select-btn"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label}: ${options[chosen][1]}`}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={key}
        onBlur={() => setOpen(false)}
      >
        <span className="cp-select-by">{label}</span>
        <span>{options[chosen][1]}</span>
        <ChevronDown className="cp-i" aria-hidden />
      </button>
      <ul className={`cp-menu${end ? " is-end" : ""}`} role="listbox" id={id} aria-label={label} hidden={!open} ref={list}>
        {options.map(([k, text], i) => (
          <li
            key={k}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === chosen}
            className={i === at ? "is-active" : undefined}
            onMouseEnter={() => setAt(i)}
            // Pressing must not blur the button first, or the menu closes before the pick.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pick(i)}
          >
            <Check className="cp-i" aria-hidden />
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
