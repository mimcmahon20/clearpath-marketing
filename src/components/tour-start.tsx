"use client";

import { Signpost } from "lucide-react";
import { startTour, type TourSide } from "@/lib/tour/state";
import { TOURS } from "@/lib/tour/steps";

export function TourStart({ side }: { side: TourSide }) {
  return (
    <button type="button" className="tour-start" onClick={() => startTour(side)}>
      <Signpost className="cp-i" aria-hidden />
      Show me how it works
      <span className="app-hidden"> as a {side}</span>
      <span className="tour-count">{TOURS[side].length} steps</span>
    </button>
  );
}
