// Wiring test: crows burst upward when a train nears (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes("let flT=0; // flush: a crow bursts upward when a train nears its ground"), 'flush flag per crow');
need(s.includes('if((tq.x-cr.dayCx)**2+(tq.y-cr.dayCy)**2<22500){flT=1;break;}'), 'train within 150 m of the crow circle triggers the flush');
need(s.includes('cr.fl=cr.fl===undefined?flT:cr.fl+(flT-cr.fl)*Math.min(1,dt*2.5);'), 'flush eases in and back out, not a snap');
need(s.includes('cr.ph+=dt*(dayF>0.5?7.5:2.5)+dt*cr.fl*8;'), 'wing flaps speed up during the flush');
need(s.includes('+0.33*roost+cr.fl*7;'), 'crow rises about 7 m during the flush');
need(s.includes('cr.a+=cr.sp*dt;'), 'circle flight untouched');
need(s.includes('const roost=clamp((0.25-dayF)/0.25,0,1),rr=r*(1-roost);'), 'night roost behaviour untouched');
if (ok) console.log('BIRD_FLUSH_OK');
else { console.error('BIRD_FLUSH_FAIL'); process.exit(1); }
