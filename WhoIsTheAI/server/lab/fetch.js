// Explicit, opt-in download only. This module is never imported by the server.
import fs from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as wait } from "node:timers/promises";
import { digest, enabled, external, select } from "./files.js";

enabled();
const [, , key, confirmation, count="1"] = process.argv;
const model=select(key);
if (!/^[1-4]$/.test(count)) throw Error("Use 1 to 4 download streams");
console.log({model:model.model,license:model.license,bytes:model.bytes,
  card:"https://huggingface.co/"+model.model,source:"https://huggingface.co/"+model.repo});
if (confirmation!=="--license-reviewed") throw Error("Review the source and base licenses first");
const dest=external("weights",model.file);
fs.mkdirSync(external("weights"),{recursive:true});
// Multiple manually started batches can reach the same key. Do not share a writer.
const lock=external("weights",model.file+".lock");
try {
  fs.writeFileSync(lock,String(process.pid),{flag:"wx"});
} catch (err) {
  if (err.code!=="EEXIST") throw err;
  throw Error("Download in progress or stale lock: "+lock);
}
try {
  if (fs.existsSync(dest)) {
    if (await digest(dest)!==model.sha256) throw Error("Existing file mismatch");
  } else await download();
  console.log("Verified",dest,model.sha256);
} finally {
  fs.unlinkSync(lock);
}

async function transfer(file,start,end) {
  const url="https://huggingface.co/"+model.repo+"/resolve/"+model.revision+"/"+model.file;
  for (let attempt=0; ;attempt++) {
    const offset=start+(fs.statSync(file,{throwIfNoEntry:false})?.size ?? 0);
    if (offset>=end) break;
    try {
      const partial=offset || end<model.bytes;
      const headers=partial ? {Range:"bytes="+offset+"-"+(end-1)} : {};
      const res=await fetch(url,{headers,signal:AbortSignal.timeout(7200000)});
      const range="bytes "+offset+"-"+(end-1)+"/"+model.bytes;
      if (partial ? res.status!==206 || res.headers.get("content-range")!==range : res.status!==200) {
        await res.body?.cancel();
        throw Error("Unexpected weight response: "+res.status);
      }
      console.log("Starting at byte",offset);
      await pipeline(Readable.fromWeb(res.body),fs.createWriteStream(file,{flags:offset?"a":"w"}));
      if (fs.statSync(file).size!==end-start) throw Error("Incomplete transfer");
      break;
    } catch (error) {
      if (attempt>=4) throw error;
      console.warn(error.message, "retry",attempt+1);
      await wait(2000*(attempt+1));
    }
  }
}

async function download() {
  const file=external("weights",model.file+".partial");
  const chunks=[];
  if (count==="1" || fs.existsSync(file)) await transfer(file,0,model.bytes);
  else {
    const boundary=i=>Math.floor(model.bytes*i/Number(count));
    for (let i=0;i<Number(count);i++) chunks.push(external("weights",model.file+".part-"+count+"-"+i));
    const result=await Promise.allSettled(chunks.map((f,i)=>transfer(f,boundary(i),boundary(i+1))));
    const failure=result.find(r=>r.status==="rejected");
    if (failure) throw failure.reason;
    for (const chunk of chunks) await pipeline(fs.createReadStream(chunk),fs.createWriteStream(file,{flags:"a"}));
  }
  if (fs.statSync(file).size!==model.bytes || await digest(file)!==model.sha256)
    throw Error("Unverified partial file; not installing");
  if (fs.existsSync(dest)) throw Error("Destination already exists");
  fs.renameSync(file,dest);
  for (const chunk of chunks) fs.unlinkSync(chunk);
}
