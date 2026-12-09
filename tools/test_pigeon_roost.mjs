// Pigeon night-settle check. Asserts the shipped formulas in living_city.js
// (roost factor, gated movement/triggers, eased height and squash) and
// simulates the walk branch across a full day.
import { readFileSync } from 'fs';
const src = readFileSync('living_city.js', 'utf8');
const need = [
  "const pgRoost=clamp((0.25-dayF)/0.25,0,1)",
  "pg.dir+=(rand()-.5)*0.9*dt*(1-pgRoost)",
  "if(pgRoost<=0){if(pg.calm>0)pg.calm-=dt",
  "pg.hgt=(0.05+0.03*Math.abs(Math.sin(pg.ph*2)))*(1-pgRoost)",
  "pg.mode==='fly'?flap:0.55*(1-pgRoost)+0.15*pgRoost",
];
for (const n of need) if (!src.includes(n)) { console.error("MISSING " + n); process.exit(1); }
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));
const dayF = t => clamp(Math.min((t-5.5)/1.5,(19.5-t)/1.5),0,1);
const roost = t => clamp((0.25-dayF(t))/0.25,0,1);
// Day: walking moves freely.
let p = {x:100,y:100,dir:0.5};
const move = (pt,t) => { const r = roost(t); pt.x += Math.cos(pt.dir)*0.55*1*(1-r); pt.y += Math.sin(pt.dir)*0.55*1*(1-r); return r; };
move(p, 12); // noon, roost 0
if (Math.hypot(p.x-100,p.y-100) < 0.2) { console.error("FAIL: noon movement frozen"); process.exit(1); }
if (roost(12) !== 0 || roost(8) !== 0 || roost(18) !== 0) { console.error("FAIL: roost should be 0 by day"); process.exit(1); }
// Night: position frozen, triggers off, height and squash settled.
let q = {x:100,y:100,dir:0.5}; const before = {...q};
move(q, 22); // night, roost 1
if (Math.hypot(q.x-before.x,q.y-before.y) > 1e-9) { console.error("FAIL: night movement"); process.exit(1); }
const hgtNight = (0.05+0.03*Math.abs(Math.sin(7*2)))*(1-roost(22));
if (hgtNight > 1e-9) { console.error("FAIL: night height " + hgtNight); process.exit(1); }
const sqNight = 0.55*(1-roost(22))+0.15*roost(22);
if (Math.abs(sqNight-0.15) > 1e-9) { console.error("FAIL: night squash " + sqNight); process.exit(1); }
// Startle trigger stays off while roosted: simulate the trigger gate.
const startleGate = t => roost(t) <= 0;
if (startleGate(22)) { console.error("FAIL: startle fires at night"); process.exit(1); }
if (!startleGate(12)) { console.error("FAIL: startle dead by day"); process.exit(1); }
// Dusk continuity: no jump in walk speed between adjacent samples.
let maxJump = 0, prev = null;
for (let t = 18.8; t <= 19.6; t += 0.01) { const s = 1-roost(t); if (prev !== null) maxJump = Math.max(maxJump, Math.abs(s-prev)); prev = s; }
if (maxJump > 0.027) { console.error("FAIL: walk factor discontinuity " + maxJump); process.exit(1); } // ramp spans dayF 0.25 to 0 (t 19.125 to 19.5), so a 0.01 s step moves the factor by up to ~0.0267
console.log("PIGEON_ROOST_OK");
