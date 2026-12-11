// Wiring test: platform crowd gathers ahead of an inbound train (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes("else if(n.mode!=='sit'){const L=tr.p.len,dirAhead=tr.dir>0?(st.s-tr.s+L)%L:(tr.s-st.s+L)%L;"), 'pre-arrival gather runs ahead-distance check on the same stop, sitting NPCs stay seated');
need(s.includes('if(dirAhead>4&&dirAhead<180){n.x+=(q.x-n.x)*Math.min(1,dt*.3);n.y+=(q.y+14-n.y)*Math.min(1,dt*.3);}}});'), 'gather pulls toward the same boarding slots at dt*.3, within 180 m ahead only');
need(s.includes('if(tr.stopTimer>0){n.x+=(q.x-n.x)*Math.min(1,dt*.45)'), 'dwell-time boarding crowd untouched');
need(s.includes('n.boardTimer>6){n.riding=true;n.rideTrain=tr;'), 'boarding into the coach state machine untouched');
need(s.includes("const st=stops.filter(s=>s.p===tr.p).sort((a,b)=>Math.abs(a.s-tr.s)-Math.abs(b.s-tr.s))[0];"), 'nearest-stop pick unchanged');
need(s.includes("platformPeople.forEach((n,i)=>{const tr=trains[i%Math.max(1,activeTrainCount)];"), 'platform crowd roster unchanged');
if (ok) console.log('PLATFORM_GATHER_OK');
else { console.error('PLATFORM_GATHER_FAIL'); process.exit(1); }
