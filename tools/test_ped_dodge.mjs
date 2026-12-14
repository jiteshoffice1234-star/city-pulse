// Wiring checks for the Phase 2 pedestrian obstacle-avoidance dodge in
// living_city.js: a walking pedestrian beside traffic sidesteps away from any
// vehicle that closes inside 1.9 m and turns to face it, offset capped at 0.65 m.
// The scan runs only for walking peds within 150 m of the camera.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let fail = 0;
const has = (needle, why) => { if (!src.includes(needle)) { console.log('MISS: ' + why); fail++; } };
has('Phase 2 obstacle avoidance', 'dodge carries an explanatory comment');
has("if(cam){const cdD=Math.hypot(n.x-cam.x,n.y+cam.z);if(cdD<150)", 'scan gated on camera proximity (150 m)');
has('let bdD=3.61,vD=null', '1.9 m dodge radius (squared threshold)');
has('if(!vvD||!vvD.p)continue', 'vehicles without a path are skipped');
has('if(ddD<bdD){bdD=ddD;vD=vvD;}', 'nearest vehicle wins');
has('const oxD=n.x-vD.x,oyD=n.y-vD.y,dD=Math.sqrt(bdD)||1,fD=(1.9-dD)/1.9*0.65;', 'offset scales from distance and tops out at 0.65 m');
has('n.x+=oxD/dD*fD;n.y+=oyD/dD*fD;', 'sidestep applied to the ped position');
has('n.yaw=Math.atan2(oxD,-oyD);', 'ped turns to face away from the vehicle');
if ((src.match(/cdD/g) || []).length !== 2) { console.log('MISS: expected exactly 2 cdD references'); fail++; }
console.log(fail ? 'FAIL=' + fail : 'PED_DODGE_OK');
process.exit(fail ? 1 : 0);
