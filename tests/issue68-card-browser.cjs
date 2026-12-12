// GOV-09/11: real asynchronous Chromium checks, isolated synthetic files only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { spawn } = require("node:child_process");
const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function check(width,height,file,attribute) {
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),"issue68-chrome-"));
  const target=pathToFileURL(path.resolve("dist/card-test",file)).href;
  const child=spawn(process.env.BROWSER_PATH,["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-gpu",
    "--remote-debugging-port=0","--user-data-dir="+profile,"--window-size="+width+","+height,target],{stdio:"ignore"});
  let socket; const deadline=Date.now()+20000;
  try {
    let port;
    while(Date.now()<deadline) {
      if(child.exitCode!==null)throw Error("Chromium exited: "+child.exitCode);
      try {port=fs.readFileSync(path.join(profile,"DevToolsActivePort"),"utf8").split("\n")[0];break;}catch{}
      await pause(100);
    }
    assert.ok(port,"Chromium debugger not ready");
    let page;
    while(Date.now()<deadline) {
      const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();
      page=pages.find(p=>p.type==="page" && p.url===target);
      if(page)break;
      await pause(100);
    }
    assert.ok(page,"Synthetic page not ready");
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let next=0;const pending=new Map();
    socket.onmessage=event=>{const reply=JSON.parse(String(event.data));const waiter=pending.get(reply.id);if(waiter){pending.delete(reply.id);reply.error?waiter.reject(Error(JSON.stringify(reply.error))):waiter.resolve(reply.result);}};
    async function evaluate(expression) {
      const id=++next;
      const reply=new Promise((resolve,reject)=>pending.set(id,{resolve,reject}));
      socket.send(JSON.stringify({id,method:"Runtime.evaluate",params:{expression,returnByValue:true}}));
      return (await Promise.race([reply,pause(3000).then(()=>{throw Error("Browser evaluation timeout");})])).result.value;
    }
    let result;
    while(Date.now()<deadline) {
      result=await evaluate('document.body?.getAttribute('+JSON.stringify(attribute)+')');
      if(result==="PASS"||result==="FAIL")break;
      await pause(100);
    }
    const message=await evaluate('document.getElementById("card-message")?.textContent || ""');
    assert.equal(result,"PASS",file+" at "+width+"x"+height+": "+message);
    console.log("PASS: "+file+" "+attribute+" at "+width+"x"+height);
  } finally {
    socket?.close();child.kill();
    // Keep this process's small temp profile for CI cleanup; no recursive filesystem deletion.
  }
}
(async()=>{
  assert.ok(process.env.BROWSER_PATH,"BROWSER_PATH required");
  for(const [width,height] of [[1366,900],[390,844]]) {
    await check(width,height,"ltr.html","data-ltr-test");
    await check(width,height,"export.html","data-png-test");
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
