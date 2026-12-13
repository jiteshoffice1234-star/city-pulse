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

// 3. Headway bands fitted to all trains calling at Bhayandar in the station-level snapshot
//    (data/wr_bhayandar_timetable.json, mumbailifeline.com, WR dated May 2026, daily services):
//    UP 6/7.5/10.5/7.5/29, DOWN 5/5.5/5/6/17.5 across 05-11 / 11-16 / 16-21 / 21-24 / 00-05.
ok('morning peak 6 min UP', wrHeadway('up', 9) === 6);
ok('midday 7.5 min UP', wrHeadway('up', 13) === 7.5);
ok('evening 10.5 min UP', wrHeadway('up', 18.5) === 10.5);
ok('late night 7.5 min UP', wrHeadway('up', 23) === 7.5);
ok('overnight 17.5 min DOWN', wrHeadway('down', 2) === 17.5);
ok('DOWN midday 5.5 min', wrHeadway('down', 13) === 5.5);
// 3b. The station-level snapshot backs the bands: provenance plus usable train counts per direction.
const snap = JSON.parse(readFileSync(new URL('../data/wr_bhayandar_timetable.json', import.meta.url), 'utf8'));
ok('snapshot provenance names source, vintage and extraction date', !!snap.provenance.source && !!snap.provenance.site_vintage && !!snap.provenance.extracted);
ok('snapshot has UP trains', snap.up.trains.length >= 160);
ok('snapshot has DOWN trains', snap.down.trains.length >= 250);
ok('snapshot is station-level at Bhayandar', snap.provenance.note.includes('calling at Bhayandar'));
ok('snapshot not official, stated', snap.provenance.note.includes('not an official Western Railway timetable'));

// 4. Timetable rows carry the labels: dir on each arrival, a scheduled-pattern line per station,
//    and the sim day-time captured from update() so the bands track the city clock.
ok('arrivals carry a dir label', src.includes('dir:stDir[si]'));
ok('stDir derived from station latitude order', src.includes("stations.every(o=>o===st||o.y>=st.y)?'UP':'DOWN'"));
ok('pattern line on each row', src.includes("pattern:'UP every ~'+wrHeadway('up',lastDayTime)"));
ok('update() captures dayTime', src.includes('lastDayTime=dayTime||lastDayTime;'));

console.log('WR_SERVICE_OK');
