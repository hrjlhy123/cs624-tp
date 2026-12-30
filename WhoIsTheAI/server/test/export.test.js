import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";
import { root } from "../lab/files.js";

test("in-memory export, reread, replay and corrupted ballot rejection",{
  skip:process.platform!=="win32" || process.env.NODE_ENV==="production"
},async t=>{
  const files=new Map();
  const inside=name=>typeof name==="string" && name.startsWith(path.normalize(root)+path.sep);
  const old=process.argv;
  const prev={...process.env};
  t.after(()=>{process.argv=old;process.env=prev;});
  process.env.WITA_AGENTS="3";
  process.env.WITA_BANK="classic";
  process.env.WITA_TIE="all";
  process.env.WITA_SELF="true";
  process.env.WITA_SEED="624306";
  for (const key of ["mkdirSync","appendFileSync","writeFileSync","createReadStream"]) {
    const real=fs[key];
    t.mock.method(fs,key,(name,...args)=>{
      if (!inside(name)) {
        assert.equal(key,"createReadStream");
        return real(name,...args);
      }
      if (key==="createReadStream") return Readable.from([files.get(name)]);
      files.set(name,(files.get(name)??"")+(args[0]??""));
    });
  }
  t.mock.method(console,"table",()=>{});
  async function execute(task,id,arg) {
    process.argv=[old[0],"run",task,id,arg];
    await import("../lab/run.js?case="+id);
  }
  await execute("simulate","example","4");
  await execute("replay","recheck","example");
  const file=(id,base="events.jsonl")=>path.join(root,"runs",id,base);
  const lines=id=>files.get(file(id)).trim().split("\n").map(JSON.parse);
  const orig=lines("example");
  const replay=lines("recheck");
  assert.equal(replay.at(-1).type,"done");
  assert.match(files.get(file("example","summary.csv")),/gameWin/);
  assert.deepEqual(orig.filter(x=>x.type==="round").map(x=>x.outcomes),
    replay.filter(x=>x.type==="round").map(x=>x.outcomes));
  orig[1].votes[0]="invalid";
  files.set(file("example"),orig.map(x=>JSON.stringify(x)).join("\n"));
  await assert.rejects(execute("replay","damaged","example"),/Replay mismatch/);
});
