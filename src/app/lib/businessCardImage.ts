// GOV-03/09/14: business cards in three designs, and coupon pictures for social media. Drawn on the phone or computer, so no outside service sees the data.
import { qrMatrix } from "../../../backend/serverless/memberCardQr";
import { fitLogo, logoPadding, type LogoFit } from "./logoFit";
import type { CardStyle } from "../../../backend/lib/membershipFees";
import mark from "../../imports/logo.png";

export const SITE = "https://anjumanearaian.org";
export type CardData = { name: string; owner: string; category: string; city: string; phone: string; website?: string; logoUrl?: string | null; iconUrl?: string | null; slug: string; packageName: string; stars: number; approved: boolean; establishedYear?: number | null; style: CardStyle };
export type CouponData = { code: string; discount: string; title: string; endsOn: string; membersOnly: boolean; business: { name: string; logoUrl: string | null; iconUrl?: string | null; city: string; stars: number }; gold: boolean; /** One customer's own number; without it the picture is the general offer. */ ticket?: { serial: string; name: string } };
const SERIF = '"Playfair Display",Georgia,"Jameel Noori Nastaleeq","Noto Nastaliq Urdu",Amiri,"Noto Naskh Arabic",serif', SANS = 'Lato,"Segoe UI",Roboto,"Noto Naskh Arabic",Arial,sans-serif';
const THEME = {
  basic: { bg: ["#fffdf8", "#f6f2e8"], ink: "#22302a", soft: "#55645b", accent: ["#1a4d2e", "#1a4d2e"], line: "#1a4d2e" },
  premium: { bg: ["#1b5636", "#0c2f1e"], ink: "#ffffff", soft: "#cfe0d5", accent: ["#f3dd9c", "#cda44c"], line: "#cda44c" },
  vip: { bg: ["#1d1810", "#080706"], ink: "#fbf3df", soft: "#cdbf9f", accent: ["#fbe7ab", "#b8862f"], line: "#d9b25a" },
} as const;

export const load = (src?: string | null) => new Promise<HTMLImageElement | null>((done) => {
  if (!src) return done(null);
  const img = new Image(); if (/^https?:/.test(src) && !src.startsWith(location.origin)) img.crossOrigin = "anonymous";
  img.onload = () => done(img); img.onerror = () => done(null); img.src = src;
});
type Mark = { img: HTMLImageElement; fit: LogoFit } | null;
/** The small places use the round icon when there is one. */
const brand = async (src?: string | null): Promise<Mark> => { const fit = src ? await fitLogo(src) : null, img = fit && (await load(fit.url)); return fit && img ? { img, fit } : null; };
export const fonts = async () => { try { await Promise.all([document.fonts.load(`700 40px "Playfair Display"`), document.fonts.load("700 30px Lato"), document.fonts.load("400 30px Lato")]); } catch { /* the fallback fonts are used */ } };

