import { Member, educationLevels, occupations, structuredOptionForEdit } from "./memberStore";
import { fetchFinanceLedger, FinanceLedgerRow } from "./financeStore";
import logo from "../../imports/logo.png";
import { apiClient } from "./apiClient";
import type { MemberDocumentEvidence, DocumentEvent } from "../../../backend/lib/memberDocumentEvidence";
import { canonicalMembershipType, membershipLabel } from "./membershipCategory";
import { findFee } from "../../../backend/lib/membershipFees";
import { getSiteSettings } from "./settingsStore";

const MEMBERSHIP_LABELS: Record<string, string> = {
  ordinary: "Annual Membership",
  annual: "Annual Membership",
  life: "Lifetime Membership",
  lifetime: "Lifetime Membership",
  patron: "Patron Membership",
  overseas: "Overseas Annual Membership",
  overseas_life: "Overseas Lifetime Membership",
};

function membershipTypeLabel(value?: string | null) {
  // GOV-03/14: one label source; legacy spellings ("Ordinary Member", "Patron") are normalised.
  if (!value) return "Not specified";
  const code = canonicalMembershipType(value);
  // Official form wording ("Lifetime Membership" / "Annual Membership") is kept; only the lookup is normalised.
  return code ? (MEMBERSHIP_LABELS[code] || membershipLabel(code)) : (MEMBERSHIP_LABELS[String(value).trim().toLowerCase()] || String(value));
}

function membershipStandardFee(value?: string | null) {
  // GOV-04: the approved rupee fee; dollar fees are not printed as rupees.
  const fee = findFee(getSiteSettings().membershipTiers || [], value);
  return fee?.currency === "PKR" ? fee.amount : null;
}

