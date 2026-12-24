// GOV-03/05/09: items a directory business sells, its online account and the social media work it received.
// The package decides how many items are allowed; the office reviews every new or changed item before the public sees it.
import type { Request } from "express";
import { z } from "zod";
import prisma from "./prisma";
import { businessSlug, slugKey } from "./businessLinks";
import { sellerStanding, type SellerRow } from "./bazaarSellers";
import { currentBusinessRecord } from "./membershipFeeSchedule";
import { karachiToday } from "./matrimonialBaselinePolicy";
import { ownMember } from "./ownMember";
import { itemSlug, MAX_ITEM_PHOTOS, SHOP_SECTIONS, sectionOf, type ItemInput, type ItemPage, type OwnItem, type Promotion, type PublicItem, type ShopAccount, type ShopMessage } from "./shopTypes";

/** The website keeps working if the new tables are not there yet. */
export const shopReady = async (db: any = prisma): Promise<boolean> => (await db.$queryRaw`SELECT to_regclass('public."ShopItem"') IS NOT NULL AND to_regclass('public."BusinessAccount"') IS NOT NULL AND to_regclass('public."BusinessPromotion"') IS NOT NULL AND to_regclass('public."BusinessReach"') IS NOT NULL AND to_regclass('public."BazaarSeller"') IS NOT NULL AND to_regclass('public."ShopMessage"') IS NOT NULL AS ready`)[0]?.ready === true;

// Only pictures that were uploaded to this website, so an item cannot show or track through another site.
const Photo = z.string().regex(/^(\/api\/files\/[0-9a-f-]{36}|\/uploads\/[\w.-]+|https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+)$/i, "Upload the photo again.");
const MOBILE = /(?:\+?92|0092|0)[\s-]*3(?:[\s-]*\d){9}/;
export const ItemSchema = z.object({
  title: z.string().trim().min(3, "Write a name of at least 3 letters.").max(100),
  section: z.string().refine((v) => SHOP_SECTIONS.some((s) => s.key === v), "Choose what kind of thing it is."),
  price: z.number().int("Write the price in whole rupees.").positive("Write a price above 0, or leave it empty.").max(100000000000).nullable(),
  priceNote: z.string().trim().max(60).default(""), condition: z.enum(["", "new", "used"]).default(""),
  description: z.string().trim().max(3000).default(""),
  details: z.array(z.object({ label: z.string().trim().min(1).max(40), value: z.string().trim().min(1).max(120) }).strict()).max(12).default([]),
  photos: z.array(Photo).max(MAX_ITEM_PHOTOS, `Up to ${MAX_ITEM_PHOTOS} photos.`),
}).strict().refine((v) => v.photos.length > 0 || sectionOf(v.section)?.service, { message: "Add at least one photo.", path: ["photos"] })
  // The number is shown to members only, so it cannot be written into the public text.
  .refine((v) => !MOBILE.test([v.title, v.priceNote, v.description, ...v.details.map((d) => d.value)].join(" ; ")), "Do not write a phone number here. Members see your number by itself, and other buyers send you a message.");

export const own = (r: any): OwnItem => ({
  id: r.id, shopId: r.businessId || r.sellerId, endsOn: r.endsOn ? new Date(r.endsOn).toISOString().slice(0, 10) : null, slug: itemSlug(r), title: r.title, section: r.section, price: r.price === null ? null : Number(r.price), priceNote: r.priceNote, condition: r.condition, description: r.description,
  details: Array.isArray(r.details) ? r.details : [], photos: Array.isArray(r.photos) ? r.photos : [], status: r.status, sold: r.sold, reviewNote: r.reviewNote, opens: r.opens, contacts: r.contacts, createdAt: r.createdAt, updatedAt: r.updatedAt,
});
export async function itemById(id: string, db: any = prisma): Promise<OwnItem | null> {
  const [row] = await db.$queryRaw`SELECT * FROM "ShopItem" WHERE id = ${id} AND status <> 'removed'`;
  return row ? own(row) : null;
}
const problem = (message: string, status = 409) => Object.assign(new Error(message), { status });

