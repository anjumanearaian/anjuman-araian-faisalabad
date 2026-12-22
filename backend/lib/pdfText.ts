// GOV-03/14: shared text measuring and wrapping for the built-in PDF generators (Helvetica /
// Helvetica-Bold, WinAnsi). Long values wrap onto extra lines instead of being cut or running
// off the page. Widths are the standard Adobe AFM metrics (per 1000 em) for ASCII 32-126.
const HELVETICA = [278,278,355,556,556,889,667,222,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,222,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HELVETICA_BOLD = [278,333,474,556,556,889,722,278,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,278,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

export type PdfFont = "regular" | "bold";

/** Width in points of text set in Helvetica (regular or bold) at the given size. */
export function textWidth(text: string, size: number, font: PdfFont = "regular"): number {
  const table = font === "bold" ? HELVETICA_BOLD : HELVETICA;
  let units = 0;
  for (const ch of String(text ?? "")) {
    const code = ch.charCodeAt(0);
    units += code >= 32 && code <= 126 ? table[code - 32] : 556; // non-ASCII is printed as "?" (556)
  }
  return (units * size) / 1000;
}

/**
 * Splits text into lines that each fit maxWidth points. Words longer than a line are broken.
 * maxLines caps the result; the last kept line ends with "..." only when text had to be dropped.
 */
export function wrapPdfText(text: unknown, size: number, maxWidth: number, font: PdfFont = "regular", maxLines = 12): string[] {
  const limit = maxWidth * 0.98; // small safety margin for rounding in viewers
  const words = String(text ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  const pushBroken = (word: string) => {
    let piece = "";
    for (const ch of word) {
      if (textWidth(piece + ch, size, font) > limit && piece) { lines.push(piece); piece = ch; }
      else piece += ch;
    }
    return piece;
  };
  for (const word of words) {
    const next = current ? current + " " + word : word;
    if (textWidth(next, size, font) <= limit) { current = next; continue; }
    if (current) lines.push(current);
    current = textWidth(word, size, font) > limit ? pushBroken(word) : word;
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last && textWidth(last + "...", size, font) > limit) last = last.slice(0, -1);
  kept[maxLines - 1] = last.trimEnd() + "...";
  return kept;
}
