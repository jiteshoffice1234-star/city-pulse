// Wiring checks for the Phase 3 lighting polish in main.js: the grade pass
// picks up golden-hour warmth and rain desaturation from the env state, and
// street-light halos breathe with the wet value.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };
const line = (needle) => s.split('\n').find(l => l.includes(needle)) || '';

// 1) grade pass: night, golden hour and rain all drive the shader
const gl = line('gradePass.uniforms.uNight.value = U.night.value');
has(!!gl, 'grade pass night drive still present');
has(gl.includes('uNight.value = U.night.value'), 'night grade line intact');
has(gl.includes('uWarm.value = 0.02 + golden * 0.055'), 'golden-hour warmth drives uWarm');
has(gl.includes("Math.abs(e.el - 0.12) / 0.22"), 'golden window peaks just after sunrise and before sunset');
has(gl.includes('uSat.value = 1.14 - Wn.grey * 0.22'), 'rain desaturates through uSat');
has(gl.includes('Phase 3 lighting polish'), 'grade edit is marked as the Phase 3 polish');

// 2) street-light halos breathe with wet ground
const hl = line('lm.size = 22');
has(hl.includes('22 * (1 + e.wet * 0.18)'), 'halo size scales with the wet value');
has(line('lm.opacity = Math.min(1, U.night.value * 1.1)').includes('1.1'), 'halo opacity rule untouched');

// 3) composer gating unchanged: grade only applies when the composer runs
has(line('if (composer && quality !== \'low\')').length > 0, 'composer gate unchanged');

// 4) cache bumped
has(idx.includes('main.js?v=4.73'), 'index.html serves main.js v=4.73');
has(!idx.includes('main.js?v=4.72'), 'old cache tag gone');

console.log(fail === 0 ? 'GRADE_POLISH_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);
