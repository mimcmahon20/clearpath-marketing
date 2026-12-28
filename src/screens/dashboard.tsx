"use client";

import { CircleCheck, RefreshCw, Timer, TriangleAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/app-state";
import { HistoryButton } from "@/components/history";
import { Shell } from "@/components/shell";
import { relativeDay, shortDay } from "@/lib/dates";
import { metrics, PERIOD_DAYS, sentVersion } from "@/lib/derive";

function Bars({ list, none }: { list: [label: string, count: number][]; none: string }) {
  const most = Math.max(...list.map(([, n]) => n), 0);
  if (!most) return <p className="cp-muted">{none}</p>;
  return (
    <ul className="cp-bars">
      {list.map(([label, n]) => (
        <li key={label}>
          {label}
          {/* The number sits beside its bar, so the bars stop short of the full width. */}
          <i style={{ "--v": (n / most) * 85 } as React.CSSProperties}>{n}</i>
        </li>
      ))}
    </ul>
  );
}

const one = (n: number | null, unit = "") => (n === null ? "None yet" : `${n.toFixed(1)}${unit}`);

export function Dashboard() {
  const { data, now } = useApp();
  if (!data) return <Shell side="reviewer" title="Dashboard">{null}</Shell>;
  const m = metrics(data, now);
  const days = m.days !== null && m.days < 1 ? `${Math.max(1, Math.round(m.days * 24))} hours` : one(m.days, " days");
  const stats: [LucideIcon, string, string, string][] = [
    [Timer, "Time to a decision", days, "Average, from sent to decided"],
    [RefreshCw, "Rounds per ad", one(m.rounds), "1.0 means no ad goes back"],
    [CircleCheck, "Approved first time", m.firstTime === null ? "None yet" : `${Math.round(m.firstTime * 100)}%`, "No changes needed"],
    [TriangleAlert, "At risk of launching late", String(m.atRisk.length), "Not approved, launches within 7 days"],
  ];
  return (
    <Shell side="reviewer" title="Dashboard">
      <div className="app-top">
        <div>
          <h1 className="title">Dashboard</h1>
          <p className="cp-muted">
            Last {PERIOD_DAYS} days · {m.decided} {m.decided === 1 ? "decision" : "decisions"} made
          </p>
        </div>
      </div>
      <section className="cp-card cp-stack">
        <dl className="cp-stats">
          {stats.map(([Icon, label, value, note]) => (
            <div key={label}>
              <dt className="app-with-icon"><Icon className="cp-i" aria-hidden />{label}</dt>
              <dd>{value}</dd>
              <dd>{note}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="app-cols">
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">Where ads are waiting</h2>
            <Bars
              none="No ads are waiting."
              list={[
                ["For a reviewer", m.waiting.reviewer],
                ["In review", m.waiting.inReview],
                ["With the marketer", m.waiting.marketer],
              ]}
            />
          </section>
        </div>
        <div style={{ flex: "1 1 440px" }}>
          <section className="cp-card cp-stack">
            <h2 className="heading">Most common problems</h2>
            <Bars none="The automatic check hasn’t found any." list={m.problems.map((p) => [p.label, p.count])} />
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
    </Shell>
  );
}
