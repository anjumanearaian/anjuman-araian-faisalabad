// GOV-03/05/09/14: online shops of directory businesses. Buyers and sellers talk directly; the website takes no order and no payment.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireMember, requireWelfareAdmin, signedInMember } from "../middleware/auth";
import { currentBusinessRecord } from "../lib/membershipFeeSchedule";
import { businessBySlug } from "../lib/businessExtras";
import { allSellers, paySeller, saveSeller, sellerOf, sellerView } from "../lib/bazaarSellers";
import { countReach, ItemSchema, itemById, lockShop, needPlace, ownedBusinesses, publicItem, publicItems, saveItem, shopAccounts, shopMessages, shopOwner, shopReady } from "../lib/businessShop";
import { karachiToday } from "../lib/matrimonialBaselinePolicy";
import { daysLeft, type ShownItem } from "../lib/shopTypes";
import { openFor } from "../lib/siteParts";
import { isBot } from "../lib/visits";
import { emailFrame, MASTER_EMAIL, sendEmail } from "../lib/email";
import { cleanupRemovedFiles } from "../lib/fileCleanup";
import { auditBusiness } from "./businesses";

const router = Router(), Id = z.string().uuid();
type Handler = (req: Request, res: Response) => Promise<unknown>;
/** One way to answer a wrong form or a refused action in plain words. */
const run = (job: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try { await job(req, res); } catch (error: any) {
    if (error instanceof z.ZodError) return void res.status(400).json({ error: error.issues[0]?.message || "Check the form and try again." });
    if ([400, 403, 404, 409, 429].includes(error?.status)) return void res.status(error.status).json({ error: error.message });
    next(error);
  }
};
const no = (status: number, message: string) => Object.assign(new Error(message), { status });
const ready = async (_req: Request, res: Response, next: NextFunction) => { try { if (await shopReady()) return next(); res.status(503).json({ error: "The online shops are not switched on yet." }); } catch (e) { next(e); } };

const seesNumbers = async (req: Request) => {
  const user = await signedInMember(req);
  return Boolean(user && (await prisma.$queryRaw<unknown[]>`SELECT 1 FROM "Member" WHERE (id = ${user.id} OR "authUserId" = ${user.id}) AND status = 'approved' AND NOT COALESCE("isArchived", false) LIMIT 1`).length);
};
const Phone = z.string().trim().max(20).regex(/^\+?[0-9\s-]{10,20}$/, "Write a correct phone number.");
const safe = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

router.get("/front", run(async (req, res) => {
  const [items, { rates, bazaar }] = await Promise.all([openFor(req, "bazaar").then((yes) => (yes ? publicItems() : [])), currentBusinessRecord(prisma)]);
  res.set("Cache-Control", "public, max-age=30").json({ items, rates: rates.filter((r) => r.active && r.amount > 0), bazaar });
}));
router.get("/item/:slug", run(async (req, res) => {
  const item = await publicItem(req.params.slug);
  if (!item) throw no(404, "This item is not on the website.");
  if (!isBot(String(req.get("user-agent") || ""))) await prisma.$executeRaw`UPDATE "ShopItem" SET opens = opens + 1 WHERE id = ${item.id}`;
  const seller = item.business.key, more = (await publicItems()).filter((x) => x.id !== item.id && (x.business.key === seller || x.section === item.section));
  // Only an approved member sees the number. Others write a message, so the number never leaves the server.
  const { phone, whatsapp, address: _a, ownerName: _o, ...business } = item.business, shown: ShownItem = { ...item, business: (await seesNumbers(req)) ? { ...business, phone, whatsapp } : business };
  res.set("Cache-Control", "private, no-store").json({ item: shown, more: more.sort((a, b) => Number(b.business.key === seller) - Number(a.business.key === seller)).slice(0, 8) });
}));
// Counts how often a buyer pressed Call or WhatsApp. No personal detail is kept.
router.post("/item/:slug/contact", ready, run(async (req, res) => {
  const item = await publicItem(req.params.slug);
  if (item && !isBot(String(req.get("user-agent") || ""))) await prisma.$executeRaw`UPDATE "ShopItem" SET contacts = contacts + 1 WHERE id = ${item.id}`;
  res.json({ ok: true });
}));

