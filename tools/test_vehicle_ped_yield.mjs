// Wiring test: road traffic holds for pedestrians actually crossing (living_city.js).
import { readFileSync } from 'fs';
const s = readFileSync(new URL('../living_city.js', import.meta.url), 'utf8');
let ok = true;
const need = (cond, msg) => { if (!cond) { ok = false; console.error('MISSING', msg); } };
need(s.includes('let crossers=[]; // pedestrians mid-crossing this frame, for vehicle yield'), 'crosser list declared');
need(s.includes('crossers.length=0;for(const cn of npc)if(cn.cross&&!cn.riding)crossers.push(cn);'), 'crossers gathered fresh each frame, riders excluded');
need(s.includes('let pedHold=false; // hold for a pedestrian actually crossing this road'), 'pedHold flag per vehicle');
need(s.includes('if(crossers.length){const qa=at(v.p,(v.s+v.dir*6+v.p.len)%v.p.len);for(const cn of crossers){if((qa.x-cn.x)**2+(qa.y-cn.y)**2<9){pedHold=true;break;}}}'), 'vehicle checks the point 6 m ahead against a 3 m ped radius');
need(s.includes('if(pedHold)spd=0;else if(v.type===\'bike\'&&redInfo!==null&&redInfo>5.2&&lcF>0&&spd===0)spd=0.65*dt;'), 'general advance holds on pedHold and creep never runs while a ped crosses');
need(s.includes('advCap(v,pedHold?0:v.speed*rainDrive*dt*sigF*lcF)'), 'bus advance holds on pedHold too');
if (ok) console.log('VEHICLE_PED_YIELD_OK');
else { console.error('VEHICLE_PED_YIELD_FAIL'); process.exit(1); }
