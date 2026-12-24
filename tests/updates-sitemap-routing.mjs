import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source=fs.readFileSync("api/[...path].ts","utf8");
const start=source.indexOf("const backendModule =");
assert.ok(start>=0);
const compiled=ts.transpileModule(source.slice(start),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const openParts=new Set(["business"]);
let queries=0, fallback=0, fail=false;
const prisma={content:{async findMany(options){
  queries++;
  assert.equal(options.where.status,"published");
  assert.deepEqual(Object.keys(options.select).sort(),["id","title","updatedAt"]);
  assert.equal(options.take,50000);
  if(fail) throw Error("synthetic database unavailable");
  return [{id:"sample-id",title:"Synthetic & Public News",updatedAt:new Date("2026-01-01T00:00:00Z")}];
}}};
const exports={};
const context={exports,URL,URLSearchParams,console:{error(){}},require(name){
  if(name==="../backend/dist/index.js")return {default:(_req,res)=>{fallback++;return res.status(404).send("unhandled");}};
  if(name==="../backend/dist/lib/prisma.js")return {default:prisma};
  if(name==="../backend/dist/middleware/submissionGuard.js")return {submissionGuard:(_q,_s,next)=>next()};
  if(name==="../backend/dist/lib/businessExtras.js")return {businessSitemap:async()=>[{path:"/business/synthetic-shop-12ab34cd",updatedAt:new Date("2026-01-02T00:00:00Z")}]};
  if(name==="../backend/dist/lib/siteParts.js")return {isOpen:async(key)=>openParts.has(key)};
  if(name==="../backend/dist/lib/businessShop.js")return {itemSitemap:async()=>[]};
  if(name.startsWith("../backend/dist/serverless/")||["jsonwebtoken","../backend/dist/lib/membershipFeeSchedule.js","../backend/dist/lib/membershipReceiptReconciliation.js"].includes(name))return {};
  throw Error("Unexpected require: "+name);
}};
vm.runInNewContext(compiled,context);
const handler=exports.default;
assert.equal(typeof handler,"function");
async function call(url,method="GET",query={}){
  const res={code:200,headers:{},body:"",setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},send(body){this.body=body;return this;}};
  await handler({url,method,query,headers:{}},res);
  return res;
}
for(const [url,query] of [
  ["/sitemap-updates.xml",{}],
  ["/sitemap-updates.xml?test=1",{}],
  ["/api/public-updates-sitemap",{}],
  ["/api/__proxy__public-updates-sitemap",{}],
  ["/sitemap-updates.xml",{path:"__proxy__public-updates-sitemap"}],
]){
 const res=await call(url,"GET",query);
 assert.equal(res.code,200,url);
 assert.match(res.headers["Content-Type"],/^application\/xml/);
 assert.match(res.body,/<urlset/);
 assert.ok(res.body.includes("https://anjumanearaian.org/updates/sample-id/synthetic-public-news"));
 assert.ok(res.body.includes("https://anjumanearaian.org/business/synthetic-shop-12ab34cd"));
 assert.ok(res.body.includes("2026-01-01T00:00:00.000Z"));
 assert.ok(!res.body.includes("/bazaar"),"a closed part is not in the sitemap");
}
openParts.clear();openParts.add("bazaar");
const swapped=(await call("/sitemap-updates.xml")).body;
assert.ok(swapped.includes("https://anjumanearaian.org/bazaar<")&&!swapped.includes("/business/"));
queries--;
assert.equal(queries,5);
assert.equal(fallback,0);
fail=true;
const failed=await call("/sitemap-updates.xml");
assert.equal(failed.code,503);
assert.equal(failed.headers["Cache-Control"],"no-store");
assert.equal((await call("/sitemap-updates.xml","POST")).code,404);
assert.equal((await call("/api/unrelated")).code,404);
assert.equal(queries,6);
assert.equal(fallback,2);
console.log("PASS: original public rewrite, proxy and direct API paths, published-only XML, failure handling and unrelated routes.");

// Short, business, coupon and matrimonial links work when the function receives the public address itself.
const { sharedAddress } = exports;
const phone = "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile";
assert.equal(sharedAddress("/p/6975011c", phone), "/api/go?code=6975011c");
assert.equal(sharedAddress("/p/6975011c", "WhatsApp/2.24"), "/api/share-preview?target=%2Fp%2F6975011c");
for (const path of ["/business/shop-12ab34cd", "/offer/AEA-ABC234", "/rishta/AAF-MAT-1"]) assert.equal(sharedAddress(path, "facebookexternalhit/1.1"), "/api/share-preview?target=" + encodeURIComponent(path));
for (const path of ["/business", "/p", "/api/p/x", "/updates/x", "/p/a/b"]) assert.equal(sharedAddress(path, phone), null);
const seen = { url: "/p/6975011c", method: "GET", query: {}, headers: { "user-agent": phone } };
await handler(seen, { status() { return this; }, send() { return this; }, setHeader() {} });
assert.equal(seen.url, "/api/go?code=6975011c");
assert.equal(seen.query.code, "6975011c");
