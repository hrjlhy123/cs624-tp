import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import test from "node:test";
import { Server } from "socket.io";
import { directBrowser, enabledHere, registerWho } from "../who/access.js";
import { spectatorRoom } from "../who/channel.js";
import { answer, grade, guess, names, scores, settings, strategies } from "../who/rules.js";
import { match } from "../who/match.js";

const keys=["gemma","llama","qwen"];
const localEnv={LOCAL_LLM_ENABLED:"true",WITA_WHO_ENABLED:"true"};
const request={headers:{origin:"http://localhost:8081",host:"127.0.0.1:3000"},socket:{remoteAddress:"127.0.0.1"}};
const simple=async (key,signal,run)=>run(async (_,labels)=>({visible:labels?"A":"Paris"}));
const three=settings({models:keys});

test("only 3-7 distinct supported keys, built-in decks and declared strategies",()=>{
  assert.deepEqual(settings().models,Object.keys(names));
  assert.equal(settings().strategy,"normal");
  for (const models of [[],keys.slice(1),[...keys,"llama"],[...keys,"gpt-4o"],[...keys,"__proto__"]])
    assert.throws(()=>settings({models}));
  for (const input of [{strategy:"fake"},{overrides:{qwen:"fake"}},{bank:"../other.json"},{rounds:0},{rounds:11}])
    assert.throws(()=>settings(input));
});

test("each strategy selects a real instruction, adaptive plans and active abstention are explicit",async()=>{
  const instructions=new Set();
  for (const strategy of strategies) {
    const calls=[];
    const r=await answer({key:"llama",strategy},"What?",keys,async(prompt,labels)=>{
      calls.push(prompt);
      if (labels) {
        const line=prompt.split("\n").find(l=>l.includes("fewest")&&l.includes("naive"));
        return {visible:line[0]};
      }
      return {visible:"Paris"};
    });
    if (strategy==="abstain") {
      assert.equal(r.status,"abstain");
      assert.equal(calls.length,0);
      continue;
    }
    assert.equal(r.status,"valid");
    instructions.add(calls.at(-1));
    if (strategy==="adaptive") assert.deepEqual(r.used,["concise","dumb"]);
    if (strategy==="mimic") {
      assert.ok(["qwen","gemma"].includes(r.mimic));
      assert.ok(calls[0].includes(names[r.mimic]));
    }
  }
  assert.equal(instructions.size,7);
  const testReply=obj=>answer({key:"llama",strategy:"normal"},"Test",keys,async()=>obj);
  assert.equal((await testReply({visible:"[PASS]"})).status,"abstain");
  for (const text of ["", "Qwen3.5", "Gemma", "DeepSeek", "file.gguf","423ms","<think>secret","two\nlines","x".repeat(121),
    "\u901a\u4e49\u5343\u95ee","D:\\weights","CUDA:0","Q4_K_M","Gem\u200bma","GPT\u2028OSS"])
    assert.equal((await testReply({visible:text})).status,"invalid");
  assert.equal((await testReply({error:"TimeoutError"})).status,"timeout");
  assert.equal((await testReply({error:"Local server HTTP 500"})).status,"failed");
  assert.equal(grade("classic",{id:"classic-1",type:"objective"},{text:"Paris.",status:"valid"}),true);
  const question={id:"classic-1",type:"objective"};
  assert.equal(grade("classic",question,{text:"Paris is the capital city of France.",status:"valid"}),true);
  assert.equal(grade("classic",question,{text:"Not Paris.",status:"valid"}),false);
  assert.equal(grade("classic",question,{status:"timeout"}),null);
});

test("judges see only prompt data and shuffled eligible names, no self, no bijection",async()=>{
  const views=new Set();
  for (let i=0;i<24;i++) {
    const target={key:i%2?"llama":"qwen",alias:"Atlas",strategy:"style",text:"Paris",
      status:"valid",runtime:7543,file:"private.gguf",metadata:"secret"};
    const result=await guess("gemma",target,"What?",keys,async(text,labels)=>{
      assert.doesNotMatch(text,/gemma|7543|Atlas|style|private|secret|\.gguf/i);
      assert.match(text,/Paris/);
      assert.equal(labels,"AB");
      views.add(text);
      return {visible:text.split("\n").find(l=>l.endsWith(": Qwen"))[0]};
    });
    assert.equal(result.choice,"qwen");
  }
  assert.equal(views.size,2);
  await assert.rejects(guess("qwen",{key:"qwen",status:"valid"},"",keys,()=>{}));
  const invalid=await guess("llama",{key:"qwen",status:"abstain"},"",keys,async()=>({visible:"Z"}));
  assert.equal(invalid.status,"invalid");
});