export function tools(canvas: HTMLCanvasElement, W: number, H: number) {
  const g = canvas.getContext("2d"); if (!g) throw new Error("The picture could not be made on this device.");
  canvas.width = W; canvas.height = H;
  const metal = (colors: readonly string[], x: number, y: number, w: number, h: number) => { const f = g.createLinearGradient(x, y, x + w, y + h); f.addColorStop(0, colors[0]); f.addColorStop(0.5, colors[1]); f.addColorStop(1, colors[0]); return f; };
  const box = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  /** Writes one line and makes it smaller until it fits. */
  const line = (text: string, x: number, y: number, size: number, max: number, color: string | CanvasGradient, o: { serif?: boolean; font?: string; bold?: boolean; align?: CanvasTextAlign; space?: number } = {}) => {
    let s = size; g.textAlign = o.align || "left"; g.fillStyle = color; g.direction = /[\u0600-\u06ff]/.test(text) ? "rtl" : "ltr";
    (g as any).letterSpacing = `${o.space || 0}px`;
    do g.font = `${o.bold === false ? 400 : 700} ${s}px ${o.font || (o.serif ? SERIF : SANS)}`; while (g.measureText(text).width > max && --s > 14);
    g.fillText(text, x, y, max); (g as any).letterSpacing = "0px"; return s;
  };
  /** Up to `rows` lines; the last one ends with dots when the text is longer. */
  const lines = (text: string, x: number, y: number, size: number, max: number, rows: number, color: string | CanvasGradient, o: { serif?: boolean; font?: string; align?: CanvasTextAlign; /** Space between lines. */ tall?: number } = {}) => {
    const step = size * (o.tall || 1.22); g.font = `700 ${size}px ${o.font || (o.serif ? SERIF : SANS)}`; const out: string[] = [];
    for (const word of text.split(/\s+/)) { const last = out[out.length - 1]; if (last !== undefined && g.measureText(`${last} ${word}`).width <= max) out[out.length - 1] = `${last} ${word}`; else out.push(word); }
    if (out.length > rows) { out.length = rows; out[rows - 1] += "…"; }
    out.forEach((t, i) => line(t, x, y + i * step, size, max, color, o)); return y + out.length * step;
  };
  const picture = (img: HTMLImageElement, x: number, y: number, w: number, h: number) => { const k = Math.min(w / img.naturalWidth, h / img.naturalHeight), a = img.naturalWidth * k, b = img.naturalHeight * k; g.drawImage(img, x + (w - a) / 2, y + (h - b) / 2, a, b); };
  /** The code stays black on white with its full quiet border, so every phone camera reads it. */
  const code = (url: string, x: number, y: number, cell: number) => { const m = qrMatrix(url), side = (m.length + 8) * cell; g.fillStyle = "#fff"; g.fillRect(x, y, side, side); g.fillStyle = "#000"; m.forEach((r, j) => r.forEach((on, i) => { if (on) g.fillRect(x + (i + 4) * cell, y + (j + 4) * cell, cell, cell); })); };
  const stars = (n: number, x: number, y: number, r: number, fill: string | CanvasGradient) => { g.fillStyle = fill; for (let i = 0; i < n; i++) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.42 : r; g.lineTo(x + r + i * r * 2.35 + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); } };
  /** Fine engraved waves, as on a certificate. */
  const waves = (color: string, W2: number, H2: number, from: number) => { g.save(); g.strokeStyle = color; g.lineWidth = 1; for (let i = 0; i < 34; i++) { g.beginPath(); for (let x = from; x <= W2; x += 6) { const y = H2 * 0.5 + Math.sin(x / 95 + i * 0.13) * (60 + i * 8) * Math.sin(((x - from) / (W2 - from)) * Math.PI); if (x === from) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); } g.restore(); };
  /** The logo in the frame of its own shape: `side` high, or a wide frame up to `max`. Returns the width that was used. */
  const logo = (l: Mark, name: string, x: number, y: number, side: number, max: number, ring: string | CanvasGradient, centre = false) => {
    const shape = l?.fit.shape || "square", w = shape === "wide" ? max : side, h = shape === "wide" ? Math.min(side, w / 1.7) : side, px = centre ? x - w / 2 : x, py = y + (side - h) / 2, r = shape === "round" ? side / 2 : 20;
    box(px, py, w, h, r); g.fillStyle = l?.fit.plate || "#fff"; g.fill();
    if (l) { const pad = h * logoPadding(shape); g.save(); box(px, py, w, h, r); g.clip(); picture(l.img, px + pad, py + pad, w - pad * 2, h - pad * 2); g.restore(); }
    else line(name.split(/\s+/).slice(0, 2).map((v) => v[0]).join("").toUpperCase(), px + w / 2, py + h * 0.64, side * 0.42, w - 30, "#1a4d2e", { serif: true, align: "center" });
    box(px, py, w, h, r); g.lineWidth = 4; g.strokeStyle = ring; g.stroke(); return w;
  };
  return { g, metal, box, line, lines, picture, code, stars, waves, logo };
}

export async function drawBusinessCard(canvas: HTMLCanvasElement, c: CardData) {
  const [shop, aea] = await Promise.all([brand(c.iconUrl || c.logoUrl), load(mark), fonts()]);
  const W = 1050, H = 600, t = THEME[c.style], { g, metal, box, line, lines, picture, code, stars, waves, logo } = tools(canvas, W, H);
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, t.bg[0]); bg.addColorStop(1, t.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const gold = metal(t.accent, 0, 0, W, H), rich = c.style !== "basic", vip = c.style === "vip";
  if (vip) waves("rgba(217,178,90,.13)", W, H, 330); else if (rich) waves("rgba(243,221,156,.07)", W, H, 480);
  if (vip) { g.strokeStyle = gold; g.lineWidth = 3; box(20, 20, W - 40, H - 40, 10); g.stroke(); g.lineWidth = 1; box(30, 30, W - 60, H - 60, 6); g.stroke(); }
  else if (rich) { g.fillStyle = gold; g.fillRect(0, 0, W, 10); g.fillRect(0, H - 10, W, 10); }
  else { g.fillStyle = t.line; g.fillRect(0, 0, 14, H); g.strokeStyle = "#dfe5dc"; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2); }
  // Top line: who issues the card.
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(91, 85, 33, 0, 7); g.fill(); picture(aea, 62, 56, 58, 58); }
  line("Anjuman-e-Araian Faisalabad", 140, 80, 25, 460, rich ? gold : t.line, { serif: true });
  line("BUSINESS DIRECTORY", 140, 108, 16, 460, t.soft, { space: 3 });
  if (rich) line(c.packageName.toUpperCase(), W - 62, 95, 24, 330, gold, { align: "right", space: 3 });
  // Business.
  const left = 60 + logo(shop, c.name, 60, 160, 170, 264, rich ? gold : "#cfd8d0") + 32, room = W - left - 62;
  const nameSize = c.name.length > 42 ? 38 : c.name.length > 24 ? 46 : 56, end = lines(c.name, left, 205, nameSize, room, 2, vip ? gold : t.ink, { serif: true });
  line([c.category, c.establishedYear && `since ${c.establishedYear}`].filter(Boolean).join(", "), left, end + 4, 25, room, t.soft, { bold: false });
  if (rich) { stars(c.stars, left, end + 42, 13, gold); if (c.approved) line("✓ Approved Business", left + c.stars * 31 + 16, end + 51, 23, 330, t.ink); }
  // Contact lines, and the scan code for the richer designs.
  g.fillStyle = rich ? gold : "#dfe5dc"; g.fillRect(60, 382, rich ? 640 : W - 120, 2);
  const site = (c.website || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  [[c.owner, 32], [c.phone, 32], [[c.city, site].filter(Boolean).join("   "), 25]].forEach(([v, s], i) => line(String(v), 60, 432 + i * 47, Number(s), rich ? 640 : W - 120, i === 1 && rich ? gold : t.ink, { bold: i < 2 }));
  if (rich) { const cell = 4, side = 45 * cell, x = W - side - 62, y = H - side - 74; box(x - 9, y - 9, side + 18, side + 18, 10); g.fillStyle = gold; g.fill(); code(`${SITE}/business/${c.slug}`, x, y, cell); line("Scan to open our page", x + side / 2, y + side + 36, 18, side + 40, t.soft, { align: "center" }); }
  return canvas;
}

