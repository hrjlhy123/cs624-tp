// Node 24 diagnostic. Load either revision in memory with identical installed dependencies.
import { registerHooks } from "node:module";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import http from "node:http";
import os from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

if (process.env.NODE_ENV==="production") throw Error("Diagnostic not available in production");
const old=process.argv[2]==="8571a17";
const root=fileURLToPath(new URL("../",import.meta.url));
const modules=new Map();
if (old) {
  for (const file of ["server.js","socketHandler.js","dbOperation.js","AI.js"]) {
    const source=execFileSync("git",["show","8571a17:WhoIsTheAI/server/"+file],{cwd:root});
    modules.set(path.join(root,file),source);
  }
}
registerHooks({load(url,ctx,next){
  const src=url.startsWith("file:") && modules.get(fileURLToPath(url));
  return src ? {format:"module",shortCircuit:true,source:src} : next(url,ctx);
}});
let server;
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function() {
  server=this;
  return listen.call(this,0,"127.0.0.1");
};
const start=performance.now();
await import("../server.js");
if (!server.listening) await once(server,"listening");
const boot=performance.now()-start;
const res=await fetch("http://127.0.0.1:"+server.address().port+"/socket.io/?EIO=4&transport=polling");
assert.match(await res.text(),/^0\{"sid"/);
console.log(JSON.stringify({rev:old?"8571a17":"working",cpus:os.availableParallelism(),
  bootMs:Math.round(boot),rssMiB:+(process.memoryUsage().rss/1048576).toFixed(1),
  peakMiB:+(process.resourceUsage().maxRSS/1024).toFixed(1)}));
server.close();
process.exit(0);
