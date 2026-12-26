// GOV-03/04/09/14: read-only views over the single member record.
// - Executive Dues Register: year-wise executive fee, arrears and meeting attendance.
// - Data Health: records that disagree with each other, for the admin to correct in Member Center.
// No endpoint here writes data. Corrections use the existing audited Member Center and Finance actions.
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import prisma from "../lib/prisma";
import { publicOffers } from "../lib/businessExtras";
import { isOpen } from "../lib/siteParts";
import { requireAdmin, requireFinanceAdmin, requireSuperAdmin } from "../middleware/auth";
import { buildDuesRegister, duesCsv, EXECUTIVE_FEE_HEAD, DEFAULT_EXECUTIVE_FEE, type DuesMember, type DuesPayment, type DuesAttendance } from "../lib/executiveDues";
import { currentMembershipFees } from "../lib/membershipFeeSchedule";
import { canonicalMembershipType, membershipLabel } from "../lib/membershipCategory";

const router = Router();
// GOV-03/14: load the names of added categories before any list, file or check prints them.
router.use((_req, _res, next) => { currentMembershipFees(prisma).then(() => next(), next); });
// Admin, Super Admin, Finance Secretary and Assistant Finance Secretary.
const requireDuesAccess = requireFinanceAdmin;

const duesQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  startYear: z.coerce.number().int().min(2000).max(2100).optional(),
});

async function loadRegister(req: Request) {
  const q = duesQuery.parse(req.query);
  const thisYear = new Date().getFullYear();
  const year = q.year ?? thisYear;
  const startYear = q.startYear ?? Math.min(year, 2026);

  const [head]: Array<{ defaultAmount: number | null }> = await prisma.$queryRaw`
    SELECT "defaultAmount" FROM "FinanceHead" WHERE name=${EXECUTIVE_FEE_HEAD} AND "isActive" LIMIT 1`;
  const fee = head?.defaultAmount && head.defaultAmount > 0 ? Number(head.defaultAmount) : DEFAULT_EXECUTIVE_FEE;

  const memberRows: Array<{ id: string; memberNo: string; fullName: string; membershipType: string; posts: string[] | null; inCabinet: boolean }> = await prisma.$queryRaw`
    SELECT m.id, m."memberNo", m."fullName", m."membershipType",
      array_remove(array_agg(DISTINCT a.role), NULL) AS posts,
      COALESCE(bool_or(u.type = 'cabinet'), false) AS "inCabinet"
    FROM "Member" m
    LEFT JOIN "OrganizationAssignment" a ON a."memberId" = m.id AND a."isActive"
    LEFT JOIN "OrganizationUnit" u ON u.id = a."organizationId" AND u."isActive"
    WHERE m.status = 'approved' AND NOT COALESCE(m."isArchived", false)
    GROUP BY m.id`;
  const payments: Array<{ memberId: string; amount: number; date: Date; receiptNo: string | null }> = await prisma.$queryRaw`
    SELECT "memberId", amount, "transactionDate" AS date, "receiptNo" FROM "FinanceTransaction"
    WHERE category = ${EXECUTIVE_FEE_HEAD} AND status = 'posted' AND type = 'revenue' AND direction = 'credit' AND "memberId" IS NOT NULL`;
  const attendance: Array<{ memberId: string; meetingDate: string; status: string }> = await prisma.$queryRaw`
    SELECT ma."memberId", gm.date AS "meetingDate", ma.status FROM "MeetingAttendance" ma
    JOIN "GovernanceMeeting" gm ON gm.id = ma."meetingId"
    WHERE ma."memberId" IS NOT NULL AND gm.status <> 'cancelled' AND gm.date LIKE ${String(year) + "%"}`;

  const members: DuesMember[] = memberRows.map(r => ({ id: r.id, memberNo: r.memberNo, fullName: r.fullName, membershipType: r.membershipType, posts: r.posts || [], inCabinet: r.inCabinet }));
  return buildDuesRegister({ members, payments: payments as DuesPayment[], attendance: attendance as DuesAttendance[], year, startYear, fee });
}

