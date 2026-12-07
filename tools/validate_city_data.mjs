import fs from 'node:fs';

const data = JSON.parse(fs.readFileSync(new URL('../city.json', import.meta.url), 'utf8'));
const failures = [];
const assert = (ok, message) => { if (!ok) failures.push(message); };
const finite = n => Number.isFinite(n);
const pathLength = flat => {
  if (!Array.isArray(flat) || flat.length < 4 || flat.length % 2) return 0;
  let length = 0;
  for (let i = 2; i < flat.length; i += 2) {
    if (![flat[i - 2], flat[i - 1], flat[i], flat[i + 1]].every(finite)) return 0;
    length += Math.hypot(flat[i] - flat[i - 2], flat[i + 1] - flat[i - 1]);
  }
  return length;
};
const pointToPath = (x, y, flat) => {
  let best = Infinity;
  for (let i = 2; i < flat.length; i += 2) {
    const ax = flat[i - 2], ay = flat[i - 1], bx = flat[i], by = flat[i + 1];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
};

assert(Array.isArray(data.origin) && data.origin.length === 2 && data.origin.every(finite), 'origin must be [latitude, longitude]');
assert(Array.isArray(data.win) && data.win.length === 4 && data.win.every(finite), 'win must contain four finite map bounds');
assert(Array.isArray(data.b) && data.b.length > 20000, 'building footprint collection unexpectedly small');
assert(Array.isArray(data.r) && data.r.length > 1000, 'road collection unexpectedly small');
assert(Array.isArray(data.tl) && data.tl.length >= 2, 'rail centreline collection missing');
assert(Array.isArray(data.rail) && data.rail.length >= 2, 'rail geometry collection missing');
assert(Array.isArray(data.pois) && data.pois.length > 100, 'primary POI collection missing');

let invalidBuildings = 0;
for (const row of data.b) {
  if (!Array.isArray(row) || !finite(row[0]) || row[0] <= 0 || !Array.isArray(row[2]) || row[2].length < 4 || row[2].length % 2 || !row[2].every(finite)) invalidBuildings++;
}
assert(invalidBuildings === 0, `${invalidBuildings} invalid building footprint rows`);

let invalidRoads = 0;
for (const row of data.r) {
  if (!Array.isArray(row) || !finite(row[0]) || !Array.isArray(row[2]) || pathLength(row[2]) <= 0) invalidRoads++;
}
assert(invalidRoads === 0, `${invalidRoads} invalid road rows`);

let invalidRailLines = 0;
for (const flat of data.tl) if (pathLength(flat) <= 100) invalidRailLines++;
assert(invalidRailLines === 0, `${invalidRailLines} invalid rail centrelines in DATA.tl`);

let invalidRailGeometry = 0;
for (const row of data.rail) {
  if (!Array.isArray(row) || !finite(row[0]) || !finite(row[1]) || !Array.isArray(row[2]) || row[2].length < 4 || row[2].length % 2 || !row[2].every(finite) || pathLength(row[2]) <= 0) invalidRailGeometry++;
}
assert(invalidRailGeometry === 0, `${invalidRailGeometry} invalid rail geometry segments in DATA.rail`);

const stations = data.pois.filter(p => Array.isArray(p) && p[1] === 'station');
for (const name of ['Bhayandar', 'Mira Road']) {
  const station = stations.find(p => p[0] === name);
  assert(!!station, `required station POI missing: ${name}`);
  if (station) {
    const nearest = Math.min(...data.tl.map(line => pointToPath(station[2], station[3], line)));
    assert(nearest < 250, `${name} is ${nearest.toFixed(1)}m from the nearest rail centreline`);
  }
}

if (failures.length) {
  console.error('City Pulse data validation FAILED:');
  for (const failure of failures) console.error(' - ' + failure);
  process.exit(1);
}
console.log('City Pulse data validation passed');
console.log(JSON.stringify({
  buildings: data.b.length,
  roads: data.r.length,
  railCentrelines: data.tl.length,
  railGeometrySegments: data.rail.length,
  stationPois: stations.length,
  primaryPois: data.pois.length,
  secondaryPois: (data.pois2 || []).length
}, null, 2));
