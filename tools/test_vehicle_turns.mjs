// Wiring test: junction turns - non-bus vehicles may swing onto a crossing street at a signalised junction (living_city.js).
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const ok = (name, cond) => { if (!cond) { console.error('FAIL ' + name); process.exit(1); } };

// 1. Turn graph: which drivable paths meet at each signalised junction.
ok('jPaths map built', src.includes('const jPaths=new Map();'));
ok('jPaths filled from path sigs', src.includes('jPaths.set(sg.j,a);'));
ok('turn graph built from activePaths', /for\(const p of activePaths\)\{if\(!p\.sigs\)continue;for\(const sg of p\.sigs\)/.test(src));

// 2. Buses keep their routes: the turn branch is guarded to non-bus vehicles.
ok('bus excluded from turning', /v\.type!=='bus'&&v\.turnCd>0/.test(src) && /v\.type!=='bus'&&jPaths\.size&&v\.p\.sigs/.test(src));

// 3. The switch: path, s, direction and gap are swapped; the s lands near the junction on the target path.
ok('vehicle switches path', src.includes('v.p=o.p;v.s=bs;'));
ok('gap reset on turn', src.includes('v.gap=undefined;v.turnCd=14+rand()*14;'));
ok('target s refined near the junction', src.includes('let bs=o.s,bd=Infinity;'));

// 4. Per-vehicle cooldown set at spawn, and a skip branch when no cross street or the dice say no.
ok('turnCd initialised at spawn', src.includes(',stopTimer:0,turnCd:0});'));
ok('skip branch sets a retry cooldown', src.includes('else v.turnCd=6+rand()*6;'));

// 5. Turn rate is gated, so most vehicles run straight through.
ok('turn chance gated', src.includes('rand()<0.3){const o=cands['));

console.log('VEHICLE_TURNS_OK');
