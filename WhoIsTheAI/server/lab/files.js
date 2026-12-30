import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const models = JSON.parse(fs.readFileSync(new URL("models.json", import.meta.url)));
export const root = "D:/WhoIsTheAI-Lab";
const repo = fileURLToPath(new URL("../../../", import.meta.url));
export function external(...parts) {
  if (process.platform !== "win32" || process.env.NODE_ENV === "production") throw Error("Local D: only");
  const file = path.join(root,...parts);
  const relative = path.relative(root,file);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw Error("Invalid D: path");
  for (let p=file; p !== path.dirname(p); p=path.dirname(p)) {
    if (fs.lstatSync(p,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error("No links under lab root");
  }
  if (!path.relative(repo,file).startsWith("..") && path.parse(repo).root===path.parse(file).root)
    throw Error("Output inside repository");
  return file;
}
export function enabled() {
  if (process.env.LOCAL_LLM_ENABLED !== "true" || process.env.NODE_ENV === "production")
    throw Error("Local inference disabled");
}

export async function digest(file,signal) {
  const hash = createHash("sha256");
  for await (const chunk of fs.createReadStream(file,{signal})) hash.update(chunk);
  return hash.digest("hex");
}

export function select(key) {
  if (!Object.hasOwn(models,key)) throw Error("Unknown local model");
  return models[key];
}

export async function verify(key,signal) {
  const m = select(key);
  const file = external("weights",m.file);
  if (fs.statSync(file).size !== m.bytes || await digest(file,signal) !== m.sha256)
    throw Error("Weight digest mismatch: " + key);
  return file;
}

export function output(id) {
  if (!/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id || "")) throw Error("Supply a unique run ID");
  const dir = external("runs",id);
  fs.mkdirSync(external("runs"),{recursive:true});
  fs.mkdirSync(dir);
  const file = external("runs",id,"events.jsonl");
  return {
    write(data) { fs.appendFileSync(file, JSON.stringify({...data,run:id})+"\n"); },
    csv(rows) { fs.writeFileSync(path.join(dir,"summary.csv"),csv(rows),{flag:"wx"}); },
  };
}

function runPath(id) {
  if (!/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(id || "")) throw Error("Invalid input ID");
  return external("runs",id,"events.jsonl");
}

export function readRun(id) {
  return fs.readFileSync(runPath(id),"utf8").trim().split("\n").map(x=>JSON.parse(x));
}

export async function* streamRun(id) {
  const file=fs.createReadStream(runPath(id),{encoding:"utf8"});
  try {
    for await (const line of createInterface({input:file,crlfDelay:Infinity})) yield JSON.parse(line);
  } finally {
    file.destroy();
  }
}

export function csv(rows) {
  const keys = Object.keys(rows[0]);
  return [keys,...rows.map(row=>keys.map(k=>row[k]))]
    .map(line=>line.map(x=>'"'+String(x??"").replaceAll('"','""')+'"').join(",")).join("\r\n")+"\r\n";
}
