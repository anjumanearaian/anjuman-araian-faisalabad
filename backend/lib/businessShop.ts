// GOV-03/05/09: items a directory business sells, its online account and the social media work it received.
// The package decides how many items are allowed; the office reviews every new or changed item before the public sees it.
import type { Request } from "express";
import { z } from "zod";
import prisma from "./prisma";
import { businessSlug, slugKey } from "./businessLinks";
import { currentBusinessRecord } from "./membershipFeeSchedule";
import { karachiToday } from "./matrimonialBaselinePolicy";
import { ownMember } from "./ownMember";
import { itemSlug, MAX_ITEM_PHOTOS, SHOP_SECTIONS, sectionOf, type ItemInput, type ItemPage, type OwnItem, type Promotion, type PublicItem, type ShopAccount } from "./shopTypes";

/** The website keeps working if the new tables are not there yet. */
export const shopReady = async (db: any = prisma): Promise<boolean> => (await db.$queryRaw`SELECT to_regclass('public."ShopItem"') IS NOT NULL AND to_regclass('public."BusinessAccount"') IS NOT NULL AND to_regclass('public."BusinessPromotion"') IS NOT NULL AND to_regclass('public."BusinessReach"') IS NOT NULL AS ready`)[0]?.ready === true;

// Only pictures that were uploaded to this website, so an item cannot show or track through another site.
const Photo = z.string().regex(/^(\/api\/files\/[0-9a-f-]{36}|\/uploads\/[\w.-]+|https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+)$/i, "Upload the photo again.");
export const ItemSchema = z.object({
  title: z.string().trim().min(3, "Write a name of at least 3 letters.").max(100),
  section: z.string().refine((v) => SHOP_SECTIONS.some((s) => s.key === v), "Choose what kind of thing it is."),
  price: z.number().int("Write the price in whole rupees.").positive("Write a price above 0, or leave it empty.").max(100000000000).nullable(),
  priceNote: z.string().trim().max(60).default(""), condition: z.enum(["", "new", "used"]).default(""),
  description: z.string().trim().max(3000).default(""),
  details: z.array(z.object({ label: z.string().trim().min(1).max(40), value: z.string().trim().min(1).max(120) }).strict()).max(12).default([]),
  photos: z.array(Photo).max(MAX_ITEM_PHOTOS, `Up to ${MAX_ITEM_PHOTOS} photos.`),
}).strict().refine((v) => v.photos.length > 0 || sectionOf(v.section)?.service, { message: "Add at least one photo.", path: ["photos"] });

const own = (r: any): OwnItem => ({
  id: r.id, businessId: r.businessId, slug: itemSlug(r), title: r.title, section: r.section, price: r.price === null ? null : Number(r.price), priceNote: r.priceNote, condition: r.condition, description: r.description,
  details: Array.isArray(r.details) ? r.details : [], photos: Array.isArray(r.photos) ? r.photos : [], status: r.status, sold: r.sold, reviewNote: r.reviewNote, opens: r.opens, contacts: r.contacts, createdAt: r.createdAt, updatedAt: r.updatedAt,
});
export async function itemById(id: string, db: any = prisma): Promise<OwnItem | null> {
  const [row] = await db.$queryRaw`SELECT * FROM "ShopItem" WHERE id = ${id} AND status <> 'removed'`;
  return row ? own(row) : null;
}
const problem = (message: string, status = 409) => Object.assign(new Error(message), { status });
export async function itemsAllowed(packageKey: string, db: any = prisma) { return (await currentBusinessRecord(db)).packages.find((p) => p.key === packageKey)?.items || 0; }

/** Adds or changes an item. The business row is locked, so two presses together cannot pass the limit. */
export async function saveItem(tx: any, businessId: string, v: ItemInput, itemId: string | null, office: { id: string } | null): Promise<{ before: OwnItem | null; after: OwnItem }> {
  const [shop] = await tx.$queryRaw`SELECT id, status, "sponsorshipPackage" FROM "Business" WHERE id = ${businessId} FOR UPDATE`;
  if (!shop) throw problem("Business not found", 404);
  const before = itemId ? await itemById(itemId, tx) : null;
  if (itemId && before?.businessId !== businessId) throw problem("This item was not found.", 404);
  const allowed = await itemsAllowed(shop.sponsorshipPackage, tx);
  if (!allowed) throw problem("The package of this business has no online shop. Ask the office to change the package.");
  const status = office ? "approved" : "pending", details = JSON.stringify(v.details), photos = JSON.stringify(v.photos);
  if (before) {
    await tx.$executeRaw`UPDATE "ShopItem" SET title = ${v.title}, section = ${v.section}, price = ${v.price}::bigint, "priceNote" = ${v.priceNote}, condition = ${v.condition}, description = ${v.description}, details = ${details}::jsonb, photos = ${photos}::jsonb,
      status = ${status}, "reviewNote" = NULL, "reviewedBy" = ${office?.id ?? null}, "reviewedAt" = ${office ? new Date() : null}, "updatedAt" = now() WHERE id = ${before.id}`;
    return { before, after: (await itemById(before.id, tx))! };
  }
  const [{ used }] = await tx.$queryRaw`SELECT count(*)::int AS used FROM "ShopItem" WHERE "businessId" = ${businessId} AND status <> 'removed' AND NOT sold`;
  if (used >= allowed) throw problem(`The package allows ${allowed} items at one time. Mark one as sold or remove it first.`);
  const [row] = await tx.$queryRaw`INSERT INTO "ShopItem" ("businessId", title, section, price, "priceNote", condition, description, details, photos, status, "reviewedBy", "reviewedAt")
    VALUES (${businessId}, ${v.title}, ${v.section}, ${v.price}::bigint, ${v.priceNote}, ${v.condition}, ${v.description}, ${details}::jsonb, ${photos}::jsonb, ${status}, ${office?.id ?? null}, ${office ? new Date() : null}) RETURNING *`;
  return { before: null, after: own(row) };
}

