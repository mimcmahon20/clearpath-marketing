import { DONE_LABEL, DONE_PATHS, type DoneKind } from "./decision-kinds";

/*
 * Stamps the decision on the ad for a moment, then fades to the next one.
 *
 * The app moves on at once. A still copy of the old page lies over the new one and can't be
 * clicked, so nobody waits: another decision drops whatever is still moving.
 */

const EASE_IN = "cubic-bezier(.4, 0, .8, .6)";
const SVG = "http://www.w3.org/2000/svg";
const TILT = "rotate(-5deg)";

let layers: HTMLElement[] = [];

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function settle() {
  for (const el of layers) el.remove();
  layers = [];
}

function put(el: HTMLElement) {
  el.setAttribute("aria-hidden", "true");
  document.body.append(el);
  layers.push(el);
}

/** Fades a layer out, then takes it off the page. */
function leave(el: HTMLElement, delay: number, duration: number) {
  el.animate([{ opacity: 1 }, { opacity: 0 }], { delay, duration, easing: "linear", fill: "forwards" }).finished.then(
    () => el.remove(),
    () => {},
  );
}

const theAd = (root: ParentNode) => root.querySelector<HTMLElement>("[data-stamp]");

/** A still copy of the page between the header and the bottom bar. */
function copyPage(main: HTMLElement) {
  const copy = main.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("dialog").forEach((el) => el.remove());
  // The copy must not answer to the page's labels, radio groups or tour.
  for (const el of [copy, ...copy.querySelectorAll("*")]) for (const name of ["id", "name", "for", "role", "data-tour"]) el.removeAttribute(name);
  copy.querySelectorAll("img").forEach((img) => (img.decoding = "sync"));
  const typed = main.querySelectorAll("textarea");
  copy.querySelectorAll("textarea").forEach((el, i) => (el.value = typed[i]?.value ?? ""));

  const box = main.getBoundingClientRect();
  const top = Math.max(0, box.top);
  const sheet = document.createElement("div");
  sheet.className = "app app-sheet";
  sheet.inert = true;
  sheet.style.top = `${top}px`;
  Object.assign(copy.style, { top: `${box.top - top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px` });
  sheet.append(copy);
  put(sheet);

  // A sticky column has to be put back where it was on the screen.
  const was = theAd(main)?.getBoundingClientRect();
  const ad = theAd(copy);
  const column = ad?.closest<HTMLElement>(".app-stay");
  if (was && ad && column) {
    column.style.position = "relative";
    column.style.top = "0";
    column.style.top = `${was.top - ad.getBoundingClientRect().top}px`;
  }
  return { sheet, ad };
}

/** On the part of the ad that can be seen, or mid-screen when the ad is scrolled away. */
function putStamp(kind: DoneKind, box: DOMRect | undefined) {
  const el = document.createElement("div");
  el.className = "app-stamp";
  el.dataset.done = kind;
  const svg = document.createElementNS(SVG, "svg");
  for (const [name, value] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" })) svg.setAttribute(name, value);
  for (const d of DONE_PATHS[kind]) svg.appendChild(document.createElementNS(SVG, "path")).setAttribute("d", d);
  el.append(svg, DONE_LABEL[kind]);
  put(el);
  const width = document.documentElement.clientWidth;
  const bar = document.querySelector(".app-bar .cp-bar")?.getBoundingClientRect().top ?? innerHeight;
  const top = Math.max(box?.top ?? 0, 0);
  const bottom = Math.min(box?.bottom ?? 0, bar - (width < 700 ? 140 : 76)); // Clear of the message with Undo.
  const seen = box && bottom - top > 140;
  const x = seen ? box.left + box.width / 2 : width / 2;
  const y = seen ? top + (bottom - top) * 0.42 : innerHeight * 0.42;
  el.style.left = `${Math.max(12, Math.min(width - el.offsetWidth - 12, x - el.offsetWidth / 2))}px`;
  el.style.top = `${y - el.offsetHeight / 2}px`;
  return el;
}

/** Call this just before the page moves on to the next ad. */
export function stampAd(kind: DoneKind) {
  settle();
  const main = document.querySelector<HTMLElement>("body > main");
  if (!main) return;
  const box = theAd(main)?.getBoundingClientRect();
  const { sheet, ad } = copyPage(main);
  sheet.dataset.done = kind;
  ad?.classList.add("is-done");
  if (calm()) {
    leave(sheet, 90, 130);
    return;
  }
  const stamp = putStamp(kind, box);
  stamp.animate(
    [
      { opacity: 0, transform: `${TILT} scale(1.3)` },
      { opacity: 1, transform: TILT },
    ],
    { duration: 120, easing: EASE_IN, fill: "backwards" },
  );
  leave(sheet, 380, 190);
  leave(stamp, 380, 170);
}

/** Undo: the ad comes back and the stamp lifts off it. */
export function unstampAd(kind: DoneKind) {
  settle();
  const main = document.querySelector<HTMLElement>("body > main");
  if (!main) return;
  leave(copyPage(main).sheet, 60, 140);
  if (calm()) return;
  // By the next frame the ad is back on the page.
  requestAnimationFrame(() => {
    const ad = theAd(document);
    if (!ad) return;
    const stamp = putStamp(kind, ad.getBoundingClientRect());
    stamp
      .animate(
        [
          { opacity: 0, transform: TILT },
          { opacity: 1, transform: TILT, offset: 0.35 },
          { opacity: 0, transform: `${TILT} scale(1.25)` },
        ],
        { duration: 380, easing: "linear", fill: "both" },
      )
      .finished.then(
        () => stamp.remove(),
        () => {},
      );
  });
}
