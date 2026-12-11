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
    assert.deepEqual(Object.keys(query.select).sort(),["memberNo","fullName","dob","showOnWeb","visibility","photoUrl","membershipType","occupation","designation","education","businessName","institutionName","organizationAssignments"].sort());
    return row;
  }}
};
const moduleExports={};
const compiled=fs.readFileSync("backend/dist/serverless/memberCard.js","utf8");
vm.runInNewContext(compiled,{exports:moduleExports,Buffer,URL,Date,require(name){
  if(name==="../lib/prisma")return {__esModule:true,default:fakePrisma};
  if(name==="../assets/anjumanLogo")return require("../backend/dist/assets/anjumanLogo.js");
  if(name==="./memberCardQr")return {verificationQrSvg};
  throw Error("Unexpected import: "+name);
}});
const {cardAllowed,adultDob,renderExecutiveCard,findPublicCard}=moduleExports;
assert.equal(adultDob("2010-01-01",new Date("2026-12-11")),false);
assert.equal(adultDob("2000-02-31"),false);
assert.equal(cardAllowed({memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:false,visibility:"private"}),false);
assert.equal(cardAllowed({memberNo:"AAF-00001",dob:"1990-01-01",showOnWeb:true}),true);
assert.equal(cardAllowed({memberNo:"AAF-00001",dob:"",showOnWeb:true}),false);
const html=renderExecutiveCard({code:"AAF-00001",name:"Synthetic <script>alert(1)</script>",photo:"",membership:"Corporate Member",role:"President",designation:"Director",profession:"Consultant",education:"MBA",organization:"Synthetic Company",phone:"PRIVATE-SENTINEL",email:"PRIVATE-SENTINEL",cnic:"PRIVATE-SENTINEL",address:"PRIVATE-SENTINEL"});
assert.ok(html.includes("&lt;script&gt;"));
assert.ok(!html.includes("PRIVATE-SENTINEL"));
assert.ok(html.includes("noindex, follow")&&html.includes("og:title")&&html.includes("Download PNG card")&&html.includes("Download QR"));
assert.ok(html.includes('<html lang="en" dir="ltr">'));
assert.ok(html.includes('OFFICIAL DIGITAL MEMBERSHIP CARD'));
assert.ok(html.indexOf('class="placeholder"')<html.indexOf('class="identity-info"'));
assert.match(fs.readFileSync("public/member-executive-card.css","utf8"),/grid-template-columns:84px minmax\(0,1fr\)/);
assert.equal(await findPublicCard("invalid/code"),null);
assert.equal(readCalls,0);
archived=true;
assert.equal(await findPublicCard("AAF-00001"),null);
assert.equal(readCalls,0);
archived=false;
row={memberNo:"AAF-00001",dob:"1990-01-01",fullName:"Synthetic Member",showOnWeb:true,visibility:"public",membershipType:"corporate",occupation:"Consultant",designation:"Director",education:"MBA",businessName:"Synthetic Company",organizationAssignments:[{role:"President"}],phone:"PRIVATE-SENTINEL",email:"PRIVATE-SENTINEL",address:"PRIVATE-SENTINEL",cnic:"PRIVATE-SENTINEL"};
const result=await findPublicCard("AAF-00001");
assert.ok(result);
assert.equal(result.role,"President");
assert.equal(result.membership,"Corporate Member");
assert.ok(!JSON.stringify(result).includes("PRIVATE-SENTINEL"));
assert.ok(!("dob" in result));
row={...row,showOnWeb:false,visibility:"private"};
assert.equal(await findPublicCard("AAF-00001"),null);
row={...row,showOnWeb:true,dob:"2010-01-01"};
assert.equal(await findPublicCard("AAF-00001"),null);
console.log("PASS: independent QR fixture, English LTR layout, mocked public lookup, archive and age gates, private field exclusion and escaped text.");
