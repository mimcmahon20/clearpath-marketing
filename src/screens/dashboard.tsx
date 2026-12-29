"use client";

import { CircleCheck, RefreshCw, Timer, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/app-state";
import { HistoryButton } from "@/components/history";
import { Shell } from "@/components/shell";
import { DAY, relativeDay, shortDay } from "@/lib/dates";
import { metrics, PERIOD_DAYS, runningOut, sentVersion, standing, WEEKS, type Metrics } from "@/lib/derive";
import { partnerOf } from "@/lib/partner";
import type { Ad } from "@/lib/types";

interface Bar {
  label: string;
  count: number;
  note?: string;
  href?: string;
}

function Bars({ list, none, room = 85 }: { list: Bar[]; none: string; /** How much of the width the longest bar takes. The number and note sit beside it. */ room?: number }) {
  const most = Math.max(...list.map((b) => b.count), 0);
  if (!most) return <p className="cp-muted">{none}</p>;
  return (
    <ul className="cp-bars">
      {list.map(({ label, count, note, href }) => (
        <li key={label}>
          {href && count > 0 ? <Link href={href}>{label}</Link> : label}
          <i style={{ "--v": (count / most) * room } as React.CSSProperties}>
            {count}
            {note && count > 0 && <small>{note}</small>}
          </i>
        </li>
      ))}
    </ul>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const forDays = (n: number) => (n < 1 ? plural(Math.max(1, Math.round(n * 24)), "hour") : `${n.toFixed(1)} days`);
const percent = (n: number) => `${Math.round(n * 100)}%`;

interface Stat {
  icon: LucideIcon;
  label: string;
  now: number | null;
  before?: number | null;
  show: (n: number) => string;
  better?: "lower" | "higher";
  note: string;
}

/** What the number was in the period before, in green when it got better and amber when it got worse. */
function Was({ now, before, show, better }: Stat) {
  if (now === null || before === null || before === undefined) return null;
  const same = show(now) === show(before);
  const good = better === "lower" ? now < before : now > before;
  return (
    <dd className={`app-was${same ? "" : good ? " is-approved" : " is-changes"}`}>
      {same ? "Same as" : `Was ${show(before)}`} the {PERIOD_DAYS} days before
    </dd>
  );
}

function Weeks({ weeks, now }: { weeks: Metrics["weeks"]; now: number }) {
  const most = Math.max(...weeks.map((w) => w.days ?? 0));
  if (!most) return <p className="cp-muted">No decisions in the last {WEEKS} weeks.</p>;
  return (
    <ol className="app-weeks">
      {weeks.map((w, i) => (
        <li key={i}>
          <b>{w.days === null ? "None" : w.days.toFixed(1)}</b>
          <i style={{ height: `${((w.days ?? 0) / most) * 100}%` }} aria-hidden />
          <span>{i === weeks.length - 1 ? "Last 7 days" : shortDay(w.from, now)}</span>
        </li>
      ))}
    </ol>
  );
}

function lasts(ad: Ad, now: number): string {
  const partner = partnerOf(ad);
  const day = shortDay(ad.runsUntil!, now);
  return `${partner ? `From ${partner} · ` : ""}${standing(ad, now).canRun ? `Expires ${day} (${relativeDay(ad.runsUntil!, now).toLowerCase()})` : `Expired ${day}. It must come down or be renewed`}`;
}

export function Dashboard() {
  const { data, now } = useApp();
  if (!data) return <Shell side="reviewer" title="Dashboard">{null}</Shell>;
  const m = metrics(data, now);
  const ending = runningOut(data, now);
  const change = m.decided - m.before.decided;
  const stats: Stat[] = [
    { icon: Timer, label: "Time to a decision", now: m.days, before: m.before.days, show: forDays, better: "lower", note: `For each round${m.daysToApproved === null ? "" : `. First sent to approved: ${forDays(m.daysToApproved)}`}` },
    { icon: RefreshCw, label: "Rounds per ad", now: m.rounds, before: m.before.rounds, show: (n) => n.toFixed(1), better: "lower", note: "1.0 means no ad goes back" },
    { icon: CircleCheck, label: "Approved first time", now: m.firstTime, before: m.before.firstTime, show: percent, better: "higher", note: m.finished ? `${m.passed} of ${plural(m.finished, "finished ad")}` : "No changes needed" },
    { icon: TriangleAlert, label: "At risk of launching late", now: m.atRisk.length, show: String, note: "Not approved, launches within 7 days" },
  ];
  const wait = (w: { longest: number }) => `longest ${forDays(w.longest / DAY)}`;
  return (
    <Shell side="reviewer" title="Dashboard">
      <div className="app-top">
        <div>
          <h1 className="title">Dashboard</h1>
          <p className="cp-muted">
            Last {PERIOD_DAYS} days · {plural(m.decided, "decision")} made
            {m.before.decided > 0 && change !== 0 && `, ${change > 0 ? "up" : "down"} from ${m.before.decided}`} · Includes sample ads
          </p>
        </div>
      </div>
      <section className="cp-card cp-stack">
        <dl className="cp-stats">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="app-with-icon"><s.icon className="cp-i" aria-hidden />{s.label}</dt>
              <dd>{s.now === null ? "None yet" : s.show(s.now)}</dd>
              <Was {...s} />
              <dd>{s.note}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="cp-card cp-stack">
        <div>
          <h2 className="heading">Time to a decision by week</h2>
          <p className="cp-muted">Average days, last {WEEKS} weeks</p>
        </div>
        <Weeks weeks={m.weeks} now={now} />
      </section>
      <div className="app-cols">
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">Where ads are waiting</h2>
            <Bars
              none="No ads are waiting."
              room={45}
              list={[
                { label: "For a reviewer", count: m.waiting.reviewer.count, note: wait(m.waiting.reviewer), href: "/review/all" },
                { label: "In review", count: m.waiting.inReview.count, note: wait(m.waiting.inReview), href: "/review/all" },
                { label: "With the marketer", count: m.waiting.marketer.count, note: wait(m.waiting.marketer) },
              ]}
            />
          </section>
        </div>
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">What the automatic check finds most</h2>
            <Bars none="The automatic check hasn’t found any problems." list={m.problems} />
          </section>
        </div>
      </div>
      <section className="cp-card cp-stack">
        <h2 className="heading">At risk of launching late</h2>
        {m.atRisk.length ? (
          <ul className="app-risk">
            {m.atRisk.map((ad) => (
              <li key={ad.id}>
                <div>
                  <b>{ad.name}</b>
                  <p className="cp-muted">
                    Launches {shortDay(ad.launchDate, now)} ({relativeDay(ad.launchDate, now).toLowerCase()}) · {ad.status === "changes" ? "With the marketer to fix" : sentVersion(data, ad)?.openedAt ? "In review" : "Waiting for a reviewer"}
                  </p>
                </div>
                {ad.status === "waiting" ? (
                  <Link className="cp-btn" href={`/review?ad=${ad.id}`} aria-label={`Review ${ad.name}`}>
                    Review this ad
                  </Link>
                ) : (
                  <HistoryButton ad={ad} />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="cp-muted">Nothing is at risk right now.</p>
        )}
      </section>
      <section className="cp-card cp-stack">
        <div>
          <h2 className="heading">Approvals running out</h2>
          <p className="cp-muted">The marketer sees these under “Needs you”, so they can renew them or take them down.</p>
        </div>
        {ending.length ? (
          <ul className="app-risk">
            {ending.map((ad) => (
              <li key={ad.id}>
                <div>
                  <b>{ad.name}</b>
                  <p className="cp-muted">{lasts(ad, now)}</p>
                </div>
                <Link className="cp-btn" href={`/review/ads/${ad.id}/record`} aria-label={`Open ${ad.name}`}>
                  Open
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cp-muted">Nothing expires in the next 30 days.</p>
        )}
      </section>
    </Shell>
  );
}
