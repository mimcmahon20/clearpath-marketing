"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type KeyboardEvent } from "react";
import { AdDialog } from "@/components/ad-dialog";
import { AdTable, type Cell, type TableRow } from "@/components/ad-table";
import { useApp } from "@/components/app-state";
import { TURN_ICON } from "@/components/icons";
import { Empty } from "@/components/parts";
import { Shell } from "@/components/shell";
import { daysUntil, relativeDay, shortDay } from "@/lib/dates";
import { commentsOn, needsMarketer, sentVersion, standing, workingVersion } from "@/lib/derive";
import { useTourStep } from "@/lib/tour/state";
import { partnerOf } from "@/lib/partner";
import type { Ad, Data } from "@/lib/types";

const TABS = [
  // Also holds approvals that are running out, which stay under Approved too.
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
  if (ad.status === "approved" && n <= 0) return { text: shortDay(ad.launchDate, now) };
  if (n < 0) return { text: shortDay(ad.launchDate, now), small: "Date has passed", smallIcon: TURN_ICON.soon, tone: "is-rejected" };
  return { text: shortDay(ad.launchDate, now), ...(n <= 7 && { small: relativeDay(ad.launchDate, now), ...(ad.status !== "approved" && { smallIcon: TURN_ICON.soon }), tone: ad.status === "approved" ? "" : "is-changes" }) };
}

function happening(data: Data, ad: Ad, now: number): Cell {
  switch (ad.status) {
    case "draft":
      return { text: "You haven’t sent it yet", icon: TURN_ICON.needs };
    case "changes": {
      const n = commentsOn(data, ad.id, ad.version).length;
      return { text: `Reviewer asked for ${n} ${n === 1 ? "change" : "changes"}`, icon: TURN_ICON.changes, tone: "is-changes" };
    }
    case "waiting":
      return sentVersion(data, ad)?.openedAt ? { text: "A reviewer is reading it", icon: TURN_ICON.reading } : { text: "Waiting for a reviewer", icon: TURN_ICON.waiting };
    case "rejected":
      return { text: "Reviewer said it can’t run", small: ad.rejectedReason, icon: TURN_ICON.rejected };
    case "approved": {
      const s = standing(ad, now);
      return s.canRun ? { text: `Can run until ${shortDay(ad.runsUntil!, now)}`, small: s.tone ? s.text : undefined, tone: s.tone, ...(s.tone ? { smallIcon: TURN_ICON.soon } : {}), icon: TURN_ICON.approved } : { text: `Expired ${shortDay(ad.runsUntil!, now)}`, small: ad.takenDownAt ? "Taken down" : "Take it down or renew it", tone: s.tone, icon: TURN_ICON.rejected };
    }
  }
}

const OURS = "ClearPath";
const fromWhom = (row: TableRow) => partnerOf(row.ad) ?? OURS;

export function Submissions() {
  const { data, now } = useApp();
  const touring = useTourStep() === "start";
  const router = useRouter();
  const wanted = useSearchParams().get("tab");
  const [open, setOpen] = useState<string | null>(null);
  const tabs = useRef<HTMLDivElement>(null);

  const ads = data ? Object.values(data.ads) : [];
  const groups = TABS.map(([key, label, statuses]) => ({ key, label, ads: key === "needs" ? (data ? needsMarketer(data, now) : []) : ads.filter((a) => (statuses as readonly string[]).includes(a.status)) })).filter((g) => g.key !== "rejected" || g.ads.length || wanted === "rejected");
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
        const expiring = ad.status === "approved" && !ad.takenDownAt && standing(ad, now).tone;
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

  const names = [...new Set(rows.map((r) => partnerOf(r.ad) ?? OURS))].sort((a, b) => Number(b === OURS) - Number(a === OURS) || a.localeCompare(b));
  const from = { label: "From", options: [["", "Everyone"], ...names.map((n) => [n, n])] as [string, string][], of: fromWhom };

  const empties = {
    needs: { title: "Nothing needs you", text: "Drafts, ads that need changes and approvals that are running out show up here." },
    waiting: { title: "Nothing is with compliance", text: "Ads you send wait here until a reviewer decides." },
    approved: { title: "No approved ads yet", text: "Once a reviewer approves an ad, it shows up here." },
    rejected: { title: "Nothing was rejected", text: "Ads that can’t run show up here with the reason." },
  };

  return (
    <Shell side="marketer" title="My submissions">
      <div className="app-top">
        <h1 className="title">My submissions</h1>
        <Link className="cp-btn cp-btn-main" data-tour="new-request" href={touring ? "/marketer/new?sample=tour" : "/marketer/new"}>
          <Plus className="cp-i" aria-hidden />
          New request
        </Link>
      </div>
      {data && (
        <>
          <div className="cp-tabs" role="tablist" aria-label="Whose turn it is" ref={tabs} onKeyDown={key}>
            {groups.map((g) => {
              const Icon = TURN_ICON[g.key];
              return (
              <button key={g.key} type="button" role="tab" id={`tab-${g.key}`} aria-selected={g.key === tab} aria-controls="tab-panel" tabIndex={g.key === tab ? 0 : -1} onClick={() => pick(g.key)}>
                <Icon className="cp-i" aria-hidden />
                {g.label} ({g.ads.length})
              </button>
              );
            })}
          </div>
          <div className="app-panel" role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
            <AdTable
              key={tab}
              rows={rows}
              partners
              filter={names.length > 1 ? from : undefined}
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
