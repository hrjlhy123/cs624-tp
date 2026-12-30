import fs from "node:fs";
import { randomInt, randomUUID } from "node:crypto";
import { enabled, external, select } from "../lab/files.js";
import { withModel } from "../lab/launcher.js";
import { names } from "./rules.js";

function available(...parts) {
  try { return fs.statSync(external(...parts)).size; }
  catch { return 0; }
}

export function availability() {
  enabled();
  const missing=Object.keys(names).filter(key=>{
    const m=select(key);
    return available("weights",m.file)!==m.bytes;
  });
  const engine=available("bin","llama-server.exe") && available("bin","llama-server-impl.dll");
  const busy=fs.existsSync(external("active.json")) || fs.existsSync(external("inference.lock"));
  const error=!engine?"Local llama.cpp is missing.":busy?"Local inference is already in use.":null;
  return {missing,error};
}

async function useModel(key,signal,run) {
  const vars={...process.env,WITA_CTX:"2048",WITA_GPU_LAYERS:key==="oss"?"14":"99",
    WITA_EFFORT:key==="oss"?"low":"default",WITA_REASONING_BUDGET:"256",
    WITA_REASONING:["gemma","nemotron"].includes(key)?"off":"auto",WITA_BALLOT_FORMAT:"letter"};
  await withModel(key,{signal,vars,privateSlot:true},async ({ready})=>{
    const client=await ready();
    await run(async (text,labels)=>{
      signal.throwIfAborted();
      const result=await client.call(text,randomInt(2147483647),labels?"observer":"answer",signal,labels);
      signal.throwIfAborted();
      return result;
    });
  });
}

export function localGame() {
  const id=randomUUID();
  return {
    withModel:useModel,
    save(record) {
      fs.mkdirSync(external("games"),{recursive:true});
      const file=external("games",id+".jsonl");
      fs.appendFileSync(file,JSON.stringify({game:id,version:1,...record})+"\n");
    },
  };
}
