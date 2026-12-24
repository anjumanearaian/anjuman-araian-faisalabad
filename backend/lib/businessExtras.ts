// GOV-03/04/05: history and discount coupons of a listed business. The package decides who may have coupons; dates decide when they are open.
import { randomInt } from "node:crypto";
import { z } from "zod";
import prisma from "./prisma";
import { businessSlug, COUPON_CODE, slugKey } from "./businessLinks";
import { currentBusinessFees } from "./membershipFeeSchedule";
import { karachiToday } from "./matrimonialBaselinePolicy";

/** The website keeps working if the two new tables are not there yet. */
export const extrasReady = async (db: any = prisma) => (await db.$queryRaw`SELECT to_regclass('public."BusinessCoupon"') IS NOT NULL AND to_regclass('public."BusinessExtra"') IS NOT NULL AS ready`)[0]?.ready === true;

export async function withExtras<T extends { id: string }>(rows: T[]): Promise<Array<T & { establishedYear: number | null; history: string; iconUrl: string | null }>> {
  const extra: any[] = rows.length && (await extrasReady()) ? await prisma.$queryRaw`SELECT "businessId", "establishedYear", history, "iconUrl" FROM "BusinessExtra" WHERE "businessId" = ANY(${rows.map((r) => r.id)}::text[])` : [];
  return rows.map((row) => { const x = extra.find((e) => e.businessId === row.id); return { ...row, establishedYear: x?.establishedYear ?? null, history: x?.history || "", iconUrl: x?.iconUrl || null }; });
}
/** Saves only what was sent. Returns the values for the audit record. */
export async function saveExtras(tx: any, businessId: string, x: { establishedYear?: number | null; history?: string; iconUrl?: string | null }) {
  if (x.establishedYear === undefined && x.history === undefined && x.iconUrl === undefined) return {};
  if (!(await extrasReady(tx))) throw Object.assign(new Error("The history of a business cannot be saved yet."), { status: 503 });
  const [old] = await tx.$queryRaw`SELECT "establishedYear", history, "iconUrl" FROM "BusinessExtra" WHERE "businessId" = ${businessId}`;
  const year = x.establishedYear === undefined ? old?.establishedYear ?? null : x.establishedYear, history = x.history === undefined ? old?.history || "" : x.history, iconUrl = x.iconUrl === undefined ? old?.iconUrl ?? null : x.iconUrl || null;
  await tx.$executeRaw`INSERT INTO "BusinessExtra" ("businessId", "establishedYear", history, "iconUrl") VALUES (${businessId}, ${year}, ${history}, ${iconUrl})
    ON CONFLICT ("businessId") DO UPDATE SET "establishedYear" = EXCLUDED."establishedYear", history = EXCLUDED.history, "iconUrl" = EXCLUDED."iconUrl", "updatedAt" = CURRENT_TIMESTAMP`;
  return { establishedYear: year, history, iconUrl };
}

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v, "Choose a date.");
export const CouponSchema = z.object({
  discount: z.string().trim().min(1).max(30), title: z.string().trim().min(3).max(100), terms: z.string().trim().max(500).default(""),
  membersOnly: z.boolean(), popup: z.boolean(), startsOn: Day, endsOn: Day, active: z.boolean(),
}).strict().refine((c) => c.endsOn >= c.startsOn, { message: "The last day cannot be before the first day.", path: ["endsOn"] });

export type Coupon = { id: string; code: string; discount: string; title: string; terms: string; membersOnly: boolean; popup: boolean; startsOn: string; endsOn: string; active: boolean; opens: number };
export type CouponState = "open" | "not_started" | "ended" | "closed";
export const couponState = (c: Pick<Coupon, "startsOn" | "endsOn" | "active">, allowed: boolean, today = karachiToday()): CouponState => (!c.active || !allowed ? "closed" : c.endsOn < today ? "ended" : c.startsOn > today ? "not_started" : "open");
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const newCouponCode = () => "AEA-" + Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

