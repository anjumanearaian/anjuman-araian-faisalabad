const assert=require("node:assert/strict");
const {officePdfHtml,escapePdfText}=require("../backend/dist/lib/officePdfHtml.js");
const sample="آزمائشی دستاویز";
const html=officePdfHtml("Synthetic",sample,[{kind:"row",label:"Synthetic",value:sample+" <img src=x> &"}],"Office only");
assert.ok(html.includes(sample));
assert.ok(html.includes('dir="rtl">'+sample));
assert.ok(html.includes("&lt;img src=x&gt; &amp;"));
assert.ok(!html.includes("<img src=x>"));
assert.ok(html.includes("default-src 'none'"));
assert.equal(escapePdfText('"\''),"&quot;&#39;");
assert.throws(()=>officePdfHtml("a","b",[{kind:"row",value:"x".repeat(20001)}],"c"));
console.log("7 Unicode HTML rendering and injection guard assertions passed");

for(const args of [["x".repeat(20001),"b",[],"c"],["a","x".repeat(20001),[],"c"],["a","b",[],"x".repeat(20001)],["a","b",[{kind:"row",label:"x".repeat(20001)}],"c"]])assert.throws(()=>officePdfHtml(...args));