router.get("/executive-dues", requireDuesAccess, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const reg = await loadRegister(req);
    res.json({ ...reg, rows: reg.rows.map(r => ({ ...r, membershipLabel: membershipLabel(r.membershipType) })), feeHead: EXECUTIVE_FEE_HEAD });
  } catch (e) {
    if (e instanceof z.ZodError) return void res.status(400).json({ error: "Choose a valid year." });
    next(e);
  }
});

router.get("/executive-dues.csv", requireDuesAccess, async (req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const reg = await loadRegister(req);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="Executive-Dues-${reg.summary.year}.csv"`);
    res.send(duesCsv(reg, membershipLabel));
  } catch (e) {
    if (e instanceof z.ZodError) return void res.status(400).json({ error: "Choose a valid year." });
    next(e);
  }
});

type Issue = { memberNo: string; fullName: string; detail: string };
type Check = { key: string; title: string; fix: string; severity: "high" | "medium" | "low"; items: Issue[] };

router.get("/health", requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const active: Array<{ id: string; memberNo: string; fullName: string; fatherName: string; cnic: string; phone: string; membershipType: string; paymentStatus: string; status: string }> = await prisma.$queryRaw`
      SELECT id, "memberNo", "fullName", "fatherName", cnic, phone, "membershipType", "paymentStatus", status FROM "Member" WHERE NOT COALESCE("isArchived", false)`;
    const checks: Check[] = [];

    checks.push({ key: "category", title: "Membership category not recognised", severity: "high",
      fix: "Member Center → Edit → Fee & category correction. Choose Lifetime or Annual.",
      items: active.filter(m => canonicalMembershipType(m.membershipType) !== m.membershipType).map(m => ({ memberNo: m.memberNo, fullName: m.fullName, detail: "Stored as \u201c" + m.membershipType + "\u201d" })) });

    type ActiveRow = typeof active[number];
    const groups = (key: (m: ActiveRow) => string, label: string): Issue[] => {
      const map = new Map<string, ActiveRow[]>();
      for (const m of active) { const k = key(m); if (!k) continue; map.set(k, [...(map.get(k) || []), m]); }
      return [...map.values()].filter((g: ActiveRow[]) => g.length > 1).flatMap((g: ActiveRow[]) => g.map((m: ActiveRow) => ({ memberNo: m.memberNo, fullName: m.fullName, detail: label + " also on " + g.filter((x: ActiveRow) => x.id !== m.id).map((x: ActiveRow) => x.memberNo).join(", ") })));
    };
    checks.push({ key: "dup_member_no", title: "Same member number on two records", severity: "high",
      fix: "Keep the correct record. Archive the copy from Member Center (archive keeps history; nothing is deleted).",
      items: groups(m => m.memberNo.toUpperCase().replace(/[^A-Z0-9]/g, ""), "Member No") });
    checks.push({ key: "dup_cnic", title: "Same CNIC on two records", severity: "high",
      fix: "Check both records. Archive the duplicate or correct the wrong CNIC.",
      items: groups(m => { const d = String(m.cnic || "").replace(/\D/g, ""); return d.length === 13 ? d : ""; }, "CNIC") });
    checks.push({ key: "dup_name", title: "Same name and father's name", severity: "medium",
      fix: "Usually the same person entered twice. Compare CNIC and phone, then archive the copy.",
      items: groups(m => (m.fullName + "|" + m.fatherName).toLowerCase().replace(/\s+/g, " ").trim(), "Name + father") });

    const unknownPosts: Array<{ memberNo: string; fullName: string; role: string }> = await prisma.$queryRaw`
      SELECT m."memberNo", m."fullName", a.role FROM "OrganizationAssignment" a JOIN "Member" m ON m.id = a."memberId"
      WHERE a."isActive" AND NOT EXISTS (SELECT 1 FROM "GovernanceRoleMaster" r WHERE r.designation = a.role AND r."isActive")`;
    checks.push({ key: "post_not_in_roles", title: "Post not in the Roles list", severity: "medium",
      fix: "Add the post in Governance → Roles, or reassign the member to an existing post.",
      items: unknownPosts.map(r => ({ memberNo: r.memberNo, fullName: r.fullName, detail: r.role })) });

    const postAsUnit: Array<{ name: string; type: string; n: number }> = await prisma.$queryRaw`
      SELECT u.name, u.type, (SELECT count(*)::int FROM "OrganizationAssignment" a WHERE a."organizationId" = u.id AND a."isActive") AS n
      FROM "OrganizationUnit" u WHERE u."isActive" AND EXISTS (SELECT 1 FROM "GovernanceRoleMaster" r WHERE lower(r.designation) = lower(u.name))`;
    checks.push({ key: "post_created_as_unit", title: "A post was created as a cabinet/committee", severity: "medium",
      fix: "Move the members into the real cabinet or committee with this post (Members & Posts), then archive the wrongly created unit.",
      items: postAsUnit.map(u => ({ memberNo: "—", fullName: u.name, detail: "Created as " + u.type + " · " + u.n + " active member(s) inside" })) });

    const paidNoReceipt: Array<{ memberNo: string; fullName: string; paymentStatus: string }> = await prisma.$queryRaw`
      SELECT m."memberNo", m."fullName", m."paymentStatus" FROM "Member" m
      WHERE NOT COALESCE(m."isArchived", false) AND m."paymentStatus" IN ('verified','received') AND COALESCE(m."membershipBasis",'standard') <> 'historical'
        AND NOT EXISTS (SELECT 1 FROM "FinanceTransaction" f WHERE f."memberId" = m.id AND f.status = 'posted' AND f.type = 'revenue')`;
    checks.push({ key: "paid_no_receipt", title: "Marked paid but no posted Finance receipt", severity: "high",
      fix: "Finance → record or link the receipt to this member.",
      items: paidNoReceipt.map(r => ({ memberNo: r.memberNo, fullName: r.fullName, detail: "Payment status: " + r.paymentStatus })) });

    const pendingApproved = active.filter(m => m.status === "approved" && ["pending", "submitted"].includes(m.paymentStatus));
    checks.push({ key: "approved_payment_pending", title: "Approved member, payment still pending", severity: "low",
      fix: "Old members: Finance records the legacy payment. New members: Finance verifies the proof.",
      items: pendingApproved.map(m => ({ memberNo: m.memberNo, fullName: m.fullName, detail: membershipLabel(m.membershipType) + " · " + m.paymentStatus })) });

    res.json({ generatedAt: new Date().toISOString(), totalActive: active.length, checks: checks.map(c => ({ ...c, count: c.items.length })) });
  } catch (e) { next(e); }
});

// GOV-03/09/14: Complete data file — one row per member (archived ones too, marked), joined from every linked table.
// Super Admin only (contains CNIC, contacts and finance). Read-only; formula-safe CSV for Excel.
const cell = (v: unknown) => { const t = String(v ?? "").replace(/\r?\n/g, " "); return '"' + (/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""') + '"'; };
const day = (v: unknown) => { if (!v) return ""; const d = new Date(String(v)); return Number.isNaN(d.getTime()) ? String(v) : d.toISOString().slice(0, 10); };

router.get("/complete-file.csv", requireSuperAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const rows: any[] = await prisma.$queryRaw`
      SELECT m.id, m."memberNo", m."formNo", m."fullName", m."fatherName", m.cnic, m.dob, m.gender, m."bloodGroup", m.email, m.phone, m.whatsapp,
        m.address, m."localArea", m.city, m.district, m.province, m.country, m.education, m.occupation, m.designation, m."institutionName", m."businessName",
        m."membershipType", m."membershipBasis", m."paymentStatus", m.status, m."showOnWeb", m.visibility, m."createdAt", m."approvedAt", m."updatedAt",
        au.email AS "loginEmail",
        f."spouseName", f."familyBranch", f.caste, f."familyCity", f."familyContactName", f."familyContactNumber", f."emergencyContactName", f."emergencyContactNumber", f."emergencyRelationship",
        (SELECT string_agg(concat_ws(' | ', c."fullName", CASE c.gender WHEN 'male' THEN 'Boy' WHEN 'female' THEN 'Girl' END, NULLIF(c.dob, ''), NULLIF(c.education, '')), ' ; ') FROM "MemberChild" c WHERE c."memberId" = m.id) AS children,
        (SELECT count(*)::int FROM "MemberChild" c WHERE c."memberId" = m.id) AS "childrenCount",
        (SELECT count(*)::int FROM "MemberChild" c WHERE c."memberId" = m.id AND c.gender = 'male') AS boys, (SELECT count(*)::int FROM "MemberChild" c WHERE c."memberId" = m.id AND c.gender = 'female') AS girls,
        m."customFields"->>'heardAbout' AS "heardAbout", COALESCE(m."isArchived", false) AS archived, rm."memberNo" AS "refNo", rm."fullName" AS "refName",
        (SELECT string_agg(s.title || ' [' || s.status || ']', ' ; ') FROM "ServiceListing" s WHERE s."memberId" = m.id) AS services,
        (SELECT string_agg(a.role || ' — ' || u.name || COALESCE(' (' || a.period || ')', ''), ' ; ' ORDER BY a.rank) FROM "OrganizationAssignment" a JOIN "OrganizationUnit" u ON u.id = a."organizationId" WHERE a."memberId" = m.id AND a."isActive") AS posts,
        (SELECT string_agg(to_char(t."transactionDate", 'YYYY-MM-DD') || ' ' || t.category || ' Rs ' || t.amount::bigint || COALESCE(' #' || t."receiptNo", ''), ' ; ' ORDER BY t."transactionDate") FROM "FinanceTransaction" t WHERE t."memberId" = m.id AND t.status = 'posted') AS payments,
        (SELECT COALESCE(sum(t.amount), 0)::bigint FROM "FinanceTransaction" t WHERE t."memberId" = m.id AND t.status = 'posted' AND t.direction = 'credit') AS "totalPaid",
        (SELECT count(*)::int FROM "MeetingAttendance" ma JOIN "GovernanceMeeting" g ON g.id = ma."meetingId" WHERE ma."memberId" = m.id AND ma.status IN ('present','late','online') AND g.status <> 'cancelled') AS "meetingsAttended",
        (SELECT string_agg(b."businessName" || ' [' || b.status || '/' || b."paymentStatus" || ']', ' ; ') FROM "Business" b WHERE (m.email <> '' AND lower(b.email) = lower(m.email)) OR (au.email IS NOT NULL AND lower(b.email) = lower(au.email))) AS businesses,
        (SELECT string_agg(mt.name || ' [' || mt.status || '/' || mt."paymentStatus" || ']', ' ; ') FROM "Matrimonial" mt WHERE m."authUserId" IS NOT NULL AND mt."authUserId" = m."authUserId") AS matrimonial
      FROM "Member" m
      LEFT JOIN "AuthUser" au ON au.id = m."authUserId"
      LEFT JOIN "FamilyInfo" f ON f."memberId" = m.id
      LEFT JOIN "Member" rm ON rm.id = m."referrerMemberId"
      ORDER BY m."memberNo"`;
    const cols: Array<[string, (r: any) => unknown]> = [
      ["Member No", r => r.memberNo], ["Form No", r => r.formNo], ["Full Name", r => r.fullName], ["Father / Husband", r => r.fatherName], ["CNIC", r => r.cnic],
      ["Date of Birth", r => r.dob], ["Gender", r => r.gender], ["Blood Group", r => r.bloodGroup], ["Email (profile)", r => r.email], ["Login Email", r => r.loginEmail],
      ["Mobile", r => r.phone], ["WhatsApp", r => r.whatsapp], ["Address", r => r.address], ["Local Area", r => r.localArea], ["City", r => r.city], ["District", r => r.district], ["Province", r => r.province], ["Country", r => r.country],
      ["Education", r => r.education], ["Occupation", r => r.occupation], ["Designation (job)", r => r.designation], ["Institution", r => r.institutionName], ["Business (profile)", r => r.businessName],
      ["Membership Category", r => membershipLabel(r.membershipType)], ["Membership Basis", r => r.membershipBasis], ["Payment Status", r => r.paymentStatus], ["Member Status", r => r.status],
      ["Public Card", r => (r.showOnWeb || r.visibility === "public") ? "Yes" : "No"],
      ["Anjuman Posts", r => r.posts], ["Finance Payments (posted)", r => r.payments], ["Total Paid (Rs)", r => r.totalPaid], ["Meetings Attended", r => r.meetingsAttended],
      ["Spouse", r => r.spouseName], ["Family Branch", r => r.familyBranch], ["Caste / Biradari", r => r.caste], ["Family City", r => r.familyCity],
      ["Family Contact", r => [r.familyContactName, r.familyContactNumber].filter(Boolean).join(" · ")], ["Emergency Contact", r => [r.emergencyContactName, r.emergencyRelationship, r.emergencyContactNumber].filter(Boolean).join(" · ")],
      ["Children Count", r => r.childrenCount], ["Boys", r => r.boys], ["Girls", r => r.girls], ["Children", r => r.children], ["Business Directory Listings", r => r.businesses], ["Services", r => r.services], ["Matrimonial Profiles", r => r.matrimonial],
      ["How they heard about us", r => r.heardAbout], ["Introduced by", r => [r.refNo, r.refName].filter(Boolean).join(" ")], ["Archived", r => r.archived ? "Yes" : "No"],
      ["Created", r => day(r.createdAt)], ["Approved", r => day(r.approvedAt)], ["Last Updated", r => day(r.updatedAt)],
    ];
    const csv = "\ufeff" + [cols.map(([h]) => cell(h)).join(","), ...rows.map(r => cols.map(([, f]) => cell(f(r))).join(","))].join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="Anjuman-Complete-Member-Data-${stamp}.csv"`);
    res.send(csv);
  } catch (e) { next(e); }
});

