// GOV-03/05/09/14: online shops of directory businesses. Buyers and sellers talk directly; the website takes no order and no payment.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin } from "../middleware/auth";
import { currentBusinessRecord } from "../lib/membershipFeeSchedule";
import { businessBySlug } from "../lib/businessExtras";
import { countReach, ItemSchema, itemById, ownedBusinesses, publicItem, publicItems, saveItem, shopAccounts, shopOwner, shopReady } from "../lib/businessShop";
import { karachiToday } from "../lib/matrimonialBaselinePolicy";
import { daysLeft } from "../lib/shopTypes";
import { isBot } from "../lib/visits";
import { cleanupRemovedFiles } from "../lib/fileCleanup";
import { auditBusiness } from "./businesses";

const router = Router(), Id = z.string().uuid();
type Handler = (req: Request, res: Response) => Promise<unknown>;
/** One way to answer a wrong form or a refused action in plain words. */
const run = (job: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try { await job(req, res); } catch (error: any) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again." });
    if ([400, 403, 404, 409].includes(error?.status)) return void res.status(error.status).json({ error: error.message });
    next(error);
  }
};
const no = (status: number, message: string) => Object.assign(new Error(message), { status });
const ready = async (_req: Request, res: Response, next: NextFunction) => { try { if (await shopReady()) return next(); res.status(503).json({ error: "The online shops are not switched on yet." }); } catch (e) { next(e); } };

router.get("/front", run(async (_req, res) => {
  const [items, { rates }] = await Promise.all([publicItems(), currentBusinessRecord(prisma)]);
  res.set("Cache-Control", "public, max-age=30").json({ items, rates: rates.filter((r) => r.active && r.amount > 0) });
}));
router.get("/item/:slug", run(async (req, res) => {
  const item = await publicItem(req.params.slug);
  if (!item) throw no(404, "This item is not on the website.");
  if (!isBot(String(req.get("user-agent") || ""))) await prisma.$executeRaw`UPDATE "ShopItem" SET opens = opens + 1 WHERE id = ${item.id}`;
  const seller = item.business.slug, more = (await publicItems()).filter((x) => x.id !== item.id && (x.business.slug === seller || x.section === item.section));
  res.set("Cache-Control", "no-store").json({ item, more: more.sort((a, b) => Number(b.business.slug === seller) - Number(a.business.slug === seller)).slice(0, 8) });
}));
// Counts how often a buyer pressed Call or WhatsApp. No personal detail is kept.
router.post("/item/:slug/contact", ready, run(async (req, res) => {
  const item = await publicItem(req.params.slug);
  if (item && !isBot(String(req.get("user-agent") || ""))) await prisma.$executeRaw`UPDATE "ShopItem" SET contacts = contacts + 1 WHERE id = ${item.id}`;
  res.json({ ok: true });
}));

router.post("/contact/:slug", ready, run(async (req, res) => {
  const kind = z.object({ kind: z.enum(["call", "whatsapp", "website"]) }).strict().parse(req.body).kind, row = await businessBySlug(req.params.slug);
  if (row && !isBot(String(req.get("user-agent") || ""))) await countReach(row.id, kind);
  res.json({ ok: true });
}));

