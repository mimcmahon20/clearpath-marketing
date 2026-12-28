"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";
import { AdDialog } from "@/components/ad-dialog";
import { AdTable, type Cell, type TableRow } from "@/components/ad-table";
import { useApp } from "@/components/app-state";
import { Empty } from "@/components/parts";
import { Shell } from "@/components/shell";
import { daysUntil, relativeDay, shortDay } from "@/lib/dates";
import { commentsOn, sentVersion, standing, workingVersion } from "@/lib/derive";
import type { Ad, Data } from "@/lib/types";

const TABS = [
  ["needs", "Needs you", ["draft", "changes"]],
  ["waiting", "With compliance", ["waiting"]],
  ["approved", "Approved", ["approved"]],
  ["rejected", "Rejected", ["rejected"]],
] as const;
type Tab = (typeof TABS)[number][0];

const SORTS = {
  launch: { label: "Soonest launch first", by: (a: TableRow, b: TableRow) => (a.ad.launchDate || "9999").localeCompare(b.ad.launchDate || "9999") },
  newest: { label: "Newest first", by: (a: TableRow, b: TableRow) => b.ad.updatedAt - a.ad.updatedAt },
  oldest: { label: "Oldest first", by: (a: TableRow, b: TableRow) => a.ad.updatedAt - b.ad.updatedAt },
};

function launchCell(ad: Ad, now: number): Cell {
  if (!ad.launchDate) return { text: "No date yet" };
  const n = daysUntil(ad.launchDate, now);
  if (ad.status === "approved" && n <= 0) return { text: "Already running" };
  if (n < 0) return { text: shortDay(ad.launchDate, now), small: "Date has passed", tone: "is-rejected" };
  return { text: shortDay(ad.launchDate, now), ...(n <= 7 && { small: relativeDay(ad.launchDate, now), tone: ad.status === "approved" ? "" : "is-changes" }) };
}

function happening(data: Data, ad: Ad, now: number): Cell {
  switch (ad.status) {
    case "draft":
      return { text: "You haven’t sent it yet" };
    case "changes": {
      const n = commentsOn(data, ad.id, ad.version).length;
      return { text: `Reviewer asked for ${n} ${n === 1 ? "change" : "changes"}` };
    }
    case "waiting":
      return { text: sentVersion(data, ad)?.openedAt ? "A reviewer is reading it" : "Waiting for a reviewer" };
    case "rejected":
      return { text: "Reviewer said it can’t run", small: ad.rejectedReason };
    case "approved": {
      const s = standing(ad, now);
      return s.canRun ? { text: `Can run until ${shortDay(ad.runsUntil!, now)}`, small: s.tone ? s.text : undefined, tone: s.tone } : { text: `Expired ${shortDay(ad.runsUntil!, now)}`, small: "Take it down or renew it", tone: s.tone };
    }
  }
}

export function Submissions() {
  const { data, now } = useApp();
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const [open, setOpen] = useState<string | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  const ads = data ? Object.values(data.ads) : [];
  const groups = TABS.map(([key, label, statuses]) => ({ key, label, ads: ads.filter((a) => (statuses as readonly string[]).includes(a.status)) })).filter((g) => g.key !== "rejected" || g.ads.length || wanted === "rejected");
  const tab: Tab = groups.find((g) => g.key === wanted)?.key ?? "needs";
  const group = groups.find((g) => g.key === tab)!;
  const pick = (key: Tab) => router.replace(key === "needs" ? "/marketer" : `/marketer?tab=${key}`, { scroll: false });

  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (groups.findIndex((g) => g.key === tab) + step + groups.length) % groups.length;
    pick(groups[i].key);
    (tabs.current?.children[i] as HTMLElement)?.focus();
  };

  const rows: TableRow[] = !data
    ? []
    : group.ads.map((ad) => {
        const expiring = ad.status === "approved" && standing(ad, now).tone;
        return {
          ad,
          words: (sentVersion(data, ad) ?? workingVersion(data, ad))?.words ?? "",
          versioned: ad.status !== "draft",
          cells: [happening(data, ad, now), launchCell(ad, now)],
          action:
            ad.status === "changes"
              ? { label: "Fix", href: `/marketer/ads/${ad.id}/fix` }
              : ad.status === "draft"
                ? { label: "Finish", href: `/marketer/new?ad=${ad.id}` }
                : { label: expiring ? "Renew" : "View", onClick: () => setOpen(ad.id) },
        };
      });

  const empties = {
    needs: { title: "Nothing needs you", text: "Drafts and ads that need changes show up here." },
    waiting: { title: "Nothing is with compliance", text: "Ads you send wait here until a reviewer decides." },
    approved: { title: "No approved ads yet", text: "Once a reviewer approves an ad, it shows up here." },
    rejected: { title: "Nothing was rejected", text: "Ads that can’t run show up here with the reason." },
  };

  return (
    <Shell side="marketer" title="My submissions">
      <div className="app-top">
        <h1 className="title">My submissions</h1>
        <Link className="cp-btn cp-btn-main" href="/marketer/new">
          New request
        </Link>
      </div>
      {data && (
        <>
          <div className="cp-tabs" role="tablist" aria-label="Whose turn it is" ref={tabs} onKeyDown={key}>
            {groups.map((g) => (
              <button key={g.key} type="button" role="tab" id={`tab-${g.key}`} aria-selected={g.key === tab} aria-controls="tab-panel" tabIndex={g.key === tab ? 0 : -1} onClick={() => pick(g.key)}>
                {g.label} ({g.ads.length})
              </button>
            ))}
          </div>
          <div className="app-panel" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
            <AdTable
              key={tab}
              rows={rows}
              first="40%"
              columns={[
                { head: "What’s happening", width: "30%", plain: true },
                { head: "Launches", width: "16%" },
              ]}
              sorts={SORTS}
              empty={<Empty {...empties[tab]} />}
            />
          </div>
        </>
      )}
      <AdDialog marketer ad={open && data ? (data.ads[open] ?? null) : null} onClose={() => setOpen(null)} />
    </Shell>
  );
}
