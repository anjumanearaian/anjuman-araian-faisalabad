// GOV-03/06/09: makes a real PDF file on this phone or computer. Nothing is sent to an outside service, and Urdu is drawn by the device itself.
// The server has no PDF program, so this is the one way to get a file that can be saved or sent on WhatsApp.
export type SheetSection = { title?: string; text?: string; rows?: [string, string][] };
export type Sheet = { file: string; title: string; line?: string; photo?: Blob | null; focus?: { x: number; y: number; z: number }; place?: (ratio: number, f?: any) => { width: number; height: number; left: number; top: number }; chips?: string[]; sections: SheetSection[]; note: string };
const W = 1240, H = 1754, M = 90, GREEN = "#1a4d2e", SANS = '"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif', URDU = '"Noto Nastaliq Urdu","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif';
const rtl = (s: string) => /[\u0600-\u06ff]/.test(s.match(/\p{L}/u)?.[0] || "");

/** Puts finished page pictures into one PDF. Plain PDF 1.4, no library. */
export function picturesToPdf(pages: Uint8Array[], w = W, h = H): Uint8Array {
  const parts: Uint8Array[] = [], at: number[] = [], enc = new TextEncoder(); let size = 0;
  const put = (x: string | Uint8Array) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); size += b.length; };
  const obj = (n: number, body: () => void) => { at[n] = size; put(`${n} 0 obj\n`); body(); put("\nendobj\n"); };
  put("%PDF-1.4\n");
  obj(1, () => put("<</Type/Catalog/Pages 2 0 R>>"));
  obj(2, () => put(`<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`));
  pages.forEach((jpg, i) => {
    const n = 3 + i * 3, draw = "q 595 0 0 842 0 0 cm /P Do Q";
    obj(n, () => put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</P ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`));
    obj(n + 1, () => { put(`<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); put(jpg); put("\nendstream"); });
    obj(n + 2, () => put(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream`));
  });
  const start = size, total = 3 + pages.length * 3;
  put(`xref\n0 ${total}\n0000000000 65535 f \n`); for (let n = 1; n < total; n++) put(String(at[n]).padStart(10, "0") + " 00000 n \n");
  put(`trailer\n<</Size ${total}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  const out = new Uint8Array(size); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return out;
}

export async function sheetPdf(s: Sheet): Promise<File> {
  await document.fonts?.ready;
  const pages: HTMLCanvasElement[] = []; let g!: CanvasRenderingContext2D, y = 0;
  const newPage = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); if (!x) throw new Error("The PDF could not be made on this device."); g = x; pages.push(c); g.fillStyle = "white"; g.fillRect(0, 0, W, H); y = M + 20; };
  const font = (t: string, size: number, bold = false) => { g.font = `${bold ? 700 : 400} ${size}px ${/[\u0600-\u06ff]/.test(t) ? URDU : SANS}`; };
  const wrap = (t: string, size: number, max: number, bold = false) => { font(t, size, bold); const out: string[] = []; for (const para of String(t).split("\n")) { let line = ""; for (let word of para.split(/\s+/)) { while (g.measureText(word).width > max && word.length > 4) { let n = word.length - 1; while (n > 1 && g.measureText(word.slice(0, n)).width > max) n--; if (line) out.push(line); line = ""; out.push(word.slice(0, n)); word = word.slice(n); } const next = line ? line + " " + word : word; if (g.measureText(next).width > max && line) { out.push(line); line = word; } else line = next; } out.push(line); } return out; };
  const text = (t: string, x: number, at: number, size: number, color: string, bold = false, width = 0) => { font(t, size, bold); g.fillStyle = color; g.textBaseline = "alphabetic"; const r = rtl(t); g.direction = r ? "rtl" : "ltr"; g.textAlign = r && width ? "right" : "left"; g.fillText(t, r && width ? x + width : x, at); };
  const room = (h: number) => { if (y + h > H - 150) newPage(); };
  newPage();
  // Header
  const chips = (s.chips || []).filter(Boolean), tx = s.photo ? M + 290 : M, tw = W - tx - M, name = wrap(s.title, 54, tw, true), line = s.line ? wrap(s.line, 32, tw) : [];
  let chipRows = chips.length ? 1 : 0; { let x = 0; for (const c of chips) { font(c, 29, true); const w = g.measureText(c).width + 48; if (x && x + w > tw) { chipRows++; x = 0; } x += w; } }
  const top = Math.max(s.photo ? 400 : 0, 120 + name.length * 66 + line.length * 44 + chipRows * 66 + 30);
  g.fillStyle = "#123f29"; g.fillRect(0, 0, W, top); g.fillStyle = "#c8a04a"; g.fillRect(0, top, W, 8);
  if (s.photo) {
    const url = URL.createObjectURL(s.photo);
    try {
      const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("The photo could not be read.")); i.src = url; });
      const bw = 248, bh = 310, bx = M, by = 45, r = img.naturalWidth / img.naturalHeight, p = s.place ? s.place(r, s.focus) : { width: 100, height: 100, left: 0, top: 0 };
      g.fillStyle = "white"; g.fillRect(bx - 6, by - 6, bw + 12, bh + 12); g.save(); g.beginPath(); g.rect(bx, by, bw, bh); g.clip();
      g.drawImage(img, bx + p.left / 100 * bw, by + p.top / 100 * bh, p.width / 100 * bw, p.height / 100 * bh); g.restore();
    } finally { URL.revokeObjectURL(url); }
  }
  let hy = 78; text("Anjuman-e-Araian Faisalabad", tx, hy, 28, "#f0d58d", true); hy += 64;
  for (const n of name) { text(n, tx, hy, 54, "white", true); hy += 62; } for (const l of line) { text(l, tx, hy - 8, 32, "#eaf4ee"); hy += 44; }
  { let x = 0; for (const c of chips) { font(c, 29, true); const w = g.measureText(c).width + 36; if (x && x + w > tw) { x = 0; hy += 62; } g.fillStyle = "rgba(255,255,255,.18)"; g.fillRect(tx + x, hy - 14, w, 50); text(c, tx + x + 18, hy + 21, 29, "white", true); x += w + 12; } }
  y = top + 60;
  // Sections
  for (const part of s.sections) {
    const rows = (part.rows || []).filter(([, v]) => String(v ?? "").trim());
    if (!rows.length && !part.text) continue;
    if (part.title) { room(170); text(part.title, M, y, 36, GREEN, true); g.fillStyle = "#e3cf98"; g.fillRect(M, y + 14, W - 2 * M, 4); y += 66; }
    if (part.text) for (const l of wrap(part.text, 30, W - 2 * M)) { room(50); text(l, M, y, 30, "#1f2b24", false, W - 2 * M); y += 50; }
    for (const [k, v] of rows) { const label = wrap(k, 29, 300), value = wrap(String(v), 31, W - 2 * M - 330, true); room(value.length * 46 + 14); const n = Math.max(label.length, value.length); label.forEach((l, i) => text(l, M, y + i * 46, 29, "#4a5a51")); value.forEach((l, i) => { if (i && y + i * 46 > H - 150) return; text(l, M + 330, y + i * 46, 31, "#1f2b24", true, W - 2 * M - 330); }); y += n * 46 + 6; g.fillStyle = "#dbe5de"; g.fillRect(M, y - 32, W - 2 * M, 1.5); y += 14; }
    y += 26;
  }
  pages.forEach((c, i) => { g = c.getContext("2d")!; g.fillStyle = "#f6f1e4"; g.fillRect(0, H - 112, W, 112); const lines = wrap(s.note, 24, W - 2 * M - 110); lines.slice(0, 2).forEach((l, n) => text(l, M, H - 66 + n * 36, 24, "#3b3113")); text(`${i + 1} / ${pages.length}`, W - M - 60, H - 48, 24, "#3b3113"); });
  const jpgs = await Promise.all(pages.map(c => new Promise<Uint8Array>((ok, no) => c.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a)), no) : no(new Error("The PDF could not be made.")), "image/jpeg", .9))));
  return new File([picturesToPdf(jpgs) as BlobPart], s.file.replace(/[^\w.-]+/g, "-"), { type: "application/pdf" });
}
/** A document that the server prepared as plain rows, because it has no PDF program. */
export type ServerSheet = { title: string; subtitle: string; notice: string; rows: { kind: string; label?: string; value?: string }[] };
export function serverSheetPdf(file: string, d: ServerSheet) {
  const sections: SheetSection[] = [{ rows: [] }];
  for (const r of d.rows) {
    if (r.kind === "section" || r.kind === "annexure") sections.push({ title: r.value || "", rows: [] });
    else if (r.kind === "note") sections.push({ title: r.label, text: r.value }, { rows: [] });
    else (sections[sections.length - 1].rows ||= []).push([r.label || "", r.kind === "line" ? "____________________" : r.value || "—"]);
  }
  return sheetPdf({ file, title: d.title, line: d.subtitle, sections, note: d.notice });
}
export function saveFile(f: File) { const a = document.createElement("a"), url = URL.createObjectURL(f); a.href = url; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000); }
