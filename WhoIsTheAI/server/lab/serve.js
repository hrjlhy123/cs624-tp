import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { withModel } from "./launcher.js";

const key = process.argv[2];
const job = process.argv.slice(3);
if (job.length && !["pilot","generate","observe"].includes(job[0])) throw Error("Unknown inference job");
await withModel(key,{},async ({ready,env,exited})=>{
  if (!job.length) {
    const [status]=await exited;
    if (status) process.exitCode=status;
    return;
  }
  await ready();
  const [task,id,arg]=job;
  const args=task==="pilot"?[task,id,key]:task==="generate"?[task,id,key,arg]:[task,id,arg,key];
  const worker=spawn(process.execPath,[fileURLToPath(new URL("run.js",import.meta.url)),...args],
    {env,stdio:"inherit",windowsHide:true});
  try {
    const [code]=await once(worker,"exit");
    if (code!==0) process.exitCode=code??1;
  } finally {
    if (worker.exitCode==null) worker.kill();
  }
});
