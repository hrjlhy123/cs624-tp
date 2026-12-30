// Count labelled ballot profiles by final score vector. Seat 0 is the target.
// 420 is divisible by every possible leader count for 2..7 ballots.
import { tieRules } from "../rules.js";

function scores(n, self) {
  let states = new Map([[0, 1]]);
  for (let voter = 1; voter <= n; voter++) {
    const next = new Map();
    for (const [key, mass] of states) {
      for (let i = 0; i <= n; i++) {
        if (!self && i === voter) continue;
        const k = key + 8 ** i;
        next.set(k, (next.get(k) ?? 0) + mass);
      }
    }
    states = next;
  }
  const result = [];
  for (const [key, count] of states) {
    const vector = Array.from({length:n+1}, (_,i) => (key >>> (3*i)) & 7);
    const high = Math.max(...vector);
    result.push([vector.filter(x => x === high).length, vector[0] === high, count]);
  }
  return result;
}

// Independently visit every ordered ballot profile, without the vector DP.
function enumerate(n, self) {
  const counts = Array(n+1).fill(0);
  const mass = Array.from({length:n+1}, () => [0,0]);
  function vote(voter) {
    if (voter > n) {
      let max = 0, k = 0;
      for (const v of counts) {
        if (v > max) { max = v; k = 1; }
        else if (v === max) k++;
      }
      mass[k][Number(counts[0] === max)]++;
      return;
    }
    for (let t = 0; t <= n; t++) {
      if (!self && t === voter) continue;
      counts[t]++;
      vote(voter+1);
      counts[t]--;
    }
  }
  vote(1);
  return mass.flatMap(([miss,hit],k) => [[k,false,miss],[k,true,hit]]).filter(x => x[2]);
}

function fraction(a,b) {
  let x=a, y=b;
  while (y) [x,y] = [y,x%y];
  return [a/x,b/x];
}

export function baseline(verify = true) {
  const rows = [];
  for (const self of [true,false]) {
    const wins = new Map(tieRules.map(rule => [rule,[[0n,1n],[0n,1n]]]));
    for (let n=2;n<=7;n++) {
      const states = scores(n,self);
      const profiles = (n+Number(self)) ** n;
      if (verify) {
        const check = enumerate(n,self);
        const sum = (k,h) => states.reduce((s,[i,v,c]) => s+(i===k && h===v ? c : 0),0);
        if (check.some(([k,h,c]) => c !== sum(k,h)) ||
            check.reduce((s,x)=>s+x[2],0)!==profiles || states.reduce((s,x)=>s+x[2],0)!==profiles)
          throw Error("Profile mismatch");
      }
      for (const rule of tieRules) {
        const mass = profiles * 420;
        let hit=0, ties=0, other=0;
        const miss = Array(n+1).fill(0);
        for (const [k,target,count] of states) {
          const weight = 420 * count;
          if (k>1) ties += weight;
          const removed = rule==="all" ? k : rule==="none" && k>1 ? 0 : 1;
          const success = target ? weight*removed/k : 0;
          hit += success;
          other += weight*removed-success;
          miss[n-removed] += weight-success;
        }
        // W[n] = hit + sum(miss[j]*W[j]); move self-loop to the left.
        const known = wins.get(rule);
        let a = BigInt(hit), b = 1n;
        for (let j=2;j<n;j++) {
          const [p,q] = known[j];
          a = a*q + BigInt(miss[j])*b*p;
          b *= q;
        }
        const [p,q] = fraction(a, b*BigInt(mass-miss[n]));
        known[n]=[p,q];
        rows.push({n,self,rule,profiles,ballot:1/(n+Number(self)),tie:ties/mass,
          roundHit:hit/mass, hitExact:fraction(BigInt(hit),BigInt(mass)).join("/"),
          falseFraction:other/(mass*n), gameWin:Number(p)/Number(q), gameExact:[p,q].join("/")});
      }
    }
  }
  return rows;
}
