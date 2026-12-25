// GOV-14: link previews (thumbnail + title + summary) for WhatsApp, Facebook, LinkedIn, X and Telegram.
// These apps read the page without running scripts, so a crawler request for a shared link is answered
// with a tiny HTML page that carries the right tags and then forwards people to the real page.
// Rishta previews use the same privacy-safe card as the share panel: no name, photo or contact, ever.
import prisma from "./prisma";
import { shortTarget } from "./shortLinks";
import { businessBySlug, publicOffers } from "./businessExtras";
import { partOfPage } from "./sitePartList";
import { isOpen } from "./siteParts";
import { publicItem } from "./businessShop";
import { priceText } from "./shopTypes";
import { basicCard, publicShareAllowed } from "./matrimonialCard";

const ORIGIN = "https://anjumanearaian.org";
const DEFAULT_IMAGE = ORIGIN + "/og/anjuman-share.png";
const RISHTA_IMAGE = ORIGIN + "/og/rishta-share.png";
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const plain = (html: unknown, max = 200) => { const t = String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t; };

export type Preview = { title: string; description: string; image: string; url: string; imageAlt: string };

export function previewHtml(p: Preview) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Anjuman-e-Araian Faisalabad">
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${esc(p.url)}"><meta property="og:image" content="${esc(p.image)}"><meta property="og:image:secure_url" content="${esc(p.image)}">
<meta property="og:image:alt" content="${esc(p.imageAlt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${esc(p.description)}"><meta name="twitter:image" content="${esc(p.image)}">
<link rel="canonical" href="${esc(p.url)}"><meta http-equiv="refresh" content="0;url=${esc(p.url)}"></head>
<body><p><a href="${esc(p.url)}">${esc(p.title)}</a></p></body></html>`;
}

function firstImage(images: unknown) {
  let list: unknown = images;
  if (typeof images === "string") { try { list = JSON.parse(images); } catch { list = images.split(","); } }
  const first = Array.isArray(list) ? String(list.find((x) => typeof x === "string" && x.trim()) || "") : "";
  if (!first) return null;
  if (first.startsWith("https://")) return first;
  if (first.startsWith("/")) return ORIGIN + first;
  return null;
}

/** target is the site path that was shared, e.g. /rishta/AAF-MAT-1A2B3C4D or /updates/<id>/<slug>. */
export async function buildPreview(target: string): Promise<Preview> {
  const path = ("/" + String(target || "").replace(/^\/+/, "")).split("?")[0].slice(0, 300);
  const fallback: Preview = { title: "Anjuman-e-Araian Faisalabad", description: "Official platform of Anjuman-e-Araian Faisalabad: membership, welfare, news, events, business directory and rishta service.", image: DEFAULT_IMAGE, url: ORIGIN + (path.startsWith("/") ? path : "/"), imageAlt: "Anjuman-e-Araian Faisalabad" };

  // A closed part gives no name, picture or price to a shared link.
  const part = partOfPage(path);
  if (part && !(await isOpen(part))) return fallback;

  let m = /^\/rishta\/(AAF-MAT-[0-9A-F]{8})$/i.exec(path);
  if (m) {
    const code = m[1].toUpperCase();
    const base: Preview = { ...fallback, title: `Rishta ${code} · Anjuman-e-Araian Faisalabad`, description: "Rishta profile without name, photo or number. These are shared only after both families agree.", image: RISHTA_IMAGE, url: ORIGIN + "/rishta/" + code, imageAlt: "Anjuman-e-Araian rishta service" };
    const rows: any[] = await prisma.$queryRaw`SELECT * FROM "Matrimonial" WHERE upper(substring(replace("id",'-','') from 1 for 8))=${code.slice(8)} AND "isActive"=true AND "status" IN ('approved','pending') AND "showOnPortal"=true LIMIT 2`;
    const p = rows.length === 1 ? rows[0] : null;
    if (!p || !publicShareAllowed({ ...p, privacyData: typeof p.privacyData === "object" && p.privacyData ? p.privacyData : {} })) return base;
    const c = basicCard({ ...p, privacyData: p.privacyData || {}, preferenceData: p.preferenceData || {}, profileData: p.profileData || {} });
    const who = [c.gender === "female" ? "Girl" : "Boy", c.age ? c.age + " years" : "", c.city || ""].filter(Boolean).join(", ");
    const what = [c.education, c.profession].filter(Boolean).join(" · ");
    return { ...base, title: `Rishta: ${who} · ${code}`, description: `${what ? what + ". " : ""}${c.verified ? "CNIC checked by the office." : c.memberFile ? "Sent by an Anjuman member." : "Not verified yet."} Name, photo and contact are shared only after both families agree.` };
  }

  m = /^\/updates\/([0-9a-f-]{36})(?:\/[^/]*)?$/i.exec(path);
  if (m) {
    const item = await prisma.content.findFirst({ where: { id: m[1], status: "published" }, select: { title: true, body: true, images: true, category: true } });
    if (item) return { ...fallback, title: `${item.title} · Anjuman-e-Araian Faisalabad`, description: plain(item.body) || item.category, image: firstImage(item.images) || DEFAULT_IMAGE, imageAlt: item.title };
  }
  m = /^\/business\/([a-z0-9-]{8,60})$/i.exec(path);
  const b = m && m[1] !== "submit" ? await businessBySlug(m[1]) : null;
  if (b) return { ...fallback, title: `${b.businessName}, ${b.city} · Business Directory`, description: plain(b.description) || plain(b.productsServices) || b.category, image: firstImage([b.logoUrl]) || DEFAULT_IMAGE, imageAlt: b.businessName };
  m = /^\/offer\/(AEA-[A-Z0-9]{6})$/i.exec(path);
  const [o] = m ? await publicOffers({ code: m[1].toUpperCase() }) : [];
  if (o) return { ...fallback, title: `${o.discount} at ${o.business.name}`, description: o.state === "open" ? `${o.title}. Open until ${o.endsOn}. ${o.membersOnly ? "For members of Anjuman-e-Araian Faisalabad." : "For everyone."}` : "This offer is not open now.", image: firstImage([o.business.logoUrl]) || DEFAULT_IMAGE, imageAlt: o.business.name };
  m = /^\/item\/([a-z0-9-]{8,70})$/i.exec(path);
  const it = m ? await publicItem(m[1]) : null;
  if (it) return { ...fallback, title: `${it.title} · ${it.sold ? "Sold" : priceText(it)}`, description: plain(it.description) || `Sold by ${it.business.name}, ${it.business.city}`, image: firstImage(it.photos) || firstImage([it.business.logoUrl]) || DEFAULT_IMAGE, imageAlt: it.title };
  m = /^\/p\/([0-9a-z-]{8,10})$/i.exec(path);
  const s = m ? await shortTarget(m[1]) : null;
  if (s) return { ...fallback, title: `${s.title} · Anjuman-e-Araian Faisalabad`, description: plain(s.text) || fallback.description, image: firstImage([s.image]) || DEFAULT_IMAGE, url: ORIGIN + s.path, imageAlt: s.title };
  return fallback;
}
