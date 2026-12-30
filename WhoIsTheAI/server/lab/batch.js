// Manual, serial two-stage pilot. No server imports, model downloads, or retries.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { enabled, external, readRun, select, output } from "./files.js";

enabled();
const [, , id, source, ...keys] = process.argv;
if (!keys.length || new Set(keys).size !== keys.length || !/^[a-z0-9_-]{1,40}$/i.test(id))
  throw Error("Use batch.js <fresh id> <archive> <unique model keys...>");
for (const key of keys) select(key);
const archive = readRun(source);
if (archive[0]?.task !== "archive" || archive.at(-1)?.type !== "done")
  throw Error("Use a completed archive run");
const out = output(id);
const env = {...process.env, WITA_BANK:"mixed", WITA_SEED:"624306", WITA_AGENTS:"3",
  WITA_SELF:"true", WITA_TIE:"all", WITA_VIEWS:"1", WITA_BLOCKS:"4"};
out.write({type:"batch",source,keys,started:new Date().toISOString()});
const rows = [];
for (const key of keys) {
  const pilot = id+"-"+key+"-pilot";
  const fixed = id+"-"+key+"-fixed";
  const row = {key,pilot,fixed,passed:false,observed:false,failedStage:null};
  for (const [stage,name,args] of [["pilot",pilot,[]],["observe",fixed,[source]]]) {
    if (fs.existsSync(external("runs",name))) throw Error("Run ID already in use: "+name);
    const script = fileURLToPath(new URL("serve.js",import.meta.url));
    const child = spawn(process.execPath,[script,key,stage,name,...args],{
      env:{...env,WITA_PILOT:pilot},stdio:"inherit",windowsHide:true});
    const [code,signal] = await once(child,"exit");
    out.write({type:"job",key,stage,name,code,signal,finished:new Date().toISOString()});
    if (signal || fs.existsSync(external("active.json"))) throw Error("Session not closed normally");
    if (code!==0) {
      row.failedStage=stage;
      process.exitCode=1;
      break;
    }
    if (stage==="pilot") row.passed=true;
    else row.observed=true;
  }
  rows.push(row);
  out.write({type:"result",...row});
}
out.csv(rows);
out.write({type:"done"});
