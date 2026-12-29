"use client";

import { Clock, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { fileUrl, pictureAlt } from "@/components/ad-view";
import { useApp } from "@/components/app-state";
import { DatePicker } from "@/components/date-picker";
import { FileDrop } from "@/components/file-drop";
import { ErrorText, Field, MissingAd, Need, Radios, Steps } from "@/components/parts";
import { Picture } from "@/components/picture";
import { Shell } from "@/components/shell";
import { Shortcuts } from "@/components/shortcuts";
import { MAX_FILES, MAX_WORDS } from "@/lib/check/shared";
import { deleteDraft, saveDraft, sampleForm, saveTourAd, type AdForm, type SampleKind } from "@/lib/data/actions";
import { addDays, daysUntil, toDay } from "@/lib/dates";
import { filesOf, getVersion, URGENT_DAYS, usualDays } from "@/lib/derive";
import { PLACEMENTS, PRODUCTS, PUBLISHERS } from "@/lib/labels";
import type { Data } from "@/lib/types";

const NO_NAME = "Ad with no name yet";
const BLANK: AdForm = { name: "", product: null, productOther: "", placement: null, placementOther: "", publisherKind: null, publisherName: "", launchDate: "", words: "", files: [] };

type Errors = Partial<Record<keyof AdForm, string>>;

function problems(f: AdForm): Errors {
  const no = (s: string) => !s.trim();
  const e: Errors = {};
  if (no(f.name)) e.name = "Give the ad a name, so you and the reviewer can find it again.";
  if (!f.product) e.product = "Pick a product, so the right rules are checked.";
  if (f.product === "other" && no(f.productOther)) e.productOther = "Type the product, so the right rules are checked.";
  if (!f.placement) e.placement = "Pick where the ad will run.";
  if (f.placement === "other" && no(f.placementOther)) e.placementOther = "Type where the ad will run.";
  if (!f.publisherKind) e.publisherKind = "Pick who is publishing it.";
  if (f.publisherKind && f.publisherKind !== "clearpath" && no(f.publisherName)) e.publisherName = "Add the publisher’s name, so compliance knows who it’s for.";
  if (!f.launchDate) e.launchDate = "Add a launch date, so urgent ads are reviewed first.";
  else if (f.launchDate < toDay(new Date())) e.launchDate = "This date has passed. Pick a new one.";
  if (no(f.words) && !f.files.length) e.words = "Paste the words or add a file, so there’s something to check.";
  else if (f.words.length > MAX_WORDS) e.words = `That’s ${f.words.length.toLocaleString("en-US")} characters. The most we can check at once is ${MAX_WORDS.toLocaleString("en-US")}.`;
  return e;
}

export function NewRequest() {
  const params = useSearchParams();
  const { data } = useApp();
  const id = params.get("ad") ?? undefined;
  const sample = params.get("sample") as SampleKind | null;
  const ad = id && data ? data.ads[id] : undefined;
  // The first change to a new form saves it as a draft and puts the draft in the address. The form stays as it is.
  const [made, setMade] = useState<{ id: string; key: string; there: boolean } | null>(null);
  const [round, setRound] = useState(0);
  if (made && !made.there && id === made.id) setMade({ ...made, there: true });
  if (made?.there && id !== made.id) {
    setMade(null);
    setRound(round + 1);
  }
  const key = made?.key ?? `${id}/${sample}/${round}`;
  return (
    <>
      {data && id && ad?.status !== "draft" ? (
        <Shell side="marketer" title="New request">
          <MissingAd back="/marketer" label="Go to my submissions" />
        </Shell>
      ) : data ? (
        <RequestForm key={key} data={data} id={id ?? made?.id} sample={sample} onMade={(id) => setMade({ id, key, there: false })} />
      ) : (
        <Shell side="marketer" title="New request">
          <Steps now={1} />
          <h1 className="title">New request</h1>
        </Shell>
      )}
    </>
  );
}

function initial(data: Data, id: string | undefined, sample: SampleKind | null): AdForm {
  if (id) {
    const v = getVersion(data, id, 1);
    const { name, product, productOther, placement, placementOther, publisherKind, publisherName, launchDate } = data.ads[id];
    return { name: name === NO_NAME ? "" : name, product, productOther, placement, placementOther, publisherKind, publisherName, launchDate, words: v?.words ?? "", files: filesOf(data, v) };
  }
  return sample && ["mistakes", "clean", "trick", "tour"].includes(sample) ? sampleForm(sample, addDays(toDay(new Date()), sample === "tour" ? 7 : 14)) : BLANK;
}

/** Says so when a launch leaves less time than a review with changes usually takes. */
function Tight({ data, day }: { data: Data; day: string }) {
  const { now } = useApp();
  const left = day ? daysUntil(day, now) : -1;
  const usual = usualDays(data, now);
  return (
    <div role="status">
      {left >= 0 && left < usual.withChanges && (
        <p className="app-note is-tight">
          <Clock className="cp-i" aria-hidden />
          <span>
            <b>That’s tight.</b> A review usually takes about {usual.round} {usual.round === 1 ? "day" : "days"}, and about {usual.withChanges} if changes are needed. You can still send it{left <= URGENT_DAYS ? ", and it goes to the front of the line" : ""}.
          </span>
        </p>
      )}
    </div>
  );
}

function RequestForm({ data, id, sample, onMade }: { data: Data; id?: string; sample: SampleKind | null; onMade: (id: string) => void }) {
  const router = useRouter();
  const { say } = useApp();
  const [form, setForm] = useState(() => initial(data, id, sample));
  const [tried, setTried] = useState(false);
  const launch = useId();
  const page = useRef<HTMLDivElement>(null);
  const jump = useRef(false);

  const bad = problems(form);
  const err = tried ? bad : {};
  const renewing = id ? data.ads[id]?.renews : undefined;

  // Takes people to the first thing that is missing.
  useEffect(() => {
    if (!jump.current) return;
    jump.current = false;
    const first = page.current?.querySelector(".cp-error")?.closest("fieldset, .cp-field, .cp-card");
    first?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
    first?.scrollIntoView({ block: "center", behavior: "smooth" });
  });

  const rulesOnly = sample === "tour" || Boolean(id && data.ads[id]?.tour);
  const save = (now = form) => {
    const done = { ...now, name: now.name.trim() || NO_NAME, words: now.words.trim() };
    return sample === "tour" && !id ? saveTourAd(done) : saveDraft(done, id);
  };
  // Every change is kept, so leaving the page or reloading it loses nothing. The tour's sample is filled in again instead.
  const latest = useRef(form);
  const set = (patch: Partial<AdForm>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setForm(next);
    if (sample === "tour" && !id) return;
    const saved = save(next);
    if (id) return;
    onMade(saved);
    window.history.replaceState(null, "", `/marketer/new?ad=${saved}`);
  };
  const check = () => {
    setTried(true);
    if (Object.keys(bad).length) {
      jump.current = true;
      return;
    }
    router.push(`/marketer/ads/${save()}/check`);
  };

  return (
    <Shell
      side="marketer"
      title="New request"
      bar={
        <>
          <div>
            <b role="status">{id ? "Draft saved. Next: automatic check" : "Next: automatic check"}</b>
            <p className="cp-small cp-muted">{rulesOnly ? "For the tour, only our fixed rules read this ad." : "Your ad is sent to Anthropic’s Claude to be checked."}</p>
          </div>
          {id && (
            <button
              type="button"
              className="cp-btn cp-btn-quiet"
              onClick={() => {
                deleteDraft(id);
                say("Draft deleted");
                router.push("/marketer");
              }}
            >
              Delete draft
            </button>
          )}
          <button
            type="button"
            className="cp-btn"
            onClick={() => {
              save();
              say("Saved as a draft");
              router.push("/marketer");
            }}
          >
            Save as draft
          </button>
          <button type="button" className="cp-btn cp-btn-main" data-tour="check-ad" onClick={check}>
            Check my ad
          </button>
        </>
      }
    >
      <Shortcuts list={[{ key: "enter", label: "Check my ad", run: check, whileTyping: true }]} />
      <Steps now={1} />
      <div>
        <h1 className="title">{renewing ? "Renew an ad" : "New request"}</h1>
        {renewing && (
          <p className="cp-muted">
            The words and image are copied from the ad that was approved. <Link href="/marketer/library">See the approved library</Link>
          </p>
        )}
      </div>
      <div className="app-cols" ref={page}>
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack" data-tour="about">
            <h2 className="heading">About the ad</h2>
            <Field label="Name of the ad" need={!!bad.name} error={err.name}>
              {(p) => <input {...p} className="cp-input" type="text" maxLength={90} aria-required value={form.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>
            <Radios legend="Which product is it for?" name="product" options={PRODUCTS} value={form.product} onPick={(product) => set({ product })} need={!!bad.product} error={err.product}>
              {form.product === "other" && (
                <Field label="Which product?" need={!!bad.productOther} error={err.productOther}>
                  {(p) => <input {...p} className="cp-input" type="text" maxLength={60} aria-required value={form.productOther} onChange={(e) => set({ productOther: e.target.value })} />}
                </Field>
              )}
            </Radios>
            <Radios legend="Where will it run?" name="placement" options={PLACEMENTS} value={form.placement} onPick={(placement) => set({ placement })} need={!!bad.placement} error={err.placement}>
              {form.placement === "other" && (
                <Field label="Where?" need={!!bad.placementOther} error={err.placementOther}>
                  {(p) => <input {...p} className="cp-input" type="text" maxLength={60} aria-required value={form.placementOther} onChange={(e) => set({ placementOther: e.target.value })} />}
                </Field>
              )}
            </Radios>
            <Radios legend="Who is publishing it?" name="publisher" options={PUBLISHERS} value={form.publisherKind} onPick={(publisherKind) => set({ publisherKind })} need={!!bad.publisherKind} error={err.publisherKind} />
            {form.publisherKind && form.publisherKind !== "clearpath" && (
              <Field label="Publisher’s name" need={!!bad.publisherName} error={err.publisherName}>
                {(p) => <input {...p} className="cp-input" type="text" maxLength={60} aria-required value={form.publisherName} onChange={(e) => set({ publisherName: e.target.value })} />}
              </Field>
            )}
            <div className="cp-field" style={{ maxWidth: 240 }}>
              <span className="cp-legend" id={launch}>
                Launch date
                <Need when={!!bad.launchDate} />
              </span>
              <DatePicker labelledBy={launch} value={form.launchDate} onPick={(launchDate) => set({ launchDate })} invalid={!!err.launchDate} />
              {err.launchDate && <ErrorText>{err.launchDate}</ErrorText>}
            </div>
            <Tight data={data} day={form.launchDate} />
          </section>
        </div>
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">The ad itself</h2>
            <p className="cp-muted">
              Add the words, a file or both.
              <Need when={!form.words.trim() && !form.files.length} />
            </p>
            <Field label="Paste the words" hint="If the image shows the whole ad, paste the same words. If the ad has text beside the image, such as a caption, paste that. We read the image too." error={err.words}>
              {(p) => <textarea {...p} className="cp-input" rows={5} value={form.words} onChange={(e) => set({ words: e.target.value })} />}
            </Field>
            {form.files.map((f) => {
              const url = fileUrl(f);
              return (
                <div key={f.id} className="app-added">
                  {url ? <Picture file={f} url={url} alt={pictureAlt(f)} small /> : <FileText className="cp-i" aria-hidden />}
                  <div>
                    <b>{f.name}</b>
                    <button type="button" className="cp-btn cp-btn-quiet" aria-label={`Remove ${f.name}`} onClick={() => set({ files: form.files.filter((x) => x.id !== f.id) })}>
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
            {form.files.length < MAX_FILES && (
              <FileDrop
                room={MAX_FILES - form.files.length}
                hint="Up to 3 files, 10 MB each. For a video, add its script or captions."
                onAdd={(files) => set({ files: [...latest.current.files, ...files].slice(0, MAX_FILES) })}
              />
            )}
          </section>
        </div>
      </div>
    </Shell>
  );
}
