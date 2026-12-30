import { bank, nextItem } from "../config.js";
import { answer, guess, grade, playable, scores, seats, shuffle } from "./rules.js";

function failure(error) {
  if (error.name==="TimeoutError") return {status:"timeout"};
  if (/Insufficient free memory|Resource guard/.test(error.message)) return {status:"failed",reason:"Low memory"};
  if (/digest mismatch|ENOENT/.test(error.message)) return {status:"failed",reason:"Check local files"};
  return {status:"failed",reason:"Local inference failed"};
}

// A match is owned by one local spectator. Send only explicitly public fields until reveal.
export function match(config,{withModel,send,save}) {
  const deck=bank(config.bank);
  const used=new Set(), history=[];
  const controller=new AbortController();
  const {signal}=controller;
  let paused=false, wake, advance, live;
  function publish() {
    if (live && !signal.aborted) send({...live,paused});
  }
  async function checkpoint() {
    signal.throwIfAborted();
    while (paused) {
      await new Promise(resolve=>{wake=resolve;});
      signal.throwIfAborted();
    }
  }

  // Reuse the loaded judge for its remaining targets. On pause, drain the
  // current task and leave the slot before waiting for the spectator.
  async function processTasks(key,tasks,perform,accept) {
    while (tasks.length) {
      await checkpoint();
      try {
        await withModel(key,signal,async ask=>{
          while (tasks.length && !paused) {
            signal.throwIfAborted();
            const task=tasks[0];
            const result=await perform(task,ask);
            signal.throwIfAborted();
            tasks.shift();
            accept(task,result);
            // A timed-out HTTP call can still be decoding. Close its process
            // before asking this judge about another response.
            if (result.status==="timeout" || result.status==="failed") break;
          }
        });
      } catch (e) {
        signal.throwIfAborted();
        for (const task of tasks.splice(0)) accept(task,failure(e));
      }
    }
  }

  async function run() {
    for (let round=1;round<=config.rounds;round++) {
      await checkpoint();
      const item=nextItem(deck,used,Math.random);
      const players=seats(config,history.at(-1)?.players.map(p=>p.alias));
      const guesses=[];
      const base={round,rounds:config.rounds,question:item.text,kind:item.type};
      const show=(phase)=>{
        live={...base,phase,players:players.map(({alias,status,text})=>({alias,status,text})),
          completed:guesses.length,total:players.filter(playable).length*(players.length-1)};
        publish();
      };
      show("answering");
      for (const p of shuffle(players)) {
        await checkpoint();
        const reply=ask=>answer(p,item.text,config.models,ask);
        const accept=(_,result)=>{
          Object.assign(p,result,{correct:grade(config.bank,item,result)});
          show("answering");
        };
        if (p.strategy==="abstain") accept(p,await reply());
        else await processTasks(p.key,[p],(_,ask)=>reply(ask),accept);
      }
      await checkpoint();
      show("guessing");
      for (const {key} of shuffle(players)) {
        const targets=shuffle(players.filter(t=>t.key!==key && playable(t)));
        await processTasks(key,targets,
          (t,ask)=>guess(key,t,item.text,config.models,ask),
          (t,result)=>{
            guesses.push({judge:key,target:t.key,...result});
            show("guessing");
          });
      }
      await checkpoint();
      const result={...base,itemId:item.id,players,guesses};
      history.push(result);
      const totals=scores(config.models,history);
      let warning;
      try { save?.({config,result,totals}); }
      catch { warning="Could not save this round locally."; }
      live={...base,phase:"reveal",history:[...history],totals,warning};
      const next=round<config.rounds ? new Promise(resolve=>{advance=resolve;}) : null;
      publish();
      if (next) await next;
    }
  }
  return {
    run,
    pause(value) {
      if (!live || live.phase==="reveal" || paused===value) return;
      paused=value;
      if (!value) wake?.();
      publish();
    },
    next() { advance?.(); advance=undefined; },
    cancel() {
      controller.abort();
      wake?.();
      advance?.();
    },
  };
}
