// Wiring test: walkers pause to browse market stalls (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const furnStalls=furnPlacements.stalls;'), 'stall positions reachable from the living-city scope');
need(s.includes("if(n.browseCd>0)n.browseCd-=dt;else if(rainWet<0.3&&rand()<dt*0.008){const st=furnStalls.find(q=>(q.x-n.x)**2+(q.y-n.y)**2<49);if(st){n.mode='idle';n.idle=4+rand()*8;n.browseCd=90+rand()*90;}}"), 'walking peds near a stall chance-pause into idle, 4-12 s, then move on with a long cooldown');
need(s.includes('rainWet<0.3'), 'no browsing starts in rain');
need(s.includes('(q.x-n.x)**2+(q.y-n.y)**2<49'), 'browse radius is 7 m');
need(s.includes("n.s+=dt*n.speed*(n.followF||1)*(n.age==='child'?1.1:1)*pedHurry;"), 'walker advance unchanged');
need(s.includes("stalls.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });"), 'stall placements untouched');
need(s.includes("else if(n.mode==='idle'){n.idle-=dt;if(n.idle<=0){n.mode='walk';n.idle=2+rand()*6;}}"), 'idle release unchanged so browsers rejoin the walk');
if (ok) console.log('STALL_BROWSE_OK');
else { console.error('STALL_BROWSE_FAIL'); process.exit(1); }
