// Wiring test: rain hurries pedestrians and slows road traffic (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('rainDrive=1-rainWet*.18,pedHurry=1+rainWet*.3,'), 'rain factors computed with the umbrella/shelter state from live rainWet');
need(s.includes("n.s+=dt*n.speed*(n.followF||1)*(n.age==='child'?1.1:1)*pedHurry;"), 'walking peds hurry up to 30% as rain peaks');
need(s.includes('advCap(v,pedHold?0:v.speed*rainDrive*dt*sigF*lcF)'), 'bus-branch advance slows with rain (ped yield hold on top');
need(s.includes('else{let spd=v.speed*dt*sigF*lcF*rainDrive;'), 'general advance slows with rain');
need(s.includes("if(v.type==='bike'&&redInfo!==null&&redInfo>5.2&&lcF>0&&spd===0)spd=0.65*dt;"), 'bike red-queue creep still triggers on the zero-speed check');
need(s.includes('umbrellaOpenNow=rainWet>0.22;'), 'umbrella gate untouched');
need(s.includes('const shelterMul=1-Math.min(.62,rainWet*.62)'), 'crowd thinning untouched');
need(s.includes('birdOut=1-Math.min(1,rainWet*1.9)'), 'bird sheltering untouched');
if (ok) console.log('RAIN_BEHAVIOUR_OK');
else { console.error('RAIN_BEHAVIOUR_FAIL'); process.exit(1); }
