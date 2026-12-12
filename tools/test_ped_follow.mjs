// Wiring test: footpath crowding compresses walkers into queues behind slower peds (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const pedGroups=new Map();'), 'per-path side groups built each frame');
need(s.includes('if(n.riding||n.rideBus||!n.path||n.path.len<=0||n.cross)continue;'), 'riders, bus riders and road crossers are excluded from the queues');
need(s.includes("const base=cur.mode==='walk'&&!cur.wait?cur.speed:0;"), 'standing, sitting and waiting peds act as stationary obstacles');
need(s.includes('L.sort((a,b)=>a.s-b.s);'), 'each queue is ordered along the path');
need(s.includes('if(k===L.length-1&&gap<0)gap+=cur.path.len;'), 'the wrap pair across the path end is measured the long way');
need(s.includes('if(gap<1.5)eff[k]=Math.max(0.25,Math.min(aEff,base));else eff[k]=base;'), 'followers cap at 1.5 m behind with a 0.25 m/s shuffle floor so jams dissolve');
need(s.includes('cur.followF=cur.speed>0.001?eff[k]/cur.speed:1;'), 'per-ped follow factor written back');
need(s.includes("n.s+=dt*n.speed*(n.followF||1)*(n.age==='child'?1.1:1)*pedHurry;"), 'walker advance applies the follow factor and rain hurry');
need(s.includes("for(let i=0;i<bodies.count;i++){\n      const n=npc[i];n.phase+=dt*(n.mode==='walk'?n.speed*4:0.4)"), 'the ped loop itself is untouched above the follow pass');
need(s.includes('if(pst===\'red\')'), 'signal-driven crossing gate untouched');
if (ok) console.log('PED_FOLLOW_OK');
else { console.error('PED_FOLLOW_FAIL'); process.exit(1); }
