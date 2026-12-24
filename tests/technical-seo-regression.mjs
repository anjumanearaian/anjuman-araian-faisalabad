import assert from "node:assert/strict";
import fs from "node:fs";
const origin="https://anjumanearaian.org";
const pages=JSON.parse(fs.readFileSync("src/app/lib/publicPageSeo.json","utf8"));
const config=JSON.parse(fs.readFileSync("vercel.json","utf8"));
const sitemap=fs.readFileSync("dist/sitemap.xml","utf8");
const robots=fs.readFileSync("dist/robots.txt","utf8");
// The bazaar can be closed by the office, so its address comes from the dynamic sitemap (updates-sitemap-routing.mjs).
const movable=["/bazaar"];
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.equal(new Set(urls).size,urls.length,"Sitemap URLs unique");
assert.deepEqual([...urls].sort(),Object.keys(pages).filter(p=>!movable.includes(p)).map(p=>origin+p).sort(),"Sitemap includes exactly public page allowlist");
assert.ok(robots.includes(origin+"/sitemap-updates.xml"),"Dynamic sitemap advertised");
assert.ok(config.rewrites.some(r=>r.source==="/sitemap-updates.xml"&&r.destination==="/api/__proxy__public-updates-sitemap"));
const titles=new Set();
for(const [route,[title,description]] of Object.entries(pages)){
  const html=fs.readFileSync(route==="/"?"dist/index.html":"dist/seo-pages"+route+".html","utf8");
  assert.equal((html.match(/<link\s+rel="canonical"/g)||[]).length,1,route+" canonical count");
  assert.ok(html.includes('href="'+origin+route+'"'),route+" canonical");
  assert.ok(html.includes('<title>'+title.replace(/&/g,"&amp;")+'</title>'),route+" title");
  assert.ok(description.trim().length>25,route+" description");
  assert.ok(!titles.has(title),"Unique title");titles.add(title);
  if(route!=="/")assert.ok(config.rewrites.some(r=>r.source===route&&r.destination==="/seo-pages"+route+".html"),route+" rewrite");
}
for(const path of ["/admin","/member/(.*)","/business/submit","/matrimonial/new","/matrimonial/matches","/matrimonial/requests"]){
 assert.ok(config.headers.some(h=>h.source===path&&h.headers.some(x=>x.key==="X-Robots-Tag"&&x.value.includes("noindex"))),"Private path noindex: "+path);
}
console.log("PASS: "+urls.length+" public routes, unique titles, canonical URLs, sitemap consistency, private indexing exclusions.");