// ─── The owner ───
/** The business of this item or address, only when it belongs to the person who is signed in. */
async function mine(req: Request, businessId?: string): Promise<string[]> {
  const who = await shopOwner(req);
  if (!who) throw no(403, "Sign in with the account of the business.");
  const ids = await ownedBusinesses(who);
  if (businessId && !ids.includes(businessId)) throw no(404, "This business is not connected to your account.");
  return ids;
}
async function myItem(req: Request) {
  const item = await itemById(Id.parse(req.params.id));
  if (!item) throw no(404, "This item was not found.");
  await mine(req, item.businessId);
  return item;
}
router.get("/mine", requireMember, ready, run(async (req, res) => { res.set("Cache-Control", "private, no-store").json({ businesses: await shopAccounts(await mine(req)) }); }));
router.post("/mine/:businessId/items", requireMember, ready, run(async (req, res) => {
  const businessId = Id.parse(req.params.businessId); await mine(req, businessId);
  const v = ItemSchema.parse(req.body);
  const { after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, businessId, v, null, null); await auditBusiness(tx, req, businessId, "shop_item_added", null, saved.after); return saved; });
  res.status(201).json(after);
}));
router.put("/mine/items/:id", requireMember, ready, run(async (req, res) => {
  const item = await myItem(req), v = ItemSchema.parse(req.body);
  const { before, after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, item.businessId, v, item.id, null); await auditBusiness(tx, req, item.businessId, "shop_item_changed", saved.before, saved.after); return saved; });
  await cleanupRemovedFiles(before!.photos, after.photos);
  res.json(after);
}));
/** A new price or "sold" shows at once; it does not need another review. */
const Quick = z.object({ price: z.number().int().positive("Write a price above 0.").max(100000000000).nullable().optional(), sold: z.boolean().optional() }).strict().refine((v) => v.price !== undefined || v.sold !== undefined, "Nothing was changed.");
const quick = async (req: Request, item: NonNullable<Awaited<ReturnType<typeof itemById>>>) => {
  const v = Quick.parse(req.body);
  return prisma.$transaction(async (tx: any) => {
    // Putting a sold item on sale again uses a place in the package, so the limit is checked again.
    if (v.sold === false && item.sold) {
      const [shop] = await tx.$queryRaw`SELECT "sponsorshipPackage" FROM "Business" WHERE id = ${item.businessId} FOR UPDATE`;
      const allowed = (await currentBusinessRecord(tx)).packages.find((p) => p.key === shop.sponsorshipPackage)?.items || 0, [{ used }] = await tx.$queryRaw`SELECT count(*)::int AS used FROM "ShopItem" WHERE "businessId" = ${item.businessId} AND status <> 'removed' AND NOT sold`;
      if (used >= allowed) throw no(409, `The package allows ${allowed} items at one time. Mark one as sold or remove it first.`);
    }
    await tx.$executeRaw`UPDATE "ShopItem" SET price = ${v.price === undefined ? item.price : v.price}::bigint, sold = ${v.sold ?? item.sold}, "updatedAt" = now() WHERE id = ${item.id}`;
    const after = await itemById(item.id, tx);
    await auditBusiness(tx, req, item.businessId, v.sold === undefined ? "shop_item_price" : "shop_item_availability", item, after);
    return after;
  });
};
const drop = async (req: Request, item: NonNullable<Awaited<ReturnType<typeof itemById>>>) => {
  await prisma.$transaction(async (tx: any) => { await tx.$executeRaw`UPDATE "ShopItem" SET status = 'removed', "updatedAt" = now() WHERE id = ${item.id}`; await auditBusiness(tx, req, item.businessId, "shop_item_removed", item, null); });
};
router.patch("/mine/items/:id", requireMember, ready, run(async (req, res) => { res.json(await quick(req, await myItem(req))); }));
router.delete("/mine/items/:id", requireMember, ready, run(async (req, res) => { await drop(req, await myItem(req)); res.json({ removed: true }); }));

