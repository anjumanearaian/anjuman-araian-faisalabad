import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
import vm from "node:vm";
const require=createRequire(import.meta.url);
const {qrMatrix,verificationQrSvg}=require("../backend/dist/serverless/memberCardQr.js");
const url="https://anjumanearaian.org/members/verify/AAF-00001";
const matrix=qrMatrix(url);
assert.equal(matrix.length,37);
assert.equal(createHash("sha256").update(matrix.flat().map(b=>b?"1":"0").join("")).digest("hex"),"2b063d98b27f6953727008f7d40ab01343e956380a483257b6634c44a1694b66","Independent Python QR encoder v5-L byte-mode mask-0 fixture");
assert.match(verificationQrSvg(url),/viewBox="0 0 45 45"/);
assert.throws(()=>qrMatrix("a".repeat(107)));
// Use a synthetic database stub: CI must never require production credentials or contact a live database.
let archived=false, row=null, readCalls=0;
const fakePrisma={
  async $queryRaw(){return archived?[{id:"synthetic"}]:[];},
  member:{async findFirst(query){
    readCalls++;
    assert.equal(query.where.status,"approved");
    assert.equal(query.where.memberNo,"AAF-00001");
    assert.deepEqual(Object.keys(query.select).sort(),["status","address","phone","email","cnic","cnicFrontUrl","cnicBackUrl","paymentStatus","membershipBasis","memberNo","fullName","dob","showOnWeb","visibility","photoUrl","membershipType","occupation","designation","education","businessName","institutionName","organizationAssignments"].sort());
    return row;
  }},
  governanceRoleMaster:{async findMany(query){ return [{designation:"President",displayOrder:1},{designation:"Executive Member",displayOrder:16}].filter(r=>query.where.designation.in.includes(r.designation)); }}
};
const moduleExports={};
const compiled=fs.readFileSync("backend/dist/serverless/memberCard.js","utf8");
vm.runInNewContext(compiled,{exports:moduleExports,Buffer,URL,Date,require(name){
  if(name==="../lib/prisma")return {__esModule:true,default:fakePrisma};
  if(name==="../lib/membershipCompleteness")return require("../backend/dist/lib/membershipCompleteness.js");
  if(name==="../assets/anjumanLogo")return require("../backend/dist/assets/anjumanLogo.js");
  if(name==="./memberCardQr")return {verificationQrSvg};
  if(name==="../lib/membershipCategory")return require("../backend/dist/lib/membershipCategory.js");
  if(name==="../lib/membershipFeeSchedule")return {currentMembershipFees:async()=>[]};
  throw Error("Unexpected import: "+name);
}});
const {cardAllowed,adultDob,renderExecutiveCard,findPublicCard}=moduleExports;
assert.equal(adultDob("2010-01-01",new Date("2026-12-11")),false);
assert.equal(adultDob("2000-02-31"),false);
const requiredBasics={status:"approved",fullName:"Synthetic Member",address:"Synthetic street",phone:"03001234567",email:"synthetic@example.test",cnic:"12345-1234567-1",cnicFrontUrl:"/api/files/front",cnicBackUrl:"/api/files/back",paymentStatus:"verified"};
assert.equal(cardAllowed({...requiredBasics,memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:false,visibility:"private"}),false);
assert.equal(cardAllowed({...requiredBasics,memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:true}),true);
assert.equal(cardAllowed({...requiredBasics,memberNo:"AAF-00001",dob:"",showOnWeb:true}),false);
// AEA-068: approved historical basis qualifies with no payment value; standard pending does not.
assert.equal(cardAllowed({...requiredBasics,paymentStatus:"pending",membershipBasis:"historical",memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:true}),true);
assert.equal(cardAllowed({...requiredBasics,paymentStatus:"pending",membershipBasis:"standard",memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:true}),false);
assert.equal(cardAllowed({...requiredBasics,paymentStatus:"pending",membershipBasis:"historical",memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:false,visibility:"private"}),false);
const html=renderExecutiveCard({code:"AAF-00001",name:"Synthetic <script>alert(1)</script>",photo:"",membership:"Corporate Member",role:"President",designation:"Director",profession:"Consultant",education:"MBA",organization:"Synthetic Company",phone:"PRIVATE-SENTINEL",email:"PRIVATE-SENTINEL",cnic:"PRIVATE-SENTINEL",address:"PRIVATE-SENTINEL"});
assert.ok(html.includes("&lt;script&gt;"));
assert.ok(!html.includes("PRIVATE-SENTINEL"));
assert.ok(html.includes("noindex, follow")&&html.includes("og:title")&&html.includes("Download PNG card")&&html.includes("Download QR"));
assert.ok(html.includes('<html lang="en" dir="ltr">'));
assert.ok(html.includes('OFFICIAL DIGITAL MEMBERSHIP CARD'));
// GOV-03/14: heading = the post itself; with no post, the membership category. Never a generic "Executive".
assert.ok(html.includes("<h1>President</h1>"),"post holder's heading is the post");
const plainCard=renderExecutiveCard({code:"AAF-00002",name:"Plain Member",photo:"",membership:"Lifetime Member",role:"",designation:"Owner / Proprietor",profession:"Agriculture",education:"Matric",organization:"City Motors"});
assert.ok(plainCard.includes("<h1>Lifetime Member</h1>")&&!plainCard.includes("Executive"),"member without a post shows the category");
assert.ok(!plainCard.includes(">Anjuman Post<"),"no post row without an assignment");
const annualCard=renderExecutiveCard({code:"AAF-00003",name:"Annual Member",photo:"",membership:"Annual Member",role:"",designation:"",profession:"",education:"",organization:""});
assert.ok(annualCard.includes("<h1>Annual Member</h1>")&&!/ordinary/i.test(annualCard.replace("Annual Member","")),"annual category, never 'Ordinary'");
assert.ok(html.indexOf('class="placeholder"')<html.indexOf('class="identity-info"'));
assert.match(fs.readFileSync("public/member-executive-card.css","utf8"),/grid-template-columns:84px minmax\(0,1fr\)/);
assert.equal(await findPublicCard("invalid/code"),null);
assert.equal(readCalls,0);
archived=true;
assert.equal(await findPublicCard("AAF-00001"),null);
assert.equal(readCalls,0);
archived=false;
row={...requiredBasics,memberNo:"AAF-00001",dob:"1990-01-01",fullName:"Synthetic Member",showOnWeb:true,visibility:"public",membershipType:"Patron",occupation:"Consultant",designation:"Director",education:"MBA",businessName:"Synthetic Company",organizationAssignments:[{role:"Executive Member",rank:1},{role:"President",rank:5}],phone:"03001234567",email:"synthetic@example.test",address:"PRIVATE-SENTINEL",cnic:"12345-1234567-1"};
const result=await findPublicCard("AAF-00001");
assert.ok(result);
assert.equal(result.role,"President","Role Master order beats assignment rank");
assert.equal(result.roles,"President · Executive Member","all posts listed once, in Role Master order");
assert.equal(result.membership,"Patron Member","legacy capitalised 'Patron' is normalised");
assert.ok(!JSON.stringify(result).includes("PRIVATE-SENTINEL"));
assert.ok(!("dob" in result));
row={...row,showOnWeb:false,visibility:"private"};
assert.equal(await findPublicCard("AAF-00001"),null);
row={...row,showOnWeb:true,dob:"2010-01-01"};
assert.equal(await findPublicCard("AAF-00001"),null);
console.log("PASS: independent QR fixture, English LTR layout, mocked public lookup, archive and age gates, private field exclusion and escaped text.");

