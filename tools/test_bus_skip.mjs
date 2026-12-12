// Wiring test: buses skip stops with no alighters and no waiting passengers (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const q0=at(v.p,ahead),hasA=npc.some(pn=>pn.rideBus===v&&pn.boardS===ahead)'), 'alighter check reads riders boarding at this stop');
need(s.includes('hasW=npc.some(hw=>hw.wait&&hw.wait.bus&&(hw.wait.bus.x-q0.x)**2+(hw.wait.bus.y-q0.y)**2<625)'), 'waiting-passenger check reads shelter waiters within 25 m of the stop');
need(s.includes('if(hasA||hasW){v.stopTimer=6+rand()*8;'), 'dwell only when someone alights or waits');
need(s.includes('if(pn.rideBus===v&&pn.boardS!==v.lastStop){pn.rideBus=null;'), 'alighting state machine untouched');
need(s.includes("else{v.s=(v.s+advCap(v,pedHold?0:v.speed*rainDrive*dt*sigF*lcF)*v.dir)%v.p.len;if(v.s<0)v.s+=v.p.len;if(distance>30)v.lastStop=null;}"), 'bus advance branch untouched (rain slows the base speed, pedHold holds it');
need(s.includes('if(distance<13&&ahead!==v.lastStop){v.s=ahead;v.lastStop=ahead;'), 'stop trigger and lastStop latch unchanged');
if (ok) console.log('BUS_SKIP_OK');
else { console.error('BUS_SKIP_FAIL'); process.exit(1); }
