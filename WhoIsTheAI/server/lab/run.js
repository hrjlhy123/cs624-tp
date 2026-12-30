import { fileURLToPath } from "node:url";
import { settings } from "../config.js";
import { replay } from "../rules.js";
import { baseline } from "./baseline.js";
import { historical } from "./history.js";
import { generateMenus, observe, summary, combine } from "./panels.js";
import { createHash } from "node:crypto";
import { simulate } from "./room.js";
import { connectLocal } from "./local.js";
import { output, readRun, streamRun, verify, models, digest } from "./files.js";

const [, ,task,id,arg,method] = process.argv;
const commands = ["baseline","history","archive","simulate","grid","pilot","generate","observe","combine","replay","check"];
if (!commands.includes(task)) throw Error(commands.join(" | "));
if (task==="check") {
  for (const key of Object.keys(models)) {
    try { console.log(key,await verify(key)); }
    catch (e) { console.error(key,e.message); process.exitCode=1; }
  }
} else {
  await run();
}

function integer(value,lo,hi) {
  const n = Number(value);
  if (!Number.isInteger(n) || n<lo || n>hi) throw Error("Expected integer "+lo+".."+hi);
  return n;
}

async function run() {
  if (process.env.NODE_ENV==="production") throw Error("Not available in production");
  const dry = id==="-" && ["baseline","history","simulate","grid","archive"].includes(task);
  const out = dry ? {write:event=>{
    if (process.env.WITA_STDOUT==="jsonl") console.log(JSON.stringify({run:id,...event}));
  },csv:()=>{}} : output(id);
  const {write}=out;
  const config = settings({...process.env,WITA_MODEL:["simulate","grid"].includes(task)?"constant-pass":
    ["generate","pilot"].includes(task) ? arg : method || task,
    WITA_SEED:process.env.WITA_SEED ?? "624306", WITA_AGENTS:process.env.WITA_AGENTS ?? "3"});
  if (task==="archive") Object.assign(config,{agents:3,seed:arg==="main"?624106:624206,model:"M1-Q/S",deck:settings({}).deck});
  if (["pilot","generate","observe"].includes(task)) {
    config.answerSeconds=60;
    config.voteSeconds=60;
    config.delaySeconds=null;
    config.incomplete="retain invalid, skip elimination";
    config.views=task==="observe"?Number(process.env.WITA_VIEWS??1):1;
  }
  const files = ["../socketHandler.js","../rules.js","../config.js","../AI.js","panels.js","room.js","run.js",
    "baseline.js","local.js","history.js","models.json","files.js","serve.js","launcher.js"];
  const source = {};
  for (const file of files) source[file]=await digest(new URL(file,import.meta.url));
  write({type:"header",version:1,base:"8571a17",node:process.version,source,task,config,arg,method,
    sources:task==="combine"?process.argv.slice(4):undefined,
    started:new Date().toISOString(),population:"simulated only"});
  const report = rows => {
    out.csv(rows);
    for (const row of rows) write({type:"summary",...row});
    write({type:"done"});
    if (!dry || process.env.WITA_STDOUT!=="jsonl") console.table(rows);
  };
  try {
    if (task==="replay") {
      if (arg===id) throw Error("Replay needs a different source ID");
      let replayed=0, last, config;
      for await (const row of streamRun(arg)) {
        if (!last && (row.type!=="header" || row.version!==1)) throw Error("Incompatible source");
        if (row.run!==arg || last==="done") throw Error("Inconsistent source run");
        last=row.type;
        if (["header","cell"].includes(row.type)) {
          config=row.config;
          write({type:"source",record:row});
        }
        if (!["round","panel"].includes(row.type)) continue;
        const outcomes=replay(row.voters,row.target,row.votes,row.draw ?? 0);
        if (JSON.stringify(outcomes)!==JSON.stringify(row.outcomes)) throw Error("Replay mismatch");
        if (row.type==="round") {
          const expected=outcomes.find(o=>o.rule===config.tie);
          if (expected.outcome!==row.result || JSON.stringify(expected.removed)!==JSON.stringify(row.removed))
            throw Error("Original elimination mismatch");
        }
        replayed++;
        write({...row,run:id,origin:arg,outcomes});
      }
      if (!replayed || last!=="done") throw Error("Missing or incomplete ballots");
      return report([{sourceRun:arg,replayed}]);
    }
    if (task==="baseline") return report(baseline());
    if (task==="grid") {
      const rows=[];
      for (const b of baseline()) {
        const cell={...config,agents:b.n,tie:b.rule,self:b.self};
        const label=[b.n,b.rule,b.self].join(":");
        write({type:"cell",label,config:cell});
        const r=await simulate(cell,integer(arg??1000,1,10000),row=>write({...row,label}));
        rows.push({label,...r,exact:b.gameExact,delta:r.gameWin-b.gameWin});
      }
      return report(rows);
    }
    if (task==="combine") return report(combine(process.argv.slice(4).map(readRun),write));
    if (task==="archive") {
      const menus=[];
      const root=fileURLToPath(new URL("../../../research/research/",import.meta.url));
      historical(root,arg,()=>{},menu=>{menus.push(menu);write(menu);});
      const panels=[];
      for (const m of ["random","rare"]) panels.push(...await observe(menus,config,m,null,write));
      return report(summary(panels,config.self));
    }
    if (task==="history") {
      const root = fileURLToPath(new URL("../../../research/research/",import.meta.url));
      return report(["main","repeat"].flatMap(p=>historical(root,p,write)));
    }
    if (task==="simulate") {
      integer(config.agents,2,7);
      return report([await simulate(config,integer(arg??10,1,10000),write)]);
    }
    if (task==="pilot" || task==="generate") {
      const key = arg;
      integer(config.agents,2,7);
      const size = task==="pilot"?2:integer(method,1,1000);
      const client = await connectLocal(key);
      write({type:"engine",info:client.info});
      if (task==="generate") requirePilot(client.info);
      const menus=[];
      const calls=[];
      const log = event => {
        write(event);
        if (event.call) calls.push(event.call);
        if (event.type==="menu") menus.push(event);
      };
      await generateMenus(config,size,client,log);
      const valid = menus.filter(m=>m.valid).length;
      if (task==="pilot") {
        const panels=await observe(menus,config,key,client,log);
        const ok = valid===menus.length && panels.every(p=>p.outcomes[0].complete);
        write({type:"performance",...performanceStats(calls)});
        write({type:"gate",ok});
        if (!ok) {
          const rows = summary(panels,config.self);
          out.csv(rows);
          throw Error("Unstable pilot; inspect failed calls before expanding");
        }
        report(summary(panels,config.self));
        return;
      }
      return report([{menus:menus.length,valid,...performanceStats(calls)}]);
    }
    const input=readRun(arg);
    const header=input[0];
    if (header.version!==1 || input.at(-1).type!=="done") throw Error("Incomplete or incompatible input");
    const original=header.config;
    const menuHash=createHash("sha256").update(JSON.stringify(input)).digest("hex");
    write({type:"input",header,menuHash,engine:input.find(r=>r.type==="engine")?.info});
    if (task==="observe") {
      if (!["pilot","generate","archive"].includes(header.task)) throw Error("Use a frozen generated menu");
      const client = ["rare","random"].includes(method)?null:await connectLocal(method);
      if (client) {
        write({type:"engine",info:client.info});
        requirePilot(client.info);
      }
      const frozen=input.filter(r=>r.type==="menu");
      const candidates=[...new Set(frozen.map(m=>m.block))];
      const limit=integer(process.env.WITA_BLOCKS??candidates.length,1,candidates.length);
      const blocks=new Set();
      if (header.task==="archive") {
        // Interleave M1 generators without selecting on observed answers or votes.
        const q=candidates.filter(id=>id.startsWith("Q:"));
        const s=candidates.filter(id=>id.startsWith("S:"));
        if (q.length!==s.length) throw Error("Unbalanced legacy generators");
        for (let i=0;i<limit;i++) blocks.add((i%2?s:q)[Math.floor(i/2)]);
      } else {
        for (const block of candidates.slice(0,limit)) blocks.add(block);
      }
      const menus=frozen.filter(m=>blocks.has(m.block));
      write({type:"selection",blocks:[...blocks],menuCount:menus.length});
      const rotations=integer(process.env.WITA_VIEWS??1,1,original.agents+1);
      const calls=[];
      const panels=await observe(menus,original,method,client,event=>{
        if (event.call) calls.push(event.call);
        write(event);
      },rotations);
      if (calls.length) write({type:"performance",...performanceStats(calls)});
      return report(summary(panels,original.self));
    }
  } catch (error) {
    write({type:"failure",error:error.message});
    throw error;
  }
}

