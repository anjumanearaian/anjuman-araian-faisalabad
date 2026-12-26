import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const backendModule = require("../../backend/dist/index.js");
const app = backendModule.default ?? backendModule;
const prismaModule = require("../../backend/dist/lib/prisma.js");
const prisma = prismaModule.default ?? prismaModule.prisma;
const jwt = require("jsonwebtoken");
const { officeCategory } = require("../../backend/dist/lib/membershipFeeSchedule.js");
const { queueOfficeProof } = require("../../backend/dist/lib/membershipReceiptReconciliation.js");
const { hasCurrentRole } = require("../../backend/dist/middleware/auth.js");
const { officeRefusal } = require("../../backend/dist/lib/officeAccess.js");

function readBody(req: any) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

function readId(req: any) {
  const queryId = req.query?.id;
  if (Array.isArray(queryId)) return String(queryId[0] || "");
  if (queryId) return String(queryId);
  const pathname = String(req.url || "").split("?")[0];
  return decodeURIComponent(pathname.split("/").filter(Boolean).pop() || "");
}

function verifyToken(req: any) {
  const authHeader = String(req.headers?.authorization || "");
  if (!authHeader.startsWith("Bearer ")) {
    const error: any = new Error("Authentication required");
    error.statusCode = 401;
    throw error;
  }
  if (!process.env.JWT_SECRET) {
    const error: any = new Error("Authentication is not configured");
    error.statusCode = 503;
    throw error;
  }
  return jwt.verify(authHeader.slice(7), process.env.JWT_SECRET) as any;
}

async function requireAdminUser(user: any, req: any, id: string) {
  if (!["admin", "super_admin", "welfare_manager"].includes(String(user?.role || "")) || !(await hasCurrentRole(user))) {
    const error: any = new Error("Admin access required");
    error.statusCode = 403;
    throw error;
  }
  const refused = await officeRefusal(user, String(req.method || "GET"), "members/" + encodeURIComponent(id), readBody(req));
  if (refused) { const error: any = new Error(refused); error.statusCode = 403; throw error; }
}

async function nextMemberNo() {
  const year = new Date().getFullYear();
  const prefix = `ARA-${year}-`;
  const latest = await prisma.member.findFirst({
    where: { memberNo: { startsWith: prefix } },
    orderBy: { memberNo: "desc" },
    select: { memberNo: true },
  });
  const lastSeq = latest ? Number(String(latest.memberNo).split("-").pop() || 0) : 0;
  return `${prefix}${String(lastSeq + 1).padStart(5, "0")}`;
}

