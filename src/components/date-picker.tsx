"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { addDays, addMonths, fromDay, longDay, toDay } from "@/lib/dates";

const NAMES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** Dates are picked, never typed. Past days are off, and weeks start on Sunday. */
export function DatePicker({ value, onPick, labelledBy, invalid }: { value: string; onPick: (day: string) => void; labelledBy: string; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const today = toDay(new Date());
  const [at, setAt] = useState(value || today);
  const [below, setBelow] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!open || !moveFocus.current) return;
    moveFocus.current = false;
    box.current?.querySelector<HTMLButtonElement>(`[data-day="${at}"]`)?.focus({ preventScroll: true });
  }, [open, at]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = () => {
    moveFocus.current = true;
    setAt(value && value > today ? value : today);
    const top = button.current?.getBoundingClientRect().top ?? 0;
    setBelow(top < 440);
    setOpen(true);
  };
  const shut = (focus: boolean) => {
    setOpen(false);
    if (focus) button.current?.focus({ preventScroll: true });
  };
  const go = (day: string, focus: boolean) => {
    moveFocus.current = focus;
    setAt(day < today ? today : day);
  };
  const key = (e: KeyboardEvent) => {
    if (!open) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (e.key === "Escape") {
      e.preventDefault();
      shut(true);
    } else if (step) {
      e.preventDefault();
      go(addDays(at, step), true);
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      go(addMonths(at, e.key === "PageUp" ? -1 : 1), true);
    }
  };

  const first = at.slice(0, 8) + "01";
  const lead = fromDay(first).getDay();
  const count = Number(addDays(addMonths(first, 1), -1).slice(8));
  const month = fromDay(first).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <div
      className="app-date"
      ref={box}
      onKeyDown={key}
      onBlur={(e) => {
        // Turning the page takes the focused day away, which also looks like leaving but goes nowhere.
        if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) shut(false);
      }}
      // Safari doesn't focus a clicked button, so a press inside must not count as leaving.
      onMouseDown={(e) => open && e.preventDefault()}
    >
      <button
        type="button"
        ref={button}
        id={`${labelledBy}b`}
        className="cp-select-btn app-date-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-labelledby={`${labelledBy} ${labelledBy}b`}
        data-invalid={invalid || undefined}
        onClick={() => (open ? shut(true) : show())}
      >
        <span className={value ? undefined : "cp-muted"}>{value ? longDay(value) : "Choose a date"}</span>
        <Calendar className="cp-i" aria-hidden />
      </button>
      {open && (
        <div className={`app-cal${below ? " is-below" : ""}`} role="dialog" aria-label="Choose a launch date">
          <div className="app-cal-top">
            <button type="button" className="app-cal-nav" aria-label="Previous month" disabled={first <= today} onClick={() => go(addMonths(at, -1), false)}>
              <ChevronLeft className="cp-i" aria-hidden />
            </button>
            <b aria-live="polite">{month}</b>
            <button type="button" className="app-cal-nav" aria-label="Next month" onClick={() => go(addMonths(at, 1), false)}>
              <ChevronRight className="cp-i" aria-hidden />
            </button>
          </div>
          <div className="app-cal-grid is-names" aria-hidden>
            {NAMES.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div className="app-cal-grid">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`x${i}`} />
            ))}
            {Array.from({ length: count }, (_, i) => {
              const day = addDays(first, i);
              const label = fromDay(day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
              return (
                <button
                  key={day}
                  type="button"
                  data-day={day}
                  className={`app-cal-day${day === value ? " is-on" : ""}${day === today ? " is-today" : ""}`}
                  aria-label={day === today ? `${label}, today` : label}
                  aria-pressed={day === value}
                  tabIndex={day === at ? 0 : -1}
                  disabled={day < today}
                  onClick={() => {
                    onPick(day);
                    shut(true);
                  }}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
