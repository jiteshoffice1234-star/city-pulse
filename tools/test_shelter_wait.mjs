// Wiring test: pedestrians wait at bus shelters (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const busStops='), 'busStops map built');
need(s.includes("busStops.get(n.path)"), 'walk branch reads its path\'s stops');
need(s.includes('n.wait={bus:st}'), 'shelter wait trigger');
need(s.includes('n.busTtl=5+rand()*9'), 'wait duration 5-14 s');
need(s.includes('n.stopCd=20'), 'cooldown after a shelter wait');
need(s.includes('if(n.stopCd>0)n.stopCd-=dt'), 'cooldown ticks down');
need(s.includes('if(st.side===(sw>0?1:-1)){n.wait={bus:st}'), 'same-side peds wait at the shelter; far-side peds jaywalk across (test_boarding_gate)');
need(s.includes('ss+=2'), 'refinement scan around the coarse projection');
need(s.includes('hit.d>85*85'), 'stop-to-path distance cap');
need(s.includes('n.wait={trig}'), 'kerb wait on walk red still present');
need(s.includes('n.waitT>25'), 'kerb wait give-up still present');
need(s.includes("n.mode==='walk'&&!n.wait"), 'animation gate covers shelter waits');
need(s.includes('if(n.wait.bus){'), 'wait branch splits signal vs shelter waits');
if (ok) console.log('SHELTER_WAIT_OK');
else { console.error('SHELTER_WAIT_FAIL'); process.exit(1); }