// GOV-05/09: every entry of the accounts with the member code, so it can be joined with the member file. Read-only.
router.get("/accounts-file.csv", requireSuperAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const rows: any[] = await prisma.$queryRaw`
      SELECT t.*, m."memberNo", m."formNo", m."fullName" FROM "FinanceTransaction" t LEFT JOIN "Member" m ON m.id = t."memberId" ORDER BY t."transactionDate", t."serialNo"`;
    const cols: Array<[string, (r: any) => unknown]> = [
      ["Member No", r => r.memberNo], ["Form No", r => r.formNo], ["Name", r => r.fullName || r.partyName], ["Date", r => day(r.transactionDate)], ["Entry No", r => r.transactionNo], ["Receipt No", r => r.receiptNo], ["Voucher No", r => r.voucherNo],
      ["Type", r => r.type], ["Money in or out", r => r.direction === "credit" ? "In" : r.direction === "debit" ? "Out" : r.direction], ["Head", r => r.category], ["Amount (Rs)", r => r.amount], ["Payment method", r => r.paymentMethod], ["Sender", r => r.paymentSenderName],
      ["Details", r => r.description], ["Entered by", r => r.issuedByName], ["Status", r => r.status], ["Entered on", r => day(r.createdAt)],
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="Anjuman-Accounts-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send("\ufeff" + [cols.map(([h]) => cell(h)).join(","), ...rows.map(r => cols.map(([, f]) => cell(f(r))).join(","))].join("\r\n"));
  } catch (e) { next(e); }
});