export default async function handler(req: any, res: any) {
  const method = String(req.method || "GET").toUpperCase();
  const id = readId(req);
  res.setHeader("Cache-Control", "private, no-store");

  if (method === "GET" && id === "admin-center") {
    try {
      const user = verifyToken(req);
      await requireAdminUser(user, req, id);
      const members = await prisma.member.findMany({
        orderBy: { createdAt: "desc" },
        take: 2000,
        include: {
          familyInfo: true,
          children: { orderBy: { createdAt: "asc" } },
          referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } },
        },
      });
      return res.status(200).json({
        members: members.map((m: any) => ({
          ...m,
          password: undefined,
          additionalPhotos: (() => { try { return m.additionalPhotos ? JSON.parse(m.additionalPhotos) : []; } catch { return []; } })(),
        })),
      });
    } catch (error: any) {
      return res.status(error?.statusCode || 500).json({ error: error?.message || "Could not load members" });
    }
  }

  if (method === "POST" && id === "admin-create") {
    try {
      const user = verifyToken(req);
      await requireAdminUser(user, req, id);
      const body = readBody(req);
      const fullName = String(body.fullName || "").trim();
      const fatherName = String(body.fatherName || "").trim();
      const cnic = String(body.cnic || "").trim();
      const phone = String(body.phone || "").trim();
      if (!fullName || !fatherName || !cnic || !phone) return res.status(400).json({ error: "Full name, father name, CNIC and phone are required" });

      const duplicate = await prisma.member.findFirst({
        where: { OR: [
          { cnic },
          ...(String(body.email || "").trim() ? [{ email: String(body.email).trim() }] : []),
          ...(String(body.memberNo || "").trim() ? [{ memberNo: String(body.memberNo).trim() }] : []),
          ...(String(body.formNo || "").trim() ? [{ formNo: String(body.formNo).trim() }] : []),
        ] },
        select: { cnic: true, email: true, memberNo: true, formNo: true },
      });
      if (duplicate) return res.status(409).json({ error: "A member already exists with the same CNIC, email, form number or registration number" });

      const memberNo = String(body.memberNo || "").trim() || await nextMemberNo();
      const status = ["pending", "approved", "rejected", "inactive", "suspended", "deceased"].includes(String(body.status)) ? String(body.status) : "pending";
      const formNo = String(body.formNo || "").trim() || undefined;
      const email = String(body.email || "").trim() || `offline-${Date.now()}@anjuman.local`;
      const additionalPhotos = Array.isArray(body.additionalPhotos) ? JSON.stringify(body.additionalPhotos) : null;
      const children = Array.isArray(body.children) ? body.children.filter((c: any) => String(c?.fullName || "").trim()).slice(0, 20) : [];
      const familyInfo = body.familyInfo && typeof body.familyInfo === "object" ? { ...body.familyInfo, childrenCount: String(children.length), childrenDetails: "" } : null;

      if (user.role === "welfare_manager" && ["received", "verified", "recorded"].includes(String(body.paymentStatus))) {
        return res.status(403).json({ error: "Finance review required" });
      }
      if (status === "approved" && !["received", "verified", "recorded"].includes(String(body.paymentStatus || ""))) {
        return res.status(400).json({ error: "Verify or record payment before creating an approved member." });
      }

      const country = require("../../backend/dist/lib/countries.js").countryName(body.country || "Pakistan");
      if (!country) return res.status(400).json({ error: "Choose a country from the list." });
      const membershipType = await officeCategory(prisma, body.membershipType);
      if (!membershipType) return res.status(400).json({ error: "Choose an active membership category from the list." });

      const created = await prisma.$transaction(async (tx: any) => { const saved = await tx.member.create({
        data: {
          ...(formNo ? { formNo } : {}), memberNo, fullName, fatherName, cnic,
          dob: String(body.dob || ""), gender: String(body.gender || "male"), bloodGroup: String(body.bloodGroup || ""),
          email, phone, whatsapp: String(body.whatsapp || phone), whatsappPublic: Boolean(body.whatsappPublic),
          address: String(body.address || "Not provided"), localArea: String(body.localArea || "") || null,
          city: String(body.city || "Faisalabad"), district: String(body.district || "Faisalabad"), province: String(body.province || (country === "Pakistan" ? "Punjab" : "")), country,
          occupation: String(body.occupation || "Other"), education: String(body.education || "Other"), membershipType,
          password: null, designation: String(body.designation || "") || null, institutionName: String(body.institutionName || "") || null,
          businessName: String(body.businessName || "") || null, memberCell: String(body.memberCell || (String(body.gender) === "female" ? "women" : "male")),
          paymentStatus: String(body.paymentStatus || "pending"), familyInfoPublic: Boolean(body.familyInfoPublic), status,
          visibility: String(body.visibility || "private"), showOnWeb: Boolean(body.showOnWeb), showOnPortal: body.showOnPortal === undefined ? true : Boolean(body.showOnPortal),
          photoUrl: String(body.photoUrl || "") || null, cnicFrontUrl: String(body.cnicFrontUrl || "") || null,
          cnicBackUrl: String(body.cnicBackUrl || "") || null, paymentProofUrl: String(body.paymentProofUrl || "") || null,
          additionalPhotos, adminNote: String(body.adminNote || "") || null, approvedAt: status === "approved" ? new Date() : null,
          referrerMemberId: String(body.referrerMemberId || "") || null,
          referralStatus: String(body.referralStatus || (body.referrerMemberId ? "pending" : "not_provided")),
          ...(familyInfo ? { familyInfo: { create: familyInfo } } : {}),
          ...(children.length ? { children: { create: children.map((c: any) => ({ fullName: String(c.fullName).trim(), dob: String(c.dob || ""), education: String(c.education || ""), gender: ["male", "female"].includes(c.gender) ? c.gender : null })) } } : {}),
        },
        include: { familyInfo: true, children: true, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } } },
      }); await queueOfficeProof(tx, saved); return saved; });
      return res.status(201).json({ ...created, password: undefined, additionalPhotos: [] });
    } catch (error: any) {
      if (error?.code === "P2002") return res.status(409).json({ error: "Form number, registration number or another unique value is already in use" });
      if (error?.code === "P2003") return res.status(400).json({ error: "Selected referrer member is invalid" });
      return res.status(error?.statusCode || 500).json({ error: error?.message || "Could not create member" });
    }
  }

  // Both direct and proxied corrections use the same authorization and transaction.
  return app(req, res);
}
