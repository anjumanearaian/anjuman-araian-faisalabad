import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import ts from "typescript";
const config=JSON.parse(fs.readFileSync("vercel.json","utf8")).images;
const code=ts.transpileModule(fs.readFileSync("src/app/lib/imageOptimization.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const context={exports:{},URL,window:{location:{origin:"https://anjumanearaian.org",hostname:"anjumanearaian.org"}}};
vm.runInNewContext(code,context);
const {optimizedImageUrl,responsiveSrcSet}=context.exports;
for(const width of [70,320,500,768,1920,NaN]){
 const u=new URL(optimizedImageUrl("/uploads/example.jpg",width,86),"https://anjumanearaian.org");
 assert.equal(u.pathname,"/_vercel/image");
 assert.ok(config.sizes.includes(Number(u.searchParams.get("w"))));
 assert.ok(config.qualities.includes(Number(u.searchParams.get("q"))));
}
assert.match(optimizedImageUrl("https://anjumanearaian.org/assets/example.jpg",500),/url=%2Fassets%2Fexample.jpg/);
for(const src of ["https://example.org/image.jpg","/images/example.jpg","/uploads/example.svg","/uploads/example.jpg?token=secret","data:image/png;base64,AA","blob:https://anjumanearaian.org/example"]){
 assert.equal(optimizedImageUrl(src,500),src);
 assert.equal(responsiveSrcSet(src),undefined);
}
const srcset=responsiveSrcSet("/uploads/example.jpg",[100,200,500,600,2000],86);
const entries=srcset.split(", ");
assert.equal(entries.length,4);
for(const entry of entries){
 const [url,descriptor]=entry.split(" ");
 assert.equal(new URL(url,"https://anjumanearaian.org").searchParams.get("w")+"w",descriptor);
}
context.window.location={hostname:"localhost",origin:"http://localhost:5173"};
assert.equal(optimizedImageUrl("/uploads/example.jpg",500),"/uploads/example.jpg");
assert.match(fs.readFileSync("src/app/components/ui/ResponsiveImage.tsx","utf8"),/failedSource === src/);
console.log("PASS: configured optimizer widths and qualities, original fallback, signed/external URL protection and accurate srcset descriptors.");
