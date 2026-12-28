import type { Place } from "./steps";

/** Where the lit parts are and where the card goes. All sizes are pixels on the screen. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  round: number;
  /** Sits in the bar at the bottom, which stays put while the page scrolls. */
  bar?: boolean;
}
export interface View {
  width: number;
  height: number;
  /** Top of the bar at the bottom. */
  bar: number;
  docked: boolean;
  /** Top of the card, where it sits at the bottom of a phone. */
  card: number;
}

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(Math.max(min, max), n));
export const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);

/** Demo controls float over the top of a phone's screen, so the light starts below them. */
const PHONE_TOP = 62;

/** One box around each group of elements, kept on the screen and clear of the bottom bar and the card. */
export function boxesOf(groups: HTMLElement[][], v: View): Box[] {
  const pad = v.docked ? 6 : 8;
  return groups.flatMap((els) => {
    if (!els.length) return [];
    const rects = els.map((el) => el.getBoundingClientRect());
    const top = Math.min(...rects.map((r) => r.top));
    if (els[0].matches(".cp-bar")) return [{ x: 0, y: top, w: v.width, h: v.height - top, round: 0, bar: true }];
    const bar = Boolean(els[0].closest(".app-bar"));
    const x = Math.max(4, Math.min(...rects.map((r) => r.left)) - pad);
    const y = Math.max(v.docked && !bar ? PHONE_TOP : 4, top - pad);
    const right = Math.min(v.width - 4, Math.max(...rects.map((r) => r.right)) + pad);
    const bottom = Math.min((bar ? v.height : Math.min(v.bar, v.card)) - 4, Math.max(...rects.map((r) => r.bottom)) + pad);
    if (bottom - y < 12) return [];
    return [{ x, y, w: right - x, h: bottom - y, round: Math.min(14, (bottom - y) / 2), ...(bar && { bar }) }];
  });
}

/** Part of the way from one set of boxes to the next. Extra boxes join or split from their neighbor. */
export function blend(from: Box[], to: Box[], p: number): Box[] {
  if (!to.length) return from;
  return Array.from({ length: Math.max(from.length, to.length) }, (_, i) => {
    const a = from[Math.min(i, from.length - 1)];
    const b = to[Math.min(i, to.length - 1)];
    const mix = (k: "x" | "y" | "w" | "h" | "round") => a[k] + (b[k] - a[k]) * p;
    return { x: mix("x"), y: mix("y"), w: mix("w"), h: mix("h"), round: mix("round") };
  });
}

const GAP = 20;
const EDGE = 16;

interface Spot {
  place: string;
  x: number;
  y: number;
  arrow?: { x: number; y: number };
}

export const overlap = (x: number, y: number, size: { w: number; h: number }, boxes: Box[]) =>
  boxes.reduce((sum, b) => sum + Math.max(0, Math.min(x + size.w, b.x + b.w) - Math.max(x, b.x)) * Math.max(0, Math.min(y + size.h, b.y + b.h) - Math.max(y, b.y)), 0);

/** Puts the card beside the lit part: on the side the step asks for when it fits, or else where it covers the least. */
export function besideCard(boxes: Box[], size: { w: number; h: number }, v: View, [want, which]: [Place, number], aim: DOMRect | undefined, last: string): Spot {
  const lowest = boxes.some((b) => b.bar && b.w >= v.width) ? v.bar : v.height;
  const inX = (x: number) => clamp(x, EDGE, v.width - size.w - EDGE);
  const inY = (y: number) => clamp(y, EDGE, lowest - size.h - EDGE);
  const b = boxes[Math.min(which, boxes.length - 1)];
  if (!b) return { place: "corner", x: inX(v.width), y: inY(v.height) };
  const midX = aim && aim.width < b.w * 0.6 ? aim.left + aim.width / 2 : null;
  const midY = aim ? (aim.height < b.h * 0.9 ? aim.top + aim.height / 2 : aim.top + 32) : b.y + 40;

  const at = (place: Place): Spot => {
    if (place === "left" || place === "right") {
      const x = inX(place === "left" ? b.x - GAP - size.w : b.x + b.w + GAP);
      const y = inY(midY > b.y + 60 && aim ? Math.max(b.y, midY - size.h / 2) : b.y);
      return { place, x, y, arrow: { x: place === "left" ? x + size.w - 9 : x - 8, y: clamp(midY - 8, y + 20, y + size.h - 36) } };
    }
    const x = inX(place === "below" ? (midX === null ? b.x : midX - size.w / 2) : b.x + b.w - size.w - (place === "above" ? 24 : 0));
    const y = inY(place === "above" ? b.y - GAP - size.h : b.y + b.h + GAP);
    return { place, x, y, arrow: { x: clamp((midX ?? x + 48) - 8, x + 20, x + size.w - 36), y: place === "above" ? y + size.h - 9 : y - 8 } };
  };
  const spots: Spot[] = [
    ...[...new Set<Place>([want, "below", "above", "left", "right"])].map(at),
    { place: "corner", x: inX(v.width), y: inY(lowest) },
  ];
  const cost = (s: Spot) => overlap(s.x, s.y, size, boxes);
  // Once placed, the card stays on its side unless the page moved under it.
  const kept = spots.find((s) => s.place === last);
  if (kept && cost(kept) === 0) return kept;
  const best = spots.reduce((a, s) => (cost(s) < cost(a) ? s : a));
  return cost(best) === 0 ? best : { ...best, arrow: undefined };
}
