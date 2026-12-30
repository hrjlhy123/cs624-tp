import { match } from "./match.js";
import { names, settings } from "./rules.js";
import { availability, localGame } from "./local.js";
import { enabledHere, directBrowser } from "./access.js";

export function spectatorRoom({inventory=availability,create=localGame}={}) {
  let current;
  function inspect() {
    try { return inventory(); }
    catch { return {missing:[],error:"Cannot access the local model directory."}; }
  }
  const attach=socket=>{
    const send=data=>socket.emit("state",data);
    const reject=message=>socket.emit("unavailable",message);
    const allowed=()=>enabledHere() && directBrowser(socket.request);
    function catalog() {
      if (!allowed()) return reject("Local play only.");
      socket.emit("catalog",inspect());
    }
    catalog();
    socket.on("catalog",catalog);
    socket.on("start",async input=>{
      if (!allowed()) return reject("Local play only.");
      if (current) return reject("A local game is already running.");
      let config;
      try { config=settings(input); }
      catch (e) { return reject(e.message); }
      const {error,missing}=inspect();
      if (error) return reject(error);
      const absent=config.models.filter(key=>missing.includes(key));
      if (absent.length) return reject("Missing local weights: "+absent.map(k=>names[k]).join(", "));
      let game;
      try { game=match(config,{...create(),send}); }
      catch { return reject("Could not initialize the local game."); }
      current={owner:socket,game};
      try { await game.run(); }
      catch (e) {
        if (e.name!=="AbortError") reject("Game stopped. Check the local inference service.");
        if (socket.connected) send({phase:"idle"});
      } finally {
        current=null;
      }
    });
    socket.on("control",action=>{
      if (current?.owner!==socket || !allowed()) return;
      const {game}=current;
      if (action==="next") game.next();
      if (action==="cancel") game.cancel();
      if (action==="pause" || action==="resume") game.pause(action==="pause");
    });
    socket.on("disconnect",()=>{
      if (current?.owner===socket) current.game.cancel();
    });
  };
  return {attach,stop:()=>current?.game.cancel()};
}
