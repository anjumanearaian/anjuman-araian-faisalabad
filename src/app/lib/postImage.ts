// GOV-14: a picture of a post, album or interview for WhatsApp, Facebook and Instagram, with its own scan code.
import { load, tools, fonts, SITE } from "./businessCardImage";
import mark from "../../imports/logo.png";

export type PostPicture = { title: string; label: string; date: string; place?: string; image?: string | null; code: string; action: string };
const URDU = /[\u0600-\u06ff]/;
export async function drawPost(canvas: HTMLCanvasElement, p: PostPicture) {
  const urdu = URDU.test(p.title);
  const [photo, aea] = await Promise.all([load(p.image), load(mark), fonts(), document.fonts?.load('700 60px "Amiri"', "انجمن").catch(() => null)]);
  const W = 1080, H = 1350, { g, metal, box, line, lines, picture, code } = tools(canvas, W, H), gold = metal(["#f3dd9c", "#cda44c"], 0, 0, W, 0);
  g.fillStyle = "#fbf9f3"; g.fillRect(0, 0, W, H); g.fillStyle = "#123f29"; g.fillRect(0, 0, W, 132); g.fillStyle = gold; g.fillRect(0, 132, W, 7);
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(98, 66, 46, 0, 7); g.fill(); picture(aea, 58, 26, 80, 80); }
  line("Anjuman-e-Araian Faisalabad", 168, 80, 42, 850, "#ffffff", { serif: true });
  let y = 139;
  if (photo) { g.save(); g.beginPath(); g.rect(0, y, W, 566); g.clip(); g.fillStyle = "#e6ebe6"; g.fillRect(0, y, W, 566); const k = photo.naturalWidth / photo.naturalHeight; if (k >= 1.2) { const s = Math.max(W / photo.naturalWidth, 566 / photo.naturalHeight), w = photo.naturalWidth * s, h = photo.naturalHeight * s; g.drawImage(photo, (W - w) / 2, y + (566 - h) / 2, w, h); } else picture(photo, 0, y, W, 566); g.restore(); y += 566; }
  else if (aea) { picture(aea, W / 2 - 150, y + 50, 300, 300); y += 370; }
  const rows = photo ? 3 : 4, plus = photo ? 0 : 8, size = plus + (urdu ? (p.title.length > 70 ? 50 : 60) : p.title.length > 90 ? 46 : p.title.length > 50 ? 54 : 64);
  line([p.label, p.date].filter(Boolean).join("   "), 64, y + 66, 27, W - 128, "#7a5a16");
  y = lines(p.title, urdu ? W - 64 : 64, y + 66 + size * 1.35, size, W - 128, rows, "#123f29", { serif: true, align: urdu ? "right" : "left", tall: urdu ? 1.5 : 1.22 });
  if (p.place && y < 1065) line(p.place, URDU.test(p.place) ? W - 64 : 64, y + 6, 27, W - 128, "#4a584f", { bold: false, align: URDU.test(p.place) ? "right" : "left" });
  const cell = 5, side = 45 * cell, top = H - side - 34; g.fillStyle = "#e3e8e2"; g.fillRect(0, top - 24, W, 2);
  box(56, top - 4, side + 8, side + 8, 8); g.fillStyle = "#123f29"; g.fill(); code(`${SITE}/p/${p.code}`, 60, top, cell);
  line(p.action, 326, top + 64, 38, 690, "#123f29"); line(`anjumanearaian.org/p/${p.code}`, 326, top + 118, 30, 690, "#36423b", { bold: false }); line("Official post of Anjuman-e-Araian Faisalabad", 326, top + 170, 24, 690, "#5a665e", { bold: false });
  return canvas;
}
/** Saves photos as they are. A phone gets them in one step; a computer downloads them one after the other. */
export async function savePhotos(urls: string[], name: string) {
  const files = await Promise.all(urls.map(async (url, i) => {
    const answer = await fetch(url); if (!answer.ok) throw new Error("The photo could not be saved.");
    const blob = await answer.blob(), type = blob.type || "image/jpeg";
    return new File([blob], `${name}${urls.length > 1 ? `-${i + 1}` : ""}.${type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg"}`, { type });
  }));
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return; } catch (e: any) { if (e?.name === "AbortError") return; } }
  for (const file of files) { const a = document.createElement("a"), link = URL.createObjectURL(file); a.href = link; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(link), 10000); await new Promise((next) => setTimeout(next, 250)); }
}