// The synthetic browser fixture uses the actual rendered card with the actual stylesheet.
const css=fs.readFileSync("public/member-executive-card.css","utf8");
const js=fs.readFileSync("public/member-executive-card.js","utf8");
assert.ok(js.includes('g.direction="ltr";g.textAlign="left"'));
assert.ok(js.includes('g.fillText(l,395,y,745)'));
const fixture=html.replace('<link rel="stylesheet" href="/member-executive-card.css">','<style>'+css+'</style>').replace('<script src="/member-executive-card.js" defer></script>','').replace('</body>', '<script>window.addEventListener("load",()=>{const el=s=>document.querySelector(s), rect=s=>el(s).getBoundingClientRect();const left=(a,b)=>rect(a).right<=rect(b).left+1;const aligned=s=>getComputedStyle(el(s)).direction==="ltr"&&getComputedStyle(el(s)).textAlign==="left";const pass=left("#association-logo","header>div")&&left(".placeholder",".identity-info")&&left("dt","dd")&&left("#verification-qr",".verification>div")&&["#executive-card","h1","h2","dt","dd","footer"].every(aligned);document.body.setAttribute("data-ltr-test",pass?"PASS":"FAIL");});</script></body>');
fs.mkdirSync("dist/card-test",{recursive:true});
fs.writeFileSync("dist/card-test/ltr.html",fixture);

assert.match(css,/object-fit:contain;object-position:center center/);
assert.match(js,/Math\.min\(\(w-2\*pad\)\/img\.naturalWidth/);
assert.ok(js.includes('g.drawImage(qr,55,y+20,225,225)'));
assert.ok(html.includes('Approved Member Record'));
assert.ok(html.includes('Scan Now to Verify Membership'));
console.log("PASS: non-destructive centered portrait, expanded spacing and exact-module QR export.");

// Actual PNG export fixture: synthetic profile and existing public logo as a non-person sample image.
const samplePhoto=html.match(/id="association-logo" src="([^"]+)"/)[1];
const exportHtml=renderExecutiveCard({code:"AAF-00001",name:"Synthetic Member",photo:samplePhoto,membership:"Corporate Member",role:"President",designation:"Director",profession:"Consultant",education:"MBA",organization:"Synthetic Company"});
const capture='<script>const originalCreate=URL.createObjectURL.bind(URL);URL.createObjectURL=function(blob){if(blob.type==="image/png"){(async()=>{try{const bytes=new Uint8Array(await blob.arrayBuffer());const image=await createImageBitmap(blob);document.body.dataset.pngTest=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&image.width===1200&&image.height>500?"PASS":"FAIL";image.close();}catch{document.body.dataset.pngTest="FAIL";}})();}return originalCreate(blob);};HTMLAnchorElement.prototype.click=function(){};</script>';
const exportFixture=exportHtml.replace('<link rel="stylesheet" href="/member-executive-card.css">','<style>'+css+'</style>').replace('<script src="/member-executive-card.js" defer></script>','').replace('</body>',capture+'<script>'+js+'</script><script>window.addEventListener("load",()=>document.getElementById("download-card").click());</script></body>');
fs.writeFileSync("dist/card-test/export.html",exportFixture);
