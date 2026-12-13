// Wiring test: scheduled UP/DOWN service modelling on the Western Line corridor (living_city.js).
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const ok = (name, cond) => { if (!cond) { console.error('FAIL ' + name); process.exit(1); } };

// 1. The pattern block is evaluable on its own.
const A = src.indexOf('// Phase 2: scheduled UP/DOWN service modelling');
const B = src.indexOf('// Phase 2: simulated timetable');
ok('pattern block present between markers', A >= 0 && B > A);
const { WR_SERVICE, wrHeadway } = new Function(src.slice(A, B) + '\n;return { WR_SERVICE, wrHeadway };')();

// 2. Direction conventions follow the Western Line: UP toward Churchgate (south), DOWN toward Virar/Dahanu (north).
ok('UP terminus is Churchgate', WR_SERVICE.up.terminus === 'Churchgate');
ok('DOWN terminus is Virar', /Virar/.test(WR_SERVICE.down.terminus));

// 3. Headway bands fitted to the direct Virar<->Churchgate services in the published timetable
//    snapshot (data/wr_timetable_snapshot.json, trainhelp.in updated 2026-08-08): UP 8/9/11.5/11/57,
//    DOWN 9/9.5/9.5/14.5/86.5 across 05-11 / 11-16 / 16-21 / 21-24 / 00-05.
ok('morning peak 8 min UP', wrHeadway('up', 9) === 8);
ok('midday 9 min UP', wrHeadway('up', 13) === 9);
ok('evening 11.5 min UP', wrHeadway('up', 18.5) === 11.5);
ok('late night 11 min UP', wrHeadway('up', 23) === 11);
ok('overnight 86.5 min DOWN', wrHeadway('down', 2) === 86.5);
ok('DOWN midday 9.5 min', wrHeadway('down', 13) === 9.5);
// 3b. The snapshot file backs the bands: provenance plus a usable train count per direction.
const snap = JSON.parse(readFileSync(new URL('../data/wr_timetable_snapshot.json', import.meta.url), 'utf8'));
ok('snapshot provenance names source and dates', !!snap.provenance.source_url && !!snap.provenance.snapshot_updated && !!snap.provenance.extracted);
ok('snapshot has UP trains', snap.up.trains.length >= 120);
ok('snapshot has DOWN trains', snap.down.trains.length >= 110);
ok('snapshot notes inner-origin density caveat', snap.provenance.note.includes('inner stations'));

// 4. Timetable rows carry the labels: dir on each arrival, a scheduled-pattern line per station,
//    and the sim day-time captured from update() so the bands track the city clock.
ok('arrivals carry a dir label', src.includes('dir:stDir[si]'));
ok('stDir derived from station latitude order', src.includes("stations.every(o=>o===st||o.y>=st.y)?'UP':'DOWN'"));
ok('pattern line on each row', src.includes("pattern:'UP every ~'+wrHeadway('up',lastDayTime)"));
ok('update() captures dayTime', src.includes('lastDayTime=dayTime||lastDayTime;'));

console.log('WR_SERVICE_OK');
