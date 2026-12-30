import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import { once } from "node:events";
import { MongoClient } from "mongodb";
import { createRequire } from "node:module";

// Exercise the actual default entry and stats adapter without opening a database
// connection, reading existing stats, writing to disk, or sending an AI request.
test("production keeps classic stats and refuses /who even when both local flags are set",async t=>{
  const original={...process.env};
  t.after(()=>{ process.env=original; });
  for (const k in process.env) if (k.startsWith("WITA_")) delete process.env[k];
  Object.assign(process.env,{NODE_ENV:"production",LOCAL_LLM_ENABLED:"true",WITA_WHO_ENABLED:"true",
    OPENAI_API_KEY:"",DOTENV_CONFIG_PATH:"not-a-real-file"});
  let server,record,snapshot;
  const listen=http.Server.prototype.listen;
  t.mock.method(http.Server.prototype,"listen",function(){
    server=this;
    return listen.call(this,0,"127.0.0.1");
  });
  const exists=fs.existsSync;
  t.mock.method(fs,"existsSync",file=>String(file).endsWith("stats.json")?false:exists(file));
  t.mock.method(fs,"writeFileSync",(file,data)=>{
    assert.ok(String(file).endsWith("stats.json"));
    snapshot=JSON.parse(data);
  });
  const db=MongoClient.prototype;
  t.mock.method(db,"connect",async()=>{});
  t.mock.method(db,"close",async()=>{});
  t.mock.method(db,"db",name=>{
    assert.equal(name,"WhoIsTheAI");
    return {collection(key){
      assert.equal(key,"gameStats");
      return {
        async insertOne(doc){record=doc;},
        find(){return this;},sort(){return this;},limit(){return this;},
        async toArray(){return record?[record]:[];},
      };
    }};
  });
  t.mock.method(console,"log",()=>{});
  const {registerHooks}=createRequire(import.meta.url)("node:module");
  const hooks=registerHooks?.({load(url,ctx,next){
    assert.doesNotMatch(url,/\/server\/(lab\/|who\/(?:local|channel|match)\.js)/);
    return next(url,ctx);
  }});
  t.after(()=>hooks?.deregister());
  await import("../server.js");
  if (!server.listening) await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port;
  const client=await import("socket.io-client").catch(()=>null);
  if (client) {
    const socket=client.io(url+"/who",{transports:["websocket"],reconnection:false,
      extraHeaders:{origin:"http://localhost:8081",host:"127.0.0.1:3000"}});
    t.after(()=>socket.disconnect());
    assert.match((await once(socket,"connect_error"))[0].message,/Local play only/);
  }
  assert.equal(record,undefined);
  const {persistResult}=await import("../stats.js");
  persistResult("win",32);
  await new Promise(resolve=>setImmediate(resolve));
  persistResult("lose",40);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(snapshot,{totalGames:2,totalGameTime:72,humanWins:1,aiWins:1});
  assert.equal(record.aiWinRate,0.5);
  // The OS may allocate an ephemeral port on the Fetch blocked-port list.
  const [response]=await once(http.get(url+"/dashboard"),"response");
  assert.equal(response.statusCode,200);
  let body="";
  for await (const chunk of response.setEncoding("utf8")) body+=chunk;
  assert.deepEqual(JSON.parse(body),{...snapshot,aiWinRate:"50.00",avgGameTime:"36s"});
});
