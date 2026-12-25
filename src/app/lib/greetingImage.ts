// GOV-03/14: birthday and condolence cards for WhatsApp groups, drawn on the phone or computer of the office. No year and no age.
import { load, tools, fonts } from "./businessCardImage";
import mark from "../../imports/logo.png";

const W = 1080, H = 1350;
const urduFonts = () => Promise.all([fonts(), document.fonts?.load('700 60px "Amiri"', "سالگرہ").catch(() => null)]);
const URDU = /[\u0600-\u06ff]/;

export async function drawBirthday(p: { name: string; post?: string | null; memberNo: string; photo?: string | null }) {
  const canvas = document.createElement("canvas"), [photo, aea] = await Promise.all([load(p.photo), load(mark), urduFonts()]);
  const { g, metal, line, lines, picture, box } = tools(canvas, W, H), gold = metal(["#f6e3a8", "#c99b3c"], 0, 0, W, H);
  const green = g.createRadialGradient(W / 2, 560, 80, W / 2, 620, 980); green.addColorStop(0, "#1f6a43"); green.addColorStop(1, "#0b2c1c"); g.fillStyle = green; g.fillRect(0, 0, W, H);
  // Quiet paper dots in fixed places, so the same card always looks the same.
  for (let i = 1; i < 110; i++) { const x = ((i * 0.7549) % 1) * W, y = 70 + ((i * 0.5698) % 1) * 740, r = 3 + (i % 4) * 2; if (Math.abs(x - W / 2) < 350 || x < 60 || x > W - 60) continue; g.globalAlpha = 0.35 + (i % 3) * 0.2; g.fillStyle = ["#f0d58c", "#ffffff", "#c99b3c"][i % 3]; g.beginPath(); if (i % 2) g.arc(x, y, r, 0, 7); else g.rect(x, y, r * 2, r * 2); g.fill(); } g.globalAlpha = 1;
  box(34, 34, W - 68, H - 68, 26); g.lineWidth = 4; g.strokeStyle = gold; g.stroke();
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, 122, 58, 0, 7); g.fill(); picture(aea, W / 2 - 50, 72, 100, 100); }
  line("Anjuman-e-Araian Faisalabad", W / 2, 232, 36, 900, "#ffffff", { serif: true, align: "center" });
  line("Happy Birthday", W / 2, 330, 84, 900, gold, { serif: true, align: "center" });
  const cx = W / 2, cy = 590, r = 205;
  g.fillStyle = gold; g.beginPath(); g.arc(cx, cy, r + 14, 0, 7); g.fill(); g.fillStyle = "#f3efe4"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  if (photo) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); const k = Math.max((r * 2) / photo.naturalWidth, (r * 2) / photo.naturalHeight), w = photo.naturalWidth * k, h = photo.naturalHeight * k; g.drawImage(photo, cx - w / 2, cy - r - Math.max(0, h - r * 2) * 0.2, w, h); g.restore(); }
  else line(p.name.replace(/^(ch|mian|dr|hafiz|haji|prof|engr|mr|mrs)\.?\s+/i, "").slice(0, 1).toUpperCase(), cx, cy + 75, 210, 300, "#1a4d2e", { serif: true, align: "center" });
  const end = lines(p.name, cx, 890, p.name.length > 24 ? 54 : 64, 900, 2, "#ffffff", { serif: true, align: "center" });
  line(p.post || "Member", cx, end - 6, 34, 900, "#f0d58c", { align: "center" });
  line("سالگرہ مبارک", cx, 1090, 74, 900, gold, { serif: true, align: "center" });
  line("اللہ تعالیٰ آپ کو صحت، خوشی اور کامیابی عطا فرمائے۔ آمین", cx, 1170, 36, 920, "#ffffff", { serif: true, align: "center" });
  line("May Allah bless you with health and happiness.", cx, 1226, 30, 900, "#dfeae3", { align: "center", bold: false });
  line("anjumanearaian.org", cx, 1284, 28, 900, "#f0d58c", { align: "center" });
  return canvas;
}
export async function drawNotice(p: { title: string; label: string; date: string }) {
  const canvas = document.createElement("canvas"), [aea] = await Promise.all([load(mark), urduFonts()]);
  const sad = p.label.toLowerCase() === "condolence", dark = sad ? "#26302b" : "#123f29", { g, line, lines, picture, box } = tools(canvas, W, H);
  g.fillStyle = "#fbf9f3"; g.fillRect(0, 0, W, H); g.fillStyle = dark; g.fillRect(0, 0, W, 290); g.fillStyle = sad ? "#8b978f" : "#c99b3c"; g.fillRect(0, 290, W, 6);
  box(34, 34, W - 68, H - 68, 26); g.lineWidth = 3; g.strokeStyle = sad ? "#8b978f" : "#c99b3c"; g.stroke();
  if (aea) { g.fillStyle = "#fff"; g.beginPath(); g.arc(W / 2, 128, 62, 0, 7); g.fill(); picture(aea, W / 2 - 53, 75, 106, 106); }
  line("Anjuman-e-Araian Faisalabad", W / 2, 248, 40, 900, "#ffffff", { serif: true, align: "center" });
  let y = 420;
  if (sad) { line("إِنَّا لِلَّٰهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ", W / 2, y, 58, 900, dark, { serif: true, align: "center" }); y += 110; }
  line(p.label, W / 2, y, 36, 900, sad ? "#5b665f" : "#8a5f10", { align: "center" });
  const urdu = URDU.test(p.title), size = p.title.length > 90 ? 48 : p.title.length > 50 ? 56 : 66;
  lines(p.title, W / 2, y + 60 + size, size, 880, 6, dark, { serif: true, align: "center", tall: urdu ? 1.65 : 1.3 });
  line(p.date, W / 2, 1200, 32, 900, "#4a584f", { align: "center", bold: false }); line("anjumanearaian.org", W / 2, 1262, 30, 900, dark, { align: "center" });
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
