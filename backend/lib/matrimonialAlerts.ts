// AEA-MAT-03 / GOV-03/09/14: office alerts for new rishta profiles and share-ready profiles.
// - Recipients: up to 5 office people chosen by the Super Admin (e.g. Admin, General Secretary,
//   Matrimonial Manager) plus the official office email. Stored as extra rows of the existing
//   MatrimonialManagerSetting table (ids "alert-1".."alert-5"); no schema change.
// - Content never includes the candidate's name, phone, address, CNIC or photo.
// - The WhatsApp group text is offered only when the profile is approved, verified and the adult
//   candidate allowed group sharing (publicShareAllowed) — the same rule as the staff share panel.
import prisma from "./prisma";
import { MASTER_EMAIL, emailFrame, sendEmail } from "./email";
import { LEGAL_TOPIC_LABELS, type LegalTopic } from "./matrimonialLegalRequest";
import { basicCard, profileCode, publicShareAllowed, PUBLIC_SITE } from "./matrimonialCard";

export type AlertRecipient = { slot: number; name: string; email: string | null; phone: string | null };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export async function readAlertRecipients(): Promise<AlertRecipient[]> {
  const rows: Array<{ id: string; name: string | null; email: string | null; phone: string | null }> = await prisma.$queryRaw`
    SELECT "id","name","email","phone" FROM "MatrimonialManagerSetting" WHERE "id" LIKE 'alert-%' AND "isActive"=true ORDER BY "id"`;
  return rows.map((r) => ({ slot: Number(r.id.slice(6)) || 0, name: r.name || "", email: r.email || null, phone: r.phone || null })).filter((r) => r.slot >= 1 && r.slot <= 5);
}

export async function writeAlertRecipients(list: Array<{ name: string; email?: string | null; phone?: string | null }>) {
  const clean = list.slice(0, 5).map((r) => ({ name: r.name.trim().slice(0, 120), email: r.email && EMAIL.test(r.email.trim()) ? r.email.trim().toLowerCase() : null, phone: r.phone ? r.phone.replace(/[^\d+]/g, "").slice(0, 20) || null : null }));
  await prisma.$transaction(async (tx: any) => {
    await tx.$executeRaw`UPDATE "MatrimonialManagerSetting" SET "isActive"=false, "updatedAt"=now() WHERE "id" LIKE 'alert-%'`;
    for (let i = 0; i < clean.length; i++) {
      const r = clean[i], id = `alert-${i + 1}`;
      await tx.$executeRaw`INSERT INTO "MatrimonialManagerSetting" ("id","name","phone","email","notificationMode","publicContact","isActive","updatedAt")
        VALUES (${id}, ${r.name}, ${r.phone}, ${r.email}, 'email', false, true, now())
        ON CONFLICT ("id") DO UPDATE SET "name"=EXCLUDED."name","phone"=EXCLUDED."phone","email"=EXCLUDED."email","isActive"=true,"updatedAt"=now()`;
    }
  });
  return readAlertRecipients();
}

