import { test } from "node:test";
import { once } from "node:events";
import http from "node:http";
import assert from "node:assert/strict";
import { Server } from "socket.io";
import { setupSocket } from "../socketHandler.js";
import { settings } from "../config.js";

const client = await import("socket.io-client").catch(()=>null);
test("loopback: seven Socket.IO clients ready, answer, vote anonymously and close",{
  timeout:12000,skip:!client && "install the existing frontend dependencies"
}, async t=>{
  const server=http.createServer();
  const io=new Server(server);
  const clock={clearInterval,clearTimeout,
    setInterval:fn=>setInterval(fn,20),setTimeout:fn=>setTimeout(fn,10)};
  const saves=[];
  setupSocket(io,{config:settings({}),clock,generate:async()=>"simulated target",persist:r=>saves.push(r)});
  const clients=[];
  t.after(async()=>{
    for (const c of clients) c.disconnect();
    await io.close();
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const end=[];
  const votes=[];
  for (let i=0;i<7;i++) {
    const sock=client.io("http://127.0.0.1:"+server.address().port,{transports:["websocket"],reconnection:false});
    clients.push(sock);
    end.push(once(sock,"gg"));
    let target;
    sock.on("countdown complete",p=>{
      if (p===null) sock.emit("question");
      if (p==="vote") sock.emit("vote");
    });
    sock.once("question",()=>sock.emit("answer","seat "+i));
    sock.on("answer",x=>{if(x.text==="simulated target") target=x.name;});
    sock.on("ballot",options=>{
      assert.equal(options.length,8);
      sock.emit("vote",{vote:target});
    });
    sock.on("vote result",r=>votes.push(r));
  }
  await Promise.all(clients.map(c=>once(c,"connect")));
  for(const sock of clients) sock.emit("ready");
  const results=await Promise.all(end);
  assert.ok(results.every(([r])=>r.result==="win"));
  assert.equal(votes.length,7);
  assert.deepEqual(saves,["win"]);
});
