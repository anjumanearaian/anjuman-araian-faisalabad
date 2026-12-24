// GOV-09/14: finds the public page behind a short code. Only published records are looked at.
import prisma from "./prisma";
import { businessSlug } from "./businessLinks";
import { publicItem } from "./businessShop";
import { isOpen } from "./siteParts";
import { priceText } from "./shopTypes";
import { albumCode, albumKey, cleanCode, interviewCode, postSlug, SHORT_CODE } from "./shortCodes";
import { youtubeId, type Interview } from "./siteContent";

export type ShortTarget = { path: string; title: string; text: string; image: string | null };
const first = (images: string | null) => { try { const list = JSON.parse(images || "[]"); return Array.isArray(list) && typeof list[0] === "string" ? list[0] : null; } catch { return null; } };
export async function shortTarget(value: unknown): Promise<ShortTarget | null> {
  const code = cleanCode(value);
  if (!SHORT_CODE.test(code)) return null;
  const posts: any[] = await prisma.$queryRaw`SELECT id, title, body, images FROM "Content" WHERE status = 'published' AND lower(substring(id from 1 for 8)) = ${code} LIMIT 2`;
  if (posts.length === 1) return { path: `/updates/${posts[0].id}/${postSlug(posts[0].title)}`, title: posts[0].title, text: posts[0].body, image: first(posts[0].images) };
  const shops: any[] = !(await isOpen("business")) ? [] : await prisma.$queryRaw`SELECT id, "businessName", description, city, "logoUrl" FROM "Business" WHERE status = 'approved' AND lower(substring(id from 1 for 8)) = ${code} LIMIT 2`;
  if (shops.length === 1) return { path: "/business/" + businessSlug(shops[0]), title: `${shops[0].businessName}, ${shops[0].city}`, text: shops[0].description, image: shops[0].logoUrl };
  const item = (await isOpen("bazaar")) ? await publicItem(code) : null;
  if (item) return { path: "/item/" + item.slug, title: `${item.title}, ${priceText(item)}`, text: item.description || `Sold by ${item.business.name}, ${item.business.city}`, image: item.photos[0] || item.business.logoUrl };
  const albums: any[] = await prisma.$queryRaw`SELECT title, date, max(caption) AS caption, (array_agg(url ORDER BY "createdAt") FILTER (WHERE type = 'photo'))[1] AS image FROM "Media" GROUP BY title, date`;
  const album = albums.find((a) => albumCode(albumKey(a)) === code);
  if (album) return { path: "/media?album=" + encodeURIComponent(albumKey(album)), title: album.title, text: album.caption || "Photos of Anjuman-e-Araian Faisalabad", image: album.image };
  const [row]: any[] = await prisma.$queryRaw`SELECT "afterData"->'values' AS list FROM "GovernanceAuditLog" WHERE module = 'website_content' AND "recordId" = 'interviews' ORDER BY "createdAt" DESC, id DESC LIMIT 1`;
  const talk = (Array.isArray(row?.list) ? (row.list as Interview[]) : []).find((i) => i.active && interviewCode(i.id) === code);
  return talk ? { path: "/interviews?watch=" + encodeURIComponent(talk.id), title: talk.title || `Interview with ${talk.name}`, text: talk.summary || `Interview with ${talk.name}`, image: `https://i.ytimg.com/vi/${youtubeId(talk.url)}/hqdefault.jpg` } : null;
}