/** The business or the bazaar seller behind an item, locked, so two presses together cannot pass the limit. */
export async function lockShop(tx: any, shopId: string): Promise<{ allowed: number; used: number; seller: ReturnType<typeof sellerStanding> | null }> {
  const { packages, bazaar } = await currentBusinessRecord(tx), today = karachiToday();
  const [shop] = await tx.$queryRaw`SELECT "sponsorshipPackage" FROM "Business" WHERE id = ${shopId} FOR UPDATE`;
  const [person]: SellerRow[] = shop ? [] : await tx.$queryRaw`SELECT s.*, (m.id IS NOT NULL) AS member FROM "BazaarSeller" s LEFT JOIN "Member" m ON m.id = s."memberId" AND m.status = 'approved' AND NOT COALESCE(m."isArchived", false) WHERE s.id = ${shopId} FOR UPDATE OF s`;
  if (!shop && !person) throw problem("This account was not found.", 404);
  const seller = person ? sellerStanding(person, bazaar) : null;
  if (seller?.blocked) throw problem("The office has closed this bazaar account. Please contact the office.");
  // A free item whose days are over is not on the website, so it holds no place.
  const [{ used }] = await tx.$queryRaw`SELECT count(*)::int AS used FROM "ShopItem" WHERE ("businessId" = ${shopId} OR "sellerId" = ${shopId}) AND status <> 'removed' AND NOT sold AND NOT (${Boolean(seller?.free)} AND status = 'approved' AND COALESCE("endsOn", '1900-01-01'::date) < ${today}::date)`;
  return { allowed: seller ? seller.allowed : packages.find((p) => p.key === shop.sponsorshipPackage)?.items || 0, used, seller };
}
export function needPlace(shop: { allowed: number; used: number }) { if (shop.used >= shop.allowed) throw problem(`You can have ${shop.allowed} items at one time. Mark one as sold or remove it first.`); }
/** Adds or changes an item. */
export async function saveItem(tx: any, shopId: string, v: ItemInput, itemId: string | null, office: { id: string } | null): Promise<{ before: OwnItem | null; after: OwnItem }> {
  const shop = await lockShop(tx, shopId);
  const before = itemId ? await itemById(itemId, tx) : null;
  if (itemId && before?.shopId !== shopId) throw problem("This item was not found.", 404);
  if (!shop.allowed) throw problem("The package of this business has no products in the bazaar. Ask the office to change the package.");
  const status = office ? "approved" : "pending", details = JSON.stringify(v.details), photos = JSON.stringify(v.photos);
  if (before) {
    await tx.$executeRaw`UPDATE "ShopItem" SET title = ${v.title}, section = ${v.section}, price = ${v.price}::bigint, "priceNote" = ${v.priceNote}, condition = ${v.condition}, description = ${v.description}, details = ${details}::jsonb, photos = ${photos}::jsonb,
      status = ${status}, "reviewNote" = NULL, "reviewedBy" = ${office?.id ?? null}, "reviewedAt" = ${office ? new Date() : null}, "updatedAt" = now() WHERE id = ${before.id}`;
    return { before, after: (await itemById(before.id, tx))! };
  }
  needPlace(shop);
  const [row] = await tx.$queryRaw`INSERT INTO "ShopItem" ("businessId", "sellerId", title, section, price, "priceNote", condition, description, details, photos, status, "reviewedBy", "reviewedAt")
    VALUES (${shop.seller ? null : shopId}, ${shop.seller ? shopId : null}, ${v.title}, ${v.section}, ${v.price}::bigint, ${v.priceNote}, ${v.condition}, ${v.description}, ${details}::jsonb, ${photos}::jsonb, ${status}, ${office?.id ?? null}, ${office ? new Date() : null}) RETURNING *`;
  return { before: null, after: own(row) };
}

