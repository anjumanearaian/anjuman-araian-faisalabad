import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const backendModule = require("../backend/dist/index.js");
const app = backendModule.default ?? backendModule;
const prismaModule = require("../backend/dist/lib/prisma.js");
const prisma = prismaModule.default ?? prismaModule.prisma;
const manualFlowModule = require("../backend/dist/serverless/manualMatrimonialFlow.js");
const manualMatrimonialFlow = manualFlowModule.manualMatrimonialFlow;
const managerRoleModule = require("../backend/dist/serverless/matrimonialManagerRole.js");
const memberAutomationModule = require("../backend/dist/serverless/memberAutomation.js");
const memberAutomation = memberAutomationModule.memberAutomation;
const createMatrimonialManagerAdmin = managerRoleModule.createMatrimonialManagerAdmin;
const assignMatrimonialManagerRole = managerRoleModule.assignMatrimonialManagerRole;
const jwt = require("jsonwebtoken");
const { handleMemberCard } = require("../backend/dist/serverless/memberCard.js");

function bodyOf(req: any) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return req.body;
}

function restoreNestedApiPath(req: any) {
  try {
    const rawUrl = String(req.url || "");
    const parsed = new URL(rawUrl || "/", "http://localhost");
    const prefix = "__proxy__";

    let encoded = "";
    const pathnamePrefix = `/api/${prefix}`;
    if (parsed.pathname.startsWith(pathnamePrefix)) encoded = parsed.pathname.slice(pathnamePrefix.length);

    const caughtPath = req?.query?.path;
    const caught = Array.isArray(caughtPath) ? caughtPath.join("/") : String(caughtPath || "");
    if (!encoded && caught.startsWith(prefix)) encoded = caught.slice(prefix.length);
    if (!encoded) return;

    const nested = encoded
      .split("__")
      .filter(Boolean)
      .map((part) => {
        try { return decodeURIComponent(part); } catch { return part; }
      })
      .join("/");
    if (!nested) return;

    const passthrough = new URLSearchParams();
    const sourceQuery = req?.query && typeof req.query === "object" ? req.query : {};
    for (const [key, raw] of Object.entries(sourceQuery)) {
      if (key === "path") continue;
      const values = Array.isArray(raw) ? raw : [raw];
      for (const value of values) if (value !== undefined && value !== null) passthrough.append(key, String(value));
    }
    for (const [key, value] of parsed.searchParams.entries()) {
      if (key === "path" || passthrough.has(key)) continue;
      passthrough.append(key, value);
    }

    const qs = passthrough.toString();
    req.url = `/api/${nested}${qs ? `?${qs}` : ""}`;
  } catch {}
}

function normalizeSameOriginRequest(req: any) {
  try {
    const origin = String(req.headers?.origin || "").trim();
    if (!origin) return;
    const forwardedHost = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "").split(",")[0].trim();
    if (!forwardedHost) return;
    const originUrl = new URL(origin);
    if (originUrl.host.toLowerCase() === forwardedHost.toLowerCase()) {
      // This request came from the same browser origin. The Vercel catch-all is
      // only an internal route adapter, so do not make Express re-run CORS
      // against a deployment-specific hostname/alias.
      delete req.headers.origin;
    }
  } catch {}
}

function tokenUser(req: any) {
  try {
    const authHeader = String(req.headers?.authorization || "");
    if (!authHeader.startsWith("Bearer ") || !process.env.JWT_SECRET) return null;
    return jwt.verify(authHeader.slice(7), process.env.JWT_SECRET) as any;
  } catch { return null; }
}

function roleUser(req: any, allowedRoles: string[]) {
  const user = tokenUser(req);
  return user && allowedRoles.includes(String(user?.role || "")) ? user : null;
}

function adminUser(req: any) {
  return roleUser(req, ["admin", "super_admin"]);
}

function welfareAdminUser(req: any) {
  return roleUser(req, ["admin", "super_admin", "welfare_manager"]);
}

