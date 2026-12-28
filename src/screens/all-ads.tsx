"use client";

import { Eye, GitCompare } from "lucide-react";
import Link from "next/link";
import { AdTable, type TableRow } from "@/components/ad-table";
import { useApp } from "@/components/app-state";
import { RISK_ICON, TURN_ICON } from "@/components/icons";
import { Empty } from "@/components/parts";
import { Shell } from "@/components/shell";
import { daysUntil, relativeDay, shortDay } from "@/lib/dates";
import { riskOf, sentVersion, waitingAds } from "@/lib/derive";
import { publisherLabel } from "@/lib/labels";

export function AllAds() {
  const { data, now } = useApp();
  const ads = data ? waitingAds(data, now) : [];
  const order = new Map(ads.map((ad, i) => [ad.id, i]));
  const rows: TableRow[] = !data
    ? []
    : ads.map((ad) => {
        const n = daysUntil(ad.launchDate, now);
        const risk = riskOf(data, ad);
        return {
          ad,
          words: sentVersion(data, ad)?.words ?? "",
          versioned: true,
          cells: [
            { text: publisherLabel(ad) },
            { text: risk, icon: RISK_ICON[risk], tone: risk === "High" ? "is-rejected" : risk === "Medium" ? "is-changes" : "is-approved" },
            { text: shortDay(ad.launchDate, now), ...(n <= 7 && { small: n < 0 ? "Date has passed" : relativeDay(ad.launchDate, now), smallIcon: TURN_ICON.soon, tone: n < 0 ? "is-rejected" : n <= 2 ? "is-changes" : "" }) },
            ad.version > 1 ? { text: "Changes only", icon: GitCompare } : { text: "First look", icon: Eye },
          ],
          action: { label: "Open", href: `/review?ad=${ad.id}` },
        };
      });
  const sorts = {
    urgent: { label: "Most urgent first", by: (a: TableRow, b: TableRow) => order.get(a.ad.id)! - order.get(b.ad.id)! },
    launch: { label: "Soonest launch first", by: (a: TableRow, b: TableRow) => a.ad.launchDate.localeCompare(b.ad.launchDate) },
  };
  return (
    <Shell side="reviewer" title="All ads waiting">
      <div className="app-top">
        <h1 className="title">All ads waiting</h1>
        {rows.length > 0 && (
          <Link className="cp-btn cp-btn-main" href="/review">
            Start reviewing
          </Link>
        )}
      </div>
      {data && (
        <div className="app-panel">
          <AdTable
            rows={rows}
            first="36%"
            columns={[
              { head: "From", width: "15%" },
              { head: "Risk", width: "10%" },
              { head: "Launches", width: "13%" },
              { head: "Round", width: "14%" },
            ]}
            sorts={sorts}
            empty={<Empty title="You’re all caught up" text="New ads show up here as soon as they arrive." />}
          />
        </div>
      )}
    </Shell>
  );
}
