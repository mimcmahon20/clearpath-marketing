"use client";

import { BookOpenText, ChartColumn, Hand, Keyboard, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { undoDecision } from "@/lib/data/actions";
import { LISTING_ID } from "@/lib/data/seed";
import { store } from "@/lib/data/store";
import { besideCard, blend, boxesOf, clamp, ease, type Box } from "@/lib/tour/layout";
import { endTour, goToStep, opened, startTour, useTour, type StepId, type TourAt, type TourSide } from "@/lib/tour/state";
import { TOURS } from "@/lib/tour/steps";
import type { Data } from "@/lib/types";
import { useApp } from "./app-state";

/** How long a new page shows whole before anything is lit, in milliseconds. */
const WHOLE_MS = 1500;
const DIM_MS = 400;
const GLIDE_MS = 400;
/** "Do it for me" jumps ahead if pressing the button did not work by then. */
const STUCK_MS = 4000;
const LOST_MS = 8000;
const HOLES = [0, 1, 2];

const find = (name: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].filter((el) => el.getClientRects().length > 0);

export function Tour() {
  const tour = useTour();
  const { data } = useApp();
  const router = useRouter();

  // The README links straight to a tour.
  useEffect(() => {
    const side = new URLSearchParams(location.search).get("tour");
    if (location.pathname === "/" && (side === "reviewer" || side === "marketer")) {
      router.replace("/");
      startTour(side);
    }
  }, [router]);

  return tour && data ? <Running tour={tour} data={data} /> : null;
}

function Running({ tour, data }: { tour: TourAt; data: Data }) {
  const router = useRouter();
  const path = usePathname();
  const { offerUndo, clearMessages } = useApp();
  const steps = TOURS[tour.side];
  const index = steps.findIndex((s) => s.id === tour.step);
  const ended = index < 0;
  const step = ended ? steps[steps.length - 1] : steps[index];
  const nextId: StepId = steps[index + 1]?.id ?? "end";
  const key = `${tour.side}/${tour.step}`;

  const [shown, setShown] = useState<{ key: string; phase: "dim" | "card" } | null>(null);
  // People see all of a new page before anything is lit. Within a page the light moves straight on.
  const quick = !tour.open && !tour.landed && (ended || !step.fresh);
  const phase = shown?.key === key ? shown.phase : quick ? "dim" : "wait";
  const [helping, setHelping] = useState("");
  const card = useRef<HTMLElement>(null);
  const arrow = useRef<HTMLDivElement>(null);
  const mask = useRef<SVGSVGElement>(null);
  const rings = useRef<(HTMLDivElement | null)[]>([]);
  const drawn = useRef<Box[]>([]);
  const skip = useRef(false);
  const arrived = useRef("");

  // Opens the step's page when nobody pressed their way there: at the start, after "Next", and after a reload.
  useEffect(() => {
    if (!tour.open) return;
    arrived.current = "";
    clearMessages();
    const to = step.open();
    if (tour.step === "undo") {
      const ad = store.getSnapshot().data!.ads[LISTING_ID];
      offerUndo({
        adId: LISTING_ID,
        kind: "changes",
        text: `Asked for changes to ${ad.name}`,
        undo: () => {
          if (undoDecision(LISTING_ID)) router.replace(`/review?ad=${LISTING_ID}`, { scroll: false });
        },
      });
    }
    opened();
    router.push(to);
  }, [tour, step, router, clearMessages, offerUndo]);

  // The visitor pressed the real button, so the app's data or page changed.
  useEffect(() => {
    if (tour.open || ended || arrived.current !== key) return;
    const back = step.undone?.(data);
    if (back) goToStep(back, false);
    else if (step.done?.(data, path)) goToStep(nextId, false);
    else if (path !== step.path) endTour(); // They left with the browser's Back button.
  }, [tour.open, ended, step, nextId, data, path, key]);

  // Follows the lit parts, frame by frame, as the page moves.
  useEffect(() => {
    if (tour.open) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let stage: "find" | "whole" | "move" | "still" = "find";
    let since = began;
    let from: Box[] = [];
    let scroll: { from: number; to: number; at: number } | null = null;
    let pressing: HTMLElement | undefined;
    let place: string = "";
    let frame = 0;
    skip.current = false;
    // A new page starts with nothing dimmed.
    if (!quick) drawn.current = [];

    const target = () => step.press.flatMap(find)[0];
    const view = () => {
      const width = document.documentElement.clientWidth;
      const height = window.innerHeight;
      const bar = document.querySelector(".app-bar .cp-bar")?.getBoundingClientRect().top ?? height;
      return { width, height, bar, docked: width < 640, card: height, stacked: width < 1000 };
    };
    type View = ReturnType<typeof view>;
    const parts = (v: View) => ((v.stacked && step.narrow) || step.lit).map(find);
    const measure = (v: View) => (ended ? [] : boxesOf(parts(v), v.docked ? { ...v, card: v.height - cardFoot(v) - (card.current?.offsetHeight ?? 0) } : v));

    /** How far to scroll so the lit part, and what to press, can be seen beside the card. */
    const wanted = (v: View) => {
      const part = ended ? undefined : parts(v)[0];
      if (!part?.length || part[0].closest(".app-bar")) return window.scrollY;
      const tall = card.current?.offsetHeight ?? 0;
      const rects = part.map((el) => el.getBoundingClientRect());
      const top = Math.min(...rects.map((r) => r.top)) + window.scrollY;
      const bottom = Math.max(...rects.map((r) => r.bottom)) + window.scrollY;
      const first = v.docked ? 72 : 20;
      const last = (v.docked ? Math.min(v.height - cardFoot(v) - tall, v.bar) : v.stacked ? v.bar - tall - 28 : v.bar) - 16;
      let to = window.scrollY;
      if (bottom - top > last - first) {
        to = top - first;
        const press = target();
        if (press && !press.closest(".app-bar")) to = Math.max(to, press.getBoundingClientRect().bottom + window.scrollY - last);
      } else if (top - to < first) to = top - first;
      else if (bottom - to > last) to = bottom - last;
      return clamp(to, 0, document.documentElement.scrollHeight - v.height);
    };
    /** On phones the card sits at the bottom, above anything lit down there. */
    const cardFoot = (v: View) => {
      const low = boxesOf(parts(v), v).filter((b) => b.bar).map((b) => b.y);
      return low.length ? Math.max(0, v.height - Math.min(...low)) : 0;
    };

    let last = "";
    const draw = (boxes: Box[]) => {
      drawn.current = boxes;
      // Repainting the whole screen is slow on phones, so only do it when something moved.
      const now = JSON.stringify(boxes);
      if (now === last) return;
      last = now;
      const holes = mask.current?.querySelectorAll<SVGRectElement>("[data-hole]");
      HOLES.forEach((i) => {
        const b = boxes[i];
        const hole = holes?.[i];
        const ring = rings.current[i];
        if (!hole || !ring) return;
        hole.style.display = ring.style.display = b ? "" : "none";
        if (!b) return;
        for (const [name, value] of Object.entries({ x: b.x, y: b.y, width: b.w, height: b.h, rx: b.round })) hole.setAttribute(name, String(value));
        ring.style.transform = `translate(${b.x}px, ${b.y}px)`;
        ring.style.width = `${b.w}px`;
        ring.style.height = `${b.h}px`;
        ring.style.borderRadius = `${b.round}px`;
      });
    };

    const put = (v: View, boxes: Box[]) => {
      const el = card.current;
      if (!el || ended) return;
      document.documentElement.style.setProperty("--tour-room", v.docked ? `${el.offsetHeight}px` : v.stacked ? `${el.offsetHeight + 40}px` : "0px");
      el.classList.toggle("is-docked", v.docked);
      const point = arrow.current!;
      if (v.docked) {
        const foot = cardFoot(v);
        el.style.transform = "";
        el.style.bottom = `${foot}px`;
        point.style.display = "none";
        return;
      }
      el.style.bottom = "";
      const aim = step.arrow ? find(step.arrow)[0]?.getBoundingClientRect() : undefined;
      const spot = besideCard(boxes, { w: el.offsetWidth, h: el.offsetHeight }, v, step.at, aim, place);
      place = spot.place;
      el.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      point.style.display = spot.arrow && step.arrow ? "" : "none";
      if (spot.arrow) point.style.transform = `translate(${spot.arrow.x}px, ${spot.arrow.y}px) rotate(45deg)`;
    };

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const v = view();
      let boxes = measure(v);
      if (stage === "find") {
        const here = ended || (location.pathname === step.path && parts(v)[0].length > 0);
        if (!here && now - began < LOST_MS) return;
        arrived.current = key;
        stage = "whole";
        since = now;
      }
      if (stage === "whole") {
        if (!quick && now - since < WHOLE_MS && !skip.current) return;
        stage = "move";
        since = now;
        from = drawn.current;
        put(v, boxes);
        const to = wanted(v);
        if (Math.abs(to - window.scrollY) > 1) scroll = { from: window.scrollY, to, at: now };
        setShown({ key, phase: "dim" });
      }
      // What to press can change within a step, and has to stay in view.
      const press = target();
      if (stage === "still" && press !== pressing && press) {
        const to = wanted(v);
        if (Math.abs(to - window.scrollY) > 1) scroll = { from: window.scrollY, to, at: now };
      }
      pressing = press;
      if (scroll) {
        const p = calm ? 1 : clamp((now - scroll.at) / GLIDE_MS, 0, 1);
        window.scrollTo({ top: scroll.from + (scroll.to - scroll.from) * ease(p), behavior: "instant" });
        if (p === 1) scroll = null;
        boxes = measure(v);
      }
      if (stage === "move") {
        const p = calm ? 1 : clamp((now - since) / (from.length ? GLIDE_MS : DIM_MS), 0, 1);
        draw(from.length && p < 1 ? blend(from, boxes, ease(p)) : boxes);
        if (p === 1) {
          stage = "still";
          put(v, boxes);
          setShown({ key, phase: "card" });
        }
        return;
      }
      draw(boxes);
      put(v, boxes);
    };
    frame = requestAnimationFrame(tick);

    // Someone who scrolls is in charge of where the page goes.
    const letGo = () => {
      scroll = null;
    };
    addEventListener("wheel", letGo, { passive: true });
    addEventListener("touchmove", letGo, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("wheel", letGo);
      removeEventListener("touchmove", letGo);
    };
  }, [tour.open, step, ended, key, quick]);

  useEffect(() => () => void document.documentElement.style.removeProperty("--tour-room"), []);

  // Each step is read out as its card gets focus.
  useEffect(() => {
    if (phase === "card") card.current?.focus({ preventScroll: true });
  }, [phase, key]);

  // Only the card and the lit part work until the tour ends.
  useEffect(() => {
    const live = () => (phase === "wait" || ended ? [] : step.live.flatMap(find));
    const inCard = (t: EventTarget | null) => t instanceof Node && Boolean(card.current?.contains(t));
    const ours = (t: EventTarget | null) => inCard(t) || (t instanceof Node && live().some((el) => el.contains(t)));
    const typing = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !/^(radio|checkbox|button)$/.test(t.type));

    const press = (e: Event) => {
      if (ours(e.target)) return;
      e.stopPropagation();
      if (e.type === "click") {
        e.preventDefault();
        skip.current = true;
      } else if (e.type === "mousedown" && e.target !== document.documentElement) e.preventDefault();
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        leave();
        return;
      }
      if (/^(Shift|Control|Alt|Meta)$/.test(e.key)) return;
      if (e.key === "Tab") {
        e.preventDefault();
        e.stopPropagation();
        skip.current = true;
        const stops = [...(card.current && phase === "card" ? [card.current] : []), ...live()].flatMap(stopsIn);
        if (!stops.length) return;
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const next = stops[at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length];
        next.focus();
        if (!inCard(next)) next.scrollIntoView({ block: "nearest" });
        return;
      }
      // The app's own one-key shortcuts would take people off the path.
      const own = ours(e.target) && (typing(e.target) || e.key.length > 1 || e.key === " ");
      if (own) return;
      e.stopPropagation();
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        skip.current = true;
        if ((e.key === "Enter" || e.key === " ") && e.target !== document.body) e.preventDefault();
      }
    };
    const kinds = ["click", "auxclick", "pointerdown", "mousedown", "mouseup", "dblclick"] as const;
    kinds.forEach((k) => addEventListener(k, press, true));
    addEventListener("keydown", keys, true);
    return () => {
      kinds.forEach((k) => removeEventListener(k, press, true));
      removeEventListener("keydown", keys, true);
    };
  }, [step, phase, ended]);

  // "Do it for me" presses the same buttons a person would.
  const help = helping === key;
  useEffect(() => {
    if (!help) return;
    const pressed = new Set<string>();
    const t = setInterval(() => {
      const name = step.press.find((n) => !pressed.has(n));
      const el = name && find(name)[0];
      if (!el) return;
      pressed.add(name);
      el.click();
    }, 250);
    const stuck = setTimeout(() => goToStep(nextId, true), STUCK_MS);
    return () => {
      clearInterval(t);
      clearTimeout(stuck);
      setHelping("");
    };
  }, [help, step, nextId]);

  return (
    <div className="tour" data-phase={phase} data-step={tour.step}>
      <svg ref={mask} className="tour-dim" aria-hidden>
        <defs>
          <mask id="tour-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="#fff" />
            {HOLES.map((i) => (
              <rect key={i} data-hole fill="#000" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" mask="url(#tour-mask)" />
      </svg>
      {HOLES.map((i) => (
        <div key={i} ref={(el) => void (rings.current[i] = el)} className="tour-ring" aria-hidden />
      ))}
      {ended ? (
        <EndCard key={key} side={tour.side} box={card} />
      ) : (
        <>
          <section key={key} ref={card} className="tour-card" role="dialog" aria-labelledby="tour-title" aria-describedby="tour-body" tabIndex={-1}>
            <div className="tour-top">
              <span className="cp-small cp-muted">
                Step {index + 1} of {steps.length}
              </span>
              <button type="button" className="cp-btn cp-btn-quiet" onClick={leave}>
                End tour
              </button>
            </div>
            <div className="tour-steps" aria-hidden>
              {steps.map((s, i) => (
                <i key={s.id} className={i <= index ? "is-on" : undefined} />
              ))}
            </div>
            <h2 id="tour-title">{step.title}</h2>
            <div id="tour-body">
              <p>{step.body}</p>
              {step.action && (
                <p className="tour-do">
                  <Hand className="cp-i" aria-hidden />
                  <span>{step.action}</span>
                </p>
              )}
            </div>
            <div className="tour-foot">
              {step.action ? (
                <button type="button" className="cp-btn cp-btn-quiet" disabled={help} onClick={() => setHelping(key)}>
                  Do it for me
                </button>
              ) : (
                <button type="button" className="cp-btn cp-btn-main" onClick={() => goToStep(nextId, nextId !== "end" && Boolean(steps[index + 1].fresh))}>
                  {step.next ?? "Next"}
                </button>
              )}
            </div>
          </section>
          <div key={`${key}/arrow`} ref={arrow} className="tour-arrow" aria-hidden />
        </>
      )}
    </div>
  );
}

const stopsIn = (el: HTMLElement): HTMLElement[] => {
  const all = "a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), summary, [tabindex='0']";
  return [...(el.matches(all) ? [el] : []), ...el.querySelectorAll<HTMLElement>(all)].filter((x) => x.getClientRects().length > 0 && x.tabIndex >= 0);
};

/** Ends the tour on the screen it is on, and hands the keyboard back to that page. */
function leave() {
  endTour();
  const main = document.querySelector("main");
  if (!main) return;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
}

function EndCard({ side, box }: { side: TourSide; box: React.RefObject<HTMLElement | null> }) {
  const reviewer = side === "reviewer";
  return (
    <section ref={box} className="tour-end" role="dialog" aria-modal aria-labelledby="tour-title" aria-describedby="tour-body" tabIndex={-1}>
      <div>
        <h2 className="title" id="tour-title">
          {reviewer ? "That’s the reviewer’s side" : "That’s the marketer’s side"}
        </h2>
        <p className="cp-muted" id="tour-body">
          {reviewer ? "You reviewed one ad and saw one come back fixed." : "You sent an ad and saw the feedback come back."}
        </p>
      </div>
      <div className="tour-more">
        <b className="cp-muted">Also worth a look</b>
        <Link href={reviewer ? "/review/library" : "/marketer/library"} onClick={endTour}>
          <BookOpenText className="cp-i" aria-hidden />
          <b>{reviewer ? "Past decisions" : "Approved library"}</b>
          <span className="cp-muted">{reviewer ? "Every ad you decided on, with proof of who decided what and when" : "Reuse words that have already been approved"}</span>
        </Link>
        {reviewer ? (
          <>
            <Link href="/review/dashboard" onClick={endTour}>
              <ChartColumn className="cp-i" aria-hidden />
              <b>Dashboard</b>
              <span className="cp-muted">Whether reviews are getting faster</span>
            </Link>
            <div>
              <Keyboard className="cp-i" aria-hidden />
              <b>Keyboard shortcuts</b>
              <span className="cp-muted">Press ? on any screen to see them</span>
            </div>
          </>
        ) : (
          <div>
            <RefreshCw className="cp-i" aria-hidden />
            <b>Renewals</b>
            <span className="cp-muted">Approvals run out after 3 months, so old rates don’t stay live</span>
          </div>
        )}
      </div>
      <div className="cp-row">
        <button type="button" className="cp-btn cp-btn-main" onClick={() => startTour(reviewer ? "marketer" : "reviewer")}>
          {reviewer ? "See the marketer’s side" : "See the reviewer’s side"}
        </button>
        <button type="button" className="cp-btn" onClick={leave}>
          {reviewer ? "Keep reviewing" : "Fix this ad yourself"}
        </button>
      </div>
    </section>
  );
}
