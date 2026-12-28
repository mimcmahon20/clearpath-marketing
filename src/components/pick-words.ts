/** Finds which of the ad's words are selected, as a place in the original text. Half-picked words count whole. */
export function pickedWords(root: HTMLElement | null, text: string): { start: number; end: number; quote: string } | null {
  const selection = window.getSelection();
  if (!root || !selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  let start = Infinity;
  let end = -1;
  for (const span of root.querySelectorAll<HTMLElement>("[data-start]")) {
    if (!range.intersectsNode(span)) continue;
    const base = Number(span.dataset.start);
    const length = span.textContent!.length;
    const inside = (node: Node, offset: number) => (node.nodeType === Node.TEXT_NODE ? offset : offset ? length : 0);
    const from = span.contains(range.startContainer) ? inside(range.startContainer, range.startOffset) : 0;
    const to = span.contains(range.endContainer) ? inside(range.endContainer, range.endOffset) : length;
    if (to <= from) continue;
    start = Math.min(start, base + from);
    end = Math.max(end, base + to);
  }
  return end > start ? wholeWords(text, start, end) : null;
}

const WORD = /[\p{L}\p{N}$%’'-]/u;

export function wholeWords(text: string, start: number, end: number) {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start === end) return null;
  if (WORD.test(text[start])) while (start > 0 && WORD.test(text[start - 1])) start--;
  if (WORD.test(text[end - 1])) while (end < text.length && WORD.test(text[end])) end++;
  return { start, end, quote: text.slice(start, end) };
}
