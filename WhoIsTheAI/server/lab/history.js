import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { tally } from "../rules.js";
import { labelTest } from "./panels.js";

// Only read M1's simulated menu/view fixtures. No database or live game input.
export function historical(root, phase, emit = () => {}, onMenu = () => {}) {
  if (!["main","repeat"].includes(phase)) throw Error("Unknown historical phase");
  const sums = fs.readFileSync(path.join(root,"reproducibility/SHA256SUMS.txt"),"utf8").split(/\r?\n/);
  const read = file => {
    const name = "raw_data/" + phase + "/" + file + ".jsonl";
    const bytes = fs.readFileSync(path.join(root,name));
    const hash = createHash("sha256").update(bytes).digest("hex");
    if (!sums.includes(hash+"  "+name)) throw Error("Unverified data: "+name);
    return bytes.toString().trim().split("\n").map(s=>JSON.parse(s));
  };
  const key = m => [m.g,m.q,m.b,m.a].join(":");
  const menus = new Map(read("menus").map(m=>[key(m),m]));
  const groups = new Map();
  for (const v of read("views")) {
    const k = key(v)+":"+v.j;
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(v);
  }
  const rows = [];
  const seen = new Set();
  for (const views of groups.values()) {
    views.sort((x,y)=>x.shift-y.shift);
    const m = menus.get(key(views[0]));
    if (!m || views.length!==4 || views.some((v,i)=>v.shift!==i || v.display["ABCD".indexOf(v.label)]!==v.choice))
      throw Error("Unmatched historical view");
    const votes = views.map(v=>v.choice);
    if (!seen.has(key(m))) {
      seen.add(key(m));
      onMenu({type:"menu",block:[m.g,m.q,m.b].join(":"),arm:m.a,seed:phase==="main"?624106:624206,
        q:{text:m.question,id:m.q},order:m.order,target:0,speakers:m.speakers,valid:true,source:m.links});
    }
    const freq = m.speakers.map(x=>m.speakers.filter(y=>x===y).length);
    const rare = freq.filter(n=>n===Math.min(...freq));
    const row = {phase, arm:m.a, generator:m.g, judge:views[0].j,
      first:Number(votes[0]===0), meanView:votes.filter(x=>x===0).length/4,
      rare:freq[0]===rare[0]?1/rare.length:0, all:0,single:0,none:0, tie:0, falseAll:0, falseSingle:0};
    row.block=[m.g,m.q,m.b].join(":");
    row.choice=votes[0];
    row.rareScores=freq.map(x=>x===rare[0]?1/rare.length:0);
    for (let drop=0;drop<4;drop++) {
      const ballots = votes.filter((_,i)=>i!==drop);
      const {leaders} = tally(ballots);
      const h = Number(leaders.includes(0));
      row.all += h/4;
      row.single += h/leaders.length/4;
      row.none += leaders.length===1 ? h/4 : 0;
      row.tie += Number(leaders.length>1)/4;
      row.falseAll += (leaders.length-h)/4;
      row.falseSingle += (1-h/leaders.length)/4;
      emit({type:"historical-correlated",phase,menu:m,views,drop,ballots,leaders});
    }
    rows.push(row);
  }
  return ["Q","S","pooled"].map(judge=>{
    const subset = rows.filter(x=>(judge==="pooled" || x.judge===judge) && x.arm!=="N");
    const mean = k => subset.reduce((s,x)=>s+x[k]*(x.arm==="B"?1.4:0.6),0)/subset.length;
    const blocks=new Map();
    for (const r of subset) {
      if (!blocks.has(r.block)) blocks.set(r.block,{first:[0,0,0,0],rare:[0,0,0,0]});
      const scores=blocks.get(r.block);
      const weight=r.arm==="B"?7:3;
      scores.first[r.choice]+=weight;
      r.rareScores.forEach((x,i)=>{scores.rare[i]+=x*weight;});
    }
    const test=k=>{
      const scores=[...blocks.values()].map(b=>b[k]);
      return labelTest(scores,scores.reduce((s,x)=>s+x[0],0),phase);
    };
    return {phase,judge,panels:subset.length,random:0.25,pFirst:test("first"),pRare:test("rare"),
      ...Object.fromEntries(Object.keys(rows[0]).slice(4,-3).map(k=>[k,mean(k)]))};
  });
}
