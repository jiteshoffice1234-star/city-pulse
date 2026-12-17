// Wiring checks for the Phase 3 follow camera mode: living_city exposes the
// lead rake's point and heading, main.js drives a trailing camera off it, the
// dock has the button, Escape leaves the mode, and Real data only blocks it.
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const lc = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let fail = 0;
const has = (cond, what) => { if (!cond) { console.log('MISS: ' + what); fail++; } };
const line = (needle) => s.split('\n').find(l => l.includes(needle)) || '';

// 1) living_city.js exposes followPoint
has(lc.includes('function followPoint()'), 'living_city defines followPoint');
has(lc.includes('activeTrainCount < 1) return null'), 'followPoint guards when no rakes are active');
has(lc.includes('trains[0]; if (!tr) return null'), 'followPoint guards a missing rake entry');
has(lc.includes('dx: q.dx * tr.dir, dy: q.dy * tr.dir'), 'followPoint heading respects train direction');
has(/return \{update,setQuality,setVisible,setDispatchMode,followPoint,/.test(lc), 'followPoint is on the module return');

// 2) main.js follow mode
has(s.includes('const fp = livingCity ? livingCity.followPoint() : null;'), 'updateCamera reads the follow point');
has(s.includes("if (!fp) { setMode('explore'); toast('No train running right now.'); }"), 'follow falls back to explore with a toast when no rake runs');
has(s.includes("camera.position.lerp(new THREE.Vector3(fp.x - fp.dx * 55, 22, -fp.y + fp.dy * 55)"), 'follow camera trails behind and above the rake');
has(s.includes('followLook.lerp(new THREE.Vector3(fp.x, 8, -fp.y)'), 'follow look target smoothed');
has(s.includes("let followLook = new THREE.Vector3();"), 'followLook declared');
has(idx.includes('<button class="btn" data-mode="follow">Follow</button>'), 'dock has the Follow button');
has(s.includes("if (!$('#realonly') || $('#realonly').checked)"), 'Real data only blocks entering follow');
has(s.includes("if (!livingCity || !livingCity.followPoint()) { toast('No train running right now.'); return; }"), 'setMode refuses follow with no live rake');
has(s.includes("follow: 'Follow mode: the camera rides with a local. Press Esc to leave.'"), 'follow hint text present');
has(s.includes("if (e.key === 'Escape' && (mode === 'follow' || mode === 'drone')) { setMode('explore'); return; }"), 'Escape leaves follow before the help handler');
has(s.includes("if (prev === 'follow') { const fp = livingCity && livingCity.followPoint();"), 'leaving follow restores the explore camera near the rake');

// 3) cache bumps
has(idx.includes('main.js?v=4.114'), 'index.html serves main.js v=4.76');
has(s.includes("living_city.js?v=4.85"), 'main.js imports living_city v=4.85');
has(!idx.includes('main.js?v=4.75'), 'old main cache tag gone');

console.log(fail === 0 ? 'FOLLOW_MODE_OK' : 'FAIL=' + fail);
process.exit(fail === 0 ? 0 : 1);
