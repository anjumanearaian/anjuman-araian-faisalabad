// Run after backend build. No database, network, real identities or SMTP.
const assert=require("node:assert/strict");
const people=["a","b"].map((x,i)=>({
 id:x.repeat(8)+"-0000-4000-8000-000000000000",authUserId:x,name:i?"Noor Demo":"Hamza Demo",
 email:x+"@example.invalid",accountEmail:x+"@example.invalid",verifiedAt:new Date(),country:"Pakistan",province:"Punjab",
 gender:i?"female":"male",age:i?"27":"30",city:i?"Lahore":"Faisalabad",maritalStatus:"Never married",heightCm:i?165:178,
 education:i?"MPhil":"DVM",profession:i?"Lecturer":"Veterinarian",contact:"PRIVATE",nationality:"Pakistani",
 photoUrl:"/api/matrimonial/private-file/"+x,additionalPhotos:["OFFICE-ONLY"],paymentProofUrl:"RECEIPT",
 profileData:{familySetup:"Nuclear",languages:["Urdu","Punjabi"],references:[1,2].map(n=>({name:"Ref"+x+n,profession:"Teacher",phone:"PRIVATE",city:"Lahore",address:"PRIVATE"}))},
 preferenceData:{age:{min:i?28:25,max:i?33:29,importance:"must"},household:{brothers:"1",sisters:"2",father:"Teacher",mother:"Homemaker"}},
 privacyData:{privateIntro:true,contactVisibility:"mutual_interest",photoVisibility:"mutual_interest",shareGroup:true,shareInstitution:true},
 candidateConsentAt:new Date(),applicationSource:"self_service",relationToCandidate:"Self",candidateConsent:true,isActive:true,showOnPortal:true,status:"approved",paymentStatus:"verified",verificationStatus:"identity_checked"
}));
const calls=[],events=[];let row;
const db={authUser:{findUnique:async({where})=>people.find(p=>p.authUserId===where.id)},
 matrimonialMatchRequest:{findFirst:async()=>null,count:async()=>0,create:async({data})=>row={...data,id:"pair",privateIntro:true},
 findUnique:async()=>row,updateMany:async({data})=>{Object.assign(row,data);return {count:1}},update:async({data})=>Object.assign(row,data)},
 storedFile:{findUnique:async()=>({category:"matrimonial-photo",mimeType:"image/png",size:4,data:Buffer.from("DEMO")})},
 $transaction:fn=>fn(db),$queryRaw:async(parts,...v)=>{
 const sql=parts.join("?");
 if(sql.includes("FamilyIntroEvent"))return [...events];
 if(sql.includes("MatrimonialMatchRequest"))return [row];
 if(sql.includes("ORDER BY"))return people;
 if(sql.includes("MatrimonialOfficeEvidence"))return [];
 return people.filter(p=>p.id===v[0]);
 },$executeRaw:async(parts,...v)=>{if(parts.join("").includes("FamilyIntroEvent"))events.unshift({actorId:v[1],action:v[2]||"showPhoto",payload:v[3],stamp:new Date()});}};
function mock(path,exports){const id=require.resolve("../backend/dist/lib/"+path);require.cache[id]={id,loaded:true,exports}}
mock("prisma",db);mock("email",{MASTER_EMAIL:"admin@example.invalid",sendEmail:async(to,subject,body)=>{calls.push({to,body});return {sent:true}},emailFrame:(title,body)=>body});
const router=require("../backend/dist/routes/matrimonial").default;
async function call(path,user,body,method="post",status=200){
 const handler=router.stack.find(s=>s.route?.path===path&&s.route.methods[method]).route.stack.at(-1).handle;
 let result,code=200;
 const res={set(){return this},status(c){code=c;return this},sendStatus(c){code=c},json(x){result=x}};
 await handler({body,headers:{},get:()=>"",user:{id:user},params:{id:path.startsWith("/:id")?people[0].id:"pair"}},res,e=>{throw e});
 assert.equal(code,status,path+" "+body.action);return result;
}
(async()=>{
 const family=(u,action,value="",status=200)=>call("/match-requests/:id/family",u,{action,value},"post",status);
 const [a,b]=people;
 const r=await call("/match-requests","a",{requesterProfileId:a.id,targetProfileId:b.id},"post",201);
 assert.equal(r.status,"awaiting_target");assert.equal(r.target.name,undefined);
 await call("/match-requests/:id/respond","b",{decision:"accept"},"patch");
 await family("x","read","",409);
 await family("a","note","secret");assert.equal((await family("b","read")).note,"");
 assert.equal((await family("a","allow")).email,undefined);
 assert.equal((await family("b","allow")).email,a.email);
 await family("a","photoOn");await family("b","showPhoto","",409);
 await family("b","photoOn");assert.ok((await family("a","showPhoto")).photo);
 await family("a","photoOff");await family("b","showPhoto","",409);
 await family("a","propose","2099-01-02");await family("a","confirm","2099-01-02",409);
 assert.ok((await family("b","confirm","2099-01-02")).confirmed);
 const sum=await call("/:id/summary","admin",{action:"copy",lang:"ur",channel:"group"});
 assert.ok(!sum.text.includes("25–29"));a.privacyData.shareAgeRange=true;assert.ok((await call("/:id/summary","admin",{action:"copy",lang:"ur",channel:"group"})).text.includes("25–29"));
 assert.doesNotMatch(sum.text,/PRIVATE|Hamza|OFFICE|secret|RECEIPT|Refa|example/);
 a.privacyData.shareGroup=false;await call("/:id/summary","admin",{action:"copy",lang:"ur",channel:"group"},"post",403);
 assert.equal((await call("/:id/office","admin",{},"get")).profile.profileData.references.length,2);
 assert.doesNotMatch(JSON.stringify(calls.map(c=>c.body)),/secret|example.invalid|PRIVATE|RECEIPT|Refa/);
 await family("a","withdraw");assert.equal((await family("b","read")).email,undefined);
 await family("a","close");assert.equal(row.status,"closed");
 console.log("Synthetic family route handlers passed. Auth middleware, database and mail transport excluded.");
})().catch(e=>{console.error(e);process.exitCode=1});
