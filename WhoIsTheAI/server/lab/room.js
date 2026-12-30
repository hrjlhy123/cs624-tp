import { setupSocket } from "../socketHandler.js";
import { pick, randomStream, replay } from "../rules.js";

// Drive the same Socket.IO handlers with a deterministic clock, not a test port.
export function virtualRoom(options) {
  let now=0;
  const timers = new Set();
  const sockets = new Map();
  const events = [];
  const schedule = (fn,ms,period) => {
    const t = {fn,at:now+ms,period};
    timers.add(t);
    return t;
  };
  const clock = {
    setInterval:(fn,ms)=>schedule(fn,ms,ms),setTimeout:(fn,ms)=>schedule(fn,ms,0),
    clearTimeout:t=>timers.delete(t),clearInterval:t=>timers.delete(t),
  };
  const io = {
    sockets:{sockets},on(event,fn){ this[event]=fn; },
    emit(event,data){ events.push({event,data}); },
  };
  setupSocket(io,{...options,clock});
  function join(id) {
    const handlers = new Map();
    const inbox = [];
    const socket = { id, on:(e,f)=>handlers.set(e,f), emit:(e,data)=>inbox.push({event:e,data}) };
    sockets.set(id,socket);
    io.connection(socket);
    return {id,inbox,send(name,data){
      if (name==="disconnect") sockets.delete(id);
      handlers.get(name)(data);
    }};
  }
  function tick(seconds) {
    const end = now + seconds*1000;
    for (;;) {
      const t = [...timers].sort((a,b)=>a.at-b.at)[0];
      if (!t || t.at>end) break;
      now=t.at;
      if (t.period) t.at+=t.period;
      else timers.delete(t);
      t.fn();
    }
    now=end;
  }
  return {events,join,tick,flush:()=>new Promise(resolve=>setImmediate(resolve))};
}

export async function simulate(config, count, write) {
  const totals = {games:count,wins:0,losses:0,censored:0,rounds:0};
  for (let i=0;i<count;i++) {
    const seed = config.seed + ":" + i;
    const rows = [];
    const room = virtualRoom({config:{...config,seed},generate:()=>"pass",simulation:row=>{
      const outcomes = replay(row.voters,row.target,row.votes,row.draw ?? 0);
      rows.push(row);
      write({...row,game:i+1,seed,outcomes});
    }});
    const agents = Array.from({length:config.agents},(_,j)=>room.join("v"+j));
    agents.forEach(a=>a.send("ready"));
    room.tick(3);
    agents[0].send("question");
    for (let round=1;round<=100;round++) {
      await room.flush();
      const active = agents.filter(a=>!a.inbox.some(x=>x.event==="eliminated"));
      for (const a of active) a.send("answer","pass");
      room.tick(33);
      for (const a of active) {
        const eligible = a.inbox.findLast(x=>x.event==="ballot").data;
        a.send("vote",{vote:pick(eligible, randomStream(seed,round,"agent",a.id))});
      }
      room.tick(10);
      if (rows.length!==round) throw Error("Round did not resolve");
      const gg = room.events.find(x=>x.event==="gg");
      if (gg) {
        totals[gg.data.result==="win"?"wins":"losses"]++;
        break;
      }
      if (round===100) totals.censored++;
    }
    totals.rounds+=rows.length;
  }
  return {...totals,gameWin:count===totals.censored?null:totals.wins/(count-totals.censored)};
}
