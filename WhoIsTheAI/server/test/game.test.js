import test from "node:test";
import assert from "node:assert/strict";
import { settings } from "../config.js";
import { virtualRoom, simulate } from "../lab/room.js";
import { replay, tally } from "../rules.js";

async function start(n=2, opts={}, deps={}) {
  const saves=[],requests=[];
  const config = settings(opts);
  const room = virtualRoom({config,persist:r=>saves.push(r),
    generate:r=>{requests.push(r);return "reply";},...deps});
  const members=Array.from({length:n},(_,i)=>room.join("h"+i));
  members.forEach(m=>m.send("ready"));
  room.tick(3);
  members.forEach(m=>m.send("question"));
  members.forEach(m=>m.send("answer","a"+m.id));
  await room.flush();
  room.tick(33);
  const votes=(...labels)=>labels.forEach((v,i)=>members[i].send("vote",{vote:"player"+v}));
  const events=k=>room.events.filter(x=>x.event===k).map(x=>x.data);
  return {...room,events,members,saves,requests,votes};
}

test("default GPT-4o prompt, ties, one save, no target ID, reset",async()=>{
  const r=await start();
  assert.equal(r.requests.length,1);
  assert.equal(r.requests[0].model,"gpt-4o");
  assert.equal(r.events("answer").length,3);
  r.votes(3,1);
  const result=r.events("vote result");
  assert.deepEqual(result[0].topVoted,["player3","player1"]);
  assert.doesNotMatch(JSON.stringify(result),/"AI"|"h0"/);
  r.votes(1,2);
  r.tick(10);
  assert.deepEqual(r.saves,["win"]);
  for (const m of r.members) m.send("ready");
  r.tick(3);
  r.members[0].send("question");
  await r.flush();
  assert.equal(r.requests.length,2);
  assert.equal(r.events("question").length,2);
});

test("self vote, repeated vote, no self policy, invalid ballot",async()=>{
  const r=await start();
  r.votes(1);
  r.votes(3,1);
  r.tick(10);
  assert.deepEqual(r.saves,["lose"]);
  const b=await start(2,{WITA_SELF:"false"});
  b.votes(1,2);
  assert.equal(b.events("vote result").length,0);
  assert.equal(b.members[0].inbox.find(x=>x.event==="ballot").data.includes("player1"),false);
  b.votes(99,1);
  b.votes(3);
  b.tick(10);
  assert.deepEqual(b.events("gg"),[{result:"win"}]);
  assert.deepEqual(b.saves,[]);
});

test("same votes change only removal",async()=>{
  const ballot=["AI","h0"];
  assert.deepEqual(replay(["h0","h1"],"AI",ballot,0.99).map(x=>x.removed),[ballot,["h0"],[]]);
  assert.equal(tally(ballot,"single",0.49).removed[0],"AI");
  const r=await start(2,{WITA_TIE:"none"});
  r.votes(3,1);
  r.tick(10);
  assert.equal(r.events("question").length,2);
  assert.deepEqual(r.events("vote result")[0].topVoted,[]);
});

test("timeout skips incomplete counts and ignores late answers",async()=>{
  const r=await start();
  r.votes(3);
  r.members[1].send("answer","late");
  r.tick(60);
  assert.equal(r.events("vote result").length,0);
  assert.equal(r.events("question").length,2);
  assert.equal(r.events("answer").length,3);
  const q=await start(2,{}, {generate:()=>new Promise(()=>{})});
  q.tick(27);
  assert.equal(q.members[0].inbox.at(-1).event,"ballot");
  assert.equal(q.events("answer").length,2);
});

test("simulated incomplete ballots log reasons and cannot persist",async()=>{
  const log=[];
  const room=await start(2,{}, {simulation:r=>log.push(r)});
  room.votes(9);
  room.votes(3);
  room.votes(2);
  room.tick(60);
  assert.equal(log[0].status,"vote timeout");
  assert.deepEqual(log[0].votes,["AI",null]);
  assert.deepEqual(log[0].incidents.map(i=>i.event),["invalid target","ineligible or duplicate"]);
  assert.deepEqual(room.saves,[]);
});

test("disconnect during vote, mid-countdown and last voter",async()=>{
  const r=await start(3);
  r.votes(3,4);
  r.members[2].send("disconnect");
  assert.equal(r.members[0].inbox.at(-2).event,"vote rejected");
  assert.ok(!r.members[0].inbox.at(-1).data.includes("player3"));
  r.votes(4);
  r.tick(10);
  assert.deepEqual(r.saves,["win"]);
  r.members.slice(0,2).forEach(a=>a.send("ready"));
  r.members[0].send("disconnect");
  r.tick(4);
  assert.ok(r.events("ready reset").length);
  const b=await start();
  b.members.forEach(a=>a.send("disconnect"));
  b.tick(120);
  assert.equal(b.events("question").length,1);
  assert.deepEqual(b.saves,[]);
});

test("two independent concurrent lobbies, player bounds, optional agents",async()=>{
  const [a,b,c,d,e]=await Promise.all([start(2),start(7),start(1),start(8),start(1,{WITA_AGENTS:"1"})]);
  assert.equal(b.events("answer").length,8);
  assert.equal(c.requests.length+d.requests.length,0);
  a.votes(1,1);
  e.votes(3);
  assert.equal(e.events("vote result").length,1);
  assert.equal(b.events("vote result").length,0);
  b.votes(8,8,8,8,8,8,8);
  a.tick(10); b.tick(10);
  assert.deepEqual(a.saves,["lose"]);
  assert.deepEqual(b.saves,["win"]);
});

test("full game simulation reproducible across all rules and 2-7 voters",async()=>{
  for (const tie of ["all","single","none"]) for (const self of ["true","false"]) {
    for (let n=2;n<=7;n++) {
      const cfg=settings({WITA_AGENTS:n,WITA_SEED:"s",WITA_TIE:tie,WITA_SELF:self});
      const a=[],b=[];
      const results=await simulate(cfg,6,r=>a.push(r));
      await simulate(cfg,6,r=>b.push(r));
      assert.deepEqual(a,b);
      assert.equal(results.censored,0);
      for (const row of a) {
        assert.deepEqual(row.removed,row.outcomes.find(x=>x.rule===tie).removed);
        assert.equal(row.answers.length,row.voters.length+1);
        if (!cfg.self) assert.ok(row.votes.every((v,i)=>v!==row.voters[i]));
      }
    }
  }
});