const shape = (r: any): Coupon => ({ id: r.id, code: r.code, discount: r.discount, title: r.title, terms: r.terms, membersOnly: r.membersOnly, popup: r.popup, startsOn: r.startsOn, endsOn: r.endsOn, active: r.active, opens: r.opens });
export async function couponsOf(businessId: string, db: any = prisma): Promise<Coupon[]> {
  return (await db.$queryRaw`SELECT c.*, to_char(c."startsOn",'YYYY-MM-DD') AS "startsOn", to_char(c."endsOn",'YYYY-MM-DD') AS "endsOn" FROM "BusinessCoupon" c WHERE "businessId" = ${businessId} ORDER BY c."createdAt" DESC`).map(shape);
}
export type PublicOffer = Omit<Coupon, "id" | "opens" | "active" | "popup"> & { state: CouponState; business: { name: string; slug: string; logoUrl: string | null; iconUrl: string | null; city: string; category: string; stars: number } };
/** Offers for the public: approved business, a package with coupons, and (for the list) open today. */
export async function publicOffers(filter: { code?: string; businessId?: string; popup?: boolean } = {}): Promise<PublicOffer[]> {
  if ((filter.code !== undefined && !COUPON_CODE.test(filter.code)) || !(await extrasReady())) return [];
  const rows: any[] = await prisma.$queryRaw`SELECT c.*, to_char(c."startsOn",'YYYY-MM-DD') AS "startsOn", to_char(c."endsOn",'YYYY-MM-DD') AS "endsOn",
      b.id AS "bId", b."businessName", b."logoUrl", x."iconUrl", b.city, b.category, b."sponsorshipPackage"
    FROM "BusinessCoupon" c JOIN "Business" b ON b.id = c."businessId" LEFT JOIN "BusinessExtra" x ON x."businessId" = b.id
    WHERE b.status = 'approved' AND (${filter.code ?? null}::text IS NULL OR c.code = ${filter.code ?? null}) AND (${filter.businessId ?? null}::text IS NULL OR b.id = ${filter.businessId ?? null})
      AND (${filter.popup ?? false} = false OR c.popup) AND (${filter.code ?? null}::text IS NOT NULL OR (c.active AND c."endsOn" >= ${karachiToday()}::date))
    ORDER BY c."endsOn", c."createdAt" LIMIT 200`;
  const packages = new Map((await currentBusinessFees(prisma)).map((p) => [p.key, p]));
  return rows.map((r) => {
    const p = packages.get(r.sponsorshipPackage), { id: _i, opens: _o, active, popup: _p, ...c } = shape(r);
    return { ...c, state: couponState({ ...c, active }, Boolean(p?.coupons)), business: { name: r.businessName, slug: businessSlug({ id: r.bId, businessName: r.businessName }), logoUrl: r.logoUrl, iconUrl: r.iconUrl, city: r.city, category: r.category, stars: p?.stars || 0 } };
  }).filter((c) => filter.code !== undefined || c.state === "open").sort((a, b) => b.business.stars - a.business.stars);
}
export async function businessBySlug(slug: unknown) {
  const key = slugKey(slug);
  if (!key) return null;
  const rows: Array<{ id: string }> = await prisma.$queryRaw`SELECT id FROM "Business" WHERE status = 'approved' AND substring(replace(id, '-', '') from 1 for 8) = ${key} LIMIT 2`;
  return rows.length === 1 ? prisma.business.findUnique({ where: { id: rows[0].id } }) : null;
}
/** Addresses for the sitemap: public pages only. */
export async function businessSitemap() {
  const rows = await prisma.business.findMany({ where: { status: "approved" }, select: { id: true, businessName: true, updatedAt: true }, take: 5000 });
  return rows.map((b) => ({ path: "/business/" + businessSlug(b), updatedAt: b.updatedAt }));
}
