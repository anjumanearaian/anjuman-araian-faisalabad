import { hasCurrentRole } from "../middleware/auth";
import { Router, Request } from "express";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma";
import { cardAllowed } from "../serverless/memberCard";
import { key as roleKeyOf } from "../lib/leadership";

const router = Router();

async function requestRole(req: Request) {
  const header = req.headers.authorization;
  const secret = process.env.JWT_SECRET;
  if (!secret || !header?.startsWith("Bearer ")) return "public";
  try {
    const decoded = jwt.verify(header.slice(7), secret) as { role?: string };
    return await hasCurrentRole(decoded) ? String(decoded.role) : "public";
  } catch {
    return "public";
  }
}

async function activeMemberSummary() {
  const rows = await prisma.$queryRaw<Array<{
    total: bigint;
    men: bigint;
    women: bigint;
    life: bigint;
  }>>`
    SELECT
      COUNT(*) AS total,
      COUNT(*) FILTER (
        WHERE COALESCE("memberCell", CASE WHEN gender = 'female' THEN 'women' ELSE 'male' END) = 'male'
      ) AS men,
      COUNT(*) FILTER (
        WHERE COALESCE("memberCell", CASE WHEN gender = 'female' THEN 'women' ELSE 'male' END) = 'women'
      ) AS women,
      COUNT(*) FILTER (WHERE "membershipType" = 'life') AS life
    FROM "Member"
    WHERE status = 'approved' AND COALESCE("isArchived", false) = false
  `;
  const row = rows[0] || { total: BigInt(0), men: BigInt(0), women: BigInt(0), life: BigInt(0) };
  return {
    approvedMembers: Number(row.total),
    menMembers: Number(row.men),
    womenMembers: Number(row.women),
    lifeMembers: Number(row.life),
  };
}

async function activeCabinetLeadership() {
  const assignments = await prisma.organizationAssignment.findMany({
    where: {
      isActive: true,
      organization: { type: "cabinet", isActive: true },
      member: { status: "approved" },
    },
    include: {
      member: { select: { id: true, fullName: true, city: true, photoUrl: true } },
      organization: { select: { id: true, name: true, slug: true } },
    },
    orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
    take: 20,
  });
  return assignments.map((assignment) => ({
    id: assignment.id,
    memberId: assignment.memberId,
    name: assignment.member.fullName,
    role: assignment.role,
    city: assignment.member.city || "Faisalabad",
    tier: assignment.rank,
    category: "cabinet",
    image: assignment.member.photoUrl || null,
    period: assignment.period || null,
    unit: assignment.organization.name,
  }));
}

router.get("/", async (_req, res, next) => {
  try {
    const [settings, leadership, news, events, statistics] = await Promise.all([
      prisma.siteSettings.findUnique({ where: { id: "settings" } }),
      activeCabinetLeadership(),
      prisma.content.findMany({ where: { type: "news", status: "published" }, take: 3, orderBy: { date: "desc" } }),
      prisma.content.findMany({ where: { type: "event", status: "published" }, take: 3, orderBy: { date: "asc" } }),
      activeMemberSummary(),
    ]);
    const parse = (item: any) => ({ ...item, images: item.images ? JSON.parse(item.images) : [] });
    res.json({ settings, leadership, news: news.map(parse), events: events.map(parse), statistics });
  } catch (error) { next(error); }
});

// Public member directory intentionally exposes only community-facing profile data.
// Approved logged-in members/admins may also see member contact details. CNIC,
// documents, addresses and other private/admin fields are never returned here.
// Active Governance assignments are the single source of truth for public leadership roles.
router.get("/member-directory", async (req: Request, res, next) => {
  try {
    res.set("Cache-Control", "private, no-store");
    const role = await requestRole(req);
    const canSeeContacts = ["member", "admin", "super_admin", "welfare_manager", "finance_secretary", "assistant_finance_secretary"].includes(role);
    const page = Math.max(1, Number(req.query.page || 1) || 1);
    const limit = Math.min(500, Math.max(1, Number(req.query.limit || 250) || 250));

    const archivedRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Member" WHERE COALESCE("isArchived", false) = true
    `;
    const archivedIds = archivedRows.map((row) => row.id);
    const where: any = { status: "approved", ...(archivedIds.length ? { id: { notIn: archivedIds } } : {}) };

    const [members, total, summary] = await Promise.all([
      prisma.member.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          memberNo: true,
          dob: true,
          status: true, address: true, cnic: true, cnicFrontUrl: true, cnicBackUrl: true, paymentStatus: true,
          phone: true, email: true,
          showOnWeb: true,
          visibility: true,
          fullName: true,
          fatherName: true,
          city: true,
          district: true,
          province: true,
          localArea: true,
          occupation: true,
          education: true,
          designation: true,
          institutionName: true,
          businessName: true,
          memberCell: true,
          membershipType: true,
          photoUrl: true,
          isFeatured: true,
          isFeaturedPortal: true,
          approvedAt: true,
          createdAt: true,
          organizationAssignments: {
            where: { isActive: true, organization: { type: "cabinet", isActive: true } },
            orderBy: { rank: "asc" },
            select: {
              role: true,
              rank: true,
              organization: { select: { name: true, type: true, slug: true } },
            },
          },
          ...(canSeeContacts ? { phone: true, whatsapp: true, email: true } : {}),
        },
      }),
      prisma.member.count({ where }),
      activeMemberSummary(),
    ]);

    const roleRows = await prisma.governanceRoleMaster.findMany({ where: { isActive: true }, select: { designation: true, displayOrder: true } });
    const roleOrder = new Map<string, number>(roleRows.map((r: { designation: string; displayOrder: number }) => [roleKeyOf(r.designation), r.displayOrder]));
    const directoryMembers = members.map((member: any) => {
      // GOV-01/14: the member's highest cabinet post by the Roles list order (same order as the admin and /cabinet).
      const cabinetAssignment = [...(member.organizationAssignments || [])].sort((x: any, y: any) => (roleOrder.get(roleKeyOf(x.role)) ?? 900 + x.rank) - (roleOrder.get(roleKeyOf(y.role)) ?? 900 + y.rank))[0] || null;
      const { organizationAssignments, dob, showOnWeb, visibility, status, address, cnic, cnicFrontUrl, cnicBackUrl, paymentStatus, phone, email, ...safeMember } = member;
      return {
        ...safeMember,
        ...(canSeeContacts ? { phone, email } : {}),
        canShareProfile: cardAllowed(member),
        leadershipRole: cabinetAssignment?.role || null,
        leadershipRank: cabinetAssignment ? (roleOrder.get(roleKeyOf(cabinetAssignment.role)) ?? cabinetAssignment.rank) : null,
        leadershipTier: null,
        leadershipUnit: cabinetAssignment?.organization?.name || null,
      };
    });

    res.json({
      members: directoryMembers,
      summary,
      privacy: {
        contactDetailsVisible: canSeeContacts,
        publicFields: ["name", "member number", "city", "profession", "designation", "institution/business", "membership type", "official leadership role"],
      },
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) { next(error); }
});

export default router;
