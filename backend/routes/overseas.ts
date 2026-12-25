import { overseasCountries } from "../lib/overseasCountries";
import express, { Request, Response, NextFunction } from "express";
import prisma from "../lib/prisma";
import { requireAdmin } from "../middleware/auth";

const router = express.Router();
const text = (value: unknown) => String(value ?? "").trim().slice(0, 200);

// ─── Get Overseas Chapters (Public) ───────────────────────────────────────
router.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const chapters = await prisma.overseasChapter.findMany({
      orderBy: { country: "asc" },
    });
    res.json(chapters);
  } catch (err) {
    next(err);
  }
});

// ─── Countries with their chapters and members (Public) ───────────────────
router.get("/countries", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [chapters, members] = await Promise.all([prisma.overseasChapter.findMany({ orderBy: { city: "asc" } }), prisma.$queryRaw<any[]>`
      SELECT m.country, m."fullName" AS name, m.city, m."memberNo", m."photoUrl" AS photo, (m."showOnWeb" OR m.visibility = 'public') AS open,
        (SELECT a.role FROM "OrganizationAssignment" a LEFT JOIN "GovernanceRoleMaster" r ON r.designation = a.role WHERE a."memberId" = m.id AND a."isActive" ORDER BY COALESCE(r."displayOrder", 9999), a.rank LIMIT 1) AS post
      FROM "Member" m WHERE m.status = 'approved' AND NOT COALESCE(m."isArchived", false) AND m.country <> 'Pakistan' ORDER BY m."fullName"`]);
    res.set("Cache-Control", "public, max-age=60, s-maxage=120, stale-while-revalidate=600").json({ countries: overseasCountries(chapters, members) });
  } catch (err) { next(err); }
});

// ─── Create Overseas Chapter (Admin Only) ─────────────────────────────────
router.post("/", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = req.body;
    
    // Support bulk create if body is an array
    if (Array.isArray(payload)) {
      await prisma.overseasChapter.createMany({
        data: payload.map(item => ({
          country: text(item.country),
          flag: text(item.flag),
          city: text(item.city),
          established: text(item.established),
          coordinator: text(item.coordinator),
          phone: text(item.phone),
          email: text(item.email),
          members: parseInt(item.members) || 0
        }))
      });
      res.json({ message: "Bulk chapters created successfully" });
      return;
    }

    const newChapter = await prisma.overseasChapter.create({
      data: {
        country: text(payload.country),
        flag: text(payload.flag),
        city: text(payload.city),
        established: text(payload.established),
        coordinator: text(payload.coordinator),
        phone: text(payload.phone),
        email: text(payload.email),
        members: parseInt(payload.members) || 0,
      },
    });

    res.status(201).json(newChapter);
  } catch (err) {
    next(err);
  }
});

// ─── Update Overseas Chapter (Admin Only) ─────────────────────────────────
router.put("/:id", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    const payload = req.body;
    
    const updatedChapter = await prisma.overseasChapter.update({
      where: { id },
      data: {
        country: text(payload.country),
        flag: text(payload.flag),
        city: text(payload.city),
        established: text(payload.established),
        coordinator: text(payload.coordinator),
        phone: text(payload.phone),
        email: text(payload.email),
        members: parseInt(payload.members) || 0,
      },
    });

    res.json(updatedChapter);
  } catch (err) {
    next(err);
  }
});

// ─── Delete Overseas Chapter (Admin Only) ─────────────────────────────────
router.delete("/:id", requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const id = String(req.params.id);
    await prisma.overseasChapter.delete({ where: { id } });
    res.json({ message: "Overseas Chapter deleted successfully" });
  } catch (err) {
    next(err);
  }
});

export default router;
