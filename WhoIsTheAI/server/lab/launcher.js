import fs from "node:fs";
import os from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { enabled, external, select, verify, digest } from "./files.js";
import { connectLocal, resources } from "./local.js";

const checked=new Map();
async function checkedFile(key,signal,cache) {
  if (!cache) return verify(key,signal);
  const file=external("weights",select(key).file);
  const {size,mtimeMs,ctimeMs,ino}=fs.statSync(file);
  const signature=[size,mtimeMs,ctimeMs,ino].join(":");
  if (checked.get(key)!==signature) {
    await verify(key,signal);
    checked.set(key,signature);
  }
  return file;
}

// The launcher owns both the lock and process until exit, including on cancellation.
export async function withModel(key,{vars=process.env,signal,privateSlot=false}={},run) {
  enabled();
  signal?.throwIfAborted();
  const m = select(key);
  const ctx = Number(vars.WITA_CTX || 2048);
  const layers = Number(vars.WITA_GPU_LAYERS ?? 99);
  const reasoning = vars.WITA_REASONING ?? "auto";
  if (!["auto","off"].includes(reasoning)) throw Error("WITA_REASONING must be auto or off");
  const budget = reasoning==="off" ? 0 : Number(vars.WITA_REASONING_BUDGET ?? 256);
  if (reasoning!=="off" && ![256,384].includes(budget)) throw Error("Use a 256 or 384 token reasoning budget");
  const effort = vars.WITA_EFFORT ?? "default";
  const ballotFormat = vars.WITA_BALLOT_FORMAT ?? "free";
  if (!["free","letter"].includes(ballotFormat)) throw Error("Use free or letter ballots");
  if (!["default","low"].includes(effort)) throw Error("WITA_EFFORT must be default or low");
  if (![2048,4096].includes(ctx) || !Number.isInteger(layers) || layers<0 || layers>99) throw Error("Invalid context or GPU layers");
  const lock = external("active.json");
  if (fs.existsSync(lock)) throw Error("Another session or stale active.json; verify the existing process first");
  const exe = external("bin","llama-server.exe");
  const alias = m.sha256+"-"+randomUUID();
  const file = await checkedFile(key,signal,privateSlot);
  const before = await resources();
  if (before.ramFreeMiB < 4096 + m.bytes/1048576 || before.gpuFreeMiB < 1024 + (layers===99 ? m.bytes/1048576 : privateSlot && key==="oss" ? 6800 : 0))
    throw Error("Insufficient free memory. Explicitly configure GPU layers or free memory.");
  const cache=external("cache");
  fs.mkdirSync(cache,{recursive:true});
  const options = ["--offline","--host","127.0.0.1","--port","18473","--parallel","1",
    "--no-webui","--jinja","--reasoning-format","deepseek","-t","4","-c",String(ctx),
    "--reasoning",reasoning,"--reasoning-budget",String(budget),"--reasoning-effort",effort,
    "-ngl",String(layers),"--alias",alias,"-m",file];
  const env={...vars,TEMP:cache,TMP:cache,LLAMA_CACHE:cache,HF_HOME:cache,CUDA_CACHE_PATH:cache,CUDA_VISIBLE_DEVICES:"0"};
  for (const k of Object.keys(env)) if (k.startsWith("LLAMA_ARG_") || k.includes("API_KEY")) delete env[k];
  const probe=spawnSync(exe,["--version"],{env,cwd:cache,encoding:"utf8",windowsHide:true,timeout:15000});
  const version=(probe.stdout||"")+(probe.stderr||"");
  if (probe.status!==0 || !version.includes("12774")) throw Error("Expected llama.cpp b12774: "+version);
  const session={alias,ctx,layers,sha256:m.sha256,exeHash:await digest(exe),
    implHash:await digest(external("bin","llama-server-impl.dll")),
    version,options,reasoning,budget,effort,ballotFormat,before,cpu:os.cpus()[0].model};
  const token=privateSlot ? randomUUID() : undefined;
  if (token) {
    env.LLAMA_API_KEY=token;
    options.push("--cors-origins","localhost");
  }
  signal?.throwIfAborted();
  fs.writeFileSync(lock,JSON.stringify(session),{flag:"wx"});
  try {
    const child=spawn(exe,options,{env,stdio:privateSlot?"ignore":"inherit",cwd:cache,windowsHide:true});
    const exited=once(child,"exit");
    const stop=()=>{ if (child.exitCode==null && !child.signalCode) child.kill(); };
    const ready=async()=>{
      const deadline=Date.now()+180000;
      while (true) {
        signal?.throwIfAborted();
        if (child.exitCode!=null || child.signalCode) throw Error("llama-server failed to start");
        try { return await connectLocal(key,token); }
        catch (e) {
          if (Date.now()>deadline) throw new DOMException("Model load timeout","TimeoutError");
          if (/mismatch|HTTP 40[13]/i.test(e.message)) throw e;
          await wait(500,undefined,{signal});
        }
      }
    };
    process.once("SIGINT",stop);
    process.once("SIGTERM",stop);
    signal?.addEventListener("abort",stop,{once:true});
    try {
      await once(child,"spawn");
      return await run({ready,env,exited});
    } finally {
      signal?.removeEventListener("abort",stop);
      process.off("SIGINT",stop);
      process.off("SIGTERM",stop);
      stop();
      await exited;
    }
  } finally {
    fs.unlinkSync(lock);
  }
}
