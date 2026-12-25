import { heightText } from "./rishtaText";
import { wrapPdfText } from "./pdfText";
type ReferenceRecord = {
  name?: string;
  profession?: string;
  phone?: string;
  city?: string;
  address?: string;
  isMember?: boolean;
  memberNo?: string;
  memberName?: string;
};

type MatrimonialPdfProfile = Record<string, any> & {
  profileData?: Record<string, any>;
  preferenceData?: Record<string, any>;
  privacyData?: Record<string, any>;
};

const GREEN = "0.055 0.263 0.157";
const GOLD = "0.80 0.65 0.30";

function ascii(value: unknown) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[\r\n]+/g, " ")
    .replace(/[^\x20-\x7E]/g, "?")
    .trim();
}

function profileCode(id: string) {
  return `AAF-MAT-${String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

function list(value: any) {
  if (Array.isArray(value)) return value.filter(Boolean).join(", ");
  return String(value ?? "");
}

function prefText(value: any) {
  if (!value || typeof value !== "object") return "";
  if (value.min || value.max) return `${value.min || "Any"} - ${value.max || "Any"}${value.importance ? ` (${String(value.importance).replace(/_/g, " ")})` : ""}`;
  if (value.minimum) return `Minimum ${value.minimum}${value.importance ? ` (${String(value.importance).replace(/_/g, " ")})` : ""}`;
  const parts = [
    Array.isArray(value.primary) && value.primary.length ? `Primary: ${value.primary.join(", ")}` : "",
    Array.isArray(value.secondary) && value.secondary.length ? `Secondary: ${value.secondary.join(", ")}` : "",
    Array.isArray(value.acceptable) && value.acceptable.length ? `Acceptable: ${value.acceptable.join(", ")}` : "",
  ].filter(Boolean);
  return `${parts.join(" | ")}${value.importance ? ` (${String(value.importance).replace(/_/g, " ")})` : ""}`;
}


// GOV-03/14: width-measured wrapping shared with the other PDFs.
function rowLines(value: unknown) { const v = String(value ?? "").trim(); return v ? wrapPdfText(v, 12.5, 553 - 190, "bold", 20) : ["-"]; }
function noteLines(value: unknown) { const v = String(value ?? "").trim(); return v ? wrapPdfText(v, 12.5, 553 - 58, "regular", 30) : ["-"]; }
// text() escapes each printed line; lines are wrapped from raw text so an escape is never split.
function itemHeight(item: { kind?: string; value?: unknown }) {
  if (item.kind === "section") return 36;
  if (item.kind === "row") return 22 + (rowLines(item.value).length - 1) * 16;
  return 18 + noteLines(item.value).length * 16 + 8;
}

function text(font: "F1" | "F2", size: number, x: number, y: number, value: unknown, color = "0.16 0.16 0.16") {
  return `${color} rg BT /${font} ${size} Tf ${x} ${y} Td (${ascii(value)}) Tj ET`;
}

export function buildRows(profile: MatrimonialPdfProfile) {
  const d = profile.profileData || {};
  const pref = profile.preferenceData || {};
  const privacy = profile.privacyData || {};
  const refs = Array.isArray(d.references) ? d.references as ReferenceRecord[] : [];
  const rows: Array<{ kind: "section" | "row" | "note"; label?: string; value?: string }> = [];
  const section = (value: string) => rows.push({ kind: "section", value });
  const row = (label: string, value: any) => { if (value !== undefined && value !== null && String(value).trim()) rows.push({ kind: "row", label, value: String(value) }); };
  const note = (label: string, value: any) => { if (value) rows.push({ kind: "note", label, value: String(value) }); };

  section("Candidate Identification");
  row("Profile Code", profile.profileCode || profileCode(profile.id));
  row("Candidate Name", profile.name);
  row("Email", profile.email);
  row("Private Contact", profile.contact);
  row("Managed For", profile.relationToCandidate || "Self");
  row("Gender", profile.gender);
  row("Age", profile.age);
  row("Date of Birth", profile.dateOfBirth);
  row("Height", profile.heightCm ? heightText(Number(profile.heightCm)) : "");
  row("Marital Status", profile.maritalStatus);
  row("Candidate Consent", profile.candidateConsent ? "Recorded" : "Not recorded");

  section("Location, Education & Career");
  row("Country", profile.country || "Pakistan");
  row("Province / State", profile.province);
  row("City", profile.city);
  row("Nationality", profile.nationality);
  row("Residence / Visa", profile.residenceStatus);
  row("Education", profile.education);
  row("Profession", profile.profession);
  row("Employment Type", profile.employmentType || d.employmentType);
  if (profile.employerType || d.employerType) row("Employer Type", profile.employerType || d.employerType);
  row("Position", d.work?.designation);
  row("Business / Organisation", [d.work?.businessName, d.work?.businessNature].filter(Boolean).join(" · "));
  row("Degree / Subject", d.degree);
  row("Home District", d.homeDistrict);
  row("Income Band", profile.incomeBand || d.incomeBand);
  row("Currency", profile.currency || "PKR");

  section("Family, Lifestyle & Intentions");
  row("Family Setup", d.familySetup);
  row("Sect", d.sect);
  row("Languages", list(d.languages));
  row("Hobbies", d.hobbies);
  row("Marriage Timeline", d.marriageTimeline);
  row("Timeline (normalized)", d.marriageTimelineDays ? `${d.marriageTimelineDays} days` : "");
  row("Timeline Flexibility", d.marriageTimelineFlexibility);
  row("Relocation", d.relocation);
  note("Family Notes", d.familyNotes || profile.familyBackground);

  section("Partner Preferences");
  row("Preferred Age", prefText(pref.age));
  row("Preferred Height", prefText(pref.height));
  row("Education", prefText(pref.education));
  row("Profession", prefText(pref.profession));
  row("Country", prefText(pref.country));
  row("City", prefText(pref.city));
  row("Marital Status", prefText(pref.maritalStatus));
  row("Residence", prefText(pref.residenceStatus));
  row("Family Setup", prefText(pref.familySetup));
  row("Sect", prefText(pref.sect));
  row("Relocation", prefText(pref.relocation));
  row("Income", prefText(pref.income));
  note("Other Expectations", pref.notes || profile.requirements);

  section("References");
  refs.forEach((r, index) => {
    row(`Reference ${index + 1}`, `${r.name || "-"}${r.isMember ? ` | Anjuman Member${r.memberNo ? ` ${r.memberNo}` : ""}` : " | Non-member"}`);
    row("Profession", r.profession);
    row("Mobile", r.phone);
    row("City / Address", [r.city, r.address].filter(Boolean).join(" | "));
  });
  if (!refs.length) row("References", "Not recorded");

  section("Office record");
  row("Profile Status", profile.status);
  row("Payment Status", profile.paymentStatus);
  row("CNIC compared", ["identity_checked", "committee_verified"].includes(String(profile.verificationStatus)) ? "Yes" : "No");
  row("Profile & Match Readiness", `${profile.profileCompleteness || 0}%`);
  row("Private Matching", profile.showOnPortal ? "Enabled" : "Disabled");
  row("Photo Privacy", privacy.photoVisibility);
  row("Contact Privacy", privacy.contactVisibility);
  row("Application Source", profile.applicationSource);
  note("Admin / Manager Note", profile.adminNote);

  return rows;
}

function pageContent(profile: MatrimonialPdfProfile, pageRows: ReturnType<typeof buildRows>, pageNo: number, totalPages: number,statement=false) {
  const commands: string[] = [];
  commands.push(`${GREEN} rg 0 758 595 84 re f`);
  commands.push(`${GOLD} rg 0 754 595 4 re f`);
  commands.push(text("F2", 19, 42, 807, "ANJUMAN-E-ARAIAN FAISALABAD", "1 1 1"));
  commands.push(text("F2", 12, 42, 788, statement?"MATRIMONIAL HELP DESK | FEE STATEMENT":"CONFIDENTIAL MATRIMONIAL CANDIDATE FILE", "0.90 0.76 0.38"));
  commands.push(text("F1", 10.5, 42, 769, `${profile.profileCode || profileCode(profile.id)} | ${statement?"Private applicant copy":"Authorized internal record"}`, "0.88 0.92 0.89"));
  commands.push(text("F1", 10.5, 490, 769, `Page ${pageNo}/${totalPages}`, "0.88 0.92 0.89"));

  let y = 725;
  for (const item of pageRows) {
    if (item.kind === "section") {
      y -= 8;
      commands.push(`${GOLD} RG 1.2 w 42 ${y - 5} m 553 ${y - 5} l S`);
      commands.push(text("F2", 15, 42, y + 5, item.value || "" , GREEN));
      y -= 28;
      continue;
    }
    if (item.kind === "row") {
      // GOV-03/14: every line of a long answer is printed (width-measured), never cut at 3 lines.
      const lines = rowLines(item.value);
      commands.push(text("F1", 11.5, 44, y, item.label || "", "0.30 0.34 0.31"));
      commands.push(text("F2", 12.5, 190, y, lines[0] || "-", GREEN));
      let yy = y - 16;
      for (const extra of lines.slice(1)) { commands.push(text("F2", 12.5, 190, yy, extra, GREEN)); yy -= 16; }
      y -= itemHeight(item);
      continue;
    }
    const lines = noteLines(item.value);
    commands.push(text("F2", 12.5, 44, y, item.label || "", GREEN));
    y -= 18;
    for (const line of lines) { commands.push(text("F1", 12.5, 58, y, line)); y -= 16; }
    y -= 8;
  }

  commands.push("0.92 0.94 0.92 rg 42 54 511 45 re f");
  commands.push(text("F2", 11.5, 52, 81, "PRIVATE - FOR THE FAMILY AND THE MATRIMONIAL OFFICE ONLY", GREEN));
  commands.push(text("F1", 11, 52, 64, "Name, numbers and references are not for public use.", "0.38 0.42 0.39"));
  commands.push(text("F1", 10, 42, 36, `Generated ${new Date().toLocaleString("en-PK")} | Anjuman-e-Araian Faisalabad`, "0.45 0.45 0.45"));
  return Buffer.from(commands.join("\n"), "latin1");
}

export function createMatrimonialProfilePdf(profile: MatrimonialPdfProfile): Buffer {
  return renderRows(profile,buildRows(profile),false);
}

// GOV-04/09. Only pass a case reference and ledger totals, never the office file.
export function feeStatementPdf(code:string,totals:{fee:number;paid:number;due:number}){
  const rows:ReturnType<typeof buildRows>=[
    {kind:"section",value:"Profile approved"},
    {kind:"row",label:"Service charge",value:"PKR "+totals.fee},
    {kind:"row",label:"Received",value:"PKR "+totals.paid},
    {kind:"row",label:"Balance due",value:"PKR "+totals.due},
    {kind:"section",value:"Payment instructions"},
    {kind:"row",label:"Next step",value:totals.due?"Sign in at anjumanearaian.org/matrimonial to review payment options. Settle the balance before normal case closure.":"No outstanding balance."},
    {kind:"row",label:"Important",value:"Do not repeat a payment under review. This statement is not a receipt."}
  ];
  return renderRows({profileCode:code},rows,true);
}
function renderRows(profile:MatrimonialPdfProfile,rows:ReturnType<typeof buildRows>,statement:boolean):Buffer{
  const pages: typeof rows[] = [];
  let current: typeof rows = [];
  let units = 0;
  for (const item of rows) {
    // Paginate by printed height so wrapped answers never overlap the confidentiality footer.
    const cost = itemHeight(item);
    if (current.length && units + cost > 600) { pages.push(current); current = []; units = 0; }
    current.push(item); units += cost;
  }
  if (current.length) pages.push(current);
  if (!pages.length) pages.push([]);

  const objects: Buffer[] = [];
  const pageObjectNumbers: number[] = [];
  const contentObjectNumbers: number[] = [];
  const fontRegular = 3 + pages.length * 2;
  const fontBold = fontRegular + 1;

  objects.push(Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1"));
  // Pages object is filled after page numbers are known.
  objects.push(Buffer.alloc(0));

  for (let i = 0; i < pages.length; i++) {
    const pageObj = 3 + i * 2;
    const contentObj = pageObj + 1;
    pageObjectNumbers.push(pageObj);
    contentObjectNumbers.push(contentObj);
    const stream = pageContent(profile, pages[i], i + 1, pages.length,statement);
    objects.push(Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentObj} 0 R >>`, "latin1"));
    objects.push(Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`, "latin1"), stream, Buffer.from("\nendstream", "latin1")]));
  }
  objects[1] = Buffer.from(`<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${pages.length} >>`, "latin1");
  objects.push(Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "latin1"));
  objects.push(Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>", "latin1"));

  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n%AAF-MATRIMONIAL\n", "latin1")];
  const offsets: number[] = [0];
  let size = parts[0].length;
  objects.forEach((body, index) => {
    offsets[index + 1] = size;
    const wrapped = Buffer.concat([Buffer.from(`${index + 1} 0 obj\n`, "latin1"), body, Buffer.from("\nendobj\n", "latin1")]);
    parts.push(wrapped); size += wrapped.length;
  });
  const xrefOffset = size;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  parts.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(parts);
}
