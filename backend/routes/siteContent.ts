// GOV-02/05/09/14: website wording and offices. The newest saved entry in GovernanceAuditLog is the record,
// so every earlier version stays on file with the name of the admin who saved it, and nothing is overwritten.
import { Router, type Request, type Response, type NextFunction } from "express";
import type { Prisma } from "@prisma/client";
import prisma from "../lib/prisma";
import { requireAdmin } from "../middleware/auth";
import { checkOffices, checkPage, contentPage, ContentError } from "../lib/siteContent";

const router = Router();
const MODULE = "website_content";
type Saved = { id: string; recordId: string; actorName: string | null; afterData: any; createdAt: Date };
type Db = Prisma.TransactionClient | typeof prisma;

const newest = (db: Db) => db.$queryRaw<Saved[]>`
  SELECT DISTINCT ON ("recordId") id, "recordId", "actorName", "afterData", "createdAt" FROM "GovernanceAuditLog"
  WHERE module = ${MODULE} ORDER BY "recordId", "createdAt" DESC, id DESC`;
const known = (id: string) => id === "offices" || Boolean(contentPage(id));

// Public: only the saved wording. No names, dates or earlier versions.
router.get("/", async (_req, res, next) => {
  try {
    const rows = await newest(prisma);
    const pages = Object.fromEntries(rows.filter((row) => contentPage(row.recordId)).map((row) => [row.recordId, row.afterData?.values ?? {}]));
    res.set("Cache-Control", "no-store");
    res.json({ pages, offices: rows.find((row) => row.recordId === "offices")?.afterData?.values ?? null });
  } catch (error) { next(error); }
});

router.get("/versions", requireAdmin, async (_req, res, next) => {
  try {
    res.set("Cache-Control", "private, no-store");
    res.json(Object.fromEntries((await newest(prisma)).map((row) => [row.recordId, { version: row.id, savedBy: row.actorName, savedAt: row.createdAt }])));
  } catch (error) { next(error); }
});

router.get("/history/:page", requireAdmin, async (req, res, next) => {
  try {
    const page = String(req.params.page);
    if (!known(page)) return void res.status(404).json({ error: "This page can not be edited here." });
    const rows = await prisma.$queryRaw<Saved[]>`
      SELECT id, "recordId", "actorName", "afterData", "createdAt" FROM "GovernanceAuditLog"
      WHERE module = ${MODULE} AND "recordId" = ${page} ORDER BY "createdAt" DESC, id DESC LIMIT 20`;
    res.set("Cache-Control", "private, no-store");
    res.json(rows.map((row) => ({ version: row.id, savedBy: row.actorName, savedAt: row.createdAt, values: row.afterData?.values ?? null })));
  } catch (error) { next(error); }
});

router.put("/page/:page", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = String(req.params.page);
    if (!known(page)) return void res.status(404).json({ error: "This page can not be edited here." });
    const values = page === "offices" ? checkOffices(req.body?.values) : checkPage(page, req.body?.values);
    const base = req.body?.baseVersion ?? null, user: any = (req as any).user || {};
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${MODULE + ":" + page}))`;
      const before = (await newest(tx)).find((row) => row.recordId === page);
      if ((before?.id ?? null) !== base) return null;
      const actor = String(user.username || user.name || user.email || "Admin");
      const [row] = await tx.$queryRaw<Saved[]>`
        INSERT INTO "GovernanceAuditLog" (module, "recordId", action, "actorAdminId", "actorName", "actorRole", "beforeData", "afterData", "createdAt")
        VALUES (${MODULE}, ${page}, 'website_content_saved', ${user.id ? String(user.id) : null}, ${actor}, ${user.role ? String(user.role) : null},
          ${JSON.stringify(before ? { version: before.id } : null)}::jsonb, ${JSON.stringify({ values })}::jsonb, clock_timestamp() AT TIME ZONE 'UTC')
        RETURNING id, "recordId", "actorName", "afterData", "createdAt"`;
      // The footer office is also the single address in Site Settings, so both always say the same.
      if (page === "offices") {
        const footer = (values as ReturnType<typeof checkOffices>).find((office) => office.inFooter)!;
        await tx.siteSettings.updateMany({ where: { id: "settings" }, data: { address: footer.address } });
      }
      return row;
    });
    if (!result) return void res.status(409).json({ error: "Someone else saved this page after you opened it. Refresh to see the newest text, then make your change again." });
    res.json({ version: result.id, savedBy: result.actorName, savedAt: result.createdAt, values });
  } catch (error) {
    if (error instanceof ContentError) return void res.status(400).json({ error: error.message });
    next(error);
  }
});

export default router;
