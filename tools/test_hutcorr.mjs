// Wiring checks for the Phase 3 hut archetype depth in city.js: sheet-roofed
// hut structures get corrugated ridging - alternating-brightness bands laid
// across their flat roofs (lit=0, capped count, inset from the bbox edges).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../city.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const has = (needle, what) => { if (!s.includes(needle)) throw new Error('missing: ' + what); };

has('// corrugated sheet ridging: alternating-brightness bands laid across the', 'corrugation feature comment');
has('const hcAlong = hcEx >= hcEy; // bands repeat along the longer axis', 'band direction from the longer bbox axis');
has('const hcCnt = Math.min(26, Math.floor((hcSpan - 2 * hcPad) / hcStep));', 'band count capped at 26');
has('const hcCol = roof.clone().multiplyScalar(hcI % 2 ? 1.0 : 0.8);', 'alternating band brightness over the roof colour');
has('c.nor.push(0, 1, 0); c.col.push(hcCol.r, hcCol.g, hcCol.b); c.lit.push(0);', 'up-facing bands, non-lit');
if (!main.includes("city.js?v=4.31'")) throw new Error('main.js not importing city.js 4.28');
if (!idx.includes('main.js?v=4.109')) throw new Error('index.html not serving main.js v=4.84');
console.log('HUTCORR_OK');
