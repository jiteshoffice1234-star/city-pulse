// Animal night-rest check. Asserts the shipped formulas in living_city.js
// (day factor hoisted above the animal loop, night factor, gated gait and
// movement, GLB idle selection) and simulates the gate across a full day.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const dayF=clamp(Math.min((dayTime-5.5)/1.5,(19.5-dayTime)/1.5),0,1);",
  "const a=animals[i],anNight=clamp((0.25-dayF)/0.25,0,1);a.phase+=dt*a.speed*(1-anNight);",
  "if(anNight<=0&&Math.sin(a.phase*.13)>0.995)",
  "a.x+=a.dx*dt*a.speed*2*(1-anNight)*(1+a.panic*0.9);a.y+=a.dy*dt*a.speed*2*(1-anNight)*(1+a.panic*0.9);",
  "const clip=anNight>0.5?(m.idle||m.walk):(m.walk||m.idle);",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
const dayF = t => clamp(Math.min((t-5.5)/1.5,(19.5-t)/1.5),0,1);
const night = t => clamp((0.25-dayF(t))/0.25,0,1);
// Day: gait advances and the animal moves.
if (night(12) !== 0 || night(8) !== 0 || night(18) !== 0) { console.error("FAIL: rest should be 0 by day"); process.exit(1); }
const gait = (dt,t) => dt*1.2*(1-night(t));
if (gait(1,12) !== 1.2) { console.error("FAIL: day gait slowed"); process.exit(1); }
// Night: gait frozen, movement frozen.
if (gait(1,22) !== 0) { console.error("FAIL: night gait " + gait(1,22)); process.exit(1); }
const move = (dt,t) => 0.4*dt*1.2*2*(1-night(t));
if (move(1,22) !== 0) { console.error("FAIL: night movement " + move(1,22)); process.exit(1); }
// GLB clip choice: idle while resting, walk by day.
const pick = (t,m) => night(t)>0.5 ? (m.idle||m.walk) : (m.walk||m.idle);
const m = {walk:'walk', idle:'idle'};
if (pick(22,m) !== 'idle' || pick(12,m) !== 'walk') { console.error("FAIL: clip choice"); process.exit(1); }
if (pick(22,{walk:'walk'}) !== 'walk') { console.error("FAIL: idle-less animal should fall back to walk"); process.exit(1); }
// Dusk continuity: no jump in the movement factor between adjacent samples.
let maxJump = 0, prev = null;
for (let t = 18.8; t <= 19.6; t += 0.01) { const s = 1-night(t); if (prev !== null) maxJump = Math.max(maxJump, Math.abs(s-prev)); prev = s; }
if (maxJump > 0.027) { console.error("FAIL: movement factor discontinuity " + maxJump); process.exit(1); }
console.log("ANIMAL_NIGHT_OK");
