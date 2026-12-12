// Wiring test: pigeons take off when a train nears (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes("for(let ti=0;ti<activeTrainCount;ti++){const tr=trains[ti];if(!tr)continue;const tq=at(tr.p,tr.s),dxT=pg.x-tq.x,dyT=pg.y-tq.y;if(dxT*dxT+dyT*dyT<3600){"), 'train within 60 m of the pigeon triggers takeoff');
need(s.includes("const aw=Math.atan2(dyT,dxT),d=8+rand()*6;"), 'flight targets away from the track');
need(s.includes('pg.calm=5;pg.nf=8+rand()*10;break;}}\n'), 'train flush branch closes cleanly after the pedestrian branch');
need(s.includes("if(pg.mode==='walk')for(let k=0;k<npc.length;k++){const o=npc[k];"), 'pedestrian flush only runs while the pigeon is still walking');
need(s.includes('pg.calm=4;'), 'pedestrian flush calm unchanged');
need(s.includes("if(pgRoost<=0){if(pg.calm>0)pg.calm-=dt;else{for(let ti=0"), 'flush only when awake and calm, night roost untouched');
if (ok) console.log('PIGEON_FLUSH_OK');
else { console.error('PIGEON_FLUSH_FAIL'); process.exit(1); }