/** Everything the public can see now. A company needs an approved listing whose package has products; a person needs a running free or paid listing. */
async function visible(filter: { businessId?: string; code?: string; limit?: number }): Promise<any[]> {
  const { packages } = await currentBusinessRecord(prisma), keys = packages.filter((p) => p.items > 0).map((p) => p.key), today = karachiToday();
  return prisma.$queryRaw`SELECT i.*, b."logoUrl", b."sponsorshipPackage", b.address, b."ownerName", x."iconUrl", b."businessName", (m.id IS NOT NULL) AS member, COALESCE(b."businessName", s.name) AS "shopName", COALESCE(b.city, s.city) AS city, COALESCE(b.phone, s.phone) AS phone, COALESCE(b.whatsapp, s.whatsapp) AS whatsapp
    FROM "ShopItem" i LEFT JOIN "Business" b ON b.id = i."businessId" LEFT JOIN "BusinessExtra" x ON x."businessId" = b.id
    LEFT JOIN "BazaarSeller" s ON s.id = i."sellerId" LEFT JOIN "Member" m ON m.id = s."memberId" AND m.status = 'approved' AND NOT COALESCE(m."isArchived", false)
    WHERE i.status = 'approved' AND ((b.status = 'approved' AND b."sponsorshipPackage" = ANY(${keys}::text[])) OR (s.id IS NOT NULL AND NOT s.blocked AND (s."endsOn" >= ${today}::date OR (m.id IS NOT NULL AND i."endsOn" >= ${today}::date))))
      AND (${filter.businessId ?? null}::text IS NULL OR b.id = ${filter.businessId ?? null}) AND (${filter.code ?? null}::text IS NULL OR substring(i.id from 1 for 8) = ${filter.code ?? null}) AND (NOT i.sold OR ${filter.code ?? null}::text IS NOT NULL)
    ORDER BY i."createdAt" DESC LIMIT ${filter.limit ?? 500}::int`;
}
export async function publicItems(filter: { businessId?: string; limit?: number } = {}): Promise<PublicItem[]> { return (await shopReady()) ? (await visible(filter)).map(card) : []; }
const card = (r: any): PublicItem => {
  const i = own(r);
  return { id: i.id, slug: i.slug, title: i.title, section: i.section, price: i.price, priceNote: i.priceNote, condition: i.condition, photos: i.photos, createdAt: i.createdAt, business: { key: i.shopId, member: r.member, name: r.shopName, slug: r.businessId ? businessSlug({ id: r.businessId, businessName: r.businessName }) : "", city: r.city, logoUrl: r.logoUrl, iconUrl: r.iconUrl, packageKey: r.sponsorshipPackage || "" } };
};
/** One public item by the end of its address, or by its short code. A sold item keeps its page, marked as sold. */
export async function publicItem(slugOrCode: unknown): Promise<ItemPage | null> {
  const key = slugKey(slugOrCode);
  if (!key || !(await shopReady())) return null;
  const rows = await visible({ code: key, limit: 2 });
  if (rows.length !== 1) return null;
  const r = rows[0], i = own(r), c = card(r);
  return { ...c, description: i.description, details: i.details, sold: i.sold, business: { ...c.business, phone: r.phone, whatsapp: r.whatsapp, address: r.address || "", ownerName: r.ownerName || "" } };
}
export async function itemSitemap() { return (await publicItems({ limit: 5000 })).map((i) => ({ path: "/item/" + i.slug, updatedAt: new Date(i.createdAt) })); }