// ─── The office ───
const office = (req: Request) => ({ id: String((req as any).user?.id || "") });
async function anyItem(req: Request) { const item = await itemById(Id.parse(req.params.id)); if (!item) throw no(404, "This item was not found."); return item; }
router.get("/admin", requireWelfareAdmin, run(async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!(await shopReady())) return void res.json({ ready: false, waiting: [], accounts: [] });
  const ids = (await prisma.business.findMany({ where: { status: "approved" }, select: { id: true }, orderBy: { createdAt: "asc" } })).map((b) => b.id), all = await shopAccounts(ids), today = karachiToday();
  res.json({ ready: true, waiting: all.flatMap((a) => a.items.filter((i) => i.status === "pending").map((i) => ({ ...i, businessName: a.name }))),
    accounts: all.map(({ items, promotions, ...a }) => ({ ...a, waiting: items.filter((i) => i.status === "pending").length, opens: items.reduce((n, i) => n + i.opens, 0), contacts: items.reduce((n, i) => n + i.contacts, 0), daysLeft: daysLeft(a.endsOn, today) })) });
}));
router.get("/admin/business/:id", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), [account] = await shopAccounts([id]);
  if (!account) throw no(404, "Business not found");
  const [row]: any[] = await prisma.$queryRaw`SELECT m."memberNo", m."fullName", a.email FROM "BusinessAccount" a LEFT JOIN "Member" m ON m.id = a."memberId" WHERE a."businessId" = ${id}`;
  const [listed]: any[] = row?.memberNo || row?.email ? [] : await prisma.$queryRaw`SELECT "afterData"->>'memberNo' AS "memberNo" FROM "BusinessAuditLog" WHERE "businessId" = ${id} AND action IN ('public_submitted','admin_created') ORDER BY "createdAt" LIMIT 1`;
  res.set("Cache-Control", "private, no-store").json({ account, owner: row?.memberNo || row?.email || listed?.memberNo || "", ownerName: row?.fullName || "", rates: (await currentBusinessRecord(prisma)).rates.filter((r) => r.active) });
}));
const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v, "Choose a date.");
const Account = z.object({ owner: z.string().trim().max(200), startsOn: Day.nullable(), endsOn: Day.nullable() }).strict().refine((v) => !v.startsOn || !v.endsOn || v.endsOn >= v.startsOn, "The last day cannot be before the first day.");
router.put("/admin/business/:id/account", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), v = Account.parse(req.body);
  if (!(await prisma.business.findUnique({ where: { id }, select: { id: true } }))) throw no(404, "Business not found");
  let memberId: string | null = null, email: string | null = null;
  if (v.owner.includes("@")) email = z.string().email("Write a correct email address.").parse(v.owner).toLowerCase();
  else if (v.owner) {
    const [m]: any[] = await prisma.$queryRaw`SELECT id FROM "Member" WHERE lower("memberNo") = lower(${v.owner}) AND NOT COALESCE("isArchived", false)`;
    if (!m) throw no(400, "No member has this number. Write a member number, or the email the owner signs in with.");
    memberId = m.id;
  }
  await prisma.$transaction(async (tx: any) => {
    const read = async () => (await tx.$queryRaw`SELECT "memberId", email, to_char("startsOn",'YYYY-MM-DD') AS "startsOn", to_char("endsOn",'YYYY-MM-DD') AS "endsOn" FROM "BusinessAccount" WHERE "businessId" = ${id}`)[0] || null, before = await read();
    await tx.$executeRaw`INSERT INTO "BusinessAccount" ("businessId", "memberId", email, "startsOn", "endsOn") VALUES (${id}, ${memberId}, ${email}, ${v.startsOn}::date, ${v.endsOn}::date)
      ON CONFLICT ("businessId") DO UPDATE SET "memberId" = EXCLUDED."memberId", email = EXCLUDED.email, "startsOn" = EXCLUDED."startsOn", "endsOn" = EXCLUDED."endsOn", "updatedAt" = now()`;
    await auditBusiness(tx, req, id, "shop_account_changed", before, await read());
  });
  res.json({ saved: true });
}));
router.post("/admin/business/:id/items", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), v = ItemSchema.parse(req.body);
  const { after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, id, v, null, office(req)); await auditBusiness(tx, req, id, "shop_item_added", null, saved.after); return saved; });
  res.status(201).json(after);
}));
router.put("/admin/items/:id", requireWelfareAdmin, ready, run(async (req, res) => {
  const item = await anyItem(req), v = ItemSchema.parse(req.body);
  const { before, after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, item.businessId, v, item.id, office(req)); await auditBusiness(tx, req, item.businessId, "shop_item_changed", saved.before, saved.after); return saved; });
  await cleanupRemovedFiles(before!.photos, after.photos);
  res.json(after);
}));
router.patch("/admin/items/:id", requireWelfareAdmin, ready, run(async (req, res) => { res.json(await quick(req, await anyItem(req))); }));
router.delete("/admin/items/:id", requireWelfareAdmin, ready, run(async (req, res) => { await drop(req, await anyItem(req)); res.json({ removed: true }); }));
const Review = z.object({ status: z.enum(["approved", "rejected"]), note: z.string().trim().max(500).default("") }).strict().refine((v) => v.status === "approved" || v.note.length >= 3, "Write a short reason for the business.");
router.patch("/admin/items/:id/status", requireWelfareAdmin, ready, run(async (req, res) => {
  const item = await anyItem(req), v = Review.parse(req.body);
  res.json(await prisma.$transaction(async (tx: any) => {
    // The office approves exactly what it saw. A change made meanwhile needs a new look.
    const n = await tx.$executeRaw`UPDATE "ShopItem" SET status = ${v.status}, "reviewNote" = ${v.note || null}, "reviewedBy" = ${office(req).id}, "reviewedAt" = now() WHERE id = ${item.id} AND "updatedAt" = ${new Date(item.updatedAt)} AND status <> 'removed'`;
    if (!n) throw no(409, "This item was changed a moment ago. Refresh and look again.");
    const after = await itemById(item.id, tx);
    await auditBusiness(tx, req, item.businessId, `shop_item_${v.status}`, item, after);
    return after;
  }));
}));
const Work = z.object({ kind: z.string().max(60), title: z.string().trim().max(120).default(""), link: z.string().trim().max(500).default("").refine((v) => !v || /^https:\/\/\S+$/.test(v), "Paste a link that starts with https://"), doneOn: Day }).strict();
router.post("/admin/business/:id/promotions", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), v = Work.parse(req.body);
  if (v.doneOn > karachiToday()) throw no(400, "Write the work after it is published. The date cannot be in the future.");
  if (!(await currentBusinessRecord(prisma)).rates.some((r) => r.key === v.kind)) throw no(400, "Choose the kind of work.");
  if (!(await prisma.business.findUnique({ where: { id }, select: { id: true } }))) throw no(404, "Business not found");
  await prisma.$transaction(async (tx: any) => { await tx.$executeRaw`INSERT INTO "BusinessPromotion" ("businessId", kind, title, link, "doneOn", "createdBy") VALUES (${id}, ${v.kind}, ${v.title}, ${v.link}, ${v.doneOn}::date, ${office(req).id})`; await auditBusiness(tx, req, id, "promotion_added", null, v); });
  res.status(201).json({ saved: true });
}));
router.delete("/admin/promotions/:id", requireWelfareAdmin, ready, run(async (req, res) => {
  const [row]: any[] = await prisma.$queryRaw`UPDATE "BusinessPromotion" SET removed = true WHERE id = ${Id.parse(req.params.id)} AND NOT removed RETURNING "businessId", kind, title, link`;
  if (!row) throw no(404, "This entry was not found.");
  await auditBusiness(prisma, req, row.businessId, "promotion_removed", row, null);
  res.json({ removed: true });
}));
export default router;
