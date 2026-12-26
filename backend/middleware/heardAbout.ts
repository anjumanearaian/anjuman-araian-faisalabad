// GOV-09/12: counts the answer after a form is saved. The form is never refused or lost because of the counter.
import prisma from "../lib/prisma";
import { heardAnswer, heardForm, HEARD_HEADER } from "../lib/heardAbout";
import { karachiToday } from "../lib/matrimonialBaselinePolicy";

export function heardAbout(req: any, res: any, next: () => unknown) {
  let body = req.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const form = heardForm(String(req.method || ""), String(req.originalUrl || req.url || ""), body);
  if (!form) return next();
  const name = `${form}|${heardAnswer(req.headers?.[HEARD_HEADER])}`, end = res.end;
  res.end = function (...args: any[]) {
    res.end = end;
    if (res.statusCode >= 300) return end.apply(res, args);
    prisma.$executeRaw`INSERT INTO "SiteVisitDaily" (day, kind, name, views, visitors) VALUES (${karachiToday()}::date, 'heard', ${name}, 1, 1)
      ON CONFLICT (day, kind, name) DO UPDATE SET views = "SiteVisitDaily".views + 1, visitors = "SiteVisitDaily".visitors + 1`
      .catch((error: unknown) => console.error("[HEARD_COUNT_FAILED]", error instanceof Error ? error.message.slice(0, 200) : "")).finally(() => end.apply(res, args));
    return res;
  };
  return next();
}
