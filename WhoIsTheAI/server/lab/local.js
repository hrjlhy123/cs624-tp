import fs from "node:fs";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { enabled, external, select } from "./files.js";

const address = "http://127.0.0.1:18473";
const exec = promisify(execFile);
let busy = false;

export async function resources() {
  const { stdout } = await exec("nvidia-smi",["-i","0","--query-gpu=memory.used,memory.free,name,driver_version","--format=csv,noheader,nounits"],
    {windowsHide:true,timeout:4000});
  const [used,free,gpu,driver] = stdout.trim().split(/,\s*/);
  const ram = os.freemem()/1048576;
  if (!Number.isFinite(+used + +free)) throw Error("GPU memory unavailable");
  return {gpu, driver, gpuUsedMiB:+used, gpuFreeMiB:+free, ramUsedMiB:Math.ceil(os.totalmem()/1048576-ram),
    ramFreeMiB:Math.floor(ram)};
}

async function request(endpoint, token, opts = {}) {
  const headers={...opts.headers};
  if (token) headers.Authorization="Bearer "+token;
  const res = await fetch(address + endpoint,{signal:AbortSignal.timeout(4000),...opts,headers,redirect:"error"});
  if (!res.ok) throw Error("Local server HTTP " + res.status);
  return res.json();
}

export function parseVisible(data, allowed) {
  const c = data.choices?.[0];
  const content = c?.message?.content;
  if (typeof content !== "string" || /<\/?(?:think|analysis|reasoning|thought)|<\||^\s*(?:analysis|thinking|reasoning):/i.test(content))
    return {error:"missing or unsafe final channel"};
  const visible = content.trim();
  if (c.finish_reason !== "stop" || !visible || [...visible].length>120 || /[\r\n]/.test(visible))
    return {raw:content,error:"invalid or truncated final"};
  if (allowed && (visible.length!==1 || !allowed.includes(visible)))
    return {raw:content,error:"invalid ballot"};
  return {raw:content,visible};
}

export async function inspect(key, token) {
  enabled();
  const m = select(key);
  const session = JSON.parse(fs.readFileSync(external("active.json"),"utf8"));
  const props = await request("/props", token);
  const list = await request("/v1/models", token);
  if (session.sha256 !== m.sha256 || list.data?.length !== 1 || list.data[0].id !== session.alias ||
      !session.alias.startsWith(m.sha256 + "-") || props.total_slots !== 1 ||
      !String(props.build_info).includes("12774") || props.default_generation_settings?.n_ctx !== session.ctx)
    throw Error("Model, engine, slot or context mismatch: "+JSON.stringify({
      alias:list.data?.[0]?.id,build:props.build_info,slots:props.total_slots,
      ctx:props.default_generation_settings?.n_ctx,
    }));
  return {...m,...session,engine:props.build_info};
}

export async function connectLocal(key, token) {
  const info = await inspect(key,token);
  return {info, async call(prompt, seed, task, signal, allowed) {
    if (busy) throw Error("Inference busy; queue disabled");
    const lock = external("inference.lock");
    busy = true;
    const start = performance.now();
    const params = {model:info.alias,seed,temperature:task==="answer"?0.7:0.2,top_p:0.95,
      max_tokens:512,stream:false,cache_prompt:false};
    if (task==="observer" && info.ballotFormat==="letter" && /^[A-I]{1,9}$/.test(allowed))
      params.grammar="root ::= ["+allowed+"]";
    const log = {task,prompt,params,reasoning:info.reasoning ?? "auto",reasoningBudget:info.budget ?? 256,retry:0,timeoutMs:60000};
    let sampler, pending, monitorError, locked;
    try {
      fs.writeFileSync(lock,String(process.pid),{flag:"wx"});
      locked = true;
      if ((await inspect(key,token)).alias!==info.alias) throw Error("Session changed");
      const snapshot = await resources();
      log.before = snapshot;
      if (snapshot.gpuFreeMiB < 512 || snapshot.ramFreeMiB < 2048) throw Error("Resource guard");
      function sample(r) {
        log.peakGpuMiB = Math.max(log.peakGpuMiB || 0,r.gpuUsedMiB);
        log.peakRamMiB = Math.max(log.peakRamMiB || 0,r.ramUsedMiB);
      }
      sample(snapshot);
      sampler = setInterval(()=>{
        if (!pending) pending = resources().then(sample).catch(e=>{monitorError=e.message;}).finally(()=>{pending=null;});
      },500);
      const timer = AbortSignal.timeout(log.timeoutMs);
      const t = performance.now();
      const data = await request("/v1/chat/completions",token,{
        method:"POST",headers:{"Content-Type":"application/json"},
        signal:signal ? AbortSignal.any([timer,signal]) : timer,
        body:JSON.stringify({...params,messages:[{role:"user",content:prompt}]}),
      });
      log.requestMs = performance.now()-t;
      if (data.model !== info.alias) throw Error("Response model mismatch");
      log.tokens = data.usage?.completion_tokens;
      log.finishReason = data.choices?.[0]?.finish_reason;
      log.tokensPerSec = data.timings?.predicted_per_second ?? null;
      log.endToEndTokensPerSec = log.tokens && log.requestMs ? 1000*log.tokens/log.requestMs : null;
      log.separateReasoning = Boolean(data.choices?.[0]?.message?.reasoning_content);
      Object.assign(log,parseVisible(data,allowed));
      sample(await resources());
    } catch (err) {
      log.error=err.name+": "+err.message;
    } finally {
      clearInterval(sampler);
      await pending;
      if (monitorError) log.monitorError=monitorError;
      log.elapsedMs=performance.now()-start;
      busy=false;
      if (locked) fs.unlinkSync(lock);
    }
    return log;
  }};
}