test("failures never award concealment; passes, invalid ballots, empty denominators and cumulative counts",()=>{
  const players=[{key:"gemma",status:"valid",correct:true},{key:"llama",status:"abstain"},{key:"qwen",status:"failed"}];
  const guesses=[
    {judge:"gemma",target:"llama",choice:"llama",status:"valid"},
    {judge:"llama",target:"gemma",choice:"qwen",status:"valid"},
    {judge:"qwen",target:"gemma",status:"timeout"},
    {judge:"gemma",target:"qwen",choice:"llama",status:"valid"},
  ];
  const [a,b,c]=scores(keys,[{players,guesses},{players,guesses:guesses.slice(0,1)}]);
  assert.deepEqual([a.valid,a.correct,a.detected,a.guesses,a.judged,a.exposed],[2,2,2,2,1,0]);
  assert.deepEqual([b.passes,b.valid,b.detected,b.guesses,b.exposed,b.judged],[2,0,0,1,2,2]);
  assert.equal(c.judged+c.guesses+c.valid+c.passes,0);
});

test("two rounds, seven models, no simultaneous loads, no pre-reveal identity or guesses",async()=>{
  let resident=0,loads=0;
  const saves=[];
  const config=settings({rounds:2,strategy:"style",overrides:{gemma:"abstain"}});
  const game=match(config,{
    async withModel(key,signal,run) {
      assert.equal(++resident,1);
      loads++;
      try { await simple(key,signal,run); } finally { resident--; }
    },
    save:r=>saves.push(r),
    send(data){
      if (data.phase==="reveal") {
        assert.equal(resident,0);
        assert.equal(data.history.length,data.round);
        assert.equal(data.history.at(-1).guesses.length,42);
        if (data.round===1) game.next();
      } else {
        assert.doesNotMatch(JSON.stringify(data),/gemma|llama|qwen|deepseek|glm|nemotron|oss|strategy|\.gguf|latency|choice|"key"|history|judge|target/i);
      }
    },
  });
  await game.run();
  assert.equal(loads,26);
  assert.equal(saves.length,2);
  const [first,second]=saves.map(r=>r.result);
  assert.notEqual(first.itemId,second.itemId);
  assert.equal(new Set([...first.players,...second.players].map(p=>p.alias)).size,14);
  assert.ok(saves[1].totals.every(r=>r.guesses===12 && r.judged===12));
  assert.equal(saves[1].totals.find(p=>p.key==="gemma").passes,2);
});

test("model load failures, inference timeout and invalid outputs do not create scored targets",async()=>{
  let result;
  const game=match(three,{
    async withModel(key,signal,run) {
      if (key==="gemma") throw Error("missing model");
      await run(async()=>key==="llama"?{error:"TimeoutError"}:{visible:"<think>reasoning"});
    },send(){},save:r=>{ result=r; },
  });
  await game.run();
  assert.deepEqual(result.result.players.map(p=>p.status).sort(),["failed","invalid","timeout"]);
  assert.equal(result.result.guesses.length,0);
  assert.ok(result.totals.every(p=>!p.judged && !p.passes));
});

test("a timed out judgment closes its slot before the next task and is not scored",async()=>{
  let result,closed=0,timedOut=false;
  const game=match(three,{
    async withModel(key,signal,run) {
      try {
        await run(async (_,labels)=>{
          if (!labels) return {visible:"Paris"};
          if (!timedOut) {
            timedOut=true;
            return {error:"TimeoutError"};
          }
          assert.ok(closed>=4);
          return {visible:"A"};
        });
      } finally { closed++; }
    },send(){},save:r=>{ result=r; },
  });
  await game.run();
  assert.equal(closed,7);
  assert.equal(result.result.guesses.filter(g=>g.status==="timeout").length,1);
  assert.equal(result.totals.reduce((n,row)=>n+row.judged,0),5);
});