/** Who is signed in, as far as a business can belong to them. The email counts only when the account proved it with a code or Google. */
export async function shopOwner(req: Request): Promise<{ memberId: string | null; memberNo: string | null; email: string | null } | null> {
  const user = (req as any).user || {};
  if (!["member", "applicant"].includes(String(user.role))) return null;
  const member = await ownMember(req), account = user.role === "applicant" ? await prisma.authUser.findUnique({ where: { id: String(user.id) }, select: { email: true } }) : null;
  return { memberId: member?.id || null, memberNo: member?.memberNo || null, email: account?.email.toLowerCase() || null };
}
/** Businesses of this person: set by the office, or listed by them while signed in. */
export async function ownedBusinesses(who: { memberId: string | null; memberNo: string | null; email: string | null }): Promise<string[]> {
  const rows: Array<{ id: string }> = await prisma.$queryRaw`SELECT b.id FROM "Business" b LEFT JOIN "BusinessAccount" a ON a."businessId" = b.id
    WHERE (a."memberId" IS NOT NULL AND a."memberId" = ${who.memberId}) OR (a.email IS NOT NULL AND lower(a.email) = ${who.email})
      OR (a."memberId" IS NULL AND a.email IS NULL AND ${who.memberNo}::text IS NOT NULL AND lower(${who.memberNo}::text) = (SELECT lower(l."afterData"->>'memberNo') FROM "BusinessAuditLog" l WHERE l."businessId" = b.id AND l.action IN ('public_submitted','admin_created') ORDER BY l."createdAt" LIMIT 1))
    ORDER BY b."createdAt"`;
  return rows.map((r) => r.id);
}
/** A listing made while signed in belongs to that account. */
export async function claimBusiness(tx: any, businessId: string, userId: string) {
  if (!(await shopReady(tx))) return;
  const [member] = await tx.$queryRaw`SELECT id FROM "Member" WHERE (id = ${userId} OR "authUserId" = ${userId}) AND NOT COALESCE("isArchived", false) LIMIT 1`;
  const account = member ? null : await tx.authUser.findUnique({ where: { id: userId }, select: { email: true } });
  if (member || account) await tx.$executeRaw`INSERT INTO "BusinessAccount" ("businessId", "memberId", email) VALUES (${businessId}, ${member?.id ?? null}, ${account?.email.toLowerCase() ?? null}) ON CONFLICT DO NOTHING`;
}
/** The package year starts on the day the listing is first approved. The office can change both dates. */
export async function startYear(tx: any, businessId: string) {
  if (await shopReady(tx)) await tx.$executeRaw`INSERT INTO "BusinessAccount" ("businessId", "startsOn", "endsOn") VALUES (${businessId}, ${karachiToday()}::date, (${karachiToday()}::date + interval '1 year' - interval '1 day')::date)
    ON CONFLICT ("businessId") DO UPDATE SET "startsOn" = EXCLUDED."startsOn", "endsOn" = EXCLUDED."endsOn", "updatedAt" = now() WHERE "BusinessAccount"."startsOn" IS NULL AND "BusinessAccount"."endsOn" IS NULL`;
}

export const REACH = ["page", "call", "whatsapp", "website"] as const;
/** One more opening or contact today. A counter must never stop the page, so a problem is only logged. */
export async function countReach(businessId: string, kind: (typeof REACH)[number]) {
  try { if (await shopReady()) await prisma.$executeRaw`INSERT INTO "BusinessReach" ("businessId", day, kind, times) VALUES (${businessId}, ${karachiToday()}::date, ${kind}, 1) ON CONFLICT ("businessId", day, kind) DO UPDATE SET times = "BusinessReach".times + 1`; }
  catch (error) { console.error("[BUSINESS_REACH_FAILED]", error instanceof Error ? error.message.slice(0, 200) : ""); }
}
/** The newest messages of the last 90 days. Only the seller asks for them. */
export const shopMessages = (ids: string[]): Promise<Array<ShopMessage & { shopId: string }>> => prisma.$queryRaw`SELECT g.id, i.title, g.name, g.phone, g.message, g."createdAt", COALESCE(i."businessId", i."sellerId") AS "shopId" FROM "ShopMessage" g JOIN "ShopItem" i ON i.id = g."itemId"
  WHERE (i."businessId" = ANY(${ids}::text[]) OR i."sellerId" = ANY(${ids}::text[])) AND g."createdAt" > now() - interval '90 days' ORDER BY g."createdAt" DESC LIMIT 100`;
