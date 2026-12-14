// Wiring checks for the Phase 3 help-overlay polish: the shortcut card now
// documents the camera modes, and its claims match the behaviour in main.js.
import { readFileSync } from 'fs';
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };

// 1) the help card carries the camera-mode lines
has(idx.includes('<b>Drone / Fly / Follow</b> camera modes from the dock · <b>Esc</b> leaves Drone or Follow'), 'help card documents the camera modes and Esc exits');
has(idx.includes('<b>Fly</b> W A S D move, Q E up and down, Shift is fast · the walking-person button walks at street level'), 'help card documents fly keys and street level');
has(idx.includes('Navigate like Google Earth'), 'help card heading intact');
has(idx.includes('Tap outside the card to close'), 'close hint intact');

// 2) the claims are true in main.js
has(s.includes("if (e.key === 'Escape' && (mode === 'follow' || mode === 'drone')) { setMode('explore'); return; }"), 'Esc really leaves follow and drone');
has(s.includes("camera.quaternion.setFromEuler(new THREE.Euler(fly.pitch, fly.yaw"), 'fly mode really drives the camera');
has(s.includes("k.e ? 1 : 0) - (k.q ? 1 : 0"), 'fly really uses E up and Q down');
has(idx.includes('id="streetbtn"'), 'the street-level button really exists');

console.log(fail === 0 ? 'HELP_POLISH_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);
