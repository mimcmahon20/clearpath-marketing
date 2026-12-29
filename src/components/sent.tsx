"use client";

import { Send } from "lucide-react";
import Link from "next/link";
import { DAY, shortDay } from "@/lib/dates";
import { usualDays } from "@/lib/derive";
import type { Ad, Version } from "@/lib/types";
import { useApp } from "./app-state";
import { Lines } from "./history";

/** What happens after an ad is sent, drawn like the version history. */
export function NextSteps({ ad, version }: { ad: Ad; version: Version }) {
  const { data, now } = useApp();
  const reading = Boolean(version.openedAt);
  const due = version.sentAt! + (data ? usualDays(data, now).round : 2) * DAY;
  const when = due > now ? `Usually by ${shortDay(due, now)}` : "Taking longer than usual";
  const steps = [
    { title: `Version ${ad.version} sent`, detail: shortDay(version.sentAt!, now), cls: "is-sent" },
    { title: ad.version > 1 ? "The same reviewer checks what changed" : "A reviewer reads your ad", detail: reading ? "They have it open" : "Waiting for a reviewer", cls: "is-here" },
    { title: "They decide", detail: `${when}. Approve, ask for changes or reject`, cls: "is-later" },
    { title: "We email you", detail: "As soon as they decide", cls: "is-later" },
  ];
  return (
    <section className="cp-card cp-stack" data-tour="next-steps">
      <h2 className="heading">What happens next</h2>
      <ol className="cp-history app-next">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={s.cls === "is-here" ? "step" : undefined}>
            {i < steps.length - 1 && <Lines from="main" to="main" next={i > 0} />}
            <span className={`cp-node ${s.cls}`} aria-hidden>
              {i ? i + 1 : <Send className="cp-i" />}
            </span>
            <b>{s.title}</b>
            <span className="cp-muted">{s.detail}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SentBar() {
  return (
    <>
      <div>
        <b>Nothing to do until the reviewer decides</b>
      </div>
      <Link className="cp-btn" href="/marketer?tab=waiting">
        Go to my submissions
      </Link>
      <Link className="cp-btn cp-btn-main" href="/marketer/new">
        Send another ad
      </Link>
    </>
  );
}
