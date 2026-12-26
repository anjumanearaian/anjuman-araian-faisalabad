// GOV-03/14: birthday and condolence cards for WhatsApp groups, drawn on the phone or computer of the office. No year and no age.
import { load, tools, fonts } from "./businessCardImage";
import mark from "../../imports/logo.png";
import nastaliq from "../../assets/fonts/noto-nastaliq-urdu-700.woff2";

const W = 1080, H = 1350;
// The Urdu letters come from our own website, so every phone draws the same card. They load only when a card is made.
const NASTALIQ = '"Card Nastaliq","Noto Nastaliq Urdu",Amiri,serif', QURAN = 'Amiri,"Noto Naskh Arabic","Traditional Arabic",serif';
let urdu: Promise<unknown> | null = null;
const cardFonts = () => Promise.all([fonts(), document.fonts?.load('700 60px "Amiri"', "إِنَّا").catch(() => null),
  (urdu ??= new FontFace("Card Nastaliq", `url(${nastaliq})`, { weight: "700" }).load().then((f) => document.fonts.add(f)).catch(() => { urdu = null; }))]);
const URDU = /[\u0600-\u06ff]/;
type G = CanvasRenderingContext2D;
const shade = (g: G, x0: number, y0: number, x1: number, y1: number, ...c: string[]) => { const f = g.createLinearGradient(x0, y0, x1, y1); c.forEach((v, i) => f.addColorStop(i / (c.length - 1), v)); return f; };

function balloon(g: G, x: number, y: number, r: number, light: string, dark: string, end: number) {
  g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + r * 1.2); g.bezierCurveTo(x - 26, y + r * 1.9, x + 26, (y + end) / 2 + r, x, end); g.stroke();
  const f = g.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.25); f.addColorStop(0, light); f.addColorStop(1, dark); g.fillStyle = f;
  g.beginPath(); g.ellipse(x, y, r, r * 1.18, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, y + r * 1.14); g.lineTo(x - 9, y + r * 1.32); g.lineTo(x + 9, y + r * 1.32); g.fill();
  g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.ellipse(x - r * 0.38, y - r * 0.48, r * 0.13, r * 0.26, 0.5, 0, 7); g.fill();
}
/** Three layers with cream, fruit and lit candles. `y` is the plate. */
function cake(g: G, x: number, y: number) {
  const glow = g.createRadialGradient(x, y - 215, 10, x, y - 215, 230); glow.addColorStop(0, "rgba(255,222,140,.55)"); glow.addColorStop(1, "rgba(255,222,140,0)"); g.fillStyle = glow; g.fillRect(x - 240, y - 450, 480, 450);
  g.fillStyle = shade(g, x - 235, 0, x + 235, 0, "#b8862f", "#fbe7ab", "#b8862f"); g.beginPath(); g.ellipse(x, y, 235, 17, 0, 0, 7); g.fill();
  const layer = (w: number, top: number, h: number, a: string, b: string) => {
    g.fillStyle = shade(g, x - w, 0, x + w, 0, b, a, b); g.beginPath(); g.roundRect(x - w, top, w * 2, h, [16, 16, 6, 6]); g.fill();
    // Cream runs down in soft drops of different length.
    g.fillStyle = "#fffaf0"; g.beginPath(); g.moveTo(x - w - 5, top + 12); g.quadraticCurveTo(x - w - 5, top - 7, x - w + 14, top - 7); g.lineTo(x + w - 14, top - 7); g.quadraticCurveTo(x + w + 5, top - 7, x + w + 5, top + 12);
    const n = Math.round(w / 15), d = (w * 2 + 10) / n; for (let i = 0; i < n; i++) { const r = x + w + 5 - i * d, deep = top + 22 + ((i * 7) % 4) * 6; g.bezierCurveTo(r, deep + 9, r - d, deep + 9, r - d, top + 13); } g.fill();
  };
  layer(196, y - 82, 82, "#d9788f", "#a9475f"); layer(146, y - 150, 72, "#8c5a3c", "#5d3621"); layer(98, y - 210, 64, "#d9788f", "#a9475f");
  for (let i = -5; i <= 5; i++) { g.fillStyle = "#f0d58c"; g.beginPath(); g.arc(x + i * 34, y - 17, 6, 0, 7); g.fill(); } for (let i = -3; i <= 3; i++) { g.fillStyle = "#fbe7ab"; g.beginPath(); g.arc(x + i * 38, y - 95, 5.5, 0, 7); g.fill(); }
  for (const i of [-2, -1, 0, 1, 2]) { const cx = x + i * 36, top = y - 278 + Math.abs(i) * 5;
    g.fillStyle = shade(g, cx - 6, top, cx + 6, top, "#ffffff", ["#7fc8a0", "#f0d58c", "#e79bae"][(i + 2) % 3]); g.beginPath(); g.roundRect(cx - 6, top, 12, y - 216 - top, 4); g.fill();
    g.fillStyle = "#ff9d2e"; g.beginPath(); g.moveTo(cx, top - 36); g.quadraticCurveTo(cx + 15, top - 12, cx, top - 3); g.quadraticCurveTo(cx - 15, top - 12, cx, top - 36); g.fill();
    g.fillStyle = "#fff3b8"; g.beginPath(); g.ellipse(cx, top - 11, 4, 8, 0, 0, 7); g.fill(); }
}
function gift(g: G, x: number, y: number, w: number, h: number, a: string, b: string) {
  g.fillStyle = shade(g, x, 0, x + w, 0, a, b); g.beginPath(); g.roundRect(x, y - h, w, h, 6); g.fill(); g.fillStyle = a; g.beginPath(); g.roundRect(x - 7, y - h - 8, w + 14, 28, 6); g.fill();
  g.fillStyle = "#f6e3a8"; g.fillRect(x + w / 2 - 8, y - h - 8, 16, h + 8); g.strokeStyle = "#f6e3a8"; g.lineWidth = 8; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + w / 2 + s * 21, y - h - 22, 20, 12, s * -0.45, 0, 7); g.stroke(); }
}

