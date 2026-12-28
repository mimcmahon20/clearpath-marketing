"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkAd, checkByRules } from "@/lib/check/client";
import { saveFindings } from "@/lib/data/actions";
import { store } from "@/lib/data/store";
import { filesOf, workingVersion } from "@/lib/derive";

/** Runs the automatic check on the version the marketer is working on and stores what it found. */
export function useCheck(adId: string) {
  const [busy, setBusy] = useState(false);
  const running = useRef<Promise<void> | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);

  const run = useCallback(() => {
    running.current ??= (async () => {
      setBusy(true);
      try {
        // If the ad changes while it is being checked, that result is about old words. Check again.
        for (let tries = 0; tries < 3; tries++) {
          const { data } = store.getSnapshot();
          const ad = data?.ads[adId];
          const v = data && ad && workingVersion(data, ad);
          if (!data || !ad || !v) return;
          const about = [ad.product ?? "other", v.words, filesOf(data, v)] as const;
          const result = await (ad.tour ? checkByRules(...about, "tour") : checkAd(...about));
          const after = store.getSnapshot().data;
          const same = after?.ads[adId] && workingVersion(after, after.ads[adId]);
          if (!same) return;
          if (same.words !== v.words || same.fileIds.join() !== v.fileIds.join()) continue;
          saveFindings(adId, result.run, result.findings, result.texts, result.readBy);
          return;
        }
      } finally {
        running.current = null;
        if (here.current) setBusy(false);
      }
    })();
    return running.current;
  }, [adId]);

  return { busy, run };
}
