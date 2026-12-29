"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { needsMarketer, waitingAds } from "@/lib/derive";
import { useTourStep } from "@/lib/tour/state";
import { useApp } from "./app-state";
import { Toasts } from "./toasts";

const NAV = {
  marketer: [
    ["/marketer", "My submissions"],
    ["/marketer/library", "Approved library"],
  ],
  reviewer: [
    ["/review", "Review ads"],
    ["/review/library", "Approved library"],
    ["/review/dashboard", "Dashboard"],
  ],
} as const;

/** The frame around every screen: header, page, and the bar at the bottom that messages sit on. */
export function Shell({ side, title, bar, children, wide = true }: { side?: keyof typeof NAV; title: string; bar?: ReactNode; children: ReactNode; wide?: boolean }) {
  const path = usePathname();
  const { data, now, kept } = useApp();
  const arriving = useTourStep() ? "tour-arrive" : "";
  useEffect(() => {
    document.title = title ? `${title} · ClearPath Review` : "ClearPath Review";
  }, [title]);

  const links = side ? NAV[side] : [];
  // What waits on this person, beside the link that leads to it. Null while it is still loading.
  const count = !data ? null : side === "marketer" ? needsMarketer(data, now).length : waitingAds(data, now).length;
  // The deepest link that holds this page is the current one. An approval record belongs to the library.
  const at = path.endsWith("/record") ? "/review/library" : path;
  const current = [...links].sort((a, b) => b[0].length - a[0].length).find(([href]) => at === href || at.startsWith(`${href}/`))?.[0];

  return (
    <>
      {side && (
        <header className="cp-header">
          <Link className="cp-name" href="/">
            ClearPath Review
          </Link>
          <nav className="cp-nav" aria-label="Main">
            {links.map(([href, label], i) => (
              <Link
                key={href}
                href={href}
                aria-current={href === current ? "page" : undefined}
                aria-label={i === 0 && count ? `${label}, ${side === "marketer" ? `${count} ${count === 1 ? "needs" : "need"} you` : `${count} left to review`}` : undefined}
              >
                <span data-t={label}>{label}</span>
                {i === 0 && count !== 0 && (
                  <b className={`app-count${count === null ? " is-loading" : ""}`} aria-hidden>
                    {count ?? 0}
                  </b>
                )}
              </Link>
            ))}
          </nav>
        </header>
      )}
      <main className={`${wide ? "" : "is-narrow"} ${arriving}`.trim() || undefined} aria-busy={!data}>
        {!kept && (
          <p className="app-warn" role="status">
            <TriangleAlert className="cp-i" aria-hidden />
            Your browser is blocking storage, so your work won’t be kept when you close this page.
          </p>
        )}
        {children}
      </main>
      <div className="app-bar">
        <Toasts />
        {bar && <div className="cp-bar" data-tour="bar">{bar}</div>}
      </div>
    </>
  );
}
