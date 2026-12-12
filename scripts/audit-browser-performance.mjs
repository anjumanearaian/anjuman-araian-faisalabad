// Read-only Chrome laboratory measurements. No member IDs, page contents, cookies or screenshots saved.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const origin="https://anjumanearaian.org";
const browser=process.argv[2];
if(!browser)throw Error("Chrome executable required");
const profile=await fs.mkdtemp(path.join(os.tmpdir(),"anjuman-qa-"));
const proc=spawn(browser,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const report={checkedAt:new Date().toISOString(),method:"Unthrottled headless Chromium laboratory observations; not CrUX field data or INP",pages:[],syntheticPngExport:"NOT_RUN",errors:[]};
let ws;
try{
 let port;
 for(let i=0;i<100&&!port;i++){try{port=(await fs.readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];}catch{await pause(150);}}
 assert.ok(port,"Chrome DevTools unavailable");
 const target=await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"}).then(r=>r.json());
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
 let seq=0;
 const pending=new Map();
 ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const {resolve,reject,timer}=pending.get(m.id);pending.delete(m.id);clearTimeout(timer);m.error?reject(Error(m.error.message)):resolve(m.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;const timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout: "+method));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error("Browser evaluation failed");return r.result.value;};
 async function until(expression,timeout=20000){const end=Date.now()+timeout;while(Date.now()<end){try{const result=await evaluate(expression);if(result)return result;}catch{}await pause(250);}throw Error("Browser readiness timeout");}
 await send("Page.enable");await send("Runtime.enable");await send("Network.enable");await send("Network.setCacheDisabled",{cacheDisabled:true});
 await send("Page.addScriptToEvaluateOnNewDocument",{source:`window.__qaMetrics={lcp:null,cls:0};try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__qaMetrics.lcp=e.startTime;}).observe({type:"largest-contentful-paint",buffered:true});let first=0,last=0,current=0;new PerformanceObserver(list=>{for(const e of list.getEntries()){if(e.hadRecentInput)continue;if(!current||e.startTime-last>1000||e.startTime-first>5000){first=e.startTime;current=0;}current+=e.value;last=e.startTime;window.__qaMetrics.cls=Math.max(window.__qaMetrics.cls,current);}}).observe({type:"layout-shift",buffered:true});}catch{}`});
 for(const viewport of [{name:"desktop",width:1280,height:900,mobile:false},{name:"mobile",width:390,height:844,mobile:true}]){
  await send("Emulation.setDeviceMetricsOverride",{width:viewport.width,height:viewport.height,deviceScaleFactor:1,mobile:viewport.mobile});
  for(const route of ["/","/members","/updates"]){
   try{
    const url=origin+route;
    const nav=await send("Page.navigate",{url});assert.ok(!nav.errorText);
    await until("location.href === "+JSON.stringify(url)+" && document.readyState === 'complete'");
    await until("!!document.querySelector('h1')");
    await pause(4000);
    const m=await evaluate(`(()=>{const n=performance.getEntriesByType("navigation")[0];const r=performance.getEntriesByType("resource");return {ttfbMs:Math.round(n.responseStart-n.startTime),loadMs:Math.round(n.loadEventEnd),lcpMs:window.__qaMetrics?.lcp==null?null:Math.round(window.__qaMetrics.lcp),cls:Number((window.__qaMetrics?.cls||0).toFixed(4)),sameOriginTransferBytes:r.filter(e=>e.name.startsWith(location.origin+"/")).reduce((a,e)=>a+e.transferSize,0),resources:r.length,brokenLoadedImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.getAttribute("src")).length};})()`);
    report.pages.push({route,viewport:viewport.name,...m});
   }catch{report.errors.push(viewport.name+" "+route+": browser navigation or measurement failed");}
  }
 }
 await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await send("Page.navigate",{url:pathToFileURL(path.resolve("dist/card-test/export.html")).href});
 try{const outcome=await until("document.body?.dataset.pngTest || ''");report.syntheticPngExport=outcome;assert.equal(outcome,"PASS");}catch{report.syntheticPngExport="FAIL";report.errors.push("Synthetic PNG export did not pass");}
}catch(e){report.errors.push(String(e.message||"Browser audit failed"));}
finally{ws?.close();proc.kill();await fs.mkdir("performance-report",{recursive:true});await fs.writeFile("performance-report/browser.json",JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));await pause(500);await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
if(report.errors.length)process.exitCode=1;
