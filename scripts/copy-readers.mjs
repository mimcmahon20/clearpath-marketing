// Puts the PDF and image readers where the browser can load them on demand.
// They stay out of the main bundle: most visits never need them.
import { cp, mkdir, readdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const from = (p) => path.join(root, "node_modules", p);
const to = path.join(root, "public", "readers");

await mkdir(to, { recursive: true });
await cp(from("pdfjs-dist/build/pdf.worker.min.mjs"), path.join(to, "pdf.worker.min.mjs"));
await cp(from("tesseract.js/dist/worker.min.js"), path.join(to, "ocr.worker.min.js"));
const core = from("tesseract.js-core");
for (const file of await readdir(core)) {
  if (file.endsWith("-lstm.wasm.js")) await cp(path.join(core, file), path.join(to, file));
}
await cp(from("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"), path.join(to, "eng.traineddata.gz"));
