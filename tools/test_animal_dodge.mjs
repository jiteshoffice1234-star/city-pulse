// Wiring test: strays turn away from and hurry past nearby traffic (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('v.x=q.x;v.y=q.y;'), 'vehicles cache their ground position for proximity checks');
need(s.includes('a.panic=Math.max(0,(a.panic||0)-dt);'), 'panic decays over about a second');
need(s.includes('if(d2<56.25){const d=Math.sqrt(d2)||1;a.dx+=vx/d*0.5;a.dy+=vz/d*0.5;const l=Math.hypot(a.dx,a.dy)||1;a.dx/=l;a.dy/=l;a.panic=1;}'), 'vehicle within 7.5 m steers the stray away and keeps heading normalised');
need(s.includes('(1+a.panic*0.9);a.y+=a.dy*dt*a.speed*2*(1-anNight)*(1+a.panic*0.9);'), 'hurries nearly double speed while panicked');
need(s.includes('if(v.x===undefined)continue;'), 'vehicles not yet updated are skipped');
need(s.includes("if(anNight<=0&&Math.sin(a.phase*.13)>0.995){a.dx=rand()-.5;a.dy=rand()-.5;}"), 'wander direction changes untouched');
need(s.includes('if(a.assetActor)a.assetActor.model.visible=true;'), 'GLTF strays follow the same panic state');
if (ok) console.log('ANIMAL_DODGE_OK');
else { console.error('ANIMAL_DODGE_FAIL'); process.exit(1); }