export async function shopAccounts(ids: string[], messages: Array<ShopMessage & { shopId: string }> = []): Promise<ShopAccount[]> {
  if (!ids.length) return [];
  const month = new Date(Date.parse(karachiToday() + "T00:00:00Z") - 29 * 864e5).toISOString().slice(0, 10);
  const [rows, items, promos, record, reach, coupons] = await Promise.all([
    prisma.$queryRaw<any[]>`SELECT b.id, b."businessName", b.status, b.whatsapp, b."createdAt", b."sponsorshipPackage", to_char(a."startsOn",'YYYY-MM-DD') AS "startsOn", to_char(a."endsOn",'YYYY-MM-DD') AS "endsOn" FROM "Business" b LEFT JOIN "BusinessAccount" a ON a."businessId" = b.id WHERE b.id = ANY(${ids}::text[]) ORDER BY b."createdAt"`,
    prisma.$queryRaw<any[]>`SELECT * FROM "ShopItem" WHERE "businessId" = ANY(${ids}::text[]) AND status <> 'removed' ORDER BY "createdAt" DESC`,
    prisma.$queryRaw<any[]>`SELECT id, "businessId", kind, title, link, to_char("doneOn",'YYYY-MM-DD') AS "doneOn" FROM "BusinessPromotion" WHERE "businessId" = ANY(${ids}::text[]) AND NOT removed ORDER BY "doneOn" DESC, "createdAt" DESC`,
    currentBusinessRecord(prisma),
    prisma.$queryRaw<any[]>`SELECT r."businessId", r.kind, sum(r.times)::int AS year, COALESCE(sum(r.times) FILTER (WHERE r.day >= ${month}::date), 0)::int AS month FROM "BusinessReach" r LEFT JOIN "BusinessAccount" a ON a."businessId" = r."businessId"
      WHERE r."businessId" = ANY(${ids}::text[]) AND r.day >= COALESCE(a."startsOn", ${karachiToday()}::date - 365) GROUP BY r."businessId", r.kind`,
    prisma.$queryRaw<any[]>`SELECT "businessId", sum(opens)::int AS opens FROM "BusinessCoupon" WHERE "businessId" = ANY(${ids}::text[]) GROUP BY "businessId"`.catch(() => []),
  ]);
  return rows.map((b) => {
    const p = record.packages.find((x) => x.key === b.sponsorshipPackage), mine = items.filter((i) => i.businessId === b.id).map(own);
    // Work is counted in the package year. Without dates, the last 12 months count.
    const from = b.startsOn || new Date(Date.parse(karachiToday() + "T00:00:00Z") - 365 * 864e5).toISOString().slice(0, 10), done: Promotion[] = promos.filter((x) => x.businessId === b.id).map(({ businessId: _b, ...x }) => x);
    const keys = record.rates.filter((r) => (p?.promo[r.key] || 0) > 0 || done.some((d) => d.kind === r.key));
    return { id: b.id, name: b.businessName, slug: businessSlug(b), status: b.status, packageName: p?.name || b.sponsorshipPackage, whatsapp: b.whatsapp,
      reach: Object.fromEntries((["month", "year"] as const).map((span) => [span, Object.fromEntries(REACH.map((k) => [k, reach.find((r) => r.businessId === b.id && r.kind === k)?.[span] || 0]))])) as ShopAccount["reach"], couponOpens: coupons.find((c) => c.businessId === b.id)?.opens || 0, itemsAllowed: p?.items || 0, itemsUsed: mine.filter((i) => !i.sold).length, startsOn: b.startsOn, endsOn: b.endsOn, items: mine, promotions: done, messages: messages.filter((g) => g.shopId === b.id),
      counts: keys.map((r) => ({ key: r.key, name: r.name, allowed: p?.promo[r.key] || 0, done: done.filter((d) => d.kind === r.key && d.doneOn >= from && (!b.endsOn || d.doneOn <= b.endsOn)).length })) };
  });
}
