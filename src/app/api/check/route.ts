import { askClaude, CheckUnavailable } from "@/lib/check/claude";
import { mergeFindings } from "@/lib/check/merge";
import { CheckRequest, type CheckResponse } from "@/lib/check/shared";

export const maxDuration = 40;

const MAX_BODY = 4_400_000;

const reply = (body: CheckResponse, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  // Only our own pages may spend the check's budget.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return reply({ mode: "basic", reason: "error" }, 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return reply({ mode: "basic", reason: "error" }, 413);

  const parsed = CheckRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ mode: "basic", reason: "error" }, 400);
  const ad = parsed.data;

  try {
    const answer = await askClaude(ad);
    const texts: Record<string, string> = {};
    for (const f of ad.files) texts[f.id] = f.images.length ? (answer.files.find((a) => a.id === f.id)?.text ?? "") : (f.text ?? "");
    const sources = [{ id: "words", text: ad.words }, ...ad.files.map((f) => ({ id: f.id, text: texts[f.id] }))];
    return reply({ mode: "full", texts, findings: mergeFindings(ad.product, sources, answer) });
  } catch (error) {
    // The browser runs the fixed rules on its own, so a check always gives an answer.
    return reply({ mode: "basic", reason: error instanceof CheckUnavailable ? error.reason : "error" });
  }
}
