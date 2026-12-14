// GOV-09/11: local synthetic renderer smoke test; no database, network, or personal data.
const assert=require("node:assert/strict");
const {officePdfHtml}=require("../backend/dist/lib/officePdfHtml.js");
const {renderOfficeUnicodePdf}=require("../backend/dist/lib/officeUnicodePdf.js");
const {renderOfficeUnicodeDocx}=require("../backend/dist/lib/officeUnicodeDocx.js");
(async()=>{
 const pdfRenderer=process.env.AEA_WEASYPRINT_PATH,wordRenderer=process.env.AEA_LIBREOFFICE_PATH;
 if(!pdfRenderer||!wordRenderer)throw Error("Approved local PDF and Word renderer paths required.");
 const html=officePdfHtml("Synthetic QA","Office document test",[
  {kind:"section",value:"Test record / آزمائشی ریکارڈ"},
  {kind:"row",label:"Reference",value:"SYNTHETIC-001"},
  {kind:"row",label:"Urdu",value:"یہ صرف آزمائشی دستاویز ہے۔"},
  {kind:"row",label:"Escaped data",value:"<img src=x> & sample"},
  {kind:"annexure",value:"Annexure / ضمیمہ"},
  {kind:"line",label:"Review signature / دستخط"}
 ],"Synthetic test only. No personal information.");
 try{
  delete process.env.AEA_WEASYPRINT_PATH;delete process.env.AEA_LIBREOFFICE_PATH;
  await assert.rejects(renderOfficeUnicodePdf(html),e=>e.status===503);
  await assert.rejects(renderOfficeUnicodeDocx(html),e=>e.status===503);
 }finally{
  process.env.AEA_WEASYPRINT_PATH=pdfRenderer;process.env.AEA_LIBREOFFICE_PATH=wordRenderer;
 }
 await assert.rejects(renderOfficeUnicodePdf("x".repeat(2*1024*1024+1)),e=>e.status===413);
 await assert.rejects(renderOfficeUnicodeDocx("x".repeat(2*1024*1024+1)),e=>e.status===413);
 const pdf=await renderOfficeUnicodePdf(html),docx=await renderOfficeUnicodeDocx(html);
 assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
 assert.equal(docx.subarray(0,4).toString("hex"),"504b0304");
 console.log("6 synthetic document renderer assertions passed; PDF bytes="+pdf.length+", DOCX bytes="+docx.length);
})().catch(e=>{console.error(e.message);process.exitCode=1});