/** Items the public can see: approved item, not sold, approved business, package with a shop. */
export async function publicItems(filter: { businessId?: string; limit?: number } = {}): Promise<PublicItem[]> {
  if (!(await shopReady())) return [];
  const { packages } = await currentBusinessRecord(prisma), keys = packages.filter((p) => p.items > 0).map((p) => p.key);
  if (!keys.length) return [];
  const rows: any[] = await prisma.$queryRaw`SELECT i.*, b."businessName", b.city, b."logoUrl", b."sponsorshipPackage", x."iconUrl" FROM "ShopItem" i JOIN "Business" b ON b.id = i."businessId" LEFT JOIN "BusinessExtra" x ON x."businessId" = b.id
    WHERE i.status = 'approved' AND NOT i.sold AND b.status = 'approved' AND b."sponsorshipPackage" = ANY(${keys}::text[]) AND (${filter.businessId ?? null}::text IS NULL OR b.id = ${filter.businessId ?? null})
    ORDER BY i."createdAt" DESC LIMIT ${filter.limit ?? 500}::int`;
  return rows.map(card);
}
const card = (r: any): PublicItem => {
  const i = own(r);
  return { id: i.id, slug: i.slug, title: i.title, section: i.section, price: i.price, priceNote: i.priceNote, condition: i.condition, photos: i.photos, createdAt: i.createdAt, business: { name: r.businessName, slug: businessSlug({ id: r.businessId, businessName: r.businessName }), city: r.city, logoUrl: r.logoUrl, iconUrl: r.iconUrl, packageKey: r.sponsorshipPackage } };
};
/** One public item by the end of its address, or by its short code. A sold item keeps its page, marked as sold. */
export async function publicItem(slugOrCode: unknown): Promise<ItemPage | null> {
  const key = slugKey(slugOrCode);
  if (!key || !(await shopReady())) return null;
  const rows: any[] = await prisma.$queryRaw`SELECT i.*, b."businessName", b.city, b."logoUrl", b."sponsorshipPackage", b.phone, b.whatsapp, b.address, b."ownerName", x."iconUrl" FROM "ShopItem" i JOIN "Business" b ON b.id = i."businessId" LEFT JOIN "BusinessExtra" x ON x."businessId" = b.id
    WHERE i.status = 'approved' AND b.status = 'approved' AND substring(i.id from 1 for 8) = ${key} LIMIT 2`;
  if (rows.length !== 1 || !(await itemsAllowed(rows[0].sponsorshipPackage))) return null;
  const r = rows[0], i = own(r), c = card(r);
  return { ...c, description: i.description, details: i.details, sold: i.sold, business: { ...c.business, phone: r.phone, whatsapp: r.whatsapp, address: r.address, ownerName: r.ownerName } };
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
export async function shopAccounts(ids: string[]): Promise<ShopAccount[]> {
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
      reach: Object.fromEntries((["month", "year"] as const).map((span) => [span, Object.fromEntries(REACH.map((k) => [k, reach.find((r) => r.businessId === b.id && r.kind === k)?.[span] || 0]))])) as ShopAccount["reach"], couponOpens: coupons.find((c) => c.businessId === b.id)?.opens || 0, itemsAllowed: p?.items || 0, itemsUsed: mine.filter((i) => !i.sold).length, startsOn: b.startsOn, endsOn: b.endsOn, items: mine, promotions: done,
      counts: keys.map((r) => ({ key: r.key, name: r.name, allowed: p?.promo[r.key] || 0, done: done.filter((d) => d.kind === r.key && d.doneOn >= from && (!b.endsOn || d.doneOn <= b.endsOn)).length })) };
  });
}