/** A buyer writes to the seller. It is kept in the seller's account and sent to the seller's email. */
const Message = z.object({ name: z.string().trim().min(2, "Write your name.").max(80), phone: Phone, message: z.string().trim().min(2, "Write your message.").max(600), extra: z.string().max(200).optional() }).strict();
router.post("/item/:slug/message", ready, run(async (req, res) => {
  const v = Message.parse(req.body), item = await publicItem(req.params.slug);
  if (!item || item.sold) throw no(404, "This item is not for sale now.");
  if (v.extra) throw no(400, "The message was not sent. Refresh the page and try again."); // a hidden box that only robots fill
  const digits = v.phone.replace(/\D/g, "").slice(-10);
  const sellerToday = await prisma.$transaction(async (tx: any) => {
    await tx.$queryRaw`SELECT id FROM "ShopItem" WHERE id = ${item.id} FOR UPDATE`;
    const [c] = await tx.$queryRaw`SELECT count(*) FILTER (WHERE right(regexp_replace(g.phone, '[^0-9]', '', 'g'), 10) = ${digits})::int AS same, count(*) FILTER (WHERE i.id = ${item.id})::int AS here, count(*) FILTER (WHERE COALESCE(i."businessId", i."sellerId") = ${item.business.key})::int AS seller FROM "ShopMessage" g JOIN "ShopItem" i ON i.id = g."itemId" WHERE g."createdAt" > now() - interval '1 day'`;
    if (c.same >= 10 || c.here >= 40) throw no(429, "Too many messages were sent today. Please try again tomorrow.");
    await tx.$executeRaw`INSERT INTO "ShopMessage" ("itemId", name, phone, message) VALUES (${item.id}, ${v.name}, ${v.phone}, ${v.message})`;
    await tx.$executeRaw`UPDATE "ShopItem" SET contacts = contacts + 1 WHERE id = ${item.id}`;
    return c.seller as number;
  });
  // At most ten emails a day to one seller; every message is in the account in any case. A mail problem never loses the message.
  if (sellerToday < 10) try {
    const [to]: any[] = await prisma.$queryRaw`SELECT COALESCE(NULLIF(s.email, ''), NULLIF(a.email, ''), NULLIF(m.email, ''), NULLIF(b.email, '')) AS email FROM "ShopItem" i LEFT JOIN "BazaarSeller" s ON s.id = i."sellerId" LEFT JOIN "Business" b ON b.id = i."businessId" LEFT JOIN "BusinessAccount" a ON a."businessId" = b.id LEFT JOIN "Member" m ON m.id = COALESCE(s."memberId", a."memberId") WHERE i.id = ${item.id}`;
    if (to?.email) await sendEmail(to.email, `A buyer asks about ${item.title}`, emailFrame("New message from the Araian Bazaar", `<p><strong>${safe(v.name)}</strong> asks about <strong>${safe(item.title)}</strong>.</p><p style="white-space:pre-line">${safe(v.message)}</p><p>Phone: <a href="tel:${safe(v.phone.replace(/[^+\d]/g, ""))}">${safe(v.phone)}</a></p><p>All messages are in <a href="https://anjumanearaian.org/bazaar/sell">your bazaar account</a>.</p>`));
  } catch (error) { console.error("[BAZAAR_MESSAGE_EMAIL_FAILED]", error instanceof Error ? error.message.slice(0, 200) : ""); }
  res.status(201).json({ sent: true });
}));

router.post("/contact/:slug", ready, run(async (req, res) => {
  const kind = z.object({ kind: z.enum(["call", "whatsapp", "website"]) }).strict().parse(req.body).kind, row = await businessBySlug(req.params.slug);
  if (row && !isBot(String(req.get("user-agent") || ""))) await countReach(row.id, kind);
  res.json({ ok: true });
}));

