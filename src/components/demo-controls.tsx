"use client";

import { Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SampleKind } from "@/lib/data/actions";
import { putCorrectedImage, setSample } from "@/lib/data/actions";
import { LISTING_ID } from "@/lib/data/seed";
import { resetEverything } from "@/lib/data/store";
import { filesOf, workingVersion } from "@/lib/derive";
import { startTour, type TourSide } from "@/lib/tour/state";
import { useApp } from "./app-state";

const FILLS: [SampleKind, string][] = [
  ["mistakes", "Loan ad with mistakes"],
  ["clean", "Clean ad"],
  ["trick", "Ad that tries to trick the check"],
];

/** For people looking around. It floats outside the product and is not part of it. */
export function DemoControls() {
  const { data, say, clearUndo } = useApp();
  const router = useRouter();
  const path = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  const [asking, setAsking] = useState(false);
  const reviewer = path.startsWith("/review");
  // While someone fixes an ad with an image, offer a corrected one to put in.
  const fixing = data && path.match(/^\/marketer\/ads\/([^/]+)\/(check|fix)$/)?.[1];
  const working = fixing && data.ads[fixing] ? workingVersion(data, data.ads[fixing]) : undefined;
  const image = working && filesOf(data!, working).find((f) => f.kind === "image");

  const close = () => {
    if (ref.current) ref.current.open = false;
    setAsking(false);
  };
  useEffect(() => {
    const away = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) {
        if (e instanceof KeyboardEvent && el.contains(document.activeElement)) el.querySelector("summary")?.focus();
        close();
      }
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", away);
    };
  }, []);

  const tour = (side: TourSide) => {
    close();
    startTour(side);
  };
  const stage = (to: "waiting" | "changes" | "approved", place: string, text: string) => {
    clearUndo();
    setSample(to);
    say(text);
    close();
    router.push(place);
  };

  return (
    <div className="app-demo">
      <details className="cp-demo" ref={ref}>
        <summary>
          <Settings2 className="cp-i" aria-hidden />
          Demo controls
        </summary>
        <div>
          <section>
            <b>Guided tour</b>
            <div className="cp-row">
              <button type="button" disabled={!data} onClick={() => tour("marketer")}>
                As a marketer
              </button>
              <button type="button" disabled={!data} onClick={() => tour("reviewer")}>
                As a reviewer
              </button>
            </div>
          </section>
          <section>
            <b>Go to</b>
            <div className="cp-row">
              <Link href="/" onClick={close}>Home</Link>
              <Link href="/marketer" onClick={close}>Marketer</Link>
              <Link href="/review" onClick={close}>Reviewer</Link>
            </div>
          </section>
          {fixing && image && (
            <section>
              <b>On this screen</b>
              <div className="cp-row">
                <button
                  type="button"
                  onClick={() => {
                    putCorrectedImage(fixing, image.id);
                    say("The image was replaced with a corrected one");
                    close();
                  }}
                >
                  Swap in a corrected image
                </button>
              </div>
            </section>
          )}
          <section>
            <b>Fill in a sample ad</b>
            <div className="cp-row">
              {FILLS.map(([kind, label]) => (
                <Link key={kind} href={`/marketer/new?sample=${kind}`} onClick={close}>
                  {label}
                </Link>
              ))}
            </div>
          </section>
          <section>
            <b>Set the sample ad to</b>
            <div className="cp-row">
              <button type="button" disabled={!data} onClick={() => stage("waiting", reviewer ? `/review?ad=${LISTING_ID}` : "/marketer?tab=waiting", "The sample ad is waiting for a reviewer")}>
                Waiting
              </button>
              <button type="button" disabled={!data} onClick={() => stage("changes", `/marketer/ads/${LISTING_ID}/fix`, "The sample ad was sent back with 2 comments")}>
                Changes requested
              </button>
              <button type="button" disabled={!data} onClick={() => stage("approved", `/review/ads/${LISTING_ID}/record`, "The sample ad is approved")}>
                Approved
              </button>
            </div>
          </section>
          <section>
            <b>Data</b>
            {asking ? (
              <>
                <p>This removes everything you added and puts the sample ads back.</p>
                <div className="cp-row">
                  <button
                    type="button"
                    onClick={() => {
                      clearUndo();
                      resetEverything();
                      say("Everything is back to the start");
                      close();
                      router.push("/");
                    }}
                  >
                    Yes, reset
                  </button>
                  <button type="button" onClick={() => setAsking(false)}>
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <div className="cp-row">
                <button type="button" disabled={!data} onClick={() => setAsking(true)}>
                  Reset everything
                </button>
              </div>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}
