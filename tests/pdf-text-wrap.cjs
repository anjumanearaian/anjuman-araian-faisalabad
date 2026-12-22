// GOV-03/14: long values in generated PDFs wrap onto extra lines — nothing is cut or runs off the page.
// Builds real PDFs from synthetic data, then measures every printed text line against the page width.
const assert = require("node:assert/strict");
const esbuild = require("esbuild");

const load = (entry) => {
  const mod = { exports: {} };
  const code = esbuild.buildSync({ entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
  new Function("module", "exports", "require", code)(mod, mod.exports, require);
  return mod.exports;
};
const { textWidth, wrapPdfText } = load("backend/lib/pdfText.ts");
const { createFinanceDocumentPdf } = load("backend/lib/financeDocumentPdf.ts");
const { createReceiptPdf } = load("backend/lib/receiptPdf.ts");
const { createApplicationPacketPdf } = load("backend/lib/applicationPacketPdf.ts");
const { createMatrimonialProfilePdf } = load("backend/lib/matrimonialPdf.ts");

// Helper behaviour.
assert.ok(Math.abs(textWidth("Hello", 10) - 22.78) < 0.01, "AFM widths");
const long = "Already Payment Rev Cash Thought (Dr Khalid Shouq In Regency Executive Marquee) for executive contribution 2026 received in full";
const lines = wrapPdfText(long, 10.5, 352, "bold");
assert.ok(lines.length >= 2, "long remark wraps");
assert.equal(lines.join(" "), long, "no word is lost when wrapping");
for (const l of lines) assert.ok(textWidth(l, 10.5, "bold") <= 352, "each line fits");
assert.deepEqual(wrapPdfText("", 10, 100), [""]);
const broken = wrapPdfText("X".repeat(200), 10, 100, "regular", 50);
assert.ok(broken.every(l => textWidth(l, 10) <= 100) && broken.join("") === "X".repeat(200), "very long words break safely");
const capped = wrapPdfText(long.repeat(20), 10, 200, "regular", 3);
assert.equal(capped.length, 3); assert.ok(capped[2].endsWith("..."), "only a capped overflow shows an ellipsis");

// Extract "size Tf x y Td (text) Tj" commands from uncompressed page streams and measure them.
function textOps(pdf) {
  const s = pdf.toString("latin1");
  const ops = [];
  const re = /\/(F1|F2) ([\d.]+) Tf (?:[\d.\s]+rg )?(?:1 0 0 1 )?([\d.]+) ([\d.-]+) T[dm] \(((?:\\.|[^\\)])*)\) Tj/g;
  let m;
  while ((m = re.exec(s))) ops.push({ font: m[1] === "F2" ? "bold" : "regular", size: +m[2], x: +m[3], y: +m[4], text: m[5].replace(/\\([\\()])/g, "$1") });
  return ops;
}
function assertInside(pdf, name, right = 560) {
  const ops = textOps(pdf);
  assert.ok(ops.length > 5, name + ": text found");
  for (const o of ops) {
    const end = o.x + textWidth(o.text, o.size, o.font);
    assert.ok(end <= right, `${name}: "${o.text.slice(0, 40)}" ends at ${end.toFixed(1)}pt (limit ${right})`);
    assert.ok(o.y > 30, `${name}: text below the bottom margin`);
  }
  assert.ok(pdf.toString("latin1").startsWith("%PDF-") && pdf.toString("latin1").trimEnd().endsWith("%%EOF"), name + ": valid PDF envelope");
  return ops;
}

const finance = createFinanceDocumentPdf({
  serialNo: 42, transactionNo: "TXN-2026-000042", type: "revenue", direction: "credit", partyName: "Mian Naeem Iqbal",
  category: "Executive Committee Annual Contribution", amount: 12000, paymentMethod: "Cash", cashBookNo: "Cash", receiptNo: "RCPT-2026-000042",
  description: long + " (paid at the meeting; second instalment noted separately)", handledByName: "anjumanearaianfsd@gmail.com", handledByRole: "super_admin",
  issuedByName: "anjumanearaianfsd@gmail.com", issuedByRole: "super_admin", status: "posted", transactionDate: "2026-09-10", member: { memberNo: "AAF0009", fullName: "Mian Naeem Iqbal" },
});
const fOps = assertInside(finance, "finance receipt");
const printed = fOps.filter(o => o.x === 190).map(o => o.text).join(" ");
assert.ok(printed.includes("Regency Executive Marquee) for executive contribution"), "the full remark is printed across lines");
assert.ok(printed.includes("second instalment noted separately)"), "end of the remark is printed");

assertInside(createReceiptPdf({ receiptNo: "RCPT-1", date: new Date("2026-09-10"), payerName: "Mian Muhammad Ashraf Qadri Senior Executive Member Faisalabad Chapter", memberNo: "ARA-2026-00035", itemName: "Life Membership Fee — " + long, amount: 3000, paymentStatus: "Verified", reference: "membership:" + "x".repeat(90) }), "membership receipt");

const rows = [["Remarks", long.repeat(3)], ["Address", "House 12, Street 4, " + long], ...Array.from({ length: 40 }, (_, i) => ["Field " + i, i % 5 ? "short" : long])];
const packet = createApplicationPacketPdf({ title: "MEMBERSHIP APPLICATION PACKET", reference: "ARA-2026-00062", status: "approved", rows });
const pOps = assertInside(packet, "application packet");
assert.ok((packet.toString("latin1").match(/\/Type \/Page\b/g) || []).length >= 2, "long packets continue on further pages");
assert.ok(pOps.some(o => o.text.includes("received in full")), "packet keeps the end of long answers");

const mat = createMatrimonialProfilePdf({ id: "11111111-2222-3333-4444-555555555555", name: "Synthetic Candidate", gender: "male", age: 30, city: "Faisalabad", education: "MSc", profession: "Engineer",
  familyBackground: long.repeat(4), requirements: long.repeat(3), contact: "-", status: "approved", paymentStatus: "verified", profileData: { about: long.repeat(5) }, preferenceData: {}, privacyData: {} });
assertInside(mat, "matrimonial file");

console.log("PASS: width-measured wrapping, no lost words, safe long-word breaks, and finance/receipt/packet/matrimonial PDFs keep every line inside the page.");