// ─── The owner ───
const signedIn = async (req: Request) => { const who = await shopOwner(req); if (!who || (!who.memberId && !who.email)) throw no(403, "Sign in first."); return who; };
router.get("/seller", requireMember, ready, run(async (req, res) => { res.set("Cache-Control", "private, no-store").json(await sellerView(await signedIn(req))); }));
const Seller = z.object({ name: z.string().trim().min(2, "Write your name.").max(100), phone: Phone, whatsapp: z.union([z.literal(""), Phone]), city: z.string().trim().min(2, "Write your city.").max(100) }).strict();
router.put("/seller", requireMember, ready, run(async (req, res) => {
  const who = await signedIn(req), v = Seller.parse(req.body);
  await prisma.$transaction(async (tx: any) => { const { before, after } = await saveSeller(tx, who, v); await auditBusiness(tx, req, after.id, before ? "bazaar_seller_changed" : "bazaar_seller_joined", before, after); });
  res.json(await sellerView(who));
}));
const Slip = z.object({ proofUrl: z.string().regex(/^(\/api\/files\/[0-9a-f-]{36}|\/uploads\/[\w.-]+|https:\/\/[\w.-]+\.public\.blob\.vercel-storage\.com\/[^\s"'<>]+)$/i, "Upload the payment slip."), method: z.string().trim().max(80).default(""), sender: z.string().trim().max(180).default(""), reference: z.string().trim().max(180).default("") }).strict();
router.post("/seller/payment", requireMember, ready, run(async (req, res) => {
  const who = await signedIn(req), v = Slip.parse(req.body);
  const { seller, amount } = await prisma.$transaction(async (tx: any) => { const done = await paySeller(tx, who, v); await auditBusiness(tx, req, done.seller.id, "bazaar_payment_sent", null, { amount: done.amount, proofUrl: v.proofUrl }); return done; });
  try { await sendEmail(MASTER_EMAIL, `Araian Bazaar payment to check: ${seller.name}`, emailFrame("Araian Bazaar payment", `<p><strong>${safe(seller.name)}</strong> sent a payment slip of Rs. ${amount.toLocaleString("en-US")} for a bazaar listing.</p><p><a href="https://anjumanearaian.org/admin/finance#finance-queue">Open payment verification</a>. The listing starts by itself after approval.</p>`)); } catch (error) { console.error("[BAZAAR_PAYMENT_EMAIL_FAILED]", error instanceof Error ? error.message.slice(0, 200) : ""); }
  res.status(201).json(await sellerView(who));
}));
/** The businesses and the bazaar account of the person who is signed in. */
async function mine(req: Request, shopId?: string): Promise<string[]> {
  const who = await shopOwner(req);
  if (!who) throw no(403, "Sign in with the account of the business.");
  const ids = await ownedBusinesses(who);
  if (shopId && !ids.includes(shopId) && (await sellerOf(who))?.id !== shopId) throw no(404, "This business is not connected to your account.");
  return ids;
}
async function myItem(req: Request) {
  const item = await itemById(Id.parse(req.params.id));
  if (!item) throw no(404, "This item was not found.");
  await mine(req, item.shopId);
  return item;
}
router.get("/mine", requireMember, ready, run(async (req, res) => { res.set("Cache-Control", "private, no-store").json({ businesses: await mine(req).then(async (ids) => { const list = await shopAccounts(ids, ids.length ? await shopMessages(ids) : []); /* While the bazaar is closed its products rest, unchanged. */ return (await openFor(req, "bazaar")) ? list : list.map((a) => ({ ...a, itemsAllowed: 0, itemsUsed: 0, items: [], messages: [] })); }) }); }));
router.post("/mine/:businessId/items", requireMember, ready, run(async (req, res) => {
  const businessId = Id.parse(req.params.businessId); await mine(req, businessId);
  const v = ItemSchema.parse(req.body);
  const { after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, businessId, v, null, null); await auditBusiness(tx, req, businessId, "shop_item_added", null, saved.after); return saved; });
  res.status(201).json(after);
}));
router.put("/mine/items/:id", requireMember, ready, run(async (req, res) => {
  const item = await myItem(req), v = ItemSchema.parse(req.body);
  const { before, after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, item.shopId, v, item.id, null); await auditBusiness(tx, req, item.shopId, "shop_item_changed", saved.before, saved.after); return saved; });
  await cleanupRemovedFiles(before!.photos, after.photos);
  res.json(after);
}));
/** A new price or "sold" shows at once; it does not need another review. */
const Quick = z.object({ /** A member shows a finished free item again. */ again: z.literal(true).optional(), price: z.number().int().positive("Write a price above 0.").max(100000000000).nullable().optional(), sold: z.boolean().optional() }).strict().refine((v) => v.price !== undefined || v.sold !== undefined || v.again, "Nothing was changed.");
const quick = async (req: Request, item: NonNullable<Awaited<ReturnType<typeof itemById>>>) => {
  const v = Quick.parse(req.body);
  return prisma.$transaction(async (tx: any) => {
    // Putting an item back on sale uses a place, so the limit is checked again.
    const today = karachiToday(), again = v.again === true;
    if ((v.sold === false && item.sold) || again) {
      const shop = await lockShop(tx, item.shopId);
      if (again && (!shop.seller?.free || item.status !== "approved" || item.sold)) throw no(409, "This item cannot be shown again now.");
      if (item.sold || (item.endsOn || "") < today) needPlace(shop);
      if (again) await tx.$executeRaw`UPDATE "ShopItem" SET "endsOn" = ${today}::date + ${shop.seller!.days - 1}::int WHERE id = ${item.id}`;
    }
    await tx.$executeRaw`UPDATE "ShopItem" SET price = ${v.price === undefined ? item.price : v.price}::bigint, sold = ${v.sold ?? item.sold}, "updatedAt" = now() WHERE id = ${item.id}`;
    const after = await itemById(item.id, tx);
    await auditBusiness(tx, req, item.shopId, again ? "shop_item_shown_again" : v.sold === undefined ? "shop_item_price" : "shop_item_availability", item, after);
    return after;
  });
};
const drop = async (req: Request, item: NonNullable<Awaited<ReturnType<typeof itemById>>>) => {
  await prisma.$transaction(async (tx: any) => { await tx.$executeRaw`UPDATE "ShopItem" SET status = 'removed', "updatedAt" = now() WHERE id = ${item.id}`; await auditBusiness(tx, req, item.shopId, "shop_item_removed", item, null); });
};
router.patch("/mine/items/:id", requireMember, ready, run(async (req, res) => { res.json(await quick(req, await myItem(req))); }));
router.delete("/mine/items/:id", requireMember, ready, run(async (req, res) => { await drop(req, await myItem(req)); res.json({ removed: true }); }));

// ─── The office ───
const office = (req: Request) => ({ id: String((req as any).user?.id || "") });
async function anyItem(req: Request) { const item = await itemById(Id.parse(req.params.id)); if (!item) throw no(404, "This item was not found."); return item; }
router.get("/admin", requireWelfareAdmin, run(async (_req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (!(await shopReady())) return void res.json({ ready: false, waiting: [], accounts: [], sellers: [] });
  const ids = (await prisma.business.findMany({ where: { status: "approved" }, select: { id: true }, orderBy: { createdAt: "asc" } })).map((b) => b.id), [all, sellers] = await Promise.all([shopAccounts(ids), allSellers()]), today = karachiToday();
  const fromPeople: any[] = await prisma.$queryRaw`SELECT i.id FROM "ShopItem" i WHERE i."sellerId" IS NOT NULL AND i.status = 'pending' ORDER BY i."createdAt"`, waiting = (await Promise.all(fromPeople.map((r) => itemById(r.id)))).filter((i) => i !== null);
  res.json({ ready: true, sellers, waiting: [...all.flatMap((a) => a.items.filter((i) => i.status === "pending").map((i) => ({ ...i, businessName: a.name }))), ...waiting.map((i) => ({ ...i, businessName: `${sellers.find((x) => x.id === i.shopId)?.name || "Seller"} (Araian Bazaar)` }))],
    accounts: all.map(({ items, promotions, messages: _m, ...a }) => ({ ...a, waiting: items.filter((i) => i.status === "pending").length, opens: items.reduce((n, i) => n + i.opens, 0), contacts: items.reduce((n, i) => n + i.contacts, 0), daysLeft: daysLeft(a.endsOn, today) })) });
}));
router.get("/admin/business/:id", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), [account] = await shopAccounts([id]);
  if (!account) throw no(404, "Business not found");
  const [row]: any[] = await prisma.$queryRaw`SELECT m."memberNo", m."fullName", a.email FROM "BusinessAccount" a LEFT JOIN "Member" m ON m.id = a."memberId" WHERE a."businessId" = ${id}`;
  const [listed]: any[] = row?.memberNo || row?.email ? [] : await prisma.$queryRaw`SELECT "afterData"->>'memberNo' AS "memberNo" FROM "BusinessAuditLog" WHERE "businessId" = ${id} AND action IN ('public_submitted','admin_created') ORDER BY "createdAt" LIMIT 1`;
  res.set("Cache-Control", "private, no-store").json({ account, owner: row?.memberNo || row?.email || listed?.memberNo || "", ownerName: row?.fullName || "", rates: (await currentBusinessRecord(prisma)).rates.filter((r) => r.active) });
}));
router.patch("/admin/sellers/:id", requireWelfareAdmin, ready, run(async (req, res) => {
  const id = Id.parse(req.params.id), { blocked } = z.object({ blocked: z.boolean() }).strict().parse(req.body);
  await prisma.$transaction(async (tx: any) => {
    if ((await tx.$executeRaw`UPDATE "BazaarSeller" SET blocked = ${blocked}, "updatedAt" = now() WHERE id = ${id}`) !== 1) throw no(404, "This seller was not found.");
    await auditBusiness(tx, req, id, blocked ? "bazaar_seller_closed" : "bazaar_seller_opened", null, { blocked });
  });
  res.json({ saved: true });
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
  const { before, after } = await prisma.$transaction(async (tx: any) => { const saved = await saveItem(tx, item.shopId, v, item.id, office(req)); await auditBusiness(tx, req, item.shopId, "shop_item_changed", saved.before, saved.after); return saved; });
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
    // The days of a free listing start with the approval. A change during those days does not add new ones.
    if (v.status === "approved") { const { seller } = await lockShop(tx, item.shopId), today = karachiToday(); if (seller?.free) await tx.$executeRaw`UPDATE "ShopItem" SET "endsOn" = ${today}::date + ${seller.days - 1}::int WHERE id = ${item.id} AND COALESCE("endsOn", '1900-01-01'::date) < ${today}::date`; }
    const after = await itemById(item.id, tx);
    await auditBusiness(tx, req, item.shopId, `shop_item_${v.status}`, item, after);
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
