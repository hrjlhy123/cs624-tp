// Keep the cloud path independent of the launcher, weights and device probes.
export function enabledHere(env=process.env,platform=process.platform) {
  return platform==="win32" && env.NODE_ENV!=="production" &&
    env.LOCAL_LLM_ENABLED==="true" && env.WITA_WHO_ENABLED==="true";
}

export function directBrowser(request) {
  const headers=request.headers;
  return ["127.0.0.1","::ffff:127.0.0.1"].includes(request.socket.remoteAddress) &&
    ["127.0.0.1:3000","localhost:3000"].includes(headers.host) &&
    ["http://localhost:8081","http://127.0.0.1:8081"].includes(headers.origin) &&
    !Object.keys(headers).some(key=>/^(forwarded|via|x-real-ip|x-forwarded-.*|cf-connecting-ip)$/.test(key));
}

export function registerWho(io,attach) {
  const channel=io.of("/who");
  channel.use((socket,next)=>{
    if (!attach || !enabledHere() || !directBrowser(socket.request) ||
        socket.conn.transport.name!=="websocket" || socket.handshake.query.transport!=="websocket")
      return next(Error("Local play only."));
    next();
  });
  if (attach) channel.on("connection",attach);
}
