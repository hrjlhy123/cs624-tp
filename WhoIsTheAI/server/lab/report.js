// Rebuild the comparison from frozen run IDs. Never request a model or a database.
import { createHash } from "node:crypto";
import fs from "node:fs";
import { output, readRun, digest, external, csv } from "./files.js";
import { blind, combine, summary } from "./panels.js";
import { replay } from "../rules.js";

const [, , id, ...runs] = process.argv;
if (!runs.length || new Set(runs).size!==runs.length) throw Error("Provide unique pilot or observation IDs");
const out=output(id);
const rows=[];
const ballots=[];
let fixedHash, promptHash;
for (const name of runs) {
  const records=readRun(name);
  const header=records[0];
  const input=records.find(e=>e.type==="input");
  const engine=records.find(e=>e.type==="engine")?.info;
  const panels=records.filter(e=>e.type==="panel");
  if (!["observe","pilot","combine"].includes(header.task) || records.some(e=>e.run!==name))
    throw Error("Unexpected data: "+name);
  let self=input?.header.config.self ?? header.config.self;
  if (header.task==="combine") {
    // Older three-observer files kept the first two arguments in the header.
    const ordered=header.sources??[header.arg,header.method,...panels[0].sources];
    const sources=[...new Set(ordered)].map(readRun);
    self=sources[0].find(e=>e.type==="input").header.config.self;
    const rebuilt=[];
    combine(sources,p=>rebuilt.push({...p,run:name}));
    if (JSON.stringify(panels)!==JSON.stringify(rebuilt)) throw Error("Mixed ballot mismatch: "+name);
  }
  const calls=records.flatMap(e=>e.call?[e.call]:[]);
  const answers=calls.filter(c=>c.task==="answer");
  const observers=calls.filter(c=>c.task==="observer");
  const judgments=records.filter(e=>e.type==="judgment" && !e.repeat);
  const validAnswers=answers.filter(c=>!c.error).length;
  const mean=(field,group=calls)=>{
    const nums=group.map(c=>c[field]).filter(Number.isFinite);
    return nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:null;
  };
  const peak=k=>calls.reduce((n,c)=>Math.max(n,c[k]??0),0)||null;
  for (const p of panels) {
    const check=replay(p.voters,p.target,p.votes,p.draw);
    if (JSON.stringify(check)!==JSON.stringify(p.outcomes)) throw Error("Inconsistent panel: "+name);
  }
  if (header.task==="observe" && panels.length) {
    const parent=readRun(input.header.run);
    if (createHash("sha256").update(JSON.stringify(parent)).digest("hex")!==input.menuHash)
      throw Error("Frozen source changed: "+name);
    const menus=new Map(parent.filter(e=>e.type==="menu").map(m=>[m.block+":"+m.arm,m]));
    for (const p of panels) {
      const m=menus.get(p.block+":"+p.arm);
      const ballots=judgments.filter(j=>j.block===p.block && j.arm===p.arm);
      if (!m || ballots.length!==p.voters.length || p.target!==m.target) throw Error("Unmatched panel: "+name);
      for (const [i,j] of ballots.entries()) {
        const view=blind(m,j.seat,self,i);
        if (j.seat!==p.voters[i] || j.choice!==p.votes[i] || j.options!==view.options ||
            JSON.stringify(j.order)!==JSON.stringify(view.order) || (j.call && j.call.prompt!==view.text) ||
            (j.call && !j.call.error && j.choice!==j.order["ABCDEFGH".indexOf(j.call.visible)]))
          throw Error("Unmatched prompt or ballot: "+name);
      }
    }
    const stimuli=records.filter(e=>e.type==="judgment").map(e=>[e.block,e.arm,e.seat,e.repeat,e.order,e.options]);
    const hash=createHash("sha256").update(JSON.stringify([input.menuHash,stimuli])).digest("hex");
    if (fixedHash && fixedHash!==hash) throw Error("Unmatched observation inputs: "+name);
    fixedHash=hash;
    if (engine) {
      const prompts=records.filter(e=>e.type==="judgment").map(e=>[e.call?.prompt,e.call?.params.seed,e.order,e.options]);
      const hash=createHash("sha256").update(JSON.stringify(prompts)).digest("hex");
      if (promptHash && promptHash!==hash) throw Error("Unmatched prompt or seed: "+name);
      promptHash=hash;
    }
  }
  const metrics={id:name,task:header.task,model:engine?.model ?? header.method ?? panels[0]?.method,
    status:records.at(-1).type==="done"?"done":records.at(-1).type,
    gate:records.find(e=>e.type==="gate")?.ok,sha256:engine?.sha256,quant:engine?.quant,
    layers:engine?.layers,ctx:engine?.ctx,reasoning:engine ? engine.reasoning??"auto" : null,
    budget:engine ? engine.budget??256 : null,effort:engine ? engine.effort??"default" : null,
    ballotFormat:engine ? engine.ballotFormat??"free" : null,calls:calls.length,errors:calls.filter(c=>c.error).length,
    timeouts:calls.filter(c=>/timeout/i.test(c.error)).length,answers:answers.length,validAnswers,
    answerRate:answers.length?validAnswers/answers.length:null,reasoningCalls:calls.filter(c=>c.separateReasoning).length,
    peakGpuMiB:peak("peakGpuMiB"),peakRamMiB:peak("peakRamMiB"),
    meanTokensPerSec:mean("tokensPerSec"),answerTPS:mean("tokensPerSec",answers),
    observerTPS:mean("tokensPerSec",observers),meanRequestMs:mean("requestMs"),meanElapsedMs:mean("elapsedMs")};
  for (const p of panels) {
    const first=judgments.filter(j=>j.block===p.block && j.arm===p.arm);
    for (const [i,seat] of p.voters.entries()) {
      const j=first[i];
      const vote=p.votes[i];
      const complete=p.outcomes[0].complete;
      ballots.push({run:name,source:p.sources?.[i]??name,task:header.task,method:p.method,
        menuRun:input?.header.run??(p.sources?null:name),block:p.block,arm:p.arm,seed:p.seed,seat,
        order:j?.order.join("/"),options:j?.options,target:p.target,vote,
        correct:vote==null?null:vote===p.target,invalid:j?.reason??null,
        sampleSeed:j?.call?.params.seed,elapsedMs:j?.call?.elapsedMs,complete,draw:p.draw,
        targetVotes:p.outcomes[0].targetVotes,tie:complete?p.outcomes[0].tied:null,
        ...Object.fromEntries(p.outcomes.map(o=>[o.rule,complete?JSON.stringify(o.removed):null]))});
    }
  }
  out.write({type:"source",metrics,sha256:await digest(external("runs",name,"events.jsonl"))});
  const conditions=summary(panels,self);
  for (const condition of conditions.length?conditions:[{}]) {
    const positions=Array((panels[0]?.voters.length??0)+1).fill(0);
    for (const j of judgments) {
      if ((j.arm==="N")!==(condition.condition==="sham") || j.choice==null) continue;
      positions[j.order.indexOf(j.choice)]++;
    }
    rows.push({...metrics,...condition,positions:judgments.length?positions.join("/"):null});
  }
}
const fields=new Set(rows.flatMap(r=>Object.keys(r)));
if (ballots.length) fs.writeFileSync(external("runs",id,"ballots.csv"),csv(ballots),{flag:"wx"});
out.csv(rows.map(row=>Object.fromEntries([...fields].map(k=>[k,row[k]]))));
out.write({type:"done",fixedHash,promptHash,rows:rows.length});
console.log("Verified",runs.length,"runs,",rows.length,"rows");