function escapeHtml(value: unknown) {
  return String(value || "").replace(/[&<>'"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[c] || c));
}

async function findMembershipPayment(m: Member): Promise<FinanceLedgerRow | null> {
  try {
    const rows = await fetchFinanceLedger(m.memberNo || m.fullName || "", "all");
    const candidates = rows.filter((row) => {
      const sameMember = row.source==="ledger"&&(row.memberId===m.id||row.member?.id===m.id);
      const membershipLike = /membership|member|annual|life|lifetime|subscription/i.test(String(row.category || ""));
      return sameMember && row.direction === "credit" && row.status !== "void" && membershipLike;
    });
    return candidates.sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime())[0] || null;
  } catch {
    return null;
  }
}

export async function printMemberFormV2(m: Member) {
  const edu = structuredOptionForEdit(m.education, educationLevels);
  const occ = structuredOptionForEdit(m.occupation, occupations);
  const logoUrl = new URL(logo, window.location.origin).href;
  let evidence: MemberDocumentEvidence;
  try {
    evidence = await apiClient<MemberDocumentEvidence>(`/members/${m.id}/document-evidence`);
  } catch {
    alert("The official audit record could not be loaded. Refresh the registry and try again.");
    return;
  }
  if (evidence.status !== m.status || evidence.paymentStatus !== m.paymentStatus || new Date(evidence.updatedAt).getTime() !== new Date(m.updatedAt).getTime()) {
    alert("The membership record changed. Refresh the registry before printing.");
    return;
  }
  const recorded = evidence.paymentStatus === "recorded";
  // Recorded is an administrative historical classification, never a new finance transaction.
  const payment = recorded ? null : await findMembershipPayment(m);
  const membershipLabel = membershipTypeLabel(m.membershipType);
  const money = (value?: number | null) => value == null ? "—" : `Rs. ${Number(value).toLocaleString("en-PK")}`;
  const paymentNo = recorded ? "No new receipt issued" : payment?.receiptNo || payment?.transactionNo || "Not linked";
  const paymentAmount = recorded ? "No new revenue posted" : payment ? money(payment.amount) : "No linked posted receipt";
  const receivedBy = recorded ? "Historical administrative record" : payment ? [payment.handledByName || payment.issuedByName, payment.handledByRole || payment.issuedByRole].filter(Boolean).join(" · ") : "________________";
  const paymentDate = payment?.transactionDate ? new Date(payment.transactionDate).toLocaleDateString("en-PK") : "—";
  const approvedDate = m.approvedAt ? new Date(m.approvedAt).toLocaleDateString("en-PK") : "Pending";
  const generated = new Date().toLocaleString("en-PK");
  const developerName = "Muhammad Atif Naseem";
  const developerPhone = "0300-7600037";
  const website = "www.anjumanearaian.org";
  const generalSecretary = "Dr. Mian Saqib Rehman";
  const president = "Dr. Ahsan-ul-Haq";
  const photo = m.photoUrl ? `<img src="${escapeHtml(m.photoUrl)}" class="photo" />` : `<div class="photo placeholder">Fresh Photograph<br><small>Passport style</small></div>`;
  const organization = [m.institutionName, m.businessName].filter(Boolean).join(" · ");
  const referrer = m.referrerMember ? [m.referrerMember.fullName, m.referrerMember.memberNo].filter(Boolean).join(" · ") : "Not provided";
  const communityCell = m.memberCell === "women" ? "Women's Cell" : "Men's Cell";
  const additionalCount = Array.isArray(m.additionalPhotos) ? m.additionalPhotos.length : 0;
  const documentStatus = [
    `Photo ${m.photoUrl ? "✓" : "Missing"}`,
    `CNIC Front ${m.cnicFrontUrl ? "✓" : "Missing"}`,
    `CNIC Back ${m.cnicBackUrl ? "✓" : "Missing"}`,
    `Payment Proof ${m.paymentProofUrl ? "✓" : "Missing"}`,
    `Additional ${additionalCount}`,
  ].join(" · ");
  const undertaking = `میں اقرار کرتا/کرتی ہوں کہ میں مسلمان ہوں، اللہ تعالیٰ کی وحدانیت اور حضرت محمد ﷺ کو اللہ تعالیٰ کا آخری نبی و رسول مانتا/مانتی ہوں۔ میں انجمنِ آرائیاں فیصل آباد کے دستور، مقاصد، قواعد و ضوابط اور مجاز فیصلوں کی پابندی اور برادری کی فلاح، اتحاد، تعلیم، سماجی خدمت اور باہمی احترام کے لیے ذمہ داری سے کام کرنے کا عہد کرتا/کرتی ہوں۔ میں انجمن کے نام، عہدے، ریکارڈ، مالی وسائل، سہولیات یا کسی کمیٹی/ذمہ داری کو ذاتی، کاروباری، گروہی یا سیاسی مقصد کے لیے استعمال نہیں کروں گا/گی اور اپنی سیاسی وابستگی کو انجمن کے غیر سیاسی کردار، مالی معاملات یا داخلی نظم پر اثر انداز نہیں ہونے دوں گا/گی۔ دستور و قواعد کی خلاف ورزی یا اختیارات کے غلط استعمال کی صورت میں مجاز باڈی مقررہ طریقۂ کار کے مطابق ذمہ داری ختم، رکنیت معطل یا منسوخ کر سکتی ہے۔`;
  const field = (label: string, value?: string | null, cls = "") => `<div class="field ${cls}"><span>${escapeHtml(label)}</span><b>${escapeHtml(value || "—")}</b></div>`;

  const makePage = (copyLabel: string, officeRecord: boolean) => `<section class="sheet" data-copy="${officeRecord ? "office" : "member"}">
    <div class="copytag">${escapeHtml(copyLabel)}</div>
    <div class="header">
      <img class="logo" src="${logoUrl}">
      <div class="brand">
        <div class="eng">Anjuman-e-Araian Faisalabad</div>
        <div class="urdu-title">انجمن آرائیاں فیصل آباد</div>
        <div class="ribbon">MEMBERSHIP FORM</div>
      </div>
      ${photo}
    </div>
    <div class="meta">${field("Registration / Member No.", m.memberNo)}${field("Membership Type", membershipLabel)}${field("Status", String(m.status || "").replace(/_/g, " "))}${field("Approved On", approvedDate)}</div>
    <div class="section-title">Member Information</div>
    <div class="grid">${field("Name / نام", m.fullName, "wide")}${field("Father / Husband", m.fatherName, "wide")}${field("CNIC", m.cnic)}${field("Date of Birth", m.dob)}${field("Gender", m.gender)}${field("Blood Group", m.bloodGroup)}${field("Education", [edu.base, edu.detail].filter(Boolean).join(" · "), "wide")}${field("Profession / Designation", [occ.base, m.designation].filter(Boolean).join(" · "), "wide")}${field("Mobile", m.phone)}${field("WhatsApp", m.whatsapp)}${field("Email", m.email, "wide")}${field("City / Area", [m.city, m.localArea].filter(Boolean).join(" · "), "wide")}${field("Address", m.address, "full")}</div>
    <div class="declaration"><div class="declabel">اقرار و حلفیہ بیان<br><span>DECLARATION & UNDERTAKING</span></div><div class="decltext">${escapeHtml(undertaking)}</div></div>
    <div class="payment-title">Membership & Payment Record</div>
    <div class="paygrid">${field("Receipt / Slip No.", paymentNo)}${field("Linked receipt amount", paymentAmount)}${field("Payment Date", paymentDate)}${field("Payment Status", m.paymentStatus)}${field("Received By", receivedBy, "wide")}${field(recorded ? "Membership record" : "Payment Head", recorded ? "Existing member - recorded historical membership; not new enrollment" : membershipLabel, "wide")}</div>
    ${officeRecord ? `<div class="office-verify"><div><span>Community Cell</span><b>${escapeHtml(communityCell)}</b></div><div><span>Organization / Business</span><b>${escapeHtml(organization || "Not provided")}</b></div><div><span>Referrer</span><b>${escapeHtml(referrer)}</b></div><div class="docs"><span>Document Checklist</span><b>${escapeHtml(documentStatus)}</b></div></div>` : ""}
    <div class="copy-note">${officeRecord ? `<b>Office Record Reference:</b> Internal Form Serial ${escapeHtml(m.formNo || "—")}. Retain this copy after document review, ${recorded ? "historical administrative confirmation" : "payment verification"} and signatures.` : `Member copy. Valid subject to the Constitution, rules and current membership status of Anjuman-e-Araian Faisalabad.`}</div>
    <div class="signature-title">Signatures & Authorization</div>
    <div class="signatures">
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><b>Member Signature</b><small>Signature / thumb impression</small></div>
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><b>${recorded ? "Historical record confirmed" : "Payment Received By"}</b><small>${recorded ? "Administrative confirmation; see audit annex" : "Name, signature & stamp"}</small></div>
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><b>${escapeHtml(generalSecretary)}</b><small>General Secretary · Signature & Stamp</small></div>
      <div class="signature-box"><div class="signature-space"></div><div class="signature-line"></div><b>${escapeHtml(president)}</b><small>President · Signature & Stamp</small></div>
    </div>
    <div class="footer"><div class="footer-left"><b>${escapeHtml(website)}</b><span>Registration No. ${escapeHtml(m.memberNo || "—")} · Internal Serial ${escapeHtml(m.formNo || "—")}</span></div><div class="dev">Prepared by: <b>${escapeHtml(developerName)}</b> · System Developer · ${escapeHtml(developerPhone)}<span>Generated: ${escapeHtml(generated)}</span></div></div>
  </section>`;

  // The annex stays with the protected office copy; raw reasons are not put on the member-facing copy.
  // A printed copy alone is not tamper-proof: the authenticated audit trail is authoritative.
  const eventRows = (name: string, event: DocumentEvent | null) => event
    ? `<h3>${escapeHtml(name)}</h3><dl><dt>Audit reference</dt><dd>${escapeHtml(event.id)}</dd><dt>Recorded by</dt><dd>${escapeHtml([event.actorName,event.actorRole].filter(Boolean).join(" / ") || "Not on file")}</dd><dt>Recorded at (UTC)</dt><dd>${escapeHtml(event.createdAt)}</dd><dt>Recorded reason</dt><dd>${escapeHtml(evidence.restrictedDetails ? "Restricted to Super Admin" : event.reason || "No separate reason recorded")}</dd></dl>`
    : `<h3>${escapeHtml(name)}</h3><p>Individual audit event not on file. No actor, date or reason has been inferred.</p>`;
  const annex = `<section class="sheet evidence-sheet" data-copy="annex"><div class="header"><img class="logo" src="${logoUrl}"><div class="brand"><div class="eng">Anjuman-e-Araian Faisalabad</div><div class="ribbon">OFFICIAL OFFICE RECORD - AUDIT ANNEX</div></div></div><h2>Administrative record</h2><p>Member No. ${escapeHtml(m.memberNo)} / Form No. ${escapeHtml(m.formNo || "Not recorded")}</p><p>Current status: ${escapeHtml(evidence.status)} / Payment: ${escapeHtml(evidence.paymentStatus)}</p>${recorded ? '<p><b>Existing member: historical membership payment recorded. Not a new enrollment. No new receipt or revenue.</b></p>' + eventRows("Historical payment confirmation",evidence.historical) : ""}${evidence.status==="approved" ? eventRows("Administrative approval",evidence.approval) : ""}<p>Compare the audit references with the protected system record. This print is not a digitally signed receipt or certificate. The system audit trail is authoritative.</p><p>Generated: ${escapeHtml(generated)}</p></section>`;
  const hasAnnex = Boolean(recorded || evidence.status === "approved");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(m.memberNo || m.formNo)} - Membership Form</title><style>
    @page{size:A4 portrait;margin:7mm}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#edf0ed;font-family:Arial,"Segoe UI",sans-serif;color:#202722}
    .sheet{position:relative;width:196mm;height:283mm;margin:0 auto 10mm;background:white;border:1.4px solid #243b2f;border-top:7px solid #174e32;padding:7mm 9mm 20mm;overflow:hidden;page-break-after:always;break-after:page}.sheet:last-of-type{page-break-after:auto;break-after:auto}
    .copytag{position:absolute;right:9mm;top:4mm;border:1px solid #d6c486;background:#fff9e9;color:#66521e;padding:3px 9px;border-radius:20px;font-size:8px;font-weight:800;letter-spacing:.08em}
    .header{display:grid;grid-template-columns:28mm 1fr 29mm;align-items:center;gap:5mm;height:36mm}.logo{width:25mm;height:25mm;object-fit:contain}.brand{text-align:center}.eng{font-family:Georgia,"Times New Roman",serif;font-size:22px;line-height:1;color:#173e2c;font-weight:800}.urdu-title{font-family:"Noto Nastaliq Urdu","Noto Naskh Arabic",Tahoma,Arial,sans-serif;direction:rtl;color:#a3242d;font-size:21px;font-weight:800;line-height:1.35;margin-top:1px}.ribbon{display:inline-block;margin-top:2px;padding:2px 20px;border-top:2px solid #c7a249;border-bottom:2px solid #c7a249;color:#1c392a;font-family:Georgia,"Times New Roman",serif;font-size:10px;font-weight:800;letter-spacing:.08em}.photo{width:28mm;height:35mm;object-fit:cover;border:1.2px solid #3e4742;background:#fafafa}.placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-size:8px;color:#666;line-height:1.45}.placeholder small{font-size:7px}
    .meta{display:grid;grid-template-columns:1.35fr 1.15fr .8fr 1fr;gap:4mm;border-top:1px solid #d2bb67;border-bottom:1px solid #d2bb67;background:#fffdf7;padding:1.8mm 2.5mm;margin:1.5mm 0 3mm}.section-title,.payment-title,.signature-title{font-size:8.6px;text-transform:uppercase;letter-spacing:.12em;font-weight:800;color:#174e32;border-bottom:1px solid #d9dfdb;padding-bottom:1.2mm;margin-bottom:1mm}.payment-title{margin-top:3mm}.signature-title{margin-top:2.3mm}
    .grid,.paygrid{display:grid;grid-template-columns:repeat(4,1fr);gap:.5mm 4.5mm}.field{min-height:9mm;border-bottom:1px solid #aeb8b2;padding:1.2mm .5mm .7mm}.field span{display:block;font-size:6.3px;color:#5d665f;text-transform:uppercase;letter-spacing:.03em}.field b{display:block;font-size:8.2px;color:#202a24;margin-top:.6mm;word-break:break-word;line-height:1.22}.wide{grid-column:span 2}.full{grid-column:span 4}
    .declaration{margin-top:3.5mm;border:1px solid #4a544e;display:grid;grid-template-columns:34mm 1fr;min-height:37mm}.declabel{background:#174e32;color:white;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:3mm;font-family:"Noto Nastaliq Urdu","Noto Naskh Arabic",Tahoma,Arial,sans-serif;font-size:10px;font-weight:800;line-height:1.65}.declabel span{font-family:Arial,"Segoe UI",sans-serif;font-size:6.5px;letter-spacing:.07em}.decltext{font-family:"Noto Nastaliq Urdu","Noto Naskh Arabic",Tahoma,Arial,sans-serif;direction:rtl;unicode-bidi:plaintext;text-align:right;padding:3mm 4mm;font-size:9.1px;line-height:1.82;word-spacing:.06em;color:#26332c}
    .paygrid{background:#fbf8ef;border:1px solid #d8c68b;padding:1.1mm 2.5mm}.paygrid .field{min-height:8.2mm}.office-verify{display:grid;grid-template-columns:.7fr 1.25fr 1.15fr;gap:2mm 4mm;margin-top:2mm;padding:1.4mm 2.2mm;border:1px solid #dbe4de;background:#f8fbf9}.office-verify>div{min-width:0}.office-verify .docs{grid-column:1/-1;border-top:1px solid #e4e9e6;padding-top:1mm}.office-verify span{display:block;font-size:5.7px;text-transform:uppercase;color:#68736c;letter-spacing:.03em}.office-verify b{display:block;font-size:6.8px;color:#26372e;margin-top:.4mm;line-height:1.3;word-break:break-word}.copy-note{margin-top:1.8mm;padding:1.4mm 2.5mm;border-left:3px solid #c7a249;background:#fafbf9;font-size:6.6px;line-height:1.4;color:#536159}
    .signatures{display:grid;grid-template-columns:repeat(4,1fr);gap:5mm;text-align:center;align-items:end}.signature-box{min-width:0}.signature-space{height:8mm}.signature-line{border-bottom:1px solid #53655a;margin:0 1.5mm 1.2mm}.signature-box b{display:block;font-size:7.3px;color:#25372d;line-height:1.25;min-height:3.5mm}.signature-box small{display:block;font-size:5.8px;color:#6e766f;margin-top:.5mm;line-height:1.25;min-height:3.5mm}
    .evidence-sheet{font-size:11px;line-height:1.6;overflow-wrap:anywhere}.evidence-sheet h2{font-size:16px;color:#174e32}.evidence-sheet h3{font-size:13px;color:#174e32;border-bottom:1px solid #d9dfdb}.evidence-sheet dl{display:grid;grid-template-columns:38mm 1fr;gap:2mm 4mm;margin:3mm 0}.evidence-sheet dt{font-weight:bold}.evidence-sheet dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.footer{position:absolute;left:9mm;right:9mm;bottom:4.5mm;border-top:1px solid #d1d8d3;padding-top:1.8mm;display:grid;grid-template-columns:1fr 1.3fr;gap:5mm;align-items:end;font-size:6.5px;color:#58645d;background:#fff}.footer-left{display:grid;gap:.6mm}.footer-left b{color:#174e32;font-size:7.6px}.footer-left span{font-size:6px}.dev{text-align:right;line-height:1.35}.dev b{color:#174e32}.dev span{display:block;font-size:5.9px;margin-top:.5mm}
    .print-bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;background:#174e32;color:white;padding:10px 12px;margin-bottom:10mm;font-size:14px}
    .print-bar label{font-weight:700}.print-bar select,.print-bar button{font-size:15px;min-height:42px;border-radius:8px;padding:6px 12px;border:1px solid #d6c486}
    .print-bar button{background:#fff9e9;color:#174e32;font-weight:800;cursor:pointer}.print-bar button.primary{background:#d6c486;color:#13311f}.print-bar small{flex-basis:100%;text-align:center;opacity:.85;font-size:12px}
    body.only-member .sheet:not([data-copy="member"]),body.only-office .sheet:not([data-copy="office"]),body.office-annex .sheet[data-copy="member"],body.both .sheet[data-copy="annex"]{display:none}
    body.only-member .sheet:not([data-copy="member"])+.sheet{margin-top:0}
    .sheet.last-visible{page-break-after:auto;break-after:auto}
    @media print{html,body{background:white}.print-bar{display:none}.sheet{margin:0}.sheet+.sheet{margin-top:0}}
  </style></head><body class="all">
    <div class="print-bar" role="toolbar" aria-label="Print or save options">
      <label for="copy-choice">Pages:</label>
      <select id="copy-choice">
        <option value="all">Everything (${hasAnnex ? "3" : "2"} pages)</option>
        <option value="both">Membership + Office copy (2 pages)</option>
        <option value="only-member">Membership copy only (1 page) — for the member</option>
        <option value="only-office">Office record copy only (1 page)</option>
        ${hasAnnex ? '<option value="office-annex">Office copy + evidence annex (2 pages)</option>' : ""}
      </select>
      <button type="button" id="do-print" class="primary">Print</button>
      <button type="button" id="do-pdf">Save as PDF</button>
      <button type="button" id="do-close">Close</button>
      <small>Save as PDF: in the print window choose “Save as PDF” (or “Microsoft Print to PDF”) as the printer. Only the pages you selected are included.</small>
    </div>
    ${makePage("MEMBERSHIP COPY", false)}${makePage("OFFICE RECORD COPY", true)}${hasAnnex ? annex : ""}</body></html>`;

  const w = window.open("", "_blank", "width=950,height=1150");
  if (!w) { alert("Please allow pop-ups to print the membership document."); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
  wirePrintOptions(w);
}

// GOV-03/14: choose which copies to print or save as PDF. Handlers are attached from this page
// (inline scripts in the pop-up would be blocked by the site's Content Security Policy).
export function wirePrintOptions(w: Window) {
  const d = w.document;
  if (!d || typeof d.getElementById !== "function") return; // headless/test windows: page stays fully printable
  const choice = d.getElementById("copy-choice") as HTMLSelectElement | null;
  if (!choice) return;
  const apply = () => {
    d.body.className = choice.value;
    const visible = Array.from(d.querySelectorAll<HTMLElement>(".sheet")).filter((el) => w.getComputedStyle(el).display !== "none");
    d.querySelectorAll(".sheet").forEach((el) => el.classList.remove("last-visible"));
    visible[visible.length - 1]?.classList.add("last-visible");
  };
  const print = () => { apply(); w.focus(); w.print(); };
  choice.addEventListener("change", apply);
  d.getElementById("do-print")?.addEventListener("click", print);
  d.getElementById("do-pdf")?.addEventListener("click", print);
  d.getElementById("do-close")?.addEventListener("click", () => w.close());
  apply();
}
