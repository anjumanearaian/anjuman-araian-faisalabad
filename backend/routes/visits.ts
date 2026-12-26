// GOV-09/12: anonymous visit counter and its summary for the office.
import { Router } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { requireAdmin } from "../middleware/auth";
import { karachiToday } from "../lib/matrimonialBaselinePolicy";
import { isBot, visitCountry, visitDevice, visitPage, visitSource } from "../lib/visits";

const router = Router();
const ready = async () => (await prisma.$queryRaw<Array<{ ready: boolean }>>`SELECT to_regclass('public."SiteVisitDaily"') IS NOT NULL AS ready`)[0]?.ready === true;
const Visit = z.object({ path: z.string().max(300), referrer: z.string().max(600).optional().default(""), newToday: z.boolean().optional().default(false), entry: z.boolean().optional().default(false) }).strict();

router.post("/", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    const agent = String(req.get("user-agent") || ""), body = Visit.safeParse(req.body), page = body.success ? visitPage(body.data.path) : null;
    if (!body.success || !page || isBot(agent) || !(await ready())) return void res.status(204).end();
    const day = karachiToday(), visitor = body.data.newToday ? 1 : 0;
    const rows: Array<[string, string, number, number]> = [["total", "all", 1, visitor], ["page", page, 1, visitor]];
    // Where people come from is counted once for each visit, not for every page they open.
    if (body.data.entry) rows.push(["source", visitSource(body.data.referrer), 1, visitor], ["country", visitCountry(req.get("x-vercel-ip-country")), 1, visitor], ["device", visitDevice(agent), 1, visitor]);
    const keys = rows.map((r) => r[0]), names = rows.map((r) => r[1]), views = rows.map((r) => r[2]), visitors = rows.map((r) => r[3]);
    await prisma.$executeRaw`INSERT INTO "SiteVisitDaily" (day, kind, name, views, visitors)
      SELECT ${day}::date, * FROM unnest(${keys}::text[], ${names}::text[], ${views}::int[], ${visitors}::int[])
      ON CONFLICT (day, kind, name) DO UPDATE SET views = "SiteVisitDaily".views + EXCLUDED.views, visitors = "SiteVisitDaily".visitors + EXCLUDED.visitors`;
  } catch (error) { console.error("[VISIT_COUNT_FAILED]", error); }
  // A counting problem never shows to a visitor.
  res.status(204).end();
});

router.get("/", requireAdmin, async (req, res, next) => {
  try {
    res.set("Cache-Control", "private, no-store");
    if (!(await ready())) return void res.json({ ready: false });
    const days = Math.min(365, Math.max(7, parseInt(String(req.query.days || "30")) || 30)), today = karachiToday();
    const [daily, groups, [all]] = await Promise.all([
      prisma.$queryRaw<any[]>`SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(v.views, 0)::int AS views, COALESCE(v.visitors, 0)::int AS visitors
        FROM generate_series(${today}::date - ${days - 1}::int, ${today}::date, interval '1 day') d LEFT JOIN "SiteVisitDaily" v ON v.day = d::date AND v.kind = 'total' ORDER BY d`,
      prisma.$queryRaw<any[]>`SELECT kind, name, SUM(views)::int AS views, SUM(visitors)::int AS visitors FROM "SiteVisitDaily" WHERE kind <> 'total' AND day > ${today}::date - ${days}::int GROUP BY kind, name ORDER BY SUM(views) DESC`,
      prisma.$queryRaw<any[]>`SELECT COALESCE(SUM(views), 0)::int AS views, COALESCE(SUM(visitors), 0)::int AS visitors, to_char(MIN(day), 'YYYY-MM-DD') AS since FROM "SiteVisitDaily" WHERE kind = 'total'`,
    ]);
    const top = (kind: string) => groups.filter((g) => g.kind === kind).slice(0, 10).map(({ name, views, visitors }) => ({ name, views, visitors }));
    res.json({ ready: true, days, daily, all, pages: top("page"), sources: top("source"), countries: top("country"), devices: top("device"), heard: groups.filter((g) => g.kind === "heard").map((g) => { const [form, answer] = String(g.name).split("|"); return { form, answer, people: g.views }; }) });
  } catch (error) { next(error); }
});
export default router;
