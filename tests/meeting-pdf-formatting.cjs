// GOV-03/14: meeting notice/agenda/minutes print formatted on the letterhead — no ** stars, no cut-off text, no "?" for curly quotes.
const fs = require("fs"), path = require("path"), assert = require("assert"), zlib = require("zlib"), esbuild = require("esbuild");
const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, "../backend/lib/meetingDocumentPdf.ts")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
const m = { exports: {} }; new Function("module", "exports", "require", code)(m, m.exports, require); const P = m.exports;

const runs = P.inlineRuns("**Meeting Date:** 15 December 2026");
assert.deepStrictEqual(runs.map((r) => [r.text, r.bold]), [["Meeting Date:", true], [" 15 December 2026", false]]);
assert.strictEqual(P.plainText("Association’s “record” – ok…"), `Association's "record" - ok...`);

const long = Array.from({ length: 160 }, (_, i) => `Line ${i + 1} of a very long paragraph of minutes that must continue on the next page instead of being cut.`).join(" ");
const minutes = `# MINUTES OF THE EXECUTIVE COMMITTEE MEETING\n\n**Meeting Date:** 15 December 2026\n\n## Agenda Item No. 1\n\n- Online membership registration.\n- Digital membership cards.\n\n1. Dr. Yasin\n2. Dr. M. Javed Akhter\n\n${long}`;
const agenda = "1. Website Development and Progress Review :\n   Review of the current development status.\n2. Official YouTube Channel :\n   Discussion regarding the channel.";
const data = { id: "t", title: "Executive Council Meeting", date: "2026-12-15", time: "16:00", venue: "Residence of Mian Mansoor Ali, Senior Vice President, Adjacent to Ashraf Sweet, Jaranwala Road, Abdullahpur, Faisalabad.", organization: { name: "Executive Council / Cabinet" }, notice: "OFFICIAL NOTICE\n\n**Important Instructions**\n\nAttendance is restricted.", agenda, minutes, attendance: [] };

const textOf = (buf) => {
  const s = buf.toString("latin1"); let out = "";
  const re = /stream\r?\n([\s\S]*?)endstream/g; let x;
  while ((x = re.exec(s))) { let b = Buffer.from(x[1], "latin1"); try { b = zlib.inflateSync(b); } catch {} out += b.toString("latin1"); }
  return out;
};
for (const type of ["notice", "agenda", "minutes", "package"]) {
  const pdf = P.createMeetingDocumentPdf(data, type);
  assert.ok(pdf.slice(0, 5).toString() === "%PDF-", type + " is a PDF");
  const t = textOf(pdf);
  assert.ok(!t.includes("**"), type + ": no ** printed");
  assert.ok(!/\(#+ /.test(t), type + ": no # printed");
  // every text line stays inside the page (x 0..595, y >= bottom margin area)
  for (const mm of t.matchAll(/BT \/F[12] ([\d.]+) Tf ([\d.-]+) ([\d.-]+) Td \(((?:\\.|[^\\)])*)\) Tj ET/g)) {
    const y = Number(mm[3]); assert.ok(y >= 40 && y <= 820, `${type}: text inside the page (y=${y})`);
  }
}
const minutesPdf = textOf(P.createMeetingDocumentPdf(data, "minutes"));
assert.ok(minutesPdf.includes("Line 160 of a very long"), "the end of a long paragraph is printed (not cut off)");
assert.match(minutesPdf, /\/F2 [\d.]+ Tf [\d.]+ [\d.]+ Td \(Meeting Date:\)/, "bold label printed in bold font");
const agendaPdf = textOf(P.createMeetingDocumentPdf(data, "agenda"));
assert.ok(!/Td \(3\.\)/.test(agendaPdf), "agenda descriptions are not turned into extra numbered items");
const notice = textOf(P.createMeetingDocumentPdf(data, "notice"));
assert.ok(!notice.includes("(Attendance)"), "no empty attendance row on a notice");
const src = fs.readFileSync(path.join(__dirname, "../backend/lib/meetingDocumentPdf.ts"), "utf8");
assert.match(src, /\/Encoding \/WinAnsiEncoding/);
// Name lists print in columns: 15 short names → 3 columns (rows start at 3 different x positions)
const names = ["Dr. M. Ahsanul Haq","Mian Naeem Iqbal","Dr. Mian Saqib Rehman","Mian Muneer Ahmed","Dr. Yasin","Dr. M. Javed Akhter","Mian Tahir Saleem","Muhammad Atif Naseem","Mian Muhammad Idrees","Mian Nadeem Maqbool","Mian Waseem Maqbool","Mian Mansur Ali","Mian Imtiaz Ahmed","Mian Khurram Shahzad, Advocate","Mian Zahid Khurshid"];
const gridPdf = textOf(P.createMeetingDocumentPdf({ ...data, minutes: "# Expo Committee\n\n" + names.map((n, i) => `${i + 1}. ${n}`).join("\n") + "\n\nEnd." }, "minutes"));
const xs = new Set([...gridPdf.matchAll(/Td \((\d+)\.\)/g)].map((mm) => mm.index).map((i) => Number(gridPdf.slice(0, i).match(/([\d.]+) [\d.]+ $/)?.[1])));
assert.strictEqual(xs.size, 3, "15 names in 3 columns");
for (const n of names) assert.ok(gridPdf.includes(`(${n})`), n + " printed in full");
console.log("meeting-pdf-formatting: ok");
