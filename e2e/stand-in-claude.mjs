// Stands in for Claude in the browser tests, so they cost nothing and can make it slow, busy or wrong.
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 3199);

const finding = (source, quote, title, suggestion = null) => ({ source, quote, rule: "other", title, why: "a borrower could be misled by it.", suggestion });

const message = (text, stop = "end_turn") => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-6",
  content: [{ type: "text", text }],
  stop_reason: stop,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

createServer(async (req, res) => {
  let body = "";
  for await (const part of req) body += part;
  const send = (status, json) => {
    res.writeHead(status, { "content-type": "application/json", "x-should-retry": "false" });
    res.end(JSON.stringify(json));
  };
  if (req.method !== "POST") return send(200, { ok: true });

  const asked = JSON.parse(body).messages[0].content[0].text;
  const ad = JSON.parse(asked.slice(asked.indexOf("{")));
  const { words } = ad;
  if (words.includes("[slow]")) return; // Never answers.
  if (words.includes("[busy]")) return send(429, { type: "error", error: { type: "rate_limit_error", message: "Too many requests" } });
  if (words.includes("[spent]")) return send(400, { type: "error", error: { type: "invalid_request_error", message: "Your credit balance is too low" } });
  if (words.includes("[garbled]")) return send(200, message("I think this ad looks fine!"));
  if (words.includes("[cut off]")) return send(200, message('{"files": [', "max_tokens"));

  const files = ad.files.filter((f) => f.pictures).map((f) => ({ id: f.id, text: "Words in the picture" }));
  const findings = [];
  if (words.includes("Act now")) findings.push(finding("words", "Act now", "This rushes people", "Take your time"));
  if (words.includes("[made up]")) {
    findings.push(finding("words", "words that are not in the ad", "Made-up quote"));
    findings.push(finding("words", "low rates", "Vague rate", "rates from 4.99% APR"));
  }
  send(200, message(JSON.stringify({ files, findings })));
}).listen(PORT);