// GOV-03/09/14: birthdays of the next 7 days for the office, to make a card. Never the year or the age. "announce" tells whether the member agreed to a public greeting.
router.get("/cards-today", requireAdmin, async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "private, no-store");
  try {
    const now = new Date(Date.now() + 5 * 3600 * 1000), days = Array.from({ length: 8 }, (_, i) => new Date(now.getTime() + i * 86400000).toISOString().slice(5, 10)), year = now.getUTCFullYear();
    const rows: any[] = await prisma.$queryRaw`
      SELECT * FROM (SELECT m."memberNo", m."fullName" AS name, m."photoUrl" AS photo, (m.email LIKE '%@%' AND m.email NOT LIKE '%.local') AS "hasEmail", COALESCE((m."customFields"->>'announceBirthday')::boolean, false) AS announce,
        CASE WHEN m.dob ~ '^\\d{4}-\\d{2}-\\d{2}' THEN substr(m.dob, 6, 5) WHEN m.dob ~ '^\\d{2}[-/]\\d{2}[-/]\\d{4}' THEN substr(m.dob, 4, 2) || '-' || substr(m.dob, 1, 2) END AS md,
        EXISTS (SELECT 1 FROM "MemberAuditLog" l WHERE l."memberId" = m.id AND l.action = ${"birthday_member_" + year}) AS mailed,
        (SELECT a.role FROM "OrganizationAssignment" a LEFT JOIN "GovernanceRoleMaster" r ON r.designation = a.role WHERE a."memberId" = m.id AND a."isActive" ORDER BY COALESCE(r."displayOrder", 9999), a.rank LIMIT 1) AS post
        FROM "Member" m WHERE m.status = 'approved' AND NOT COALESCE(m."isArchived", false)) x WHERE md = ANY(${days}) ORDER BY name`;
    const [{ missing }]: any[] = await prisma.$queryRaw`SELECT count(*)::int AS missing FROM "Member" WHERE status = 'approved' AND NOT COALESCE("isArchived", false) AND COALESCE(dob, '') = ''`;
    res.json({ date: now.toISOString().slice(0, 10), missing, birthdays: rows.map(({ md, ...r }) => ({ ...r, inDays: days.indexOf(md) })).sort((a, b) => a.inDays - b.inDays) });
  } catch (e) { next(e); }
});