function text(value: any, fallback = "") { return String(value ?? fallback).trim(); }

function normalized(value: any) {
  return text(value).toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function preferenceHit(requirements: any, value: any) {
  const req = normalized(requirements);
  const target = normalized(value);
  if (!req || !target) return false;
  if (req.includes(target)) return true;
  const tokens = target.split(" ").filter((v) => v.length >= 2);
  return tokens.some((v) => req.includes(v));
}

function compatibilityScore(own: any, target: any) {
  if (!own || !target) return null;
  if (normalized(own.gender) === normalized(target.gender)) return 0;
  let score = 25;
  if (normalized(own.city) && normalized(own.city) === normalized(target.city)) score += 5;
  if (preferenceHit(own.requirements, target.city)) score += 10;
  if (preferenceHit(own.requirements, target.education)) score += 10;
  if (preferenceHit(own.requirements, target.profession)) score += 15;
  if (preferenceHit(target.requirements, own.city)) score += 10;
  if (preferenceHit(target.requirements, own.education)) score += 10;
  if (preferenceHit(target.requirements, own.profession)) score += 15;
  return Math.max(0, Math.min(100, score));
}

async function secureMatrimonialPublished(req: any, res: any) {
  const user = tokenUser(req);
  if (!user || ["admin", "super_admin"].includes(String(user?.role || ""))) {
    return res.status(401).json({ error: "An approved member login is required to view the matrimonial directory." });
  }

  const identity: any[] = [];
  if (user.id) identity.push({ authUserId: String(user.id) });
  if (user.email) identity.push({ email: { equals: String(user.email), mode: "insensitive" } });
  if (!identity.length) return res.status(401).json({ error: "Your member session is not valid. Please sign in again." });

  const member = await prisma.member.findFirst({
    where: { status: "approved", OR: identity },
    select: { id: true, memberNo: true, fullName: true },
  });
  if (!member) return res.status(403).json({ error: "Approved membership is required before matrimonial profiles can be viewed." });

  const rawUrl = new URL(String(req.url || "/api/matrimonial/published"), "http://localhost");
  const page = Math.max(1, Number(rawUrl.searchParams.get("page") || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(rawUrl.searchParams.get("limit") || 20) || 20));

  const own = user.id ? await prisma.matrimonial.findFirst({
    where: { authUserId: String(user.id), status: "approved", paymentStatus: { in: ["received", "verified"] } },
    orderBy: { createdAt: "desc" },
  }) : null;

  const where: any = {
    status: "approved",
    showOnPortal: true,
    paymentStatus: { in: ["received", "verified"] },
  };
  if (own?.id) where.id = { not: own.id };
  if (own?.gender) where.gender = { not: own.gender };

  const [profiles, total] = await Promise.all([
    prisma.matrimonial.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      select: {
        id: true, gender: true, age: true, city: true, education: true, profession: true,
        requirements: true, photoUrl: true, isFeatured: true, createdAt: true,
      },
    }),
    prisma.matrimonial.count({ where }),
  ]);

  const safeProfiles = profiles.map((p: any) => ({
    id: p.id,
    profileCode: `AAF-MAT-${String(p.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`,
    gender: p.gender,
    age: p.age,
    city: p.city,
    education: p.education,
    profession: p.profession,
    photoUrl: p.photoUrl || undefined,
    isFeatured: Boolean(p.isFeatured),
    matchScore: compatibilityScore(own, p),
    createdAt: p.createdAt,
  }));

  return res.json({
    profiles: safeProfiles,
    pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    viewer: { memberNo: member.memberNo, hasApprovedMatrimonialProfile: Boolean(own) },
  });
}

