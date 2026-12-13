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

// 3. Headway bands: morning peak ~4 min, midday ~9-10, evening peak ~4, late night sparse.
ok('morning peak 4 min UP', wrHeadway('up', 9) === 4);
ok('midday 9 min UP', wrHeadway('up', 13) === 9);
ok('evening peak 4 min UP', wrHeadway('up', 18.5) === 4);
ok('late night 12 min UP', wrHeadway('up', 23) === 12);
ok('overnight 15 min DOWN', wrHeadway('down', 2) === 15);
ok('DOWN midday 10 min', wrHeadway('down', 13) === 10);

// 4. Timetable rows carry the labels: dir on each arrival, a scheduled-pattern line per station,
//    and the sim day-time captured from update() so the bands track the city clock.
ok('arrivals carry a dir label', src.includes('dir:stDir[si]'));
ok('stDir derived from station latitude order', src.includes("stations.every(o=>o===st||o.y>=st.y)?'UP':'DOWN'"));
ok('pattern line on each row', src.includes("pattern:'UP every ~'+wrHeadway('up',lastDayTime)"));
ok('update() captures dayTime', src.includes('lastDayTime=dayTime||lastDayTime;'));

console.log('WR_SERVICE_OK');
