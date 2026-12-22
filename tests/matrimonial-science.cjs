// AEA-MAT-05 · Research-based compatibility module. Run after backend compilation. Synthetic data only.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const sci=require("../backend/dist/lib/matrimonialScience.js");
const {matrimonialCompatibility}=require("../backend/dist/lib/matrimonialCompatibility.js");
const {basicCard}=require("../backend/dist/lib/matrimonialCard.js");
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};const eq=(a,b,m)=>{assert.deepEqual(a,b,m);n++;};
// 1. One question bank: form and server use the same keys, traits and reverse keys.
const fe=fs.readFileSync(path.join(__dirname,"../src/app/lib/matrimonialScience.ts"),"utf8");
const block=name=>fe.slice(fe.indexOf("export const "+name),fe.indexOf("];",fe.indexOf("export const "+name)));
eq([...block("VALUE_ITEMS").matchAll(/key: "(\w+)"/g)].map(m=>m[1]),[...sci.VALUE_KEYS],"value keys match");
eq([...block("EMOTIONAL_ITEMS").matchAll(/key: "(\w+)"/g)].map(m=>m[1]),[...sci.EMOTIONAL_KEYS],"emotional keys match");
eq([...block("PERSONALITY_ITEMS").matchAll(/key: "(p\d+)", trait: "(\w)", r: (true|false)/g)].map(m=>({key:m[1],trait:m[2],r:m[3]==="true"})),sci.PERSONALITY_KEYS,"Mini-IPIP keying matches");
eq(sci.PERSONALITY_KEYS.filter(i=>i.r).length,11,"Mini-IPIP has 11 reverse-keyed items");
// 2. Mini-IPIP scoring with reverse keys.
const all=v=>Object.fromEntries(sci.PERSONALITY_KEYS.map(i=>[i.key,v]));
eq(sci.traitMeans({profileData:{personalityItems:all(5)}}),{E:3,A:3,C:3,N:3,I:2},"acquiescent answering lands mid-scale (Intellect has 3 reversed items)");
const pos=Object.fromEntries(sci.PERSONALITY_KEYS.map(i=>[i.key,i.r?1:5]));
eq(sci.traitMeans({profileData:{personalityItems:pos}}),{E:5,A:5,C:5,N:5,I:5});
eq(sci.traitMeans({profileData:{personalityItems:{p1:5}}}).E,null,"incomplete trait is not scored");
eq(sci.traitMeans({profileData:{personality:"free text about me"}}).E,null,"old free-text field is ignored");
// 3. Values: similarity and deal-breakers.
const vals=(o,db=[])=>({profileData:{values:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,{v,dealBreaker:db.includes(k)}]))}});
const base={livingArrangement:2,wifeCareer:4,childrenTimeline:2,residenceAbroad:1,householdRoles:4,furtherStudies:5};
eq(sci.valuesCompatibility(vals(base),vals(base)).score,1);
let r=sci.valuesCompatibility(vals(base,["wifeCareer"]),vals({...base,wifeCareer:2}));
eq([r.dealBreakerConflict,r.conflicts],[true,["wifeCareer"]],"gap of 2 on a deal-breaker is a conflict");
r=sci.valuesCompatibility(vals(base,["wifeCareer"]),vals({...base,wifeCareer:3}));
eq(r.dealBreakerConflict,false,"gap of 1 is tolerated");
eq(sci.valuesCompatibility(vals(base),{profileData:{}}).configured,false,"unanswered module is skipped");
eq(sci.valuesCompatibility(vals({livingArrangement:9}),vals({livingArrangement:3})).configured,false,"out-of-range answers ignored");
// 4. Emotional style and personality similarity; emotional steadiness never used for ranking.
const emo=v=>({profileData:{emotional:Object.fromEntries(sci.EMOTIONAL_KEYS.map(k=>[k,v]))}});
eq(sci.emotionalCompatibility(emo(3),emo(3)).score,1);
ok(sci.emotionalCompatibility(emo(1),emo(5)).score===0,"opposite styles score 0");
const steady={...pos},anxious={...pos};for(const i of sci.PERSONALITY_KEYS.filter(i=>i.trait==="N"))anxious[i.key]=i.r?5:1; // flips N only
eq(sci.personalityCompatibility({profileData:{personalityItems:steady}},{profileData:{personalityItems:anxious}}).score,1,"N difference does not change the score");
// 5. Inside the two-way engine.
const person=(extra={})=>({id:Math.random().toString(),age:"28",gender:"male",city:"Faisalabad",education:"MBA",profession:"Engineer",country:"Pakistan",heightCm:170,
  profileData:{...extra},preferenceData:{age:{min:24,max:32,importance:"important"}}});
let a=person(),b={...person(),gender:"female",age:"26"};
const plain=matrimonialCompatibility(a,b);
ok(!("valuesExpectations" in plain.breakdown.categoryScores),"no module category when unanswered");
a=person({values:vals(base,["wifeCareer"]).profileData.values});b={...person({values:vals({...base,wifeCareer:1}).profileData.values}),gender:"female",age:"26"};
const clash=matrimonialCompatibility(a,b);
ok(clash.mutualScore<=39&&clash.eligible===false,"deal-breaker conflict caps the match below 40%");
a=person({values:vals(base).profileData.values,emotional:emo(4).profileData.emotional,personalityItems:pos});b={...person({values:vals(base).profileData.values,emotional:emo(4).profileData.emotional,personalityItems:pos}),gender:"female",age:"26"};
const aligned=matrimonialCompatibility(a,b);
eq([aligned.breakdown.categoryScores.valuesExpectations,aligned.breakdown.categoryScores.emotionalCompatibility,aligned.breakdown.categoryScores.personality],[100,100,100]);
ok(aligned.mutualScore>=plain.mutualScore,"shared values never lower the score");
// 6. Privacy: no module answers reach the public card or the score breakdown.
const card=JSON.stringify(basicCard({...b,id:"1a2b3c4d-0000-4000-8000-000000000009",privacyData:{shareGroup:true},status:"approved"}));
ok(!/wifeCareer|livingArrangement|conflictApproach|p1"|personalityItems|dealBreaker/.test(card),"card carries no module answers");
ok(!/"v":|personalityItems/.test(JSON.stringify(aligned.breakdown)),"breakdown carries percentages only");
eq(sci.scienceCompletion({values:vals(base).profileData.values}),Math.round(6/32*100));
console.log("PASS "+n+" research-based compatibility checks");
