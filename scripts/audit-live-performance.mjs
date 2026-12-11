import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import path from 'node:path';

const origin = 'https://anjumanearaian.org';
const pages = JSON.parse(fs.readFileSync('src/app/lib/publicPageSeo.json','utf8'));
const report = { checkedAt: new Date().toISOString(), origin, pages: [], endpoints: [], assets: [], errors: [] };
const out = 'performance-report';
fs.mkdirSync(out,{recursive:true});
async function fetchPage(route) {
  const start = performance.now();
  const r = await fetch(origin+route,{redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'Anjuman-ReadOnly-QA/1.0'}});
  const ttfbApproxMs = Math.round(performance.now()-start);
  const body = await r.text();
  return {r,body,ttfbApproxMs,elapsedMs:Math.round(performance.now()-start),bytes:Buffer.byteLength(body)};
}
const escape = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
for (const [route,[title]] of Object.entries(pages)) {
  try {
    const {r,body,ttfbApproxMs,elapsedMs,bytes} = await fetchPage(route);
    const checks = {status:r.status===200,html:(r.headers.get('content-type')||'').includes('text/html'),title:body.includes('<title>'+escape(title)+'</title>'),canonical:body.includes('rel="canonical" href="'+origin+route+'"'),indexable:!/noindex/i.test(r.headers.get('x-robots-tag')||'')&&!/<meta\s+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(body)};
    report.pages.push({route,status:r.status,ttfbApproxMs,elapsedMs,bytes,checks});
    for(const [k,v] of Object.entries(checks)) if(!v) report.errors.push(route+': '+k);
  } catch(e) {report.errors.push(route+': request failed');}
}
for(const route of ['/robots.txt','/sitemap.xml','/sitemap-updates.xml']){
  try {
    const {r,body,ttfbApproxMs,elapsedMs,bytes}=await fetchPage(route);
    let valid=r.status===200;
    if(route==='/robots.txt') valid&&=body.includes(origin+'/sitemap.xml')&&body.includes(origin+'/sitemap-updates.xml');
    if(route==='/sitemap.xml') valid&&=body.includes('<urlset')&&Object.keys(pages).every(p=>body.includes('<loc>'+origin+p+'</loc>'));
    if(route==='/sitemap-updates.xml') valid&&=body.includes('<urlset')&&!(r.headers.get('content-type')||'').includes('text/html');
    report.endpoints.push({route,status:r.status,ttfbApproxMs,elapsedMs,bytes,valid});
    if(!valid) report.errors.push(route+': invalid response');
  }catch(e){report.errors.push(route+': request failed');}
}
for(const route of ['/member/login','/member/register','/member/portal','/admin/forms']){
  try {
    const r=await fetch(origin+route,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(20000)});
    const noindex=/noindex/i.test(r.headers.get('x-robots-tag')||'');
    report.endpoints.push({route,status:r.status,noindex});
    if(!noindex && r.status===200) report.errors.push(route+': noindex response header missing');
  }catch(e){report.errors.push(route+': HEAD failed');}
}
// Read-only member card routing smoke checks; no real member numbers or private data.
for(const route of ['/member-executive-card.css','/member-executive-card.js','/members/verify/QA-NOT-A-REAL-MEMBER']){
  try {
    const {r,body,ttfbApproxMs}=await fetchPage(route);
    const isCard=route.includes('/verify/');
    const valid=isCard
      ? r.status===404 && /noindex/i.test(r.headers.get('x-robots-tag')||'') && body.includes('Public membership verification is unavailable.')
      : r.status===200 && (route.endsWith('.css')?(r.headers.get('content-type')||'').includes('text/css'):/javascript/i.test(r.headers.get('content-type')||'')) && body.includes('executive-card');
    report.endpoints.push({route,status:r.status,ttfbApproxMs,valid});
    if(!valid)report.errors.push(route+': invalid member card response');
  }catch(e){report.errors.push(route+': request failed');}
}
function scan(dir){
  for(const name of fs.readdirSync(dir)){
    const p=path.join(dir,name);
    if(fs.statSync(p).isDirectory())scan(p);
    else if(/\.(js|css|png|jpe?g|webp|svg|avif|woff2?)$/i.test(p)){
      const b=fs.readFileSync(p);
      report.assets.push({path:p,bytes:b.length,...(/\.(js|css|svg)$/i.test(p)?{gzipBytes:gzipSync(b).length}:{})});
    }
  }
}
if(fs.existsSync('dist'))scan('dist');
report.assets.sort((a,b)=>b.bytes-a.bytes);
fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify(report,null,2));
console.log('Public pages checked:',report.pages.length,'of',Object.keys(pages).length);
console.log('Largest built assets:',report.assets.slice(0,15));
console.log('SEO/HTTP findings:',report.errors);
console.log('Server response timing is not browser LCP, INP or CLS.');
if(report.errors.length)process.exitCode=1;
