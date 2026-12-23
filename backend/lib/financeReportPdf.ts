import { ANJUMAN_LOGO_PNG_BASE64 } from "../assets/anjumanLogo";
import { pngToRgb, textCmd, wrapObject } from "./financeDocumentPdf";
import { fromPaisa } from "./financeCalc";
import { generatedText } from "./financeReportFiles";
import type { Cell, FinanceReport, ReportColumn, ReportSection } from "./financeReports";
import { textWidth, wrapPdfText } from "./pdfText";

// A4 landscape. Same small built-in PDF writer as the receipts; no outside service or font.
const W = 842, H = 595, LEFT = 36, RIGHT = W - 36, FOOT = 46;
const GREEN = "0.063 0.243 0.188", INK = "0.09 0.169 0.141", GREY = "0.31 0.38 0.35";
const POSITIVE = "0.086 0.514 0.361", NEGATIVE = "0.706 0.137 0.094";

export function pdfMoney(paisa: number, signed: boolean): string {
  const text = Math.abs(fromPaisa(paisa)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return paisa < 0 ? `-${text}` : signed && paisa > 0 ? `+${text}` : text;
}

const dateText = (day: string) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? day.split("-").reverse().join("/") : day);
const isMovement = (label: string) => /\([+-]\)|^Difference$/.test(label);
/** Common marks the built-in PDF font cannot print. */
const printable = (value: string) => value.replace(/[·–—−]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
function cellText(value: Cell, column: ReportColumn): string {
  if (value === null || value === "") return "";
  if (typeof value === "number") return column.type === "money" ? pdfMoney(value, isMovement(column.label)) : String(value);
  return column.type === "date" ? dateText(value) : printable(value);
}

export function reportToPdf(report: FinanceReport): Buffer {
  const pages: string[][] = [];
  let ops: string[] = [], y = 0;
  const rightText = (font: "F1" | "F2", size: number, x: number, at: number, text: string, color: string) =>
    ops.push(textCmd(font, size, Number((x - textWidth(text, size, font === "F2" ? "bold" : "regular")).toFixed(2)), at, text, color));

  function newPage() {
    ops = [];
    pages.push(ops);
    const first = pages.length === 1, bar = first ? 74 : 30;
    ops.push(`${GREEN} rg 0 ${H - bar} ${W} ${bar} re f`);
    if (first) {
      ops.push(`q 50 0 0 50 ${LEFT} ${H - 62} cm /Im1 Do Q`);
      ops.push(textCmd("F2", 17, LEFT + 62, H - 34, "ANJUMAN-E-ARAIAN FAISALABAD", "1 1 1"));
      ops.push(textCmd("F2", 12, LEFT + 62, H - 54, report.title, "1 1 1"));
      rightText("F2", 9.5, RIGHT, H - 30, `Report No. ${report.reference}`, "1 1 1");
      rightText("F1", 9, RIGHT, H - 45, `Period: ${report.period}`, "1 1 1");
      rightText("F1", 9, RIGHT, H - 59, `Issued: ${generatedText(report)}`, "1 1 1");
    } else {
      ops.push(textCmd("F2", 9.5, LEFT, H - 19, `Anjuman-e-Araian Faisalabad | ${report.title}`, "1 1 1"));
      rightText("F1", 9, RIGHT, H - 19, `Report No. ${report.reference}`, "1 1 1");
    }
    y = H - bar - 20;
  }
  const room = (needed: number) => { if (y - needed < FOOT) { newPage(); return true; } return false; };

  newPage();
  ops.push(textCmd("F1", 9, LEFT, y, `Accounts: ${report.scope}     Prepared by: ${report.generatedBy}     All amounts in Pakistani rupees (PKR)`, GREY));
  y -= 14;
  const box = (RIGHT - LEFT) / Math.max(report.summary.length, 1);
  report.summary.forEach((item, i) => {
    ops.push(`0.969 0.973 0.961 rg 0.82 0.85 0.82 RG .6 w ${(LEFT + i * box).toFixed(2)} ${y - 42} ${(box - 6).toFixed(2)} 44 re B`);
    ops.push(textCmd("F1", 9, LEFT + i * box + 10, y - 13, item.label, GREY));
    ops.push(textCmd("F2", 13, LEFT + i * box + 10, y - 32, `Rs. ${pdfMoney(item.paisa, false)}`, item.paisa < 0 ? NEGATIVE : INK));
  });
  y -= 62;

  const SIZE = 8, LINE = 10;
  function drawSection(section: ReportSection) {
    const shown = section.columns.map((column, index) => ({ column, index })).filter((x) => !x.column.detail);
    const natural = shown.reduce((sum, x) => sum + x.column.width, 0);
    const scale = Math.min(1.35, (RIGHT - LEFT) / natural), widths = shown.map((x) => x.column.width * scale);
    const right = LEFT + widths.reduce((a, b) => a + b, 0);
    const numeric = (c: ReportColumn) => c.type === "money" || c.type === "count";
    const heading = (more: boolean) => {
      ops.push(textCmd("F2", 11, LEFT, y, section.title + (more ? " (continued)" : ""), GREEN));
      y -= 10;
      const labels = shown.map((x, i) => wrapPdfText(x.column.label, SIZE, widths[i] - 8, "bold", 2));
      const height = 8 + LINE * Math.max(...labels.map((l) => l.length));
      ops.push(`0.91 0.94 0.915 rg ${LEFT} ${(y - height).toFixed(2)} ${(right - LEFT).toFixed(2)} ${height} re f`);
      let x = LEFT;
      shown.forEach(({ column }, i) => {
        labels[i].forEach((text, n) => numeric(column) ? rightText("F2", SIZE, x + widths[i] - 4, y - 12 - n * LINE, text, INK) : ops.push(textCmd("F2", SIZE, Number((x + 4).toFixed(2)), y - 12 - n * LINE, text, INK)));
        x += widths[i];
      });
      y -= height;
    };
    const drawRow = (cells: Cell[], total: boolean) => {
      const font = total ? "bold" as const : "regular" as const;
      const texts = shown.map(({ column, index }, i) => wrapPdfText(cellText(cells[index], column), SIZE, widths[i] - 8, font, 4));
      const height = 7 + LINE * Math.max(...texts.map((t) => t.length));
      if (room(height)) heading(true);
      if (total) ops.push(`0.969 0.973 0.961 rg ${LEFT} ${(y - height).toFixed(2)} ${(right - LEFT).toFixed(2)} ${height} re f`);
      let x = LEFT;
      shown.forEach(({ column, index }, i) => {
        const value = cells[index];
        const color = typeof value === "number" && isMovement(column.label) ? (value < 0 ? NEGATIVE : value > 0 ? POSITIVE : INK) : INK;
        texts[i].forEach((text, n) => {
          if (!text) return;
          if (numeric(column)) rightText(total ? "F2" : "F1", SIZE, x + widths[i] - 4, y - 11 - n * LINE, text, color);
          else ops.push(textCmd(total ? "F2" : "F1", SIZE, Number((x + 4).toFixed(2)), y - 11 - n * LINE, text, color));
        });
        x += widths[i];
      });
      y -= height;
      ops.push(`0.86 0.88 0.86 RG .5 w ${LEFT} ${y.toFixed(2)} m ${right.toFixed(2)} ${y.toFixed(2)} l S`);
    };
    room(60);
    heading(false);
    if (!section.rows.length) { ops.push(textCmd("F1", 9, LEFT + 4, y - 13, "No records in this period.", GREY)); y -= 20; }
    else {
      section.rows.forEach((row) => drawRow(row, false));
      if (section.totals) drawRow(section.totals, true);
    }
    y -= 24;
  }
  report.sections.forEach(drawSection);

  const notes = [...report.notes];
  const unreadable = report.sections.some((s) => s.rows.some((row) => row.some((v, i) => typeof v === "string" && !s.columns[i].detail && /[^\x00-\x7E]/.test(printable(v)))));
  if (unreadable) notes.push("Some letters cannot be printed in this PDF and show as a question mark. The Excel copy shows them in full.");
  for (const note of notes) for (const line of wrapPdfText(note, 9, RIGHT - LEFT, "regular", 6)) { room(13); ops.push(textCmd("F1", 9, LEFT, y, line, GREY)); y -= 13; }

  room(70);
  y -= 46;
  const third = (RIGHT - LEFT) / 3;
  ["Prepared by", "Finance Secretary", "General Secretary"].forEach((label, i) => {
    const x = LEFT + i * third;
    ops.push(`${INK} RG .7 w ${x.toFixed(2)} ${y} m ${(x + third - 40).toFixed(2)} ${y} l S`);
    ops.push(textCmd("F1", 9, Number(x.toFixed(2)), y - 13, `${label} (signature and date)`, INK));
  });

  pages.forEach((page, i) => {
    ops = page;
    ops.push(textCmd("F1", 8, LEFT, 24, "Anjuman-e-Araian Faisalabad | Confidential finance record", GREY));
    rightText("F1", 8, RIGHT, 24, `Page ${i + 1} of ${pages.length}`, GREY);
  });

  const logo = pngToRgb(Buffer.from(ANJUMAN_LOGO_PNG_BASE64, "base64"));
  const text = (value: string) => Buffer.from(value, "latin1");
  const pageId = (i: number) => 6 + i * 2;
  const objects: Buffer[] = [
    text("<< /Type /Catalog /Pages 2 0 R >>"),
    text(`<< /Type /Pages /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] /Count ${pages.length} >>`),
    text("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    text("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"),
    Buffer.concat([text(`<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${logo.compressed.length} >>\nstream\n`), logo.compressed, text("\nendstream")]),
  ];
  pages.forEach((page, i) => {
    const stream = text(page.join("\n"));
    objects.push(text(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 5 0 R >> >> /Contents ${pageId(i) + 1} 0 R >>`));
    objects.push(Buffer.concat([text(`<< /Length ${stream.length} >>\nstream\n`), stream, text("\nendstream")]));
  });
  const parts: Buffer[] = [text("%PDF-1.4\n")];
  const offsets: number[] = [];
  let size = parts[0].length;
  objects.forEach((body, i) => { offsets.push(size); const part = wrapObject(i + 1, body); parts.push(part); size += part.length; });
  parts.push(text(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF`));
  return Buffer.concat(parts);
}
