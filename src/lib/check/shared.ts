import { z } from "zod";
import type { BasicReason, Finding } from "../types";

/** What the browser and the check service send each other. */

export const MAX_WORDS = 10_000;
export const MAX_IMAGES = 3;
export const MAX_FILES = 3;
export const CHECK_TIMEOUT_MS = 30_000;

/** Vercel refuses requests over 4.5 MB, so all pictures together stay well under it. */
export const MAX_IMAGE_CHARS = 1_250_000;

export const CheckRequest = z.object({
  product: z.enum(["loan", "card", "mortgage", "other"]),
  words: z.string().max(MAX_WORDS),
  files: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: z.string().max(255),
        /** Set when the file has been read already. */
        text: z.string().max(MAX_WORDS).nullable(),
        images: z
          .array(z.object({ type: z.literal("image/jpeg"), data: z.string().max(MAX_IMAGE_CHARS).regex(/^[A-Za-z0-9+/]+=*$/) }))
          .max(MAX_IMAGES),
      }),
    )
    .max(MAX_FILES)
    .refine((files) => files.reduce((n, f) => n + f.images.length, 0) <= MAX_IMAGES, "Too many pictures"),
});
export type CheckRequest = z.infer<typeof CheckRequest>;

export type CheckResponse =
  | { mode: "full"; texts: Record<string, string>; findings: Finding[] }
  | { mode: "basic"; reason: BasicReason };
