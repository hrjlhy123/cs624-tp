import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { settings, prompt, bank } from "../config.js";
import { baseline } from "../lab/baseline.js";
import { historical } from "../lab/history.js";
import { parseVisible } from "../lab/local.js";
import { csv, models } from "../lab/files.js";
import { combine, generateMenus, observe, summary } from "../lab/panels.js";

const root=fileURLToPath(new URL("../../../research/research/",import.meta.url));
const archive=fs.existsSync(root+"raw_data/voting_results.csv");

test("uniform ordered enumeration vs DP; compare all 24 original exact fractions when available",()=>{
  const rows=baseline();
  assert.equal(rows.length,36);
  assert.equal(rows[0].hitExact,"5/9");
  assert.equal(rows[18].hitExact,"3/4");
  assert.equal(rows[3].gameExact,"67/96");
  assert.ok(rows.every(r=>r.gameWin>=r.roundHit && r.gameWin<=1));
  if (!archive) return;
  const old=fs.readFileSync(root+"raw_data/voting_results.csv","utf8").trim().split(/\r?\n/).slice(1);
  assert.equal(old.length,24);
  for (const line of old) {
    const [n,policy,rule,,,,hit,game]=line.split(",");
    const row=rows.find(r=>r.n===Number(n)&&r.self===(policy==="eligible")&&rule===r.rule);
    assert.equal(row.hitExact,hit);
    assert.equal(row.gameExact,game);
  }
});

test("archived M1 simulated inputs, prompts and correlated panels",{skip:!archive},()=>{
  const original=JSON.parse(fs.readFileSync(root+"experiments/stimuli.json"));
  assert.deepEqual(bank().items.map(q=>q.text),original.questions);
  for(const branch of ["B","W","N"]) assert.equal(prompt("test",branch),original.templates[branch].replace("{item}","test"));
  const main=historical(root,"main").at(-1);
  assert.ok(Math.abs(main.all-.65625)<1e-12);
  assert.ok(Math.abs(main.meanView-.240625)<1e-12);
  assert.equal(historical(root,"repeat").at(-1).panels,160);
});

test("model metadata and strict final-only parser",()=>{
  assert.equal(Object.keys(models).length,7);
  for (const m of Object.values(models)) assert.match(m.sha256,/^[a-f0-9]{64}$/);
  const result=(content,finish_reason="stop")=>parseVisible({choices:[{message:{content,reasoning_content:"private"},finish_reason}]},"AB");
  assert.deepEqual(result(" B "),{raw:" B ",visible:"B"});
  for (const value of ["B.","D","<think>private</think>B","<|analysis|>B",""]) assert.ok(result(value).error);
  assert.ok(result("A","length").error);
  assert.throws(()=>settings({WITA_AGENTS:1,WITA_MODEL:"gpt-4o"}));
  assert.throws(()=>settings({WITA_SELF:"no"}));
  assert.match(csv([{test:'"a"'}]),/"""a"""/);
});

test("default-off local inference, no fallback to a paid model",async()=>{
  const before={...process.env};
  try {
    process.env.DOTENV_CONFIG_PATH="not-used-in-tests";
    process.env.LOCAL_LLM_ENABLED="false";
    const {generator}=await import("../AI.js");
    assert.equal(settings({}).model,"gpt-4o");
    for (const key of Object.keys(models)) await assert.rejects(generator(key),/disabled/);
    assert.equal(await (await generator(settings({WITA_AGENTS:2}).model))({}),"pass");
    process.env.NODE_ENV="production";
    process.env.LOCAL_LLM_ENABLED="true";
    await assert.rejects(generator("gemma"),/disabled/);
  } finally {
    process.env=before;
  }
});

test("same inputs for distinct observers, no labels leaked, invalid attempts not dropped",async()=>{
  const cfg=settings({WITA_AGENTS:3,WITA_BANK:"mixed",WITA_SEED:"trial"});
  const events=[];
  const client={call:async (input,seed,task,_,options)=>({visible:task==="answer"?"abc":options[0]})};
  await generateMenus(cfg,2,client,r=>events.push(r));
  const menus=events.filter(e=>e.type==="menu");
  const seen=[];
  const mock={async call(text){seen.push(text);return {visible:"A"};}};
  const a=await observe(menus,cfg,"qwen",mock,x=>events.push(x),2);
  const b=await observe(menus,cfg,"gemma",mock,()=>{},2);
  assert.equal(seen.length,48);
  assert.deepEqual(seen.slice(0,24),seen.slice(24));
  assert.ok(seen.every(text=>!text.includes("target")&&!text.includes("qwen")));
  assert.deepEqual(a.map(x=>x.votes),b.map(x=>x.votes));
  assert.equal(events.filter(x=>x.category==="repeat-view").length,12);
  const bad=await observe(menus,cfg,"bad",{call:async()=>({error:"timeout"})},()=>{});
  assert.ok(summary(bad,true).every(r=>r.valid===0 && r.targetRemoval===null));
  const run = (id,panels) => [{run:id,task:"observe"},
    {type:"input",menuHash:"same",header:{config:cfg}},
    {type:"engine",info:{sha256:id}},...panels,{type:"done"}];
  const mixed=[];
  const runs=[run("a",a),run("b",b),run("c",bad)];
  combine(runs,row=>mixed.push(row));
  assert.ok(mixed.every(r=>new Set(r.sources).size===3 && r.votes.includes(null)));
  assert.throws(()=>combine([runs[0],runs[0],runs[2]],()=>{}));
  runs[0][1].menuHash="different";
  assert.throws(()=>combine(runs,()=>{}));
});