const PHOTO_NOTE = { none: { en: "Photo: not added yet", ur: "تصویر: ابھی نہیں لگائی گئی" }, after_agreement: { en: "Photo: shown when both families agree", ur: "تصویر: دونوں خاندان راضی ہوں تو دکھائی جائے گی" }, hidden: { en: "Photo: the family does not want to show it", ur: "تصویر: خاندان دکھانا نہیں چاہتا" } } as const;
/** Same lines as the staff share panel (src/app/lib/rishtaShare.ts cardText), built on the server. */
export function shareText(c: ReturnType<typeof basicCard>, lang: "ur" | "en" = "ur") {
  const ur = lang === "ur";
  const rows: Array<[string, unknown]> = ur
    ? [["جنس", c.gender === "female" ? "لڑکی" : "لڑکا"], ["عمر", c.age && c.age + " سال"], ["قد", c.heightCm && c.heightCm + " سینٹی میٹر"], ["تعلیم", c.education], ["پیشہ", c.profession], ["شہر", c.city], ["ازدواجی حیثیت", c.maritalStatus], ["مطلوبہ عمر", c.preferredAge]]
    : [["Gender", c.gender === "female" ? "Girl" : "Boy"], ["Age", c.age && c.age + " years"], ["Height", c.heightCm && c.heightCm + " cm"], ["Education", c.education], ["Profession", c.profession], ["City", c.city], ["Marital status", c.maritalStatus], ["Preferred age", c.preferredAge]];
  return [
    ur ? "🌙 انجمن آرائیاں فیصل آباد | رشتہ درکار ہے" : "🌙 Anjuman-e-Araian Faisalabad | Rishta",
    (ur ? "پروفائل نمبر: " : "Profile code: ") + c.profileCode,
    ...(c.verified ? [] : [c.memberFile ? (ur ? "👤 انجمن کے ممبر کی بھیجی ہوئی فائل" : "👤 Sent by an Anjuman member") : ur ? "⏳ ابھی تصدیق نہیں ہوئی" : "⏳ Not verified yet"]),
    ...rows.filter(([, v]) => v !== undefined && v !== "" && v !== null).map(([k, v]) => `▪️ ${k}: ${v}`),
    ...(c.photo ? ["🖼️ " + PHOTO_NOTE[c.photo][lang]] : []),
    ur ? "🔒 نام، تصویر اور رابطہ نمبر دونوں طرف کی رضامندی کے بعد ہی دیا جاتا ہے۔" : "🔒 Name, photo and contact are shared only after both families agree.",
    (ur ? "دلچسپی کے لیے: " : "To show interest: ") + c.url,
  ].join("\n");
}

export const waShare = (text: string) => "https://wa.me/?text=" + encodeURIComponent(text);
export const waTo = (phone: string, text: string) => {
  let d = phone.replace(/\D/g, ""); if (d.startsWith("00")) d = d.slice(2); if (/^03\d{9}$/.test(d)) d = "92" + d.slice(1);
  return /^\d{10,15}$/.test(d) ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null;
};

async function recipients() {
  const list = await readAlertRecipients();
  const emails = new Set<string>();
  if (MASTER_EMAIL && EMAIL.test(MASTER_EMAIL)) emails.add(MASTER_EMAIL.toLowerCase());
  for (const r of list) if (r.email) emails.add(r.email);
  return { emails: [...emails], list };
}

async function profile(id: string) {
  const rows: any[] = await prisma.$queryRaw`SELECT * FROM "Matrimonial" WHERE "id"=${id} LIMIT 1`;
  return rows[0] || null;
}

const row = (k: string, v: unknown) => v === undefined || v === null || v === "" ? "" : `<tr><td style="padding:4px 10px 4px 0;color:#6b7280">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`;
const button = (href: string, label: string, bg: string) => `<a href="${esc(href)}" style="display:inline-block;margin:6px 6px 0 0;background:${bg};color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a>`;

