// Wiring test: pedestrians hold at level-crossing barriers (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('else if(n.wait.lc){const lc=n.wait.lc;'), 'level-crossing wait case in the ped wait branch');
need(s.includes('if(lc.cr.ang>=0.7){n.wait=null;n.crossCd=8;}'), 'pedestrians cross once the barrier lifts');
need(s.includes('else if(n.waitT>60){n.wait=null;n.crossCd=20;}'), 'give-up after 60 s so nobody freezes forever');
need(s.includes('dl>0.3&&dl<3&&lc.cr.ang<0.7'), 'wait triggers 0.3-3 m before a dropped barrier');
need(s.includes('n.wait={lc};n.waitT=0;'), 'barrier wait set');
need(s.includes('n.path.lcs&&n.path.lcs.length&&(!n.crossCd||n.crossCd<=0)'), 'approach check honours the cross cooldown');
need(s.includes('if(n.wait.bus){if(n.waitT>=n.busTtl)'), 'bus wait case intact');
need(s.includes('const trig=n.wait.trig,pst=sigState(trig.j,trig.axis,t);'), 'signal wait case intact');
need((s.match(/n\.wait\.lc/g) || []).length >= 2, 'both lc references present');
need(s.includes("if(best&&best.lc.cr.ang<0.7)"), 'vehicle barrier logic untouched');
if (ok) console.log('LC_PEDS_OK');
else { console.error('LC_PEDS_FAIL'); process.exit(1); }