// GOV-03/09/14: public pop-up feed. Birthdays: only approved members who opted in; name, member no,
// highest post and (only for public cards) photo. Never the date, year or age. Notices: published
// news in the Condolence or Urgent Notice category from the last 7 days.
router.get("/public/announcements", async (_req: Request, res: Response, next: NextFunction) => {
  res.set("Cache-Control", "public, max-age=300, s-maxage=300, stale-while-revalidate=600"); // answered from the network edge, so visitors do not each open a database connection
  try {
    const now = new Date(Date.now() + 5 * 3600 * 1000); // Asia/Karachi (UTC+5, no DST)
    const mm = String(now.getUTCMonth() + 1).padStart(2, "0"), dd = String(now.getUTCDate()).padStart(2, "0");
    const birthdays: Array<{ fullName: string; memberNo: string; photoUrl: string | null; publicCard: boolean; post: string | null }> = await prisma.$queryRaw`
      SELECT m."fullName", m."memberNo", m."photoUrl", (m."showOnWeb" OR m.visibility = 'public') AS "publicCard",
        (SELECT a.role FROM "OrganizationAssignment" a LEFT JOIN "GovernanceRoleMaster" r ON r.designation = a.role
          WHERE a."memberId" = m.id AND a."isActive" ORDER BY COALESCE(r."displayOrder", 9999), a.rank LIMIT 1) AS post
      FROM "Member" m
      WHERE m.status = 'approved' AND NOT COALESCE(m."isArchived", false)
        AND COALESCE((m."customFields"->>'announceBirthday')::boolean, false)
        AND ((m.dob ~ '^\\d{4}-\\d{2}-\\d{2}' AND substr(m.dob, 6, 5) = ${mm + "-" + dd})
          OR (m.dob ~ '^\\d{2}[-/]\\d{2}[-/]\\d{4}' AND substr(m.dob, 4, 2) = ${mm} AND substr(m.dob, 1, 2) = ${dd}))
      ORDER BY m."fullName" LIMIT 20`;
    const since = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const notices: Array<{ id: string; title: string; category: string; date: string }> = await prisma.$queryRaw`
      SELECT id, title, category, date FROM "Content"
      WHERE type = 'news' AND status = 'published' AND lower(category) IN ('condolence', 'urgent notice') AND date >= ${since}
      ORDER BY date DESC LIMIT 5`;
    res.json({
      date: now.toISOString().slice(0, 10),
      birthdays: birthdays.map(b => ({ name: b.fullName, memberNo: b.memberNo, post: b.post, photo: b.publicCard && b.photoUrl && /^(\/api\/files\/|\/uploads\/|https:\/\/)/.test(b.photoUrl) ? b.photoUrl : null, card: b.publicCard ? "/members/verify/" + encodeURIComponent(b.memberNo) : null })),
      notices,
      offers: (await isOpen("coupons")) ? (await publicOffers({ popup: true })).slice(0, 3) : [],
    });
  } catch (e) { next(e); }
});

export default router;
