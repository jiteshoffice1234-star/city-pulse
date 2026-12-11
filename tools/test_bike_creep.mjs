// Wiring test: two-wheelers creep to the front of a red queue (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('let sigF=1,redInfo=null;'), 'red distance slot declared with sigF');
need(s.includes("if(st==='red')redInfo=best.dist;"), 'red-only distance recorded (amber never creeps)');
need(s.includes("if(v.type==='bike'&&redInfo!==null&&redInfo>5.2&&lcF>0&&spd===0)spd=0.65*dt;"), 'bikes creep at 0.65 m/s while held at red past the 5.2 m line');
need(s.includes('advCap(v,spd)'), 'creep still capped by the gap to the leader');
need(s.includes("else{let spd=v.speed*dt*sigF*lcF*rainDrive;if(pedHold)spd=0;else if(v.type==='bike'"), 'creep lives in the same advance branch, skipped while a crossing ped holds the lane');
need(s.includes("if(best.dist<4.5)sigF=1;"), 'existing signal hold tiers untouched');
need(s.includes("if(best&&best.lc.cr.ang<0.7)"), 'level-crossing hold untouched');
need((s.match(/redInfo/g) || []).length === 4, 'redInfo read and written exactly where intended');
if (ok) console.log('BIKE_CREEP_OK');
else { console.error('BIKE_CREEP_FAIL'); process.exit(1); }
