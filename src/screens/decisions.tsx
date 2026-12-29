"use client";

import Link from "next/link";
import { AdTable, type Cell, type TableRow } from "@/components/ad-table";
import { useApp } from "@/components/app-state";
import { TURN_ICON } from "@/components/icons";
import { Empty } from "@/components/parts";
import { Shell } from "@/components/shell";
import { shortDay } from "@/lib/dates";
import { decisionOn, sentVersion, standing } from "@/lib/derive";
import { publisherLabel } from "@/lib/labels";
import type { Ad } from "@/lib/types";

const DECIDED: Partial<Record<Ad["status"], Cell>> = {
  approved: { text: "Approved", icon: TURN_ICON.approved, tone: "is-approved" },
  rejected: { text: "Rejected", icon: TURN_ICON.rejected, tone: "is-rejected" },
  changes: { text: "Sent back", icon: TURN_ICON.changes, tone: "is-changes" },
};

const FILTER = {
  label: "Decision",
  options: [
    ["all", "All decisions"],
    ["approved", "Approved"],
    ["rejected", "Rejected"],
    ["changes", "Sent back"],
  ] as [string, string][],
  of: (row: TableRow) => row.ad.status,
};

/** Every ad a reviewer has decided on, whichever way it went. */
export function Decisions() {
  const { data, now } = useApp();
  const at = (ad: Ad) => (data && decisionOn(data, ad)?.at) ?? 0;
  const runs = (ad: Ad): Cell => {
    if (ad.status !== "approved") return { text: ad.status === "rejected" ? "Can’t run" : "Not approved yet" };
    const s = standing(ad, now);
    return { text: shortDay(ad.runsUntil!, now), small: s.text, smallIcon: s.canRun ? (s.tone ? TURN_ICON.soon : TURN_ICON.approved) : TURN_ICON.rejected, tone: s.tone || "is-approved" };
  };
  const rows: TableRow[] = !data
    ? []
    : Object.values(data.ads)
        .filter((ad) => DECIDED[ad.status])
        .map((ad) => ({
          ad,
          words: [sentVersion(data, ad)?.words, ad.rejectedReason].filter(Boolean).join(" "),
          versioned: true,
          cells: [{ text: publisherLabel(ad) }, DECIDED[ad.status]!, { text: shortDay(at(ad), now) }, runs(ad)],
          action: { label: "Open", href: `/review/ads/${ad.id}/record` },
        }));
  const sorts = {
    newest: { label: "Newest first", by: (a: TableRow, b: TableRow) => at(b.ad) - at(a.ad) },
    expires: { label: "Expires soonest", by: (a: TableRow, b: TableRow) => (a.ad.runsUntil ?? "9999").localeCompare(b.ad.runsUntil ?? "9999") },
  };

  return (
    <Shell side="reviewer" title="Past decisions">
      <div className="app-top">
        <h1 className="title">Past decisions</h1>
      </div>
      {data && (
        <div className="app-panel">
          <AdTable
            rows={rows}
            first="31%"
            columns={[
              { head: "Published by", width: "16%" },
              { head: "Decision", width: "14%" },
              { head: "Decided", width: "13%" },
              { head: "Can run until", width: "15%" },
            ]}
            filter={FILTER}
            sorts={sorts}
            empty={
              <Empty title="No decisions yet" text="Every ad you approve, reject or send back shows up here.">
                <Link className="cp-btn" href="/review">
                  Go to reviewing
                </Link>
              </Empty>
            }
          />
        </div>
      )}
    </Shell>
  );
}