const nice = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** 1080 x 1350: the tallest size that Facebook and Instagram show in full; it also suits WhatsApp. */
export async function drawCoupon(canvas: HTMLCanvasElement, c: CouponData) {
  const [shop, aea] = await Promise.all([brand(c.business.logoUrl || c.business.iconUrl), load(mark), fonts()]);
  const W = 1080, H = 1350, t = THEME[c.gold ? "vip" : "premium"], { g, metal, box, line, lines, picture, code, stars, waves, logo } = tools(canvas, W, H);
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, t.bg[0]); bg.addColorStop(1, t.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const gold = metal(t.accent, 0, 0, W, H); g.save(); g.translate(0, -120); waves(c.gold ? "rgba(217,178,90,.13)" : "rgba(243,221,156,.09)", W, H, 0); g.restore();
  g.strokeStyle = gold; g.lineWidth = 4; box(30, 30, W - 60, H - 60, 18); g.stroke();
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(110, 118, 44, 0, 7); g.fill(); picture(aea, 72, 80, 76, 76); }
  line("Anjuman-e-Araian Faisalabad", 176, 112, 38, 830, gold, { serif: true }); line("BUSINESS OFFER", 176, 150, 22, 700, t.soft, { space: 4 });
  logo(shop, c.business.name, W / 2, 210, 230, 390, gold, true);
  const end = lines(c.business.name, W / 2, 512, c.business.name.length > 26 ? 48 : 58, 900, 2, t.ink, { serif: true, align: "center" });
  stars(c.business.stars, W / 2 - (c.business.stars * 2.35 * 14) / 2, end - 16, 14, gold);
  line(c.discount, W / 2, end + 150, c.discount.length > 12 ? 110 : 158, 940, gold, { serif: true, align: "center" });
  lines(c.title, W / 2, end + 222, 42, 900, 2, t.ink, { align: "center" });
  // Lower part of the coupon, torn off along the dotted line.
  g.setLineDash([14, 12]); g.lineWidth = 3; g.strokeStyle = gold; g.beginPath(); g.moveTo(60, 985); g.lineTo(W - 60, 985); g.stroke(); g.setLineDash([]);
  const cell = 6, side = 45 * cell; box(66, 1014, side + 18, side + 18, 12); g.fillStyle = gold; g.fill(); code(c.ticket ? `${SITE}/coupon/${c.ticket.serial}` : `${SITE}/offer/${c.code}`, 75, 1023, cell);
  if (c.ticket) {
    line("COUPON NUMBER", 390, 1068, 24, 600, t.soft, { space: 4 }); line(c.ticket.serial, 390, 1128, 60, 620, gold, { space: 1 });
    line(c.ticket.name, 390, 1184, 34, 620, t.ink); line(`Works once, until ${nice(c.endsOn)}`, 390, 1234, 30, 620, t.ink, { bold: false }); line(c.membersOnly ? "Show it with your member card." : "The shop scans this code.", 390, 1280, 26, 620, t.soft, { bold: false });
    return canvas;
  }
  line("OFFER CODE", 390, 1068, 24, 600, t.soft, { space: 4 }); line(c.code, 390, 1132, 60, 620, gold, { space: 2 });
  line(`Open until ${nice(c.endsOn)}`, 390, 1190, 33, 620, t.ink); line(c.membersOnly ? "For Anjuman members. Show your member card." : "For everyone.", 390, 1236, 28, 620, t.ink, { bold: false }); line("Scan to get your own coupon number.", 390, 1280, 26, 620, t.soft, { bold: false });
  return canvas;
}

export async function savePicture(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be made."))), "image/png"));
  const file = new File([blob], name, { type: "image/png" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (e: any) { if (e?.name === "AbortError") return; } }
  const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
