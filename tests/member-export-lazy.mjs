import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const source=fs.readFileSync("src/app/lib/memberExport.ts","utf8");
const panel=fs.readFileSync("src/app/components/admin/MemberDataExportPanel.tsx","utf8");
assert.match(source,/await import\("xlsx"\)/);
assert.doesNotMatch(source,/^import .* from ["']xlsx["']/m);
assert.match(panel,/await exportMemberRecords\(rows, format\)/);
assert.match(panel,/await exportMemberRecords\(alphabetical, "xlsx"\)/);
assert.match(panel,/exportLock\.current/);
const files=fs.readdirSync("dist/assets");
const chunk=files.find(f=>/^AdminMemberCenterPage-.*\.js$/.test(f));
assert.ok(chunk,"Admin member center bundle exists");
const visited=new Set();
function visit(file){
 if(visited.has(file))return;
 visited.add(file);
 assert.ok(!/^xlsx-.*\.js$/.test(file),"XLSX must not be a static dependency of admin member center: "+file);
 const body=fs.readFileSync(path.join("dist/assets",file),"utf8");
 // Rollup static import/export statements only; dynamic import is allowed.
 const imports=[...body.matchAll(/(?:^|[;\n])\s*(?:import\s*(?:[^"'();]*?\s*from\s*)?|export\s*\{[^}]*\}\s*from\s*)["']\.\/([^"']+\.js)["']/g)];
 for(const match of imports)if(files.includes(match[1]))visit(match[1]);
}
visit(chunk);
const xlsx=files.find(f=>/^xlsx-.*\.js$/.test(f));
assert.ok(xlsx,"XLSX remains available as its own lazy chunk");
console.log("PASS: member export async error handling and admin static graph excludes "+xlsx+" ("+fs.statSync(path.join("dist/assets",xlsx)).size+" bytes).");