async function createAdminMember(req: any, res: any) {
  const user = welfareAdminUser(req);
  if (!user) return res.status(401).json({ error: "Admin authorization required" });
  const b = bodyOf(req);
  const fullName = text(b.fullName);
  const fatherName = text(b.fatherName);
  const cnic = text(b.cnic);
  const phone = text(b.phone);
  if (!fullName || !fatherName || !cnic || !phone) return res.status(400).json({ error: "Full name, father name, CNIC and phone are required." });

  const email = text(b.email);
  const duplicate = await prisma.member.findFirst({
    where: { OR: [{ cnic }, ...(email ? [{ email: { equals: email, mode: "insensitive" } }] : [])] },
    select: { id: true, cnic: true, email: true },
  });
  if (duplicate) return res.status(409).json({ error: duplicate.cnic === cnic ? "A member with this CNIC already exists" : "A member with this email already exists" });

  const familyInfo = b.familyInfo && typeof b.familyInfo === "object" ? b.familyInfo : null;
  const children = Array.isArray(b.children) ? b.children.filter((c: any) => text(c?.fullName)).slice(0, 20) : [];
  const validStatuses = ["pending", "approved", "expired", "rejected", "inactive", "suspended", "deceased"];
  const validPayments = ["pending", "submitted", "received", "verified", "recorded", "rejected"];
  const status = validStatuses.includes(text(b.status)) ? text(b.status) : "pending";
  const paymentStatus = validPayments.includes(text(b.paymentStatus)) ? text(b.paymentStatus) : "pending";

  try {
    const created = await prisma.$transaction(async (tx: any) => {
      const year = new Date().getFullYear();
      let memberNo = text(b.memberNo);
      if (!memberNo) {
        const prefix = `ARA-${year}-`;
        const latest = await tx.member.findFirst({ where: { memberNo: { startsWith: prefix } }, orderBy: { memberNo: "desc" }, select: { memberNo: true } });
        const lastSeq = latest ? Number(String(latest.memberNo).split("-").pop() || 0) : 0;
        memberNo = `${prefix}${String(lastSeq + 1).padStart(5, "0")}`;
      }

      let formNo = text(b.formNo);
      if (!formNo) {
        const prefix = `AAF-FORM-${year}-`;
        const latest = await tx.member.findFirst({ where: { formNo: { startsWith: prefix } }, orderBy: { formNo: "desc" }, select: { formNo: true } });
        const lastSeq = latest?.formNo ? Number(String(latest.formNo).split("-").pop() || 0) : 0;
        formNo = `${prefix}${String(lastSeq + 1).padStart(5, "0")}`;
      }

      return tx.member.create({
        data: {
          formNo, memberNo, fullName, fatherName, cnic,
          dob: text(b.dob), gender: text(b.gender, "male") || "male", bloodGroup: text(b.bloodGroup),
          email, phone, whatsapp: text(b.whatsapp), whatsappPublic: Boolean(b.whatsappPublic),
          address: text(b.address), localArea: text(b.localArea) || null,
          city: text(b.city, "Faisalabad") || "Faisalabad",
          district: text(b.district) || text(b.city, "Faisalabad") || "Faisalabad",
          province: text(b.province, "Punjab") || "Punjab",
          occupation: text(b.occupation, "Not provided") || "Not provided",
          education: text(b.education, "Not provided") || "Not provided",
          designation: text(b.designation) || null, institutionName: text(b.institutionName) || null, businessName: text(b.businessName) || null,
          memberCell: text(b.memberCell) || (text(b.gender).toLowerCase() === "female" ? "women" : "male"),
          membershipType: text(b.membershipType, "ordinary") || "ordinary", password: null,
          paymentStatus, status, visibility: text(b.visibility, "private") || "private",
          showOnWeb: Boolean(b.showOnWeb), showOnPortal: b.showOnPortal !== false,
          photoUrl: text(b.photoUrl) || null, cnicFrontUrl: text(b.cnicFrontUrl) || null, cnicBackUrl: text(b.cnicBackUrl) || null,
          paymentProofUrl: text(b.paymentProofUrl) || null,
          additionalPhotos: Array.isArray(b.additionalPhotos) ? JSON.stringify(b.additionalPhotos) : null,
          adminNote: text(b.adminNote) || null, rejectionReason: text(b.rejectionReason) || null,
          familyInfoPublic: Boolean(b.familyInfoPublic), referrerMemberId: text(b.referrerMemberId) || null,
          referralStatus: text(b.referralStatus, b.referrerMemberId ? "pending" : "not_provided") || "not_provided",
          approvedAt: status === "approved" ? new Date() : null,
          ...(familyInfo ? { familyInfo: { create: { ...familyInfo, childrenCount: String(children.length), childrenDetails: "" } } } : {}),
          ...(children.length ? { children: { create: children.map((c: any) => ({ fullName: text(c.fullName), dob: text(c.dob), education: text(c.education) })) } } : {}),
        },
        include: { familyInfo: true, children: true, referrerMember: { select: { id: true, memberNo: true, fullName: true, city: true } } },
      });
    }, { maxWait: 15000, timeout: 30000 });
    return res.status(201).json(created);
  } catch (error: any) {
    if (error?.code === "P2002") return res.status(409).json({ error: "Form No., Member No., CNIC or email is already in use." });
    throw error;
  }
}