function performanceStats(calls) {
  const answers=calls.filter(c=>c.task==="answer");
  const valid=answers.filter(c=>!c.error);
  const peak=k=>calls.reduce((n,c)=>Math.max(n,c[k]??0),0)||null;
  const timings=calls.filter(c=>Number.isFinite(c.tokensPerSec));
  return {calls:calls.length,failed:calls.filter(c=>c.error).length,
    answerRate:answers.length?valid.length/answers.length:null,
    peakGpuMiB:peak("peakGpuMiB"),peakRamMiB:peak("peakRamMiB"),
    meanTokensPerSec:timings.length?timings.reduce((s,c)=>s+c.tokensPerSec,0)/timings.length:null};
}

function requirePilot(info) {
  const rows=readRun(process.env.WITA_PILOT);
  const prev=rows.find(r=>r.type==="engine")?.info;
  // Earlier fixed-build pilot files predate the optional overrides.
  const defaults={reasoning:"auto",budget:256,effort:"default",ballotFormat:"free"};
  if (rows[0].task!=="pilot" || rows.at(-1).type!=="done" || !rows.some(r=>r.type==="gate" && r.ok) ||
      ["sha256","engine","exeHash","implHash","ctx","layers"].some(k=>prev?.[k]!==info[k]) ||
      Object.keys(defaults).some(k=>(prev?.[k]??defaults[k])!==(info[k]??defaults[k])))
    throw Error("Need a successful matching WITA_PILOT");
}