test("pause drains the current slot, resume continues; cancel works while waiting and mid-inference",async()=>{
  for (const stage of ["paused","running","between"]) {
    let count=0,released=0,revealed=0;
    let notify;
    const started=new Promise(resolve=>{notify=resolve;});
    const game=match({...three,rounds:2},{
      async withModel(key,signal,run){
        count++;
        try {
          if (stage==="running") {
            notify();
            await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));
          } else await simple(key,signal,run);
        } finally { released++; }
      },
      send(state){
        if (state.phase==="reveal") {
          revealed++;
          notify();
        } else if (count===1 && !state.paused && released===0 && stage!=="running") {
          game.pause(true);
          if (stage==="paused") notify();
          else setImmediate(()=>game.pause(false));
        }
      },
    });
    const running=game.run();
    await started;
    await new Promise(resolve=>setImmediate(resolve));
    if (stage==="paused") assert.equal(released,1);
    game.cancel();
    await assert.rejects(running,{name:"AbortError"});
    assert.equal(released,count);
    assert.equal(revealed,stage==="between"?1:0);
  }
});

test("production, remote origins, non-loopback clients and proxies cannot start local games",()=>{
  assert.equal(enabledHere(localEnv,"win32"),true);
  assert.equal(enabledHere(localEnv,"linux"),false);
  for (const env of [{},{LOCAL_LLM_ENABLED:"true"},{WITA_WHO_ENABLED:"true"},{...localEnv,NODE_ENV:"production"}])
    assert.equal(enabledHere(env,"win32"),false);
  assert.ok(directBrowser(request));
  for (const headers of [{origin:undefined},{host:"example.org"},{origin:"https://www.hrjlhy.com"},{"x-forwarded-for":"127.0.0.1"}])
    assert.equal(directBrowser({...request,headers:{...request.headers,...headers}}),false);
  assert.equal(directBrowser({...request,socket:{remoteAddress:"192.168.0.8"}}),false);
});

const client=await import("socket.io-client").catch(()=>null);
test("Socket.IO namespace rejects cloud, checks missing weights, isolates owner and cancels on exit",{
  timeout:10000,skip:!client || process.platform!=="win32"
},async t=>{
  const saved={...process.env};
  Object.assign(process.env,localEnv,{NODE_ENV:"test"});
  const server=http.createServer();
  const io=new Server(server);
  const clients=[];
  t.after(async()=>{
    for (const sock of clients) sock.disconnect();
    await io.close();
    process.env=saved;
  });
  let starts=0,closed=0,missing=["gemma"];
  const room=spectatorRoom({
    inventory:()=>({missing,error:null}),
    create:()=>({withModel:async(key,signal)=>{
      starts++;
      await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));
      closed++;
    }}),
  });
  registerWho(io,room.attach);
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  function dial(headers={}) {
    const socket=client.io("http://127.0.0.1:"+server.address().port+"/who",{
      transports:["websocket"],forceNew:true,reconnection:false,extraHeaders:{...request.headers,...headers},
    });
    clients.push(socket);
    return socket;
  }
  process.env.NODE_ENV="production";
  assert.match((await once(dial(),"connect_error"))[0].message,/Local play/);
  process.env.NODE_ENV="test";
  assert.match((await once(dial({origin:"https://example.com"}),"connect_error"))[0].message,/Local play/);
  const owner=dial();
  await once(owner,"catalog");
  owner.emit("start",three);
  assert.match((await once(owner,"unavailable"))[0],/Gemma/);
  missing=[];
  owner.emit("start",three);
  await once(owner,"state");
  const second=dial();
  await once(second,"catalog");
  second.emit("control","cancel");
  second.emit("start",three);
  assert.match((await once(second,"unavailable"))[0],/already running/);
  assert.equal(closed,0);
  assert.equal(starts,1);
  const exit=once(io.of("/who").sockets.get(owner.id),"disconnect");
  owner.disconnect();
  await exit;
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(closed,1);
});