async function saveAdminRelations(req: any, res: any, memberId: string) {
  const user = welfareAdminUser(req);
  if (!user) return false;
  const original = bodyOf(req);
  const hasFamily = Object.prototype.hasOwnProperty.call(original, "familyInfo");
  const hasChildren = Object.prototype.hasOwnProperty.call(original, "children");
  const hasEmail = Object.prototype.hasOwnProperty.call(original, "email");
  if (!hasFamily && !hasChildren && !hasEmail) return false;

  const family = original.familyInfo && typeof original.familyInfo === "object" ? original.familyInfo : null;
  const children = Array.isArray(original.children) ? original.children.filter((c: any) => text(c?.fullName)).slice(0, 20) : [];
  const email = text(original.email);

  if (hasEmail && email) {
    const duplicate = await prisma.member.findFirst({ where: { id: { not: memberId }, email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (duplicate) { res.status(409).json({ error: "Another member already uses this email address." }); return true; }
  }

  await prisma.$transaction(async (tx: any) => {
    if (hasEmail) await tx.member.update({ where: { id: memberId }, data: { email } });
    if (hasFamily) {
      if (family) {
        const allowed = ["fatherName","familyBranch","caste","religiousSect","spouseName","childrenCount","childrenDetails","familyContactName","familyContactNumber","familyCity","emergencyContactName","emergencyContactNumber","emergencyRelationship"];
        const data = Object.fromEntries(allowed.map((key) => [key, family[key] == null ? null : String(family[key]) ]));
        data.childrenCount = String(children.length);
        data.childrenDetails = "";
        await tx.familyInfo.upsert({ where: { memberId }, update: data, create: { memberId, ...data } });
      } else await tx.familyInfo.deleteMany({ where: { memberId } });
    }
    if (hasChildren) {
      await tx.memberChild.deleteMany({ where: { memberId } });
      if (children.length) await tx.memberChild.createMany({ data: children.map((c: any) => ({ memberId, fullName: text(c.fullName), dob: text(c.dob), education: text(c.education) })) });
    }
  });

  const nextBody = { ...original };
  delete nextBody.familyInfo; delete nextBody.children; delete nextBody.email;
  req.body = nextBody;
  return false;
}


function socialEscapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function socialPlainText(value: unknown) {
  return String(value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function socialTruncate(value: string, max = 180) {
  return value.length <= max ? value : value.slice(0, max - 1).trimEnd() + "…";
}

function removeExistingSocialSeo(html: string) {
  return html
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(/<meta\s+name=["']description["'][^>]*>/gi, "")
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*>/gi, "")
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*>/gi, "")
    .replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");
}

function publicUpdateSlug(title: string) {
  return title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").trim().replace(/\s+/g, "-").replace(/-+/g, "-") || "update";
}

async function renderPublicUpdatesSitemap(res: any) {
  // Never select personal data or unpublished content. The XML contains public URLs and dates only.
  const rows = await prisma.content.findMany({
    where: { status: "published" },
    select: { id: true, title: true, updatedAt: true },
    orderBy: { id: "asc" },
    take: 50000,
  });
  const urls = rows.map((item: { id: string; title: string; updatedAt: Date }) => {
    const loc = "https://anjumanearaian.org/updates/" + encodeURIComponent(item.id) + "/" + publicUpdateSlug(item.title);
    const lastmod = new Date(item.updatedAt).toISOString();
    return "<url><loc>" + socialEscapeHtml(loc) + "</loc><lastmod>" + lastmod + "</lastmod></url>";
  }).join("\n");
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
  return res.status(200).send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "\n</urlset>");
}

async function renderSocialUpdate(req: any, res: any) {
  const id = text(req.query?.id);
  if (!id) return res.redirect(302, "/updates");

  const forwardedProto = String(req.headers?.["x-forwarded-proto"] || "https").split(",")[0].trim();
  const forwardedHost = String(req.headers?.["x-forwarded-host"] || req.headers?.host || "anjumanearaian.org").split(",")[0].trim();
  const origin = `${forwardedProto}://${forwardedHost}`;

  const item = await prisma.content.findFirst({
    where: { id, status: "published" },
  });

  const shellResponse = await fetch(`${origin}/?__social_shell=1`, {
    headers: { "x-social-preview": "1" },
  });
  if (!shellResponse.ok) throw new Error("Could not load application shell");

  let html = await shellResponse.text();
  if (!item) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    return res.status(404).send(html);
  }

  let images: string[] = [];
  try {
    images = item.images ? JSON.parse(item.images) : [];
    if (!Array.isArray(images)) images = [];
  } catch {
    images = [];
  }

  const title = String(item.title || "Official Update");
  const description = socialTruncate(socialPlainText(item.body) || `${title} - Anjuman-e-Araian Faisalabad`, 180);
  const firstImage = String(images[0] || "").trim();
  const imageUrl = firstImage ? new URL(firstImage, origin).href : "";
  const slug = publicUpdateSlug(title);
  const canonical = `https://anjumanearaian.org/updates/${encodeURIComponent(id)}/${slug}`;

  const tags = [
    `<title>${socialEscapeHtml(title)} | Anjuman-e-Araian Faisalabad</title>`,
    `<meta name="description" content="${socialEscapeHtml(description)}" />`,
    `<link rel="canonical" href="${socialEscapeHtml(canonical)}" />`,
    `<meta property="og:title" content="${socialEscapeHtml(title)}" />`,
    `<meta property="og:description" content="${socialEscapeHtml(description)}" />`,
    `<meta property="og:type" content="${item.type === "event" ? "website" : "article"}" />`,
    `<meta property="og:site_name" content="Anjuman-e-Araian Faisalabad" />`,
    `<meta property="og:url" content="${socialEscapeHtml(canonical)}" />`,
    imageUrl ? `<meta property="og:image" content="${socialEscapeHtml(imageUrl)}" />` : "",
    imageUrl ? `<meta property="og:image:secure_url" content="${socialEscapeHtml(imageUrl)}" />` : "",
    imageUrl ? `<meta property="og:image:width" content="1200" />` : "",
    imageUrl ? `<meta property="og:image:height" content="630" />` : "",
    imageUrl ? `<meta property="og:image:alt" content="${socialEscapeHtml(title)}" />` : "",
    `<meta name="twitter:card" content="${imageUrl ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${socialEscapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${socialEscapeHtml(description)}" />`,
    imageUrl ? `<meta name="twitter:image" content="${socialEscapeHtml(imageUrl)}" />` : "",
  ].filter(Boolean).join("\n      ");

  html = removeExistingSocialSeo(html).replace("</head>", `      ${tags}\n    </head>`);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  return res.status(200).send(html);
}

export default async function handler(req: any, res: any) {
  const originalPathname = String(req.url || "").split("?")[0];
  const cardRoute = originalPathname.match(/^\/members\/verify\/([A-Za-z0-9_-]+)\/?$/);
  if (cardRoute && String(req.method || "").toUpperCase() === "GET") return handleMemberCard(req,res,cardRoute[1]);
  const updateRoute = originalPathname.match(/^\/updates\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (updateRoute && String(req.method || "").toUpperCase() === "GET") {
    req.query = {
      ...(req.query && typeof req.query === "object" ? req.query : {}),
      id: decodeURIComponent(updateRoute[1]),
      ...(updateRoute[2] ? { slug: decodeURIComponent(updateRoute[2]) } : {}),
    };
    try {
      return await renderSocialUpdate(req, res);
    } catch (error) {
      console.error("Social update render failed", error);
      return res.redirect(302, "/updates");
    }
  }

  restoreNestedApiPath(req);
  normalizeSameOriginRequest(req);
  const pathname = String(req.url || "").split("?")[0];
  const method = String(req.method || "").toUpperCase();
  if (pathname === "/api/member-card" && method === "GET") return handleMemberCard(req,res,String(req.query?.code||""));
  const requestBody = bodyOf(req);

  if (pathname === "/api/automation/daily-membership" && (method === "GET" || method === "POST")) {
    return memberAutomation(req, res);
  }

  // Vercel rewrites may preserve the incoming public URL in req.url.
  if ((originalPathname === "/sitemap-updates.xml" || pathname === "/api/public-updates-sitemap") && method === "GET") {
    try {
      return await renderPublicUpdatesSitemap(res);
    } catch (error) {
      console.error("Public updates sitemap unavailable", error);
      res.setHeader("Cache-Control", "no-store");
      return res.status(503).send("Sitemap temporarily unavailable");
    }
  }

  if (pathname === "/api/social-update" && method === "GET") {
    try {
      return await renderSocialUpdate(req, res);
    } catch (error) {
      console.error("Social update render failed", error);
      return res.redirect(302, "/updates");
    }
  }

  if (pathname === "/api/matrimonial/manual-flow" && (method === "GET" || method === "POST")) {
    return manualMatrimonialFlow(req, res);
  }

  if (pathname === "/api/auth/admin" && method === "POST" && String(requestBody?.role || "") === "matrimonial_manager") {
    return createMatrimonialManagerAdmin(req, res);
  }
  const adminRoleMatch = pathname.match(/^\/api\/auth\/admin\/([^/]+)\/role\/?$/);
  if (adminRoleMatch && method === "PATCH" && String(requestBody?.role || "") === "matrimonial_manager") {
    return assignMatrimonialManagerRole(req, res, decodeURIComponent(adminRoleMatch[1]));
  }

  if (pathname === "/api/matrimonial/published" && method === "GET") {
    try {
      return await secureMatrimonialPublished(req, res);
    } catch (error) {
      console.error("Secure matrimonial directory failed", error);
      return res.status(500).json({ error: "The matrimonial directory could not be loaded securely. Please try again." });
    }
  }

  if (pathname === "/api/members/admin-create" && method === "POST") {
    try {
      return await createAdminMember(req, res);
    } catch (error) {
      console.error("Admin member create failed", error);
      return res.status(500).json({ error: "Could not create member. Please review the entered data and try again." });
    }
  }

  const memberEdit = pathname.match(/^\/api\/members\/([^/]+)$/);
  if (memberEdit && method === "PATCH") {
    try {
      const handled = await saveAdminRelations(req, res, decodeURIComponent(memberEdit[1]));
      if (handled) return;
    } catch (error: any) {
      if (error?.code === "P2025") return res.status(404).json({ error: "Member not found" });
      return res.status(500).json({ error: "Member family/contact changes could not be saved." });
    }
  }

  // Do not auto-mark payment as verified when approving a member here. Final
  // payment verification belongs to the Finance workflow and database guard.
  return app(req, res);
}
