"use client";

import Link from "next/link";
import { useState } from "react";
import { AdDialog } from "@/components/ad-dialog";
import { AdTable, type TableRow } from "@/components/ad-table";
import { useApp } from "@/components/app-state";
import { TURN_ICON } from "@/components/icons";
import { Empty } from "@/components/parts";
import { Shell } from "@/components/shell";
import { shortDay } from "@/lib/dates";
import { sentVersion, standing } from "@/lib/derive";
import { publisherLabel } from "@/lib/labels";

const SORTS = {
  newest: { label: "Newest first", by: (a: TableRow, b: TableRow) => (b.ad.approvedAt ?? 0) - (a.ad.approvedAt ?? 0) },
  expires: { label: "Expires soonest", by: (a: TableRow, b: TableRow) => (a.ad.runsUntil ?? "").localeCompare(b.ad.runsUntil ?? "") },
};

/** Everyone's approved ads. A reviewer opens the record; a marketer opens the ad to use it. */
export function Library({ side }: { side: "marketer" | "reviewer" }) {
  const { data, now } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const rows: TableRow[] = !data
    ? []
    : Object.values(data.ads)
        .filter((ad) => ad.status === "approved")
        .map((ad) => {
          const s = standing(ad, now);
          return {
            ad,
            words: sentVersion(data, ad)?.words ?? "",
            versioned: true,
            cells: [{ text: publisherLabel(ad) }, { text: shortDay(ad.approvedAt!, now) }, { text: shortDay(ad.runsUntil!, now), small: s.text, smallIcon: s.canRun ? (s.tone ? TURN_ICON.soon : TURN_ICON.approved) : TURN_ICON.rejected, tone: s.tone || "is-approved" }],
            action: side === "reviewer" ? { label: "Open", href: `/review/ads/${ad.id}/record` } : { label: "View", onClick: () => setOpen(ad.id) },
          };
        });

  return (
    <Shell side={side} title="Approved library">
      <div className="app-top">
        <h1 className="title">Approved library</h1>
      </div>
      {data && (
        <div className="app-panel">
          <AdTable
            rows={rows}
            first="40%"
            columns={[
              { head: "Published by", width: "18%" },
              { head: "Approved", width: "14%" },
              { head: "Can run until", width: "15%" },
            ]}
            sorts={SORTS}
            empty={
              <Empty title="No approved ads yet" text="Approved ads from everyone show up here, ready to use.">
                <Link className="cp-btn" href={side === "marketer" ? "/marketer" : "/review"}>
                  {side === "marketer" ? "Go to my submissions" : "Go to reviewing"}
                </Link>
              </Empty>
            }
          />
        </div>
      )}
      <AdDialog marketer ad={open && data ? (data.ads[open] ?? null) : null} onClose={() => setOpen(null)} />
    </Shell>
  );
}
