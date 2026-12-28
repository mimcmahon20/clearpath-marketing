"use client";
/* eslint-disable @next/next/no-img-element -- a small picture that ships with the app */

import { newId } from "@/lib/data/actions";
import { fixedImage } from "@/lib/data/seed";
import type { AdFile } from "@/lib/types";

/** For people trying out a sample ad, who have no corrected image at hand. Like the demo controls, it is not part of the product. */
export function FixedImage({ file, onUse }: { file: AdFile | undefined; onUse: (file: AdFile) => void }) {
  const fixed = file && fixedImage(file);
  if (!fixed) return null;
  return (
    <div className="cp-demo app-fixed-image" role="group" aria-label="Demo helper">
      <img src={fixed.src} alt={`The fixed image. It says: ${fixed.words}`} />
      <div>
        <p>For this demo, there’s one ready to use.</p>
        <button type="button" onClick={() => onUse(fixed.make(newId()))}>
          Use a fixed image
        </button>
      </div>
    </div>
  );
}
