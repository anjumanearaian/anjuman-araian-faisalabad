// GOV-03/06/09: a picture card for social media with the profile's own QR code. Only the public basics are drawn.
import { qrMatrix } from "../../../backend/serverless/memberCardQr";
import logo from "../../imports/logo.png";
import type { BasicCard } from "./rishtaShare";
export { qrMatrix };
export const heightText = (cm: number) => { const n = Math.round(cm / 2.54); return `${Math.floor(n / 12)} ft ${n % 12} in`; };
const load = (src: string) => new Promise<HTMLImageElement | null>(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
export async function rishtaCardBlob(c: BasicCard): Promise<Blob> {
  const W = 1080, H = 1350, canvas = document.createElement("canvas"), g = canvas.getContext("2d"); if (!g) throw new Error("The card could not be made on this device.");
  canvas.width = W; canvas.height = H; await document.fonts?.ready;
  const GREEN = "#1a4d2e", sans = '"Segoe UI",Roboto,"Noto Sans",Arial,sans-serif', urdu = '"Noto Nastaliq Urdu","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif';
  g.fillStyle = "#f8f5ee"; g.fillRect(0, 0, W, H); g.fillStyle = GREEN; g.fillRect(0, 0, W, 230); g.fillStyle = "#c8a04a"; g.fillRect(0, 230, W, 8);
  const mark = await load(logo); if (mark) { g.fillStyle = "white"; g.beginPath(); g.arc(125, 115, 76, 0, 7); g.fill(); g.drawImage(mark, 65, 55, 120, 120); }
  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left", max?: number) => { g.font = font; g.fillStyle = color; g.textAlign = align; g.direction = /[\u0600-\u06ff]/.test(s) ? "rtl" : "ltr"; g.fillText(s, x, y, max); };
  text("Anjuman-e-Araian Faisalabad", 230, 105, `700 46px ${sans}`, "white", "left", 800); text("Matrimonial Service", 230, 160, `400 32px ${sans}`, "#f1dfb4");
  text(c.gender === "female" ? "Rishta for a girl" : "Rishta for a boy", 70, 325, `700 52px ${sans}`, GREEN); text(c.gender === "female" ? "رشتہ برائے لڑکی" : "رشتہ برائے لڑکا", W - 70, 325, `700 46px ${urdu}`, GREEN, "right", 420);
  text(c.profileCode, 70, 378, `600 32px ${sans}`, "#7a5a16");
  const rows = ([["Age", c.age && `${c.age} years`], ["Height", c.heightCm && heightText(c.heightCm)], ["Weight", c.weightKg && `${c.weightKg} kg`], ["Education", c.education], ["Work", c.profession], ["City", [c.city, c.country].filter(Boolean).join(", ")], ["Status", c.maritalStatus]] as const).filter(([, v]) => v);
  let y = 450; for (const [k, v] of rows) { text(k, 70, y, `400 33px ${sans}`, "#4a5a51"); text(String(v), 290, y, `700 35px ${sans}`, "#1f2b24", "left", 720); y += 58; }
  const wants = ([["Age", c.preferredAge], ["Education", c.preferredEducation], ["Work", c.preferredProfession], ["City", c.preferredCity]] as const).filter(([, v]) => v);
  if (wants.length) { y += 8; g.fillStyle = "#e4f0e8"; g.fillRect(50, y - 40, W - 100, 64); text("Looking for", 70, y + 4, `700 34px ${sans}`, GREEN); text("تلاش", W - 70, y + 4, `700 32px ${urdu}`, GREEN, "right"); y += 72; for (const [k, v] of wants) { text(k, 70, y, `400 31px ${sans}`, "#4a5a51"); text(String(v), 290, y, `700 33px ${sans}`, "#1f2b24", "left", 720); y += 50; } }
  // The code stays black on white with a quiet border, so an ordinary phone camera reads it.
  const m = qrMatrix(c.url), cell = 6, side = (m.length + 8) * cell, qx = W - side - 60, qy = H - side - 40;
  g.fillStyle = "white"; g.fillRect(qx, qy, side, side); g.fillStyle = "black"; m.forEach((r, j) => r.forEach((on, i) => { if (on) g.fillRect(qx + (i + 4) * cell, qy + (j + 4) * cell, cell, cell); }));
  text("Interested? Scan this code.", 70, H - 200, `700 36px ${sans}`, GREEN, "left", 660); text("دلچسپی ہو تو یہ کوڈ اسکین کریں", 700, H - 140, `700 32px ${urdu}`, GREEN, "right", 640); text("Name, photo and number open only after both agree.", 70, H - 78, `400 26px ${sans}`, "#4a5a51", "left", 660);
  return new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error("The card could not be made.")), "image/jpeg", .92));
}
export async function saveRishtaCard(c: BasicCard) {
  const blob = await rishtaCardBlob(c), file = new File([blob], `${c.profileCode}.jpg`, { type: "image/jpeg" });
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: c.profileCode }); return; } catch (e: any) { if (e?.name === "AbortError") return; } }
  const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
