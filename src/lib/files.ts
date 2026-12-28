import { MAX_IMAGE_CHARS, MAX_WORDS } from "./check/shared";
import type { AdFile } from "./types";

/** Reading the files a marketer adds. The heavy readers load only when a file needs them. */

export const MAX_BYTES = 10 * 1024 * 1024;
export const ACCEPT = ".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.md,.srt,.vtt";
const SCAN_PAGES = 3;
const TEXT_PAGES = 20;

export class FileProblem extends Error {}

const extension = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";

export async function readUpload(id: string, file: File): Promise<AdFile> {
  if (file.size > MAX_BYTES) throw new FileProblem(`“${file.name}” is over 10 MB. Try a smaller copy.`);
  if (!file.size) throw new FileProblem(`“${file.name}” is empty.`);
  const base = { id, name: file.name, type: file.type, size: file.size, blob: file as Blob, text: "" };
  const ext = extension(file.name);

  if (/^image\/(png|jpeg|webp|gif)$/.test(file.type) || (!file.type && /^(png|jpe?g|webp|gif)$/.test(ext))) {
    const picture = await createImageBitmap(file).catch(() => null);
    if (!picture) throw new FileProblem(`We couldn’t open “${file.name}”. Try saving it as a PNG or JPG.`);
    picture.close();
    return { ...base, kind: "image", readBy: null };
  }
  if (file.type === "application/pdf" || ext === "pdf") return readPdf(base, file);
  if (/^(txt|md|srt|vtt)$/.test(ext) || file.type === "text/plain") {
    const text = spokenWords(await file.text()).slice(0, MAX_WORDS);
    if (!text) throw new FileProblem(`“${file.name}” has no words in it.`);
    return { ...base, kind: "script", text, readBy: "file" };
  }
  if (/^(video|audio)\//.test(file.type)) throw new FileProblem("We can’t read video or sound yet. Add its script or captions instead.");
  throw new FileProblem(`We can’t read “${file.name}”. Use an image, a PDF or a text file.`);
}

/** Captions without their numbers, times and tags. */
export function spokenWords(raw: string): string {
  const timed = /^\s*(?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}\s*-->/m.test(raw);
  const text = raw.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (!timed) return text.trim();
  return text
    .replace(/^WEBVTT.*$/m, "")
    .split("\n")
    .filter((line) => !/-->/.test(line) && !/^\s*\d+\s*$/.test(line) && !/^(?:NOTE|STYLE|REGION)\b/.test(line))
    .map((line) => line.replace(/<[^>]*>/g, "").trim())
    .filter((line, i, all) => line && line !== all[i - 1])
    .join("\n")
    .trim();
}

async function readPdf(base: Omit<AdFile, "kind" | "readBy">, file: File): Promise<AdFile> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/readers/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, TEXT_PAGES); n++) {
      const content = await (await pdf.getPage(n)).getTextContent();
      let line = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          lines.push(line);
          line = "";
        }
      }
      if (line) lines.push(line);
    }
    const text = lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n").slice(0, MAX_WORDS);
    const draw = async (n: number) => {
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, 1400 / Math.max(size.width, size.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      return toBlob(canvas, 0.85);
    };
    const preview = await draw(1);
    if (text.length >= 12) return { ...base, kind: "pdf", preview, text, readBy: "file" };
    const pages = [preview];
    for (let n = 2; n <= Math.min(pdf.numPages, SCAN_PAGES); n++) pages.push(await draw(n));
    return { ...base, kind: "pdf", preview, pages, readBy: null };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new FileProblem(`“${base.name}” has a password. Add a copy without one.`);
    throw new FileProblem(`We couldn’t open “${base.name}”. Try saving the PDF again.`);
  } finally {
    void task.destroy();
  }
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No picture"))), "image/jpeg", quality));

/** The pictures in a file that still need someone to read them. */
export async function picturesOf(file: AdFile): Promise<Blob[]> {
  if (file.pages) return file.pages;
  if (file.blob) return [file.blob];
  if (file.src) return [await (await fetch(file.src)).blob()];
  return [];
}

/** A copy small enough to send, with the small print still sharp. */
export async function shrink(picture: Blob): Promise<string> {
  const bitmap = await createImageBitmap(picture);
  try {
    for (const edge of [1568, 1280, 1024]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.9, 0.75, 0.6]) {
        const url = canvas.toDataURL("image/jpeg", quality);
        const data = url.slice(url.indexOf(",") + 1);
        if (data.length <= MAX_IMAGE_CHARS) return data;
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error("The picture is too big to send");
}

/** A gray copy. The reader skips colored words, such as red on cream, that it reads fine in gray. */
async function inGray(picture: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(picture);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

/** Reads pictures in the browser, for when Claude can't. */
export async function readPictures(pictures: Blob[]): Promise<string> {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    workerPath: "/readers/ocr.worker.min.js",
    corePath: "/readers",
    langPath: "/readers",
    workerBlobURL: false,
  });
  try {
    // The default mode expects a page of text and misses small print on an ad.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    const out: string[] = [];
    for (const picture of pictures) {
      const { data } = await worker.recognize(await inGray(picture));
      out.push(data.text);
    }
    return out.join("\n").split("\n").map((l) => l.trim()).filter((l) => /[\p{L}\d]/u.test(l)).join("\n").slice(0, MAX_WORDS);
  } finally {
    await worker.terminate();
  }
}
