// Wiring test: a vendor stands beside each visible market stall (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('const VENDOR_COUNT=Math.min(furnStalls.length,8);'), 'up to 8 keepers, one per stall');
need(s.includes("n.vendor=vi;n.mode='idle';n.idle=1e9;n.path=null;"), 'keeper pinned idle, detached from paths');
need(s.includes('else if(n.vendor!==undefined){const st=furnStalls[n.vendor],sm=furnMeshes.stalls;'), 'vendor branch ahead of the walk machine');
need(s.includes('n.x=st.x+Math.cos(st.yaw)*0.9;n.y=st.y+Math.sin(st.yaw)*0.9;'), 'keeper stands just off the stall');
need(s.includes('n.yaw=Math.atan2(st.x-n.x,-(st.y-n.y));'), 'keeper faces the stall');
need(s.includes('n.vendor>=sm.count'), 'keeper hidden when its stall is culled by quality');
need(s.includes("n.idle-=dt;if(n.idle<=0){n.mode='walk';"), 'ordinary idle-release untouched');
need(s.includes("rand()<dt*0.008"), 'stall browsing untouched');
if (ok) console.log('STALL_KEEPERS_OK');
else { console.error('STALL_KEEPERS_FAIL'); process.exit(1); }