export async function drawBirthday(p: { name: string; post?: string | null; memberNo: string; photo?: string | null }) {
  const canvas = document.createElement("canvas"), [photo, aea] = await Promise.all([load(p.photo), load(mark), cardFonts()]);
  const { g, metal, line, lines, picture, box } = tools(canvas, W, H), gold = metal(["#f6e3a8", "#c99b3c"], 0, 0, W, H), cx = W / 2;
  const green = g.createRadialGradient(cx, 520, 80, cx, 620, 980); green.addColorStop(0, "#24764c"); green.addColorStop(1, "#0a2a1b"); g.fillStyle = green; g.fillRect(0, 0, W, H);
  // Paper dots in fixed places, so the same card always looks the same.
  for (let i = 1; i < 150; i++) { const x = ((i * 0.7549) % 1) * W, y = 70 + ((i * 0.5698) % 1) * 1130, r = 3 + (i % 4) * 2; if ((Math.abs(x - cx) < 400 && y > 180) || x < 60 || x > W - 60) continue; g.save(); g.translate(x, y); g.rotate(i); g.globalAlpha = 0.4 + (i % 3) * 0.2; g.fillStyle = ["#f0d58c", "#ffffff", "#e79bae", "#7fc8a0"][i % 4]; g.beginPath(); if (i % 2) g.arc(0, 0, r, 0, 7); else g.rect(-r, -r / 2, r * 2.4, r); g.fill(); g.restore(); }
  box(34, 34, W - 68, H - 68, 26); g.lineWidth = 4; g.strokeStyle = gold; g.stroke();
  // A string of small flags on each side of the logo.
  for (const s of [-1, 1]) { const at = (t: number) => [cx + s * (75 + t * 425), 60 + Math.sin(t * Math.PI) * 62] as const; g.strokeStyle = "#f0d58c"; g.lineWidth = 3; g.beginPath(); for (let t = 0; t <= 1.001; t += 0.05) g.lineTo(...at(t)); g.stroke();
    for (let k = 0; k < 7; k++) { const [x, y] = at((k + 0.5) / 7); g.fillStyle = ["#e79bae", "#f0d58c", "#7fc8a0", "#ffffff"][k % 4]; g.beginPath(); g.moveTo(x - 20, y); g.lineTo(x + 20, y); g.lineTo(x, y + 40); g.fill(); } }
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(cx, 118, 60, 0, 7); g.fill(); picture(aea, cx - 52, 66, 104, 104); }
  line("Anjuman-e-Araian Faisalabad", cx, 226, 34, 900, "#ffffff", { serif: true, align: "center" });
  line("Happy Birthday", cx, 322, 92, 900, gold, { serif: true, align: "center" });
  const cy = 508, r = 152;
  balloon(g, 176, 470, 62, "#f7c3cf", "#b4506a", 720); balloon(g, 268, 402, 50, "#fbeec4", "#c08e33", 720); balloon(g, 118, 590, 44, "#bfe8d0", "#3d8a63", 740);
  balloon(g, W - 176, 470, 62, "#fbeec4", "#c08e33", 720); balloon(g, W - 268, 402, 50, "#bfe8d0", "#3d8a63", 720); balloon(g, W - 118, 590, 44, "#f7c3cf", "#b4506a", 740);
  g.fillStyle = gold; g.beginPath(); g.arc(cx, cy, r + 13, 0, 7); g.fill(); g.fillStyle = "#f3efe4"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  if (photo) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); const k = Math.max((r * 2) / photo.naturalWidth, (r * 2) / photo.naturalHeight), w = photo.naturalWidth * k, h = photo.naturalHeight * k; g.drawImage(photo, cx - w / 2, cy - r - Math.max(0, h - r * 2) * 0.2, w, h); g.restore(); }
  else line(p.name.replace(/^(ch|mian|dr|hafiz|haji|prof|engr|mr|mrs)\.?\s+/i, "").slice(0, 1).toUpperCase(), cx, cy + 56, 160, 260, "#1a4d2e", { serif: true, align: "center" });
  line(p.name, cx, 740, 60, 840, "#ffffff", URDU.test(p.name) ? { font: NASTALIQ, align: "center" } : { serif: true, align: "center" });
  line(p.post || "Member", cx, 785, 31, 900, "#f0d58c", { align: "center" });
  line("سالگرہ مبارک", cx, 922, 72, 900, gold, { font: NASTALIQ, align: "center" });
  line("اللہ تعالیٰ آپ کو صحت، خوشی اور کامیابی عطا فرمائے۔ آمین", cx, 998, 34, 900, "#ffffff", { font: NASTALIQ, align: "center" });
  gift(g, 205, 1262, 112, 88, "#c9566f", "#8f3349"); gift(g, W - 317, 1262, 112, 104, "#3f9468", "#1f5f40"); g.save(); g.translate(cx, 1262); g.scale(0.72, 0.72); cake(g, 0, 0); g.restore();
  line("anjumanearaian.org", cx, 1306, 24, 900, "#f0d58c", { align: "center" });
  return canvas;
}
/** A quiet eight-point star pattern. */
function stars8(g: G, color: string, y0: number, y1: number) { g.save(); g.strokeStyle = color; g.lineWidth = 1.5; for (let y = y0 + 45; y < y1; y += 90) for (let x = 45; x < W; x += 90) for (const a of [0, Math.PI / 4]) { g.beginPath(); for (let k = 0; k < 4; k++) g.lineTo(x + Math.cos(a + (k * Math.PI) / 2) * 34, y + Math.sin(a + (k * Math.PI) / 2) * 34); g.closePath(); g.stroke(); } g.restore(); }
export async function drawNotice(p: { title: string; label: string; date: string }) {
  const canvas = document.createElement("canvas"), [aea] = await Promise.all([load(mark), cardFonts()]), cx = W / 2;
  const sad = p.label.toLowerCase() === "condolence", ink = sad ? "#1f2925" : "#123f29", { g, metal, line, lines, picture, box } = tools(canvas, W, H), edge = sad ? metal(["#e3e6e3", "#97a39b"], 0, 0, W, H) : metal(["#f6e3a8", "#c99b3c"], 0, 0, W, H);
  g.fillStyle = shade(g, 0, 0, 0, H, ...(sad ? ["#2b3833", "#131b18"] : ["#1b5636", "#0b2c1c"])); g.fillRect(0, 0, W, H); stars8(g, sad ? "rgba(255,255,255,.07)" : "rgba(246,227,168,.12)", 0, H);
  box(26, 26, W - 52, H - 52, 24); g.lineWidth = 4; g.strokeStyle = edge; g.stroke();
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(cx, 116, 62, 0, 7); g.fill(); picture(aea, cx - 54, 62, 108, 108); }
  line("Anjuman-e-Araian Faisalabad", cx, 228, 38, 900, "#ffffff", { serif: true, align: "center" });
  // The light sheet has the top of an old doorway.
  const arch = (d: number) => { const l = 70 + d, r = W - 70 - d, t = 272 + d, b = H - 118 - d; g.beginPath(); g.moveTo(l, b); g.lineTo(l, t + 160); g.bezierCurveTo(l, t + 60, cx - 190, t + 70, cx, t); g.bezierCurveTo(cx + 190, t + 70, r, t + 60, r, t + 160); g.lineTo(r, b); g.closePath(); };
  arch(0); g.fillStyle = shade(g, 0, 272, 0, H - 118, "#ffffff", "#f4f1e8"); g.fill(); g.lineWidth = 5; g.strokeStyle = edge; g.stroke(); arch(16); g.lineWidth = 1.5; g.strokeStyle = sad ? "#97a39b" : "#c99b3c"; g.stroke();
  let y = 476; const bottom = sad ? 1010 : 1090;
  if (sad) { line("إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ", cx, y, 64, 800, ink, { font: QURAN, align: "center" }); y += 100; line("اظہارِ تعزیت", cx, y, 40, 800, "#5b4a26", { font: NASTALIQ, align: "center" }); y += 56; }
  else { line(p.label, cx, y, 40, 800, "#8a5f10", { serif: true, align: "center" }); y += 34; }
  g.fillStyle = edge; g.fillRect(cx - 150, y, 300, 3); g.save(); g.translate(cx, y + 1); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore();
  // The notice itself, as large as its place allows and in the middle of it.
  const own = URDU.test(p.title), tall = own ? 2 : 1.32, style = own ? { font: NASTALIQ, align: "center" as const, tall } : { serif: true, align: "center" as const, tall }, fits = (s: number) => { g.font = `700 ${s}px ${own ? NASTALIQ : '"Playfair Display",Georgia,serif'}`; let n = 1, w = ""; for (const t of p.title.split(/\s+/)) { if (w && g.measureText(`${w} ${t}`).width > 800) { n++; w = t; } else w = w ? `${w} ${t}` : t; } return n; };
  let size = own ? 58 : 68; while (size > 28 && fits(size) * size * tall > bottom - y - 50) size -= 2;
  const tallAll = fits(size) * size * tall; lines(p.title, cx, y + 20 + (bottom - y - tallAll) / 2 + size * (own ? 1.15 : 0.95), size, 800, 14, ink, style);
  if (sad) { line("اللہ تعالیٰ مغفرت فرمائے، جنت الفردوس میں اعلیٰ مقام دے", cx, 1068, 32, 800, "#33413a", { font: NASTALIQ, align: "center" }); line("اور لواحقین کو صبرِ جمیل عطا فرمائے۔ آمین", cx, 1130, 32, 800, "#33413a", { font: NASTALIQ, align: "center" }); }
  line(p.date, cx, 1192, 28, 800, "#4a584f", { align: "center", bold: false }); line("anjumanearaian.org", cx, 1286, 28, 900, "#ffffff", { align: "center" });
  return canvas;
}
/** Phone: the share list opens with the picture, so it goes straight to a group. Computer: it is saved, then WhatsApp Web opens. */
export async function sendPicture(canvas: HTMLCanvasElement, name: string): Promise<"shared" | "saved"> {
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The card could not be made."))), "image/jpeg", 0.92)), file = new File([blob], name, { type: "image/jpeg" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return "shared"; } catch (e: any) { if (e?.name === "AbortError") return "shared"; } }
  saveJpeg(blob, name); window.open("https://web.whatsapp.com/", "_blank", "noopener"); return "saved";
}
export async function downloadPicture(canvas: HTMLCanvasElement, name: string) { saveJpeg(await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The card could not be made."))), "image/jpeg", 0.92)), name); }
function saveJpeg(blob: Blob, name: string) { const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000); }