/** New profile submitted: tell the office team (no personal details). */
export async function alertNewProfile(id: string) {
  const p = await profile(id); if (!p) return { sent: 0 };
  const c = basicCard(p), { emails } = await recipients(), live = p.showOnPortal === true, shareable = publicShareAllowed(p);
  const caseUrl = `${PUBLIC_SITE}/admin/matrimonial/edit/${encodeURIComponent(id)}`;
  const forward = [`New rishta profile ${profileCode(id)} registered on anjumanearaian.org`, `${c.gender === "female" ? "Girl" : "Boy"}${c.age ? ", " + c.age + " years" : ""}${c.city ? ", " + c.city : ""}`, `${c.education || ""}${c.profession ? " · " + c.profession : ""}`, `Review: ${caseUrl}`].filter(Boolean).join("\n");
  const html = emailFrame("New rishta profile · نیا رشتہ", `<p>${shareable ? `A new small profile is open on the website now, without name, photo or number.${c.memberFile ? " It was sent by an Anjuman member, so it needs no approval." : ""}` : live ? "A new small profile is open for matching inside the service. The family did not allow sharing in groups or on the public list." : "A new profile has been submitted. It is hidden and waits for the approval of the office."}</p><p>${live ? "You do not have to do anything. If something looks wrong, open the case and press Hide." : "Please check the identity papers, the photo and the two references, then press Approve."}</p>
    <table style="border-collapse:collapse;font-size:14px">${row("Profile code", profileCode(id))}${row("Gender", c.gender === "female" ? "Girl" : "Boy")}${row("Age", c.age)}${row("City", c.city)}${row("Education", c.education)}${row("Profession", c.profession)}${row("Marital status", c.maritalStatus)}</table>
    <p style="margin-top:14px">${button(caseUrl, "Open the case", "#174a35")}${shareable ? button(waShare(shareText(c, "ur")), "Share in WhatsApp groups", "#16a34a") : ""}${button(waShare(forward), "Forward to team on WhatsApp", "#15803d")}</p>
    <p style="color:#6b7280;font-size:13px">Name, phone, CNIC and photos are not included in this email.</p>`);
  let sent = 0;
  for (const to of emails) { try { if ((await sendEmail(to, `New rishta profile · ${profileCode(id)}`, html))?.sent) sent++; } catch { /* next recipient */ } }
  return { sent };
}

/** Candidate asked the office about a lawyer: tell Admin and the chosen recipients (e.g. General Secretary). No personal details. */
export async function alertLegalRequest(id: string, topic?: LegalTopic) {
  const { emails } = await recipients(), caseUrl = `${PUBLIC_SITE}/admin/matrimonial/edit/${encodeURIComponent(id)}`;
  const html = emailFrame("Lawyer request · وکیل کی درخواست", `<p>A candidate has asked the office to contact them about a lawyer.</p>
    <table style="border-collapse:collapse;font-size:15px">${row("File number", profileCode(id))}${row("Request", topic ? LEGAL_TOPIC_LABELS[topic] : "Not stated")}</table>
    <p style="margin-top:14px">${button(caseUrl, "Open the case", "#174a35")}</p>
    <p style="color:#374151;font-size:14px">The candidate's note and call time are in the case file. This is a request for contact only. It is not permission to give the file to a lawyer.</p>`);
  let sent = 0;
  for (const to of emails) { try { if ((await sendEmail(to, `Lawyer request · ${profileCode(id)}`, html))?.sent) sent++; } catch { /* next recipient */ } }
  return { sent };
}

/** Approved and share-allowed: give the team the WhatsApp group text (Urdu + English) and the card link. */
export async function alertShareReady(id: string) {
  const p = await profile(id); if (!p || !publicShareAllowed(p)) return { sent: 0, shareable: false };
  const c = basicCard(p), ur = shareText(c, "ur"), en = shareText(c, "en"), { emails } = await recipients();
  const html = emailFrame("Ready to share · گروپس میں شیئر کے لیے تیار", `<p>Profile <strong>${esc(c.profileCode)}</strong> is approved and the candidate allowed group sharing. Post it in the Anjuman WhatsApp groups:</p>
    <pre dir="rtl" style="white-space:pre-wrap;background:#f6f7f5;padding:12px;border-radius:8px;font-size:15px;line-height:1.8">${esc(ur)}</pre>
    <p>${button(waShare(ur), "Share in WhatsApp (Urdu)", "#16a34a")}${button(waShare(en), "Share in WhatsApp (English)", "#15803d")}${button(c.url, "Open the card", "#174a35")}</p>
    <p style="color:#6b7280;font-size:13px">The message has no name, photo or phone number. Families who are interested open the card and register; contacts are shared only after both sides agree and the case is closed through the Anjuman.</p>`);
  let sent = 0;
  for (const to of emails) { try { if ((await sendEmail(to, `Ready to share · ${c.profileCode}`, html))?.sent) sent++; } catch { /* next recipient */ } }
  return { sent, shareable: true };
}
