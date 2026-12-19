// Living City simulation layer for City Pulse.
// Procedural, deterministic, lightweight and geographically anchored to existing map data.
// These are illustrative NPCs/assets, not surveyed individuals or branded vehicle replicas.
import { clone as cloneSkinned } from './SkeletonUtils.js?v=4.22';
import { mergeGeoms, paintGeom } from './city.js?v=4.31';

// Phase 3 street furniture placements: deterministic, derived from real road/zone geometry.
export function furniturePlacements(paths, junctions, parkZones, marketZones, at) {
  let s = 1337; const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const lights = [], benches = [], stalls = [];
  for (const p of paths) {
    if (p.kind > 1) continue;
    let placed = 0;
    for (let d = 20; d < p.len - 20 && placed < 8 && lights.length < 170; d += 55) {
      const q = at(p, d);
      const side = (lights.length % 2) ? 1 : -1;
      const lx = q.x - q.dy * side * 5.4, ly = q.y + q.dx * side * 5.4;
      let nearJ = false;
      for (const j of junctions) { if ((j.x - lx) ** 2 + (j.y - ly) ** 2 < 225) { nearJ = true; break; } }
      if (nearJ) continue;
      let tooClose = false;
      for (const L of lights) { if ((L.x - lx) ** 2 + (L.y - ly) ** 2 < 625) { tooClose = true; break; } }
      if (tooClose) continue;
      lights.push({ x: lx, y: ly, yaw: Math.atan2(-q.dx, q.dy) });
      placed++;
    }
  }
  for (const z of parkZones) {
    const n = Math.min(3, Math.max(1, Math.round((z.radius || 40) / 22)));
    for (let k = 0; k < n && benches.length < 32; k++) {
      const a = rand() * 6.283, rr = (0.25 + rand() * 0.3) * (z.radius || 40);
      benches.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
    }
  }
  for (const z of marketZones) {
    const n = rand() < 0.5 ? 1 : 2;
    for (let k = 0; k < n && stalls.length < 12; k++) {
      const a = rand() * 6.283, rr = (0.2 + rand() * 0.35) * (z.radius || 48);
      stalls.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
    }
  }
    const trees = [], bushes = [];
  for (const p of paths) {
    if (p.kind > 1) continue;
    let placed = 0;
    for (let d = 30; d < p.len - 30 && placed < 5 && trees.length < 240; d += 65) {
      const q = at(p, d);
      const side = (trees.length % 2) ? 1 : -1;
      const tx = q.x - q.dy * side * 8.2, ty = q.y + q.dx * side * 8.2;
      let nearJ = false;
      for (const j of junctions) { if ((j.x - tx) ** 2 + (j.y - ty) ** 2 < 289) { nearJ = true; break; } }
      if (nearJ) continue;
      let tooClose = false;
      for (const L of lights) { if ((L.x - tx) ** 2 + (L.y - ty) ** 2 < 36) { tooClose = true; break; } }
      for (const T of trees) { if ((T.x - tx) ** 2 + (T.y - ty) ** 2 < 1600) { tooClose = true; break; } }
      if (tooClose) continue;
      trees.push({ x: tx, y: ty, yaw: rand() * 6.283 });
      placed++;
    }
  }
  for (const z of parkZones) {
    const n = Math.min(7, Math.max(3, Math.round((z.radius || 40) / 9)));
    for (let k = 0; k < n && bushes.length < 90; k++) {
      const a = rand() * 6.283, rr = (0.2 + rand() * 0.6) * (z.radius || 40);
      bushes.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
    }
  }
  for (const z of marketZones) {
    for (let k = 0; k < 3 && bushes.length < 120; k++) {
      const a = rand() * 6.283, rr = (0.3 + rand() * 0.5) * (z.radius || 48);
      bushes.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
    }
  }
  // Phase 3: public dustbins beside the same nodes - markets and park edges, deterministic.
  const bins = [];
  for (const z of marketZones) {
    const n = rand() < 0.6 ? 1 : 2;
    for (let k = 0; k < n && bins.length < 20; k++) {
      const a = rand() * 6.283, rr = (0.15 + rand() * 0.4) * (z.radius || 48);
      bins.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
    }
  }
  for (const z of parkZones) {
    if (bins.length >= 26) break;
    const a = rand() * 6.283, rr = (0.3 + rand() * 0.5) * (z.radius || 40);
    bins.push({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr, yaw: rand() * 6.283 });
  }
  return { lights, benches, stalls, bins, trees, bushes };
}

export function createLivingCity({ THREE, scene, DATA, BUSSTOPS = [], isTouch = false, GLTFLoader = null, terrainHAt = null }) {
  // Phase 3b: actors follow the terrain relief grid (sampler returns 0 on the flat plain, so behaviour there is unchanged).
  const groundY = (x, y) => terrainHAt ? terrainHAt(x, y) : 0;
  const rand = (() => { let s = 90421; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const paths = (DATA.r || []).filter(r => r[0] <= 4).map(r => {
    const f=r[2], pts=[]; for(let i=0;i<f.length;i+=2) pts.push([f[i],f[i+1]]);
    let len=0; for(let i=1;i<pts.length;i++) len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    return {pts,len,kind:r[0]};
  }).filter(p=>p.len>45);
  const rails=(DATA.tl||[]).map(row=>{
    const f=row, pts=[];
    if(Array.isArray(f)) for(let i=0;i<f.length;i+=2) pts.push([f[i],f[i+1]]);
    let len=0; for(let i=1;i<pts.length;i++) len+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    return {pts,len};
  }).filter(p=>p.pts.length>1&&p.len>100);
  // Phase 3: rail ballast and sleepers under the corridor (visual track bed; sleeper tops sit flush under the wheel bottoms at 2.0-1.58-0.38).
  const SLEEPER_STEP = 2.5;
  let sleeperCount = 0;
  for (const rp of rails) sleeperCount += Math.max(2, Math.floor(rp.len / SLEEPER_STEP));
  const railBallastMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 0.1, SLEEPER_STEP + 0.4), new THREE.MeshLambertMaterial({ color: 0x565049 }), sleeperCount);
  const railSleeperMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 0.09, 0.24), new THREE.MeshLambertMaterial({ color: 0x4a4238 }), sleeperCount);
  railBallastMesh.receiveShadow = true;
  railSleeperMesh.receiveShadow = true;
  scene.add(railBallastMesh, railSleeperMesh);
  {
    const sd = new THREE.Object3D();
    let si = 0;
    for (const rp of rails) {
      for (let s = 0; s < rp.len && si < sleeperCount; s += SLEEPER_STEP) {
        const q = at(rp, s);
        const yaw = Math.atan2(q.dx, -q.dy);
        sd.position.set(q.x, groundY(q.x, q.y) - 0.02, -q.y);
        sd.rotation.set(0, yaw, 0);
        sd.updateMatrix();
        railBallastMesh.setMatrixAt(si, sd.matrix);
        sd.position.y = groundY(q.x, q.y);
        sd.updateMatrix();
        railSleeperMesh.setMatrixAt(si, sd.matrix);
        si++;
      }
    }
    railBallastMesh.count = railSleeperMesh.count = si;
    railBallastMesh.instanceMatrix.needsUpdate = true;
    railSleeperMesh.instanceMatrix.needsUpdate = true;
  }
  function at(path,s) {
    let d=((s%path.len)+path.len)%path.len;
    for(let i=1;i<path.pts.length;i++){const a=path.pts[i-1],b=path.pts[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d<=l||i===path.pts.length-1){const t=l?d/l:0;return{x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,dx:(b[0]-a[0])/(l||1),dy:(b[1]-a[1])/(l||1)};}d-=l;}
    return{x:0,y:0,dx:1,dy:0};
  }
  let activePaths=[],activeRoadSamples=[];
  function nearestPath(x,y,list) {
    let best=null;
    if(list===activePaths){for(const sample of activeRoadSamples){const d=(sample.q.x-x)**2+(sample.q.y-y)**2;if(!best||d<best.d)best={...sample,d};}}
    else for(const p of list) for(let s=0;s<p.len;s+=Math.max(20,Math.min(45,p.len/30))){const q=at(p,s),d=(q.x-x)**2+(q.y-y)**2;if(!best||d<best.d)best={p,s,q,d};}
    return best;
  }
  const stations=(DATA.pois||[]).filter(p=>p[1]==='station'&&/^(Bhayandar|Mira Road)$/i.test(p[0])).map(p=>({name:p[0],x:p[2],y:p[3]}));
  const crowdZones=[];
  const crowdKinds=['station','marketplace','mall','cinema','hospital','school','bus_station','park','bank','hotel','gym','temple','pharmacy','college','cafe','fuel','police','fire_station','place_of_worship','church','worship','theme_park','hostel'];
  for(const p of [...(DATA.pois||[]),...(DATA.pois2||[])]) if(crowdZones.length<160&&(p[1]!=='station'||/^(Bhayandar|Mira Road)$/i.test(p[0]))&&crowdKinds.includes(p[1])) crowdZones.push({name:p[0],kind:p[1],x:p[2],y:p[3],radius:p[1]==='station'?95:p[1]==='marketplace'?48:p[1]==='school'?34:p[1]==='park'?40:p[1]==='cafe'?16:24});
  for(const [x,y] of BUSSTOPS)crowdZones.push({name:'Bus stop',kind:'bus_stop',x,y,radius:12});
  activePaths=paths.filter(p=>p.kind<=3);
  for(const p of activePaths)for(let s=0;s<p.len;s+=Math.max(20,Math.min(45,p.len/30)))activeRoadSamples.push({p,s,q:at(p,s)});
  // Small public benches at mapped station/park nodes give sitting NPCs a believable anchor.
  const benchGroup=new THREE.Group(), benchSeatMat=new THREE.MeshLambertMaterial({color:0x79563c}), benchMetalMat=new THREE.MeshLambertMaterial({color:0x454b50});
  for(const z of crowdZones.filter(z=>z.kind==='station'||z.kind==='park')) for(let k=0;k<2;k++){
    const g=new THREE.Group(); const seat=new THREE.Mesh(new THREE.BoxGeometry(2.4,.16,.58),benchSeatMat);seat.position.y=.52;g.add(seat);
    const back=new THREE.Mesh(new THREE.BoxGeometry(2.4,.72,.13),benchSeatMat);back.position.set(0,.91,.23);g.add(back);
    for(const x of [-1,1])for(const zz of [-.2,.2]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.12,.52,.12),benchMetalMat);leg.position.set(x,.26,zz);g.add(leg);}
    g.position.set(z.x+(k?13:-13),groundY(z.x+(k?13:-13),z.y+9),-(z.y+9));g.rotation.y=k?Math.PI:0;benchGroup.add(g);
  }
  scene.add(benchGroup);
  // Bus stop shelters: a roofed waiting bay at every mapped bus stop, set back
  // 6.2 m from the nearest road centreline (clear of every road half-width on
  // file) and aligned along that road.
  const shelterGroup=new THREE.Group(), shelterRoofMat=new THREE.MeshLambertMaterial({color:0xd8d3c8}), shelterPostMat=new THREE.MeshLambertMaterial({color:0x3a4046}), shelterPanelMat=new THREE.MeshLambertMaterial({color:0x2e6b52});
  for(const [sx,sy] of BUSSTOPS){
    const road=nearestPath(sx,sy,activePaths);if(!road||road.d>55*55)continue;
    const qx=road.q.x+road.q.dy*6.2,qy=road.q.y-road.q.dx*6.2;
    const g=new THREE.Group();
    const roof=new THREE.Mesh(new THREE.BoxGeometry(4.4,.14,1.7),shelterRoofMat);roof.position.set(0,2.5,0);g.add(roof);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(4.4,1.15,.09),shelterPanelMat);panel.position.set(0,1.85,-.62);g.add(panel);
    const seat=new THREE.Mesh(new THREE.BoxGeometry(3.6,.14,.5),benchSeatMat);seat.position.set(0,.62,-.42);g.add(seat);
    for(const px of [-1.85,1.85]){const post=new THREE.Mesh(new THREE.BoxGeometry(.14,2.5,.14),shelterPostMat);post.position.set(px,1.25,.6);g.add(post);}
    g.position.set(qx,groundY(qx,qy),-qy);g.rotation.y=Math.atan2(road.q.dy,road.q.dx);shelterGroup.add(g);
  }
  scene.add(shelterGroup);
  const npcCount=isTouch?180:420, npc=[], zonePathCache=new Map();
  let busDwellers=[]; // buses dwelling this frame (one frame stale for the ped loop, dwell lasts 6-14 s)
  let crossers=[]; // pedestrians mid-crossing this frame, for vehicle yield
  const stationZones=crowdZones.filter(z=>z.kind==='station'), marketZones=crowdZones.filter(z=>['marketplace','mall','cinema','cafe','hotel'].includes(z.kind));
  const skin=[0x9b684d,0xb77e5c,0xd09a75,0x81543e,0xe0b18d];
  const shirts=[0x2364aa,0xd64a3c,0x3c8658,0xe0b83f,0xede7dc,0x7b4c99,0x283846,0xd18b52,0x4e8791,0x9a4d58];
  const bodyGeo=new THREE.CapsuleGeometry(0.19,0.62,3,6);
  const headGeo=new THREE.SphereGeometry(0.145,8,6);
  const legGeo=new THREE.CapsuleGeometry(0.065,0.36,2,5), armGeo=new THREE.CapsuleGeometry(0.055,0.34,2,5), hairGeo=new THREE.SphereGeometry(0.17,7,5);
  const bodyMat=new THREE.MeshLambertMaterial({color:0xffffff}), headMat=new THREE.MeshLambertMaterial({color:0xffffff}), legMat=new THREE.MeshLambertMaterial({color:0xffffff});
  const bodies=new THREE.InstancedMesh(bodyGeo,bodyMat,npcCount), heads=new THREE.InstancedMesh(headGeo,headMat,npcCount), eyes=new THREE.InstancedMesh(new THREE.SphereGeometry(.027,6,5),new THREE.MeshLambertMaterial({color:0xf4eee2}),npcCount*2), pupils=new THREE.InstancedMesh(new THREE.SphereGeometry(.012,5,4),new THREE.MeshLambertMaterial({color:0x17191c}),npcCount*2), legsA=new THREE.InstancedMesh(legGeo,legMat,npcCount), legsB=new THREE.InstancedMesh(legGeo,legMat,npcCount), armsA=new THREE.InstancedMesh(armGeo,legMat,npcCount), armsB=new THREE.InstancedMesh(armGeo,legMat,npcCount), hair=new THREE.InstancedMesh(hairGeo,new THREE.MeshLambertMaterial({color:0x29211d}),npcCount);
  const dummy=new THREE.Object3D(), c=new THREE.Color();
  const ZERO=new THREE.Matrix4().makeScale(0,0,0); // Phase 1.6: hidden-actor placeholder matrix
  const EYE_LOCAL=[new THREE.Matrix4().makeTranslation(-0.055,0,.13),new THREE.Matrix4().makeTranslation(0.055,0,.13)],PUP_LOCAL=[new THREE.Matrix4().makeTranslation(-0.055,0,.155),new THREE.Matrix4().makeTranslation(0.055,0,.155)],TMP_M=new THREE.Matrix4(); // Phase 1.6: reusable eye/pupil locals stop 4 Matrix4 allocations per pedestrian per frame
  const cullStats={npc:0,animals:0,vehicles:0};
  const ages=['adult','adult','adult','teen','child','elder']; const genders=['woman','man'];
  for(let i=0;i<npcCount;i++){
    const z=(i<Math.ceil(npcCount*.2)&&stationZones.length?stationZones[i%stationZones.length]:i<Math.ceil(npcCount*.4)&&marketZones.length?marketZones[i%marketZones.length]:crowdZones[Math.floor(rand()*Math.max(1,crowdZones.length))])||{x:0,y:0,radius:60,kind:'street'};
    let near=zonePathCache.get(z); if(!near){near=nearestPath(z.x,z.y,activePaths);zonePathCache.set(z,near);}
    const age=ages[Math.floor(rand()*ages.length)], gender=genders[Math.floor(rand()*2)];
    const scale=age==='child'?0.58+rand()*0.12:age==='teen'?0.82+rand()*0.08:age==='elder'?0.86+rand()*0.08:0.92+rand()*0.2;
    let x=z.x+(rand()-.5)*z.radius*2,y=z.y+(rand()-.5)*z.radius*2;
    if(near&&z.kind==='station'){const q=at(near.p,near.s+(rand()-.5)*40);x=q.x+(rand()-.5)*24;y=q.y+(rand()-.5)*24;}
    const p=near?near.p:(activePaths[i%Math.max(1,activePaths.length)]||null);
    const mode=(age==='adult'||age==='elder')&&(z.kind==='park'||z.kind==='station')&&rand()<0.13?'sit':(z.kind==='marketplace'||z.kind==='station')&&rand()<0.1?'talk':rand()<0.22?'idle':'walk';
    if(mode==='sit'){const side=rand()<.5?-13:13;x=z.x+side;y=z.y+9;}
    npc.push({x,y,ox:x,oy:y,scale,age,gender,phase:rand()*6.28,speed:age==='child'?0.8+rand()*0.5:0.45+rand()*0.55,path:p,s:near?near.s:0,mode,idle:mode==='sit'?12+rand()*25:mode==='talk'?3+rand()*7:rand()*5,zone:z});
    dummy.position.set(x,0.98*scale,-y);dummy.scale.set(scale,scale,scale);dummy.rotation.y=rand()*6.28;dummy.updateMatrix();
    bodies.setMatrixAt(i,dummy.matrix);
    dummy.position.y=1.57*scale;dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);
    c.set(skin[Math.floor(rand()*skin.length)]);heads.setColorAt(i,c);
    c.set(shirts[Math.floor(rand()*shirts.length)]);bodies.setColorAt(i,c);armsA.setColorAt(i,c);armsB.setColorAt(i,c);
    const hairColor=[0x241b17,0x493326,0x171717,0x68442d][Math.floor(rand()*4)];c.set(hairColor);hair.setColorAt(i,c);
    if(gender==='woman'){dummy.position.set(x,1.67*scale,-y);dummy.scale.set(scale,1.15*scale,scale);}else{dummy.position.set(x,1.72*scale,-y);dummy.scale.set(.92*scale,.72*scale,.92*scale);}dummy.updateMatrix();hair.setMatrixAt(i,dummy.matrix);
    c.set([0x292b30,0x39414d,0x51443c,0x6b6b6b][Math.floor(rand()*4)]);legsA.setColorAt(i,c);legsB.setColorAt(i,c);
  }
  for(const m of [bodies,heads,eyes,pupils,legsA,legsB,armsA,armsB,hair]){m.frustumCulled=false;m.renderOrder=8;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}
  // Phase 3 weather: umbrellas appear on a share of pedestrians when the ground is wet, crowds thin in rain, birds shelter.
  const umbCanopy=new THREE.InstancedMesh(new THREE.ConeGeometry(.46,.24,8),new THREE.MeshLambertMaterial({color:0xffffff}),npcCount);
  const umbStick=new THREE.InstancedMesh(new THREE.CylinderGeometry(.016,.016,.42,5),new THREE.MeshLambertMaterial({color:0x2a2a2e}),npcCount);
  const umbCols=[0xe03a3a,0x1e4fd6,0x12a05a,0xf2c018,0xf5f5f5,0x1a1a1e,0xe07a1e,0x8e3ab5];
  for(let i=0;i<npcCount;i++){c.set(umbCols[Math.floor(rand()*umbCols.length)]);umbCanopy.setColorAt(i,c);}
  let qualityPeople=npcCount,qualityCrows=0,qualityPigeons=0,prevShown=-1,umbOpenCount=0,umbrellaOpenNow=false,qualityVehicles=0;
  // Animals: compact quadruped silhouettes, individually animated and placed near parks, lanes and markets.
  const animals=[];
  const animalGeo=new THREE.BoxGeometry(0.42,0.38,0.82), animalHead=new THREE.SphereGeometry(0.22,8,6), animalLegGeo=new THREE.BoxGeometry(0.13,0.3,0.15), animalEarGeo=new THREE.ConeGeometry(0.085,0.2,5), animalTailGeo=new THREE.CylinderGeometry(0.035,0.055,0.46,6), animalMat=new THREE.MeshLambertMaterial({color:0xffffff});
  const animalMesh=new THREE.InstancedMesh(animalGeo,animalMat,isTouch?16:34), animalHeads=new THREE.InstancedMesh(animalHead,animalMat,isTouch?16:34), animalLegs=new THREE.InstancedMesh(animalLegGeo,animalMat,(isTouch?16:34)*4), animalEars=new THREE.InstancedMesh(animalEarGeo,animalMat,(isTouch?16:34)*2), animalTails=new THREE.InstancedMesh(animalTailGeo,animalMat,isTouch?16:34);
  const animalN=isTouch?16:34;
  for(let i=0;i<animalN;i++){
    const z=crowdZones[(i*3)%Math.max(1,crowdZones.length)]||{x:0,y:0,radius:70};
    const cat=i%4===0, s=cat?0.58:0.9, x=z.x+(rand()-.5)*z.radius*2,y=z.y+(rand()-.5)*z.radius*2;
    animals.push({x,y,scale:s,cat,phase:rand()*6.28,dx:rand()-.5,dy:rand()-.5,speed:0.2+rand()*0.35});
    c.set(cat?[0x77716a,0xd5c5a6,0x242424][i%3]:[0xb58a62,0x39322c,0xd0b99b,0x777777][i%4]);animalMesh.setColorAt(i,c);animalHeads.setColorAt(i,c);
  }
  for(const m of [animalMesh,animalHeads,animalLegs,animalEars,animalTails]){m.frustumCulled=false;m.renderOrder=8;scene.add(m);}
  // ---- Phase 2: birds. Crows circle overhead by day and settle toward the parks at night; pigeons work the market and station forecourts, hopping into short flights. ----
  const birdTriG=(()=>{const N=[0,0,0.24],RT=[0.36,0.10,-0.16],RI=[0.08,0.03,-0.28],T=[0,0.01,-0.34],LI=[-0.08,0.03,-0.28],LT=[-0.36,0.10,-0.16];
    const v=new Float32Array([...N,...RT,...RI, ...N,...RI,...T, ...N,...T,...LI, ...N,...LI,...LT]);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(v,3));g.computeVertexNormals();return g;})();
  const crowN=isTouch?7:12, pigeonN=isTouch?12:20;
  const crowMesh=new THREE.InstancedMesh(birdTriG,new THREE.MeshLambertMaterial({color:0x26262a,side:THREE.DoubleSide}),crowN);
  const pigeonMesh=new THREE.InstancedMesh(birdTriG,new THREE.MeshLambertMaterial({color:0x99a0aa,side:THREE.DoubleSide}),pigeonN);
  const birdDummy=new THREE.Object3D();
  const birdZones=crowdZones.filter(z=>['park','station','marketplace'].includes(z.kind));
  const parkZones=crowdZones.filter(z=>z.kind==='park');
  const crows=[],pigeons=[];
  for(let i=0;i<crowN;i++){
    const z=birdZones[i%Math.max(1,birdZones.length)]||{x:0,y:0,radius:40};
    const dayCx=z.x+(rand()-.5)*120,dayCy=z.y+(rand()-.5)*120;
    let nCx=dayCx,nCy=dayCy;
    if(parkZones.length){let best=parkZones[0],bd=(best.x-dayCx)**2+(best.y-dayCy)**2;for(const pz of parkZones){const d=(pz.x-dayCx)**2+(pz.y-dayCy)**2;if(d<bd){bd=d;best=pz;}}nCx=best.x+(rand()-.5)*best.radius;nCy=best.y+(rand()-.5)*best.radius;}
    crows.push({dayCx,dayCy,nCx,nCy,r:16+rand()*24,nR:3+rand()*4,h:14+rand()*18,nH:1.1+rand()*1.4,a:rand()*6.28,sp:(0.22+rand()*0.18)*(i%3?1:-1),ph:rand()*6.28});
  }
  for(let i=0;i<pigeonN;i++){
    const z=birdZones[i%Math.max(1,birdZones.length)]||{x:0,y:0,radius:30};
    const x=z.x+(rand()-.5)*z.radius*1.4,y=z.y+(rand()-.5)*z.radius*1.4;
    pigeons.push({x,y,z,mode:'walk',t:0,nf:8+rand()*10,dir:rand()*6.28,sx:x,sy:y,tx:x,ty:y,ph:rand()*6.28,hgt:0});
  }
  for(const m of [crowMesh,pigeonMesh]){m.frustumCulled=false;m.renderOrder=8;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}
  let sigModelMesh=null,palmMesh=null,treeMesh=null,bushMesh=null,birdGlbLive=false;const palmDummy=new THREE.Object3D();
  // Phase 3: palm placements - parks and marketplace edges, deterministic.
  const palmPlacements=[];
  (function buildPalms(){
    const zones=[...parkZones,...marketZones],n=isTouch?36:80;
    for(let i=0;i<n&&zones.length;i++){
      const z=zones[i%zones.length],ang=rand()*6.283,r=(0.4+rand()*0.55)*z.radius;
      palmPlacements.push({x:z.x+Math.cos(ang)*r,y:z.y+Math.sin(ang)*r,yaw:rand()*6.283});
    }
  })();
  // Road traffic: cars, autos, vans and buses are separate proportions, not one repeated cube.
  const vehicleN=isTouch?70:180, vehicles=[];
  const carG=new THREE.BoxGeometry(1.9,1.15,4.25).translate(0,0.55,0), carCabG=new THREE.BoxGeometry(1.55,0.78,2.25).translate(0,0.72,-0.12);
  const autoG=new THREE.BoxGeometry(1.55,1.55,2.65).translate(0,0.78,0), busG=new THREE.BoxGeometry(2.55,3.05,10.5).translate(0,1.6,0), truckG=new THREE.BoxGeometry(2.5,2.2,7.2).translate(0,1.1,0), bikeG=new THREE.BoxGeometry(0.62,0.55,1.7).translate(0,0.5,0), bikeRiderG=new THREE.BoxGeometry(0.36,0.52,0.42).translate(0,0.95,0.05);
  const VLIGHTS={car:[.6,.6,2.06],auto:[.5,1.05,1.28],bus:[.9,1.05,5.18],truck:[.85,1.1,3.52],bike:[.25,.78,.8],motorcycle:[.25,.78,.8],taxi:[.6,.55,2.06],scooter:[.16,.62,.72]}; // [halfWidth, lampHeight, halfLength] per archetype
  const carMesh=new THREE.InstancedMesh(carG,new THREE.MeshLambertMaterial({color:0xffffff}),vehicleN);
  const cabMesh=new THREE.InstancedMesh(carCabG,new THREE.MeshLambertMaterial({color:0x18232d}),vehicleN);
  const autoMesh=new THREE.InstancedMesh(autoG,new THREE.MeshLambertMaterial({color:0xe8b928}),vehicleN);
  const busMesh=new THREE.InstancedMesh(busG,new THREE.MeshLambertMaterial({color:0xe6e5df}),vehicleN);
  const truckMesh=new THREE.InstancedMesh(truckG,new THREE.MeshLambertMaterial({color:0x8d9ba4}),vehicleN);
  const bikeMesh=new THREE.InstancedMesh(bikeG,new THREE.MeshLambertMaterial({color:0xffffff}),vehicleN);
  const bikeRiderMesh=new THREE.InstancedMesh(bikeRiderG,new THREE.MeshLambertMaterial({color:0x23272c}),vehicleN);
  const taxiBodyMat=new THREE.MeshLambertMaterial({color:0x1c1c1e}),taxiRoofMat=new THREE.MeshLambertMaterial({color:0xe0a91c});
  const taxiMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1.9,1.05,4.25).translate(0,0.55,0),[taxiBodyMat,taxiBodyMat,taxiRoofMat,taxiBodyMat,taxiBodyMat,taxiBodyMat],vehicleN);
  const scooterMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(0.42,0.75,1.55).translate(0,0.55,0),new THREE.MeshLambertMaterial({color:0xb3402f}),vehicleN);
  const busWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(2.42,.86,8.4).translate(0,2.25,0),new THREE.MeshLambertMaterial({color:0x203447}),vehicleN);
  const autoWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(1.42,.58,1.75).translate(0,1.08,-.12),new THREE.MeshLambertMaterial({color:0x273b4a}),vehicleN);
  const vehHeadMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.1,7,5),new THREE.MeshBasicMaterial({color:0xfff3c4,transparent:true,opacity:0,depthWrite:false}),vehicleN*2);
  const vehTailMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.085,7,5),new THREE.MeshBasicMaterial({color:0xff4d38,transparent:true,opacity:0,depthWrite:false}),vehicleN*2);
  const roadWheels=new THREE.InstancedMesh(new THREE.CylinderGeometry(.34,.34,.2,10).rotateZ(Math.PI/2),new THREE.MeshLambertMaterial({color:0x202225}),vehicleN*6);
  const vehicleColors=[0xf3f1eb,0xc8d1d8,0x2c4054,0xb84235,0x6a8d70,0x202020,0x8b6e9c,0xd8ad45];
  const bikeColors=[0xd8433b,0x2f6fb2,0x3f9152,0xe8b928,0x1d1f22,0xdedede,0x8e44ad,0xd97b29];
  for(let i=0;i<vehicleN;i++){
    const p=activePaths[Math.floor(rand()*Math.max(1,activePaths.length))];
    const type=rand()<0.1?'bus':rand()<0.18?'auto':rand()<0.12?'truck':rand()<0.26?'bike':rand()<0.30?'motorcycle':rand()<0.30?'taxi':rand()<0.34?'scooter':'car';
    const routeStops=type==='bus'&&p?BUSSTOPS.map(([sx,sy])=>nearestPath(sx,sy,[p])).filter(q=>q&&q.d<85**2).map(q=>q.s).sort((a,b)=>a-b):[];
    vehicles.push({p,s:rand()*(p?.len||1),dir:rand()<.5?1:-1,speed:type==='bus'?5:type==='truck'?7:type==='auto'?8:type==='bike'||type==='motorcycle'?11.5:type==='scooter'?10.5:10,type,routeStops,stopTimer:0,turnCd:0});
    c.set(vehicleColors[Math.floor(rand()*vehicleColors.length)]);carMesh.setColorAt(i,c);c.set(bikeColors[Math.floor(rand()*bikeColors.length)]);bikeMesh.setColorAt(i,c);
  }
  for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh]){m.frustumCulled=false;m.renderOrder=7;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}
  // ---- Phase 2: traffic signals and junction behaviour on major roads ----
  const junctions=[];
  (function buildJunctions(){
    const cell=8, grid=new Map();
    (DATA.r||[]).forEach((r,ri)=>{const k=r[0];if(k>2||!r[2])return;const f=r[2];for(let i=0;i<f.length;i+=2){const key=Math.round(f[i]/cell)+','+Math.round(f[i+1]/cell);let a=grid.get(key);if(!a){a=new Map();grid.set(key,a);}if(!a.has(ri))a.set(ri,[f[i],f[i+1]]);}});
    const cands=[];
    for(const a of grid.values()) if(a.size>=2){let sx=0,sy=0,n=0;for(const[,p]of a){sx+=p[0];sy+=p[1];n++;}cands.push([sx/n,sy/n]);}
    for(const c of cands){let j=null;for(const jj of junctions){if(Math.hypot(jj.x-c[0],jj.y-c[1])<35){j=jj;break;}}if(j){j.x=(j.x+c[0])/2;j.y=(j.y+c[1])/2;j.n++;}else junctions.push({x:c[0],y:c[1],n:1});}
    junctions.sort((a,b)=>b.n-a.n); if(junctions.length>340) junctions.length=340;
    // axis of each junction: directions of major roads passing within 55 m
    const vgrid=new Map();
    (DATA.r||[]).forEach((r,ri)=>{const k=r[0];if(k>2||!r[2])return;const f=r[2];for(let i=0;i<f.length;i+=2){const key=Math.round(f[i]/cell)+','+Math.round(f[i+1]/cell);let a=vgrid.get(key);if(!a){a=[];vgrid.set(key,a);}a.push([f[i],f[i+1],ri,k]);}});
    const roadK=new Map();
    (DATA.r||[]).forEach((r,ri)=>roadK.set(ri,r[0]));
    for(let ji=0;ji<junctions.length;ji++){const j=junctions[ji];
      const gx=Math.round(j.x/cell),gy=Math.round(j.y/cell);const per=new Map();
      for(let a=-6;a<=6;a++)for(let b=-6;b<=6;b++){const arr=vgrid.get((gx+a)+','+(gy+b));if(arr)for(const[x,y,ri,k]of arr){if(Math.hypot(x-j.x,y-j.y)>55)continue;let e=per.get(ri);if(!e){e={k,x0:x,y0:y,x1:x,y1:y};per.set(ri,e);}else{e.x1=x;e.y1=y;}}}
      const dirs=[...per.values()].sort((a,b)=>a.k-b.k).map(e=>{const dx=e.x1-e.x0,dy=e.y1-e.y0,l=Math.hypot(dx,dy)||1;return{axis:Math.abs(dx)>=Math.abs(dy)?'ew':'ns',k:e.k};});
      j.axisA=dirs.length?dirs[0].axis:'ew';
      const cross=dirs.find(d=>d.axis!==j.axisA);
      j.axisB=cross?cross.axis:(j.axisA==='ew'?'ns':'ew');
      j.off=(ji%5)*8.8;j.kA=dirs.length?dirs[0].k:2;j.hasB=!!cross;j.kB=cross?cross.k:j.kA;
    }
    // per-path signal crossings (which junctions each drivable path passes through, at what distance)
    const pgrid=new Map();
    paths.forEach((p,pi)=>{for(const[x,y]of p.pts){const key=Math.round(x/cell)+','+Math.round(y/cell);let a=pgrid.get(key);if(!a){a=[];pgrid.set(key,a);}a.push(pi);}});
    for(const j of junctions){
      const piSet=new Set();const gx=Math.round(j.x/cell),gy=Math.round(j.y/cell);
      for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){const arr=pgrid.get((gx+a)+','+(gy+b));if(arr)for(const pi of arr)piSet.add(pi);}
      for(const pi of piSet){const p=paths[pi];let best=null,sAcc=0;
        for(let i=1;i<p.pts.length;i++){const A=p.pts[i-1],B=p.pts[i],l=Math.hypot(B[0]-A[0],B[1]-A[1])||1e-6;const t=clamp(((j.x-A[0])*(B[0]-A[0])+(j.y-A[1])*(B[1]-A[1]))/(l*l),0,1);const px=A[0]+(B[0]-A[0])*t,py=A[1]+(B[1]-A[1])*t;const d2=(px-j.x)**2+(py-j.y)**2;if(!best||d2<best.d2)best={d2,s:sAcc+t*l,dx:(B[0]-A[0])/l,dy:(B[1]-A[1])/l};sAcc+=l;}
        if(best&&best.d2<144){const axis=Math.abs(best.dx)>=Math.abs(best.dy)?'ew':'ns';(p.sigs=p.sigs||[]).push({j,s:best.s,axis});}}
    }
    for(const p of paths) if(p.sigs) p.sigs.sort((a,b)=>a.s-b.s);
  })();
  const SIG_CYCLE=44;
  function sigState(j,axis,T){const t=(((T+j.off)%SIG_CYCLE)+SIG_CYCLE)%SIG_CYCLE;const g0=axis===j.axisA?0:22;if(t<g0)return'red';if(t<g0+17)return'green';if(t<g0+20)return'amber';return'red';}
  const sigDark=new THREE.MeshLambertMaterial({color:0x23262a});
  const sigPoleM=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08,0.11,5.6,6).translate(0,2.8,0),sigDark,Math.max(1,junctions.length)*2);
  const sigHeadM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.55,1.35,0.32),sigDark,Math.max(1,junctions.length)*2);
  const sigLampG2=new THREE.SphereGeometry(0.17,8,6);
  const sigLampR=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0xff3b30}),Math.max(1,junctions.length)*2);
  const sigLampA=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0xffb300}),Math.max(1,junctions.length)*2);
  const sigLampGr=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0x30d158}),Math.max(1,junctions.length)*2);
  const pedLampR=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0xff3b30}),Math.max(1,junctions.length)*2);
  const pedLampG=new THREE.InstancedMesh(sigLampG2,new THREE.MeshBasicMaterial({color:0x30d158}),Math.max(1,junctions.length)*2);
  const sigDummy=new THREE.Object3D();
  const SIG_OUT=7,sigXZ=(j,hi)=>hi?[j.x+SIG_OUT,-j.y]:[j.x,-j.y+SIG_OUT]; // head on the approach side, ~7 m out from the centre along its axis
  junctions.forEach((j,ji)=>{
    [[0,0],[1,Math.PI/2]].forEach(([hi,ry])=>{
      const[sx,sz]=sigXZ(j,hi),jy=groundY(sx,-sz),idx=ji*2+hi;
      sigDummy.position.set(sx,jy,sz);sigDummy.rotation.set(0,0,0);sigDummy.scale.set(1,1,1);sigDummy.updateMatrix();sigPoleM.setMatrixAt(idx,sigDummy.matrix);
      sigDummy.position.set(sx,jy+4.7,sz);sigDummy.rotation.set(0,ry,0);sigDummy.updateMatrix();sigHeadM.setMatrixAt(idx,sigDummy.matrix);
      for(const mesh of [sigLampR,sigLampA,sigLampGr]){sigDummy.position.set(sx,jy+4.7,sz);sigDummy.rotation.set(0,ry,0);sigDummy.scale.set(0,0,0);sigDummy.updateMatrix();mesh.setMatrixAt(idx,sigDummy.matrix);}
      for(const mesh of [pedLampR,pedLampG]){sigDummy.position.set(sx+(hi?0.4:0),jy+2.4,sz+(hi?0:0.4));sigDummy.rotation.set(0,0,0);sigDummy.scale.set(0,0,0);sigDummy.updateMatrix();mesh.setMatrixAt(idx,sigDummy.matrix);}
      sigDummy.scale.set(1,1,1);
    });
  });
  for(const m of [sigPoleM,sigHeadM,sigLampR,sigLampA,sigLampGr,pedLampR,pedLampG]){m.frustumCulled=false;m.renderOrder=8;scene.add(m);}
  // Zebra crossings: white stripe bands across every signalised junction approach,
  // sitting between the signal head (7 m out) and the vehicle stop line (13 m hold).
  const zebraG=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const zebraM=new THREE.InstancedMesh(zebraG,new THREE.MeshLambertMaterial({color:0xe8e4da}),Math.max(1,junctions.length*4*5));
  {
    const zebraDummy=new THREE.Object3D(),ZW=[18,15,12],ZOFF=[-1.84,-0.92,0,0.92,1.84];let zi=0;
    for(const j of junctions){
      for(const[axis,k]of(j.hasB?[[j.axisA,j.kA],[j.axisB,j.kB]]:[[j.axisA,j.kA]])){
        const w=(ZW[k]||12)-1.5;
        for(const sgn of[1,-1])for(const off of ZOFF){
          const cx=axis==='ns'?j.x:j.x+sgn*(10.5+off),cy=axis==='ns'?j.y+sgn*(10.5+off):j.y;
          zebraDummy.position.set(cx,groundY(cx,cy)+0.3+(6-k)*0.03+0.05,-cy);
          zebraDummy.rotation.set(0,axis==='ns'?0:Math.PI/2,0);zebraDummy.scale.set(w,1,0.5);
          zebraDummy.updateMatrix();zebraM.setMatrixAt(zi++,zebraDummy.matrix);
        }
      }
    }
    zebraM.count=zi;zebraM.instanceMatrix.needsUpdate=true;
  }
  zebraM.frustumCulled=false;zebraM.renderOrder=2;scene.add(zebraM);
  let lastSigSec=-1;
  function refreshSignals(T){
    for(let ji=0;ji<junctions.length;ji++){const j=junctions[ji];
      [['ns',0],['ew',Math.PI/2]].forEach(([axis,ry],hi)=>{
        const idx=ji*2+hi,st=sigState(j,axis,T),[sx,sz]=sigXZ(j,hi),jy=groundY(sx,-sz);
        [['r',st==='red'?1:0],['a',st==='amber'?1:0],['g',st==='green'?1:0]].forEach(([which,on],li)=>{
          const mesh=which==='r'?sigLampR:which==='a'?sigLampA:sigLampGr;
          sigDummy.position.set(sx,jy+4.95-li*0.25,sz);sigDummy.rotation.set(0,ry,0);sigDummy.scale.set(on,on,on);sigDummy.updateMatrix();
          const m2=sigDummy.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0,0,0.3));
          mesh.setMatrixAt(idx,m2);
        });
        // pedestrian lamps on the same pole, inverse of the vehicle phase: walk green exactly while vehicles hold at red
        [['r',st!=='red'?1:0],['g',st==='red'?1:0]].forEach(([which,on])=>{const mesh=which==='r'?pedLampR:pedLampG;sigDummy.position.set(sx+(hi?0.4:0),jy+2.4,sz+(hi?0:0.4));sigDummy.rotation.set(0,0,0);sigDummy.scale.set(on,on,on);sigDummy.updateMatrix();mesh.setMatrixAt(idx,sigDummy.matrix);});
      });
    }
    for(const m of [sigLampR,sigLampA,sigLampGr])m.instanceMatrix.needsUpdate=true;
  }
  // Trains: nine-coach suburban sets with open-looking window bands, seats and sliding door panels.
  const trainSets=[]; let layerVisible=true;
  let dispatchMode=false;
  let frameCountForCrowd=0;
  const coachBodyG=new THREE.BoxGeometry(3.0,0.35,19.5).translate(0,-1.55,0), roofG=new THREE.BoxGeometry(3.0,0.3,19.5).translate(0,1.58,0), lowerWallG=new THREE.BoxGeometry(0.12,1.55,19.5), upperWallG=new THREE.BoxGeometry(0.12,0.72,19.5), windowG=new THREE.BoxGeometry(0.045,1.05,1.55), seatG=new THREE.BoxGeometry(0.65,0.5,1.1), doorG=new THREE.BoxGeometry(0.08,2.15,1.1);
  const coachBodyMat=new THREE.MeshLambertMaterial({color:0xe7e7e3}), windowMat=new THREE.MeshLambertMaterial({color:0x263d54,transparent:true,opacity:0.82}), seatMat=new THREE.MeshLambertMaterial({color:0x244d82}), doorMat=new THREE.MeshLambertMaterial({color:0xd3d6d4});
  const coachCount=Math.max(1,rails.length*2)*12, trainBodies=new THREE.InstancedMesh(coachBodyG,coachBodyMat,coachCount), trainRoofs=new THREE.InstancedMesh(roofG,coachBodyMat,coachCount), trainLowerWalls=new THREE.InstancedMesh(lowerWallG,coachBodyMat,coachCount*2), trainUpperWalls=new THREE.InstancedMesh(upperWallG,coachBodyMat,coachCount*2), trainWindows=new THREE.InstancedMesh(windowG,windowMat,coachCount*12), trainSeats=new THREE.InstancedMesh(seatG,seatMat,coachCount*8), trainDoors=new THREE.InstancedMesh(doorG,doorMat,coachCount*4);
  const trainLampMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.16,7,5),new THREE.MeshBasicMaterial({color:0xffefc0,transparent:true,opacity:0,depthWrite:false}),Math.max(2,coachCount/12*2)); // headlamp pair on each rake's lead coach
  const trainTailMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(0.14,7,5),new THREE.MeshBasicMaterial({color:0xff2a1e,transparent:true,opacity:0,depthWrite:false}),Math.max(2,coachCount/12*2)); // red tail lamp pair on each rake's last coach
  const trainGlow=new THREE.InstancedMesh(new THREE.BoxGeometry(0.18,0.18,0.18),new THREE.MeshBasicMaterial({color:0xfff2c0}),coachCount), trainWheels=new THREE.InstancedMesh(new THREE.CylinderGeometry(.38,.38,.18,10).rotateZ(Math.PI/2),new THREE.MeshLambertMaterial({color:0x25282b}),coachCount*4);
  // Phase 3 selective interiors: coach interiors (floor, ceiling, handrail poles, light strip) so the ride reads as a real carriage up close. Procedural stylized approximation, not measured.
  const floorG=new THREE.BoxGeometry(2.8,0.12,19.2).translate(0,-0.76,0), ceilG=new THREE.BoxGeometry(2.8,0.1,19.2).translate(0,0.94,0), poleG=new THREE.CylinderGeometry(0.045,0.045,1.6,8).translate(0,0.09,0), stripG=new THREE.BoxGeometry(0.35,0.04,17.5).translate(0,0.86,0);
  const trainFloors=new THREE.InstancedMesh(floorG,new THREE.MeshLambertMaterial({color:0x8a8d90}),coachCount), trainCeils=new THREE.InstancedMesh(ceilG,new THREE.MeshLambertMaterial({color:0xe9e7e0}),coachCount), trainPoles=new THREE.InstancedMesh(poleG,new THREE.MeshLambertMaterial({color:0xb9bec2}),coachCount*5), trainStrips=new THREE.InstancedMesh(stripG,new THREE.MeshBasicMaterial({color:0xfff4d6}),coachCount);
  const trains=[];
  rails.forEach((p,li)=>{
    for(const dir of [1,-1]) trains.push({p,dir,s:(p.len*(0.18+li*.17+(dir < 0 ? 0.45 : 0)))%p.len,speed:15+li*1.5,currentSpeed:15+li*1.5,phase:rand()*60,stopAt:-1,stopTimer:0,base:trains.length*12});
  });
  let activeTrainCount=trains.length;
  const trainDummy=new THREE.Object3D(); let winIndex=0,seatIndex=0,doorIndex=0;
  for(let ti=0;ti<trains.length;ti++)for(let ci=0;ci<12;ci++){
    const idx=ti*12+ci;
    trainBodies.setColorAt(idx,new THREE.Color(ci===0||ci===8?0xdce5e9:0xe8e8e3));
    // 6 windows on each side, with visible interior seating rows.
    for(const side of [-1,1])for(let w=0;w<6;w++){
      trainDummy.position.set(side*1.505,0.42,-7.7+w*2.65);trainDummy.updateMatrix();trainWindows.setMatrixAt(winIndex++,trainDummy.matrix);
    }
    for(let s=0;s<8;s++){
      trainDummy.position.set((s%2?0.65:-0.65),-0.45,-7.2+Math.floor(s/2)*3.4);trainDummy.updateMatrix();trainSeats.setMatrixAt(seatIndex++,trainDummy.matrix);
    }
    for(const side of [-1,1])for(let d=0;d<2;d++){
      trainDummy.position.set(side*1.53,-0.12,-4.5+d*9);trainDummy.updateMatrix();trainDoors.setMatrixAt(doorIndex++,trainDummy.matrix);
    }
  }
  for(const m of [trainBodies,trainRoofs,trainLowerWalls,trainUpperWalls,trainWindows,trainSeats,trainDoors,trainGlow,trainWheels,trainFloors,trainCeils,trainPoles,trainStrips,trainLampMesh]){m.frustumCulled=false;m.renderOrder=8;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}trainTailMesh.frustumCulled=false;trainTailMesh.renderOrder=8;trainTailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(trainTailMesh);
  // Phase 2: junction turn graph - index which drivable paths meet at each
  // signalised junction, so a vehicle crossing on green can swing onto a
  // crossing street instead of always running straight through.
  const jPaths=new Map();
  for(const p of activePaths){if(!p.sigs)continue;for(const sg of p.sigs){let a=jPaths.get(sg.j);if(!a){a=[];jPaths.set(sg.j,a);}a.push({p,s:sg.s,axis:sg.axis});}}
  // Station coordinates are snapped to the closest real rail segment.
  // Phase 3 street furniture (CC0 Mint models): deterministic placements, instanced once the GLBs load.
  const furnPlacements = furniturePlacements(paths, junctions, parkZones, marketZones, at);
  const furnStalls=furnPlacements.stalls;
  // Phase 2: stall keepers. A vendor stands beside each market stall, an idle anchor the browsing crowd flows around. Vendor vi is shown only while stall vi is visible at the current quality.
  const VENDOR_COUNT=Math.min(furnStalls.length,8);
  for(let vi=0;vi<VENDOR_COUNT&&vi<npc.length;vi++){const st=furnStalls[vi],n=npc[vi];if(!st||!n)continue;n.vendor=vi;n.mode='idle';n.idle=1e9;n.path=null;}
  const furnMax = { lights: furnPlacements.lights.length, benches: furnPlacements.benches.length, stalls: furnPlacements.stalls.length, bins: furnPlacements.bins.length };
  const furnMeshes = {};
  const furnGlowMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc87a, transparent: true, opacity: 0, depthWrite: false }), Math.max(1, furnMax.lights * 2));
  const furnPoolMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(5.5, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7a5c2e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), Math.max(1, furnMax.lights));
  furnGlowMesh.frustumCulled = furnPoolMesh.frustumCulled = false;
  furnGlowMesh.count = 0; furnPoolMesh.count = 0;
  const furnStallGlow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb45e, transparent: true, opacity: 0, depthWrite: false }), Math.max(1, furnMax.stalls));
  furnStallGlow.frustumCulled = false; furnStallGlow.count = 0; furnStallGlow.renderOrder = 9;
  const furnDummy = new THREE.Object3D();
  let furnLightBox = new THREE.Box3();
  let furnQualityTier = isTouch ? 'med' : 'high';
  // Phase 3: public dustbins - procedural geometry (no GLB dependency), same
  // instancing path as the other furniture so quality caps and the Real-data-only
  // hide toggle apply through the same code.
  if (furnMax.bins) {
    const binBody = new THREE.CylinderGeometry(0.42, 0.36, 0.78, 8); binBody.translate(0, 0.39, 0); paintGeom(binBody, 0x2e6b3a, 1);
    const binLid = new THREE.CylinderGeometry(0.46, 0.44, 0.09, 8); binLid.translate(0, 0.83, 0); paintGeom(binLid, 0x24552f, 0);
    const binRing = new THREE.TorusGeometry(0.4, 0.035, 6, 12); binRing.rotateX(Math.PI / 2); binRing.translate(0, 0.56, 0); paintGeom(binRing, 0x3a7a46, 0);
    const binGeo = mergeGeoms([binBody, binLid, binRing]);
    binGeo.computeBoundingBox();
    const binMesh = new THREE.InstancedMesh(binGeo, new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, furnMax.bins));
    binMesh.castShadow = true; binMesh.receiveShadow = true; binMesh.visible = layerVisible;
    scene.add(binMesh);
    furnMeshes.bins = binMesh;
    fillFurniture(binMesh, furnPlacements.bins, 1, binGeo.boundingBox);
  }
  function fillFurniture(mesh, items, scale, box) {
    if (!mesh || !box) return;
    items.forEach((it, i) => {
      furnDummy.position.set(it.x, groundY(it.x, it.y) - box.min.y * scale, -it.y);
      furnDummy.rotation.set(0, it.yaw, 0);
      furnDummy.scale.setScalar(scale);
      furnDummy.updateMatrix();
      mesh.setMatrixAt(i, furnDummy.matrix);
    });
    mesh.count = items.length; mesh.instanceMatrix.needsUpdate = true;
  }
  function fillLampGlow() {
    const mesh = furnMeshes.lights; if (!mesh) return;
    const scale = 4.2, ox = 0.45 * scale, oy = -furnLightBox.min.y * scale + 0.78 * scale;
    furnPlacements.lights.forEach((it, i) => {
      for (const sx of [-1, 1]) {
        furnDummy.position.set(it.x + Math.cos(it.yaw) * ox * sx, groundY(it.x, it.y) + oy, -it.y - Math.sin(it.yaw) * ox * sx);
        furnDummy.rotation.set(0, 0, 0); furnDummy.scale.setScalar(1);
        furnDummy.updateMatrix();
        furnGlowMesh.setMatrixAt(i * 2 + (sx > 0 ? 1 : 0), furnDummy.matrix);
      }
    });
    furnGlowMesh.count = Math.min(mesh.count * 2, furnGlowMesh.instanceMatrix.count); furnGlowMesh.instanceMatrix.needsUpdate = true;
  }
  function fillLampPools() {
    const mesh = furnMeshes.lights; if (!mesh) return;
    furnPlacements.lights.forEach((it, i) => {
      furnDummy.position.set(it.x, groundY(it.x, it.y) + 0.06, -it.y);
      furnDummy.rotation.set(0, 0, 0); furnDummy.scale.setScalar(1);
      furnDummy.updateMatrix();
      furnPoolMesh.setMatrixAt(i, furnDummy.matrix);
    });
    furnPoolMesh.count = Math.min(mesh.count, furnPoolMesh.instanceMatrix.count); furnPoolMesh.instanceMatrix.needsUpdate = true;
  }
  function fillStallLanterns() {
    furnPlacements.stalls.forEach((it, i) => {
      furnDummy.position.set(it.x, groundY(it.x, it.y) + 1.55, -it.y);
      furnDummy.rotation.set(0, 0, 0); furnDummy.scale.setScalar(1);
      furnDummy.updateMatrix();
      furnStallGlow.setMatrixAt(i, furnDummy.matrix);
    });
    furnStallGlow.count = Math.min(furnPlacements.stalls.length, furnStallGlow.instanceMatrix.count);
    furnStallGlow.instanceMatrix.needsUpdate = true;
  }
  function furnitureQuality(q) {
    furnQualityTier = q || furnQualityTier;
    const cfg = { low: { lights: 50, benches: 12, stalls: 4, bins: 5 }, med: { lights: 100, benches: 22, stalls: 8, bins: 11 }, high: { lights: 170, benches: 32, stalls: 12, bins: 16 } }[furnQualityTier] || { lights: furnMax.lights, benches: furnMax.benches, stalls: furnMax.stalls, bins: furnMax.bins };
    for (const key of ['lights', 'benches', 'stalls', 'bins']) { const mesh = furnMeshes[key]; if (mesh) mesh.count = Math.min(furnMax[key], cfg[key]); }
    const lc = furnMeshes.lights ? furnMeshes.lights.count : 0;
    furnGlowMesh.count = Math.min(lc * 2, furnGlowMesh.instanceMatrix.count);
    furnPoolMesh.count = Math.min(lc, furnPoolMesh.instanceMatrix.count);
    furnStallGlow.count = Math.min(furnMeshes.stalls ? furnMeshes.stalls.count : 0, furnStallGlow.instanceMatrix.count);
    furnGlowMesh.instanceMatrix.needsUpdate = furnPoolMesh.instanceMatrix.needsUpdate = furnStallGlow.instanceMatrix.needsUpdate = true;
  }

  const stops=stations.flatMap(st=>rails.map(p=>{let b=null;for(let s=0;s<p.len;s+=Math.max(5,p.len/180)){const q=at(p,s),d=(q.x-st.x)**2+(q.y-st.y)**2;if(!b||d<b.d)b={p,s,q,d};}return b&&b.d<250**2?b:null;})).filter(Boolean);

  // Phase 2: scheduled UP/DOWN service modelling on the Western Line corridor.
  // A simulated approximation of typical Mumbai Western Line service, NOT the
  // official WR timetable: UP = toward Churchgate (south), DOWN = toward
  // Virar/Dahanu (north). Headway bands are typical-pattern estimates in minutes;
  // the timetable() rows stay live-position estimates, labelled simulated.
  // Headway bands fitted to ALL trains calling at Bhayandar in a station-level timetable snapshot
  // (mumbailifeline.com, Western Line dated May 2026 per its footer, extracted 2026-12-13;
  // data/wr_bhayandar_timetable.json: 154 UP + 228 DOWN daily services, average gap per band).
  // Third-party snapshot, not an official Western Railway timetable or a live feed.
  const WR_SERVICE={
    up:{terminus:'Churchgate',headway:[[5,11,6],[11,16,7.5],[16,21,10.5],[21,24,7.5],[0,5,29]]},
    down:{terminus:'Virar (Dahanu)',headway:[[5,11,5],[11,16,5.5],[16,21,5],[21,24,6],[0,5,17.5]]}
  };
  function wrHeadway(dirKey,hour){for(const band of WR_SERVICE[dirKey].headway)if(hour>=band[0]&&hour<band[1])return band[2];return 15;}
  // Phase 2b: exact scheduled departures from the station-level snapshot
  // (data/wr_bhayandar_timetable.json, mumbailifeline.com, Western Line dated May 2026).
  // The timetable card lists the next real scheduled calls at Bhayandar (DAILY services),
  // labelled snapshot. When the city clock runs, scene rakes departing Bhayandar hold for
  // a snapshot call time (wrDwellFor below); the band pattern above applies when the clock
  // is paused, in dispatch demo mode, or where the snapshot has no reachable call. This
  // snapshot is not an official WR timetable or a live feed.
  function wrParseSnap(j){
    const pick=dir=>((j[dir]&&j[dir].trains)||[]).filter(t=>t.days==='DAILY'&&t.bhayandar).map(t=>{
      const hm=t.bhayandar.split(':').map(Number);const m=hm[0]*60+hm[1];
      return{m:m,dest:t.destination,type:t.type,no:t.train_no};}).filter(t=>t.m>0&&t.m<1440).sort((a,b)=>a.m-b.m);
    return{up:pick('up'),down:pick('down')};
  }
  let wrSched=null;
  try{fetch('./data/wr_bhayandar_timetable.json').then(r=>{if(!r.ok)throw 0;return r.json();}).then(j=>{wrSched=wrParseSnap(j);}).catch(()=>{wrSched=null;});}catch(e){wrSched=null;}
  function wrNext(sched,dir,hours,count){
    if(!sched||!sched[dir]||!sched[dir].length)return[];
    const now=Math.floor((hours%24)*60),list=sched[dir],out=[];
    for(const t of list){if(out.length>=count)break;if(t.m>now)out.push(t);}
    for(const t of list){if(out.length>=count)break;if(t.m<=now)out.push({m:t.m+1440,dest:t.dest,type:t.type,no:t.no});}
    return out;
  }
  let lastDayTime=12;
  // Phase 2c: rakes timed to the snapshot calls. When the city clock runs, a rake
  // dwelling at Bhayandar holds until its departure lands on the next snapshot call
  // time for its direction (in sim-clock terms, via the measured clock rate). Calls
  // closer than the minimum dwell floor or farther than the ceiling are skipped and
  // the band dwell applies instead. With the clock paused, dispatch demo mode on, or
  // the snapshot missing, the band dwell applies unchanged.
  function wrDwellFor(sched,dirKey,nowHours){
    if(!sched||dayRate<0.02||dayRate>0.5)return null;
    const MIN_S=4,MAX_S=45,calls=wrNext(sched,dirKey,nowHours,8);
    for(const c of calls){
      const gapH=c.m/60-nowHours;
      if(gapH<MIN_S*dayRate)continue;
      const secs=gapH/dayRate;
      if(secs>MAX_S)return null;
      return Math.max(MIN_S,Math.min(MAX_S,secs));
    }
    return null;
  }
  let prevDayTime=null,dayRate=0; // measured clock rate: sim-hours per real second; 0 when the clock is paused
  // Phase 2: simulated timetable. Next arrivals per station, estimated from each active train's live position, speed and remaining dwell. Simulated: not a real-world schedule.
  const DWELL_EST=22;
  const stationStops=stations.map(st=>stops.filter(s=>(s.q.x-st.x)**2+(s.q.y-st.y)**2<250**2));
  const bhySi=stations.findIndex(st=>/^bhayandar/i.test(st.name));
  const bhyStopInfo=new Map();
  if(bhySi>=0)for(const b of stationStops[bhySi]||[]){
    const same=stops.filter(s=>s.p===b.p).sort((a,c)=>a.s-c.s);
    const i=same.indexOf(b);
    if(i>=0&&same.length>1)bhyStopInfo.set(b,{list:same,idx:i});
  }
  // A rake's real direction at Bhayandar comes from its next stop's geography:
  // heading toward a stop south of Bhayandar (smaller scene y) means UP toward
  // Churchgate, the reverse means DOWN toward Virar.
  function bhyDirKey(b,dir){
    const info=bhyStopInfo.get(b);if(!info)return null;
    const n=info.list.length,nxt=dir>0?info.list[(info.idx+1)%n]:info.list[(info.idx-1+n)%n];
    return nxt&&nxt.q.y<b.q.y?'up':'down';
  }
  function timetable(){
    return stations.map((st,si)=>{
      const mine=stationStops[si]||[],arrivals=[];
      const other=stations.filter(x=>x!==st).map(x=>x.name)[0]||'terminus';
      const stDir=stations.map(st=>stations.every(o=>o===st||o.y>=st.y)?'UP':'DOWN');
      for(let ti=0;ti<activeTrainCount;ti++){
        const tr=trains[ti],target=mine.find(s=>s.p===tr.p);if(!target)continue;
        const L=tr.p.len,dist=tr.dir>0?(target.s-tr.s+L)%L:(tr.s-target.s+L)%L;
        if(dist<25&&tr.stopTimer>0){arrivals.push({dest:other,dir:stDir[si],eta:0,boarding:true});continue;}
        let inter=0;
        for(const o of mine){if(o.p!==tr.p)continue;const d=tr.dir>0?(o.s-tr.s+L)%L:(tr.s-o.s+L)%L;if(d>1&&d<dist-1)inter++;}
        arrivals.push({dest:other,dir:stDir[si],eta:dist/tr.speed+inter*DWELL_EST+(tr.stopTimer>0?tr.stopTimer:0)});
      }
      arrivals.sort((a,b)=>a.eta-b.eta);
      const isBhy=/^bhayandar/i.test(st.name);
      const sched=isBhy&&wrSched?[...wrNext(wrSched,'up',lastDayTime,2).map(t=>({time:t.m,dest:t.dest,dir:'UP',type:t.type})),...wrNext(wrSched,'down',lastDayTime,2).map(t=>({time:t.m,dest:t.dest,dir:'DOWN',type:t.type}))].sort((a,b)=>a.time-b.time):null;
      return{name:st.name,arrivals:arrivals.slice(0,3),scheduled:sched,pattern:'UP every ~'+wrHeadway('up',lastDayTime)+' min, DOWN every ~'+wrHeadway('down',lastDayTime)+' min (sim)'};
    });
  }
  // Phase 3: next-train indicator boards on each platform, driven by the simulated timetable above. The board itself is labelled simulated.
  const trainBoards=[];
  for(let si=0;si<stations.length;si++){
    const st=stationStops[si]&&stationStops[si][0];if(!st)continue;
    const cnv=document.createElement('canvas');cnv.width=512;cnv.height=192;
    const tex=new THREE.CanvasTexture(cnv);tex.anisotropy=4;
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(9,3.4),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
    const q=at(st.p,st.s);
    mesh.position.set(q.x,4.6,-(q.y+12));mesh.rotation.y=Math.atan2(-q.dy,-q.dx);
    mesh.frustumCulled=false;mesh.renderOrder=8;scene.add(mesh);
    trainBoards.push({cnv,tex,si});
  }
  let boardTtl=0;
  function drawTrainBoards(){
    if(!trainBoards.length)return;
    const tt=timetable();
    for(const b of trainBoards){
      const x=b.cnv.getContext('2d');
      x.fillStyle='#101418';x.fillRect(0,0,512,192);
      x.strokeStyle='#f2b431';x.lineWidth=6;x.strokeRect(3,3,506,186);
      x.fillStyle='#f2b431';x.textAlign='left';x.textBaseline='top';
      x.font='bold 40px Arial, sans-serif';x.fillText(tt[b.si]?tt[b.si].name:'Station',18,14);
      x.font='bold 30px Arial, sans-serif';
      const arr=(tt[b.si]&&tt[b.si].arrivals)||[];
      for(let li=0;li<2;li++){
        const a=arr[li];const yy=64+li*46;
        if(!a){x.fillText(li===0?'no train due':'',18,yy);continue;}
        const eta=a.boarding?'now boarding':(Math.ceil(a.eta/60)+' min');
        x.fillText(a.dest+'  '+eta,18,yy);
      }
      x.font='22px Arial, sans-serif';x.textAlign='right';x.fillText('SIMULATED',494,158);
      b.tex.needsUpdate=true;
    }
  }
  let boardCount=0,disembarkCount=0;
  const platformPeople=npc.filter(n=>n.zone.kind==='station').slice(0,Math.min(36,npc.length));
  // Train riders are visible silhouettes behind coach windows.
  const riderBodyGeo=new THREE.CapsuleGeometry(.14,.42,3,6), riderHeadGeo=new THREE.SphereGeometry(.11,7,6), riderBodyMesh=new THREE.InstancedMesh(riderBodyGeo,new THREE.MeshLambertMaterial({color:0xffffff}),coachCount*12), riderHeadMesh=new THREE.InstancedMesh(riderHeadGeo,new THREE.MeshLambertMaterial({color:0xffffff}),coachCount*12);
  riderBodyMesh.frustumCulled=riderHeadMesh.frustumCulled=false;riderBodyMesh.renderOrder=riderHeadMesh.renderOrder=9;scene.add(riderBodyMesh,riderHeadMesh);
  for(let i=0;i<coachCount*12;i++){c.set(shirts[i%shirts.length]);riderBodyMesh.setColorAt(i,c);c.set(skin[i%skin.length]);riderHeadMesh.setColorAt(i,c);}
  const trainRenderMeshes=[trainBodies,trainRoofs,trainLowerWalls,trainUpperWalls,trainWindows,trainSeats,trainDoors,trainGlow,trainWheels,trainFloors,trainCeils,trainPoles,trainStrips,trainLampMesh], passengerMeshes=[riderBodyMesh,riderHeadMesh];
  let detailedTrainAvailable=false;const detailedRakes=[];const humanActors=[];const animalActors=[];const vehicleActors=[];
  const sharedLoader=GLTFLoader?new GLTFLoader():null;
  const loadOptionalGLB=url=>new Promise(resolve=>{if(!sharedLoader){resolve(null);return;}fetch(url,{method:'HEAD'}).then(res=>{if(!res.ok){resolve(null);return;}sharedLoader.load(url,resolve,undefined,()=>resolve(null));}).catch(()=>resolve(null));});
  if(sharedLoader){
    const vehicleFiles=['car_01','car_02','car_03','auto','bus','truck'];
    Promise.all(vehicleFiles.map(name=>loadOptionalGLB('./assets/living_city/'+name+'.glb'))).then(models=>{
      const templates={};vehicleFiles.forEach((name,i)=>{if(models[i])templates[name]=models[i];});if(!Object.keys(templates).length)return;
      const maxModels=isTouch?3:9;
      for(let i=0;i<Math.min(maxModels,vehicles.length);i++){
        const v=vehicles[i],carKeys=['car_01','car_02','car_03'].filter(k=>templates[k]),key=v.type==='car'?(carKeys.length?carKeys[i%carKeys.length]:null):(templates[v.type]?v.type:null);
        const gltf=key?templates[key]:null;if(!gltf)continue;
        const model=cloneSkinned(gltf.scene),box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),length=Math.max(size.x,size.z)||1,target=v.type==='bus'?10.5:v.type==='truck'?7.2:v.type==='auto'?2.65:4.25,scale=target/length;
        model.scale.setScalar(scale);model.position.y=-box.min.y*scale;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});model.visible=layerVisible;scene.add(model);
        if(v.type==='car'){const TINTS=[0x9aa0a6,0xc8ccd1,0x23272c,0x8a1c22,0x24425f,0xcfc9bd,0x39603a,0x6d2f6e,0xe6e4df,0x15151a];const tint=new THREE.Color(TINTS[i%TINTS.length]);model.traverse(o=>{if(o.isMesh){const mats=Array.isArray(o.material)?o.material:[o.material];o.material=mats.map(m=>{if(!m||!m.color)return m;const mm=m.clone();mm.color=mm.color.clone().lerp(tint,0.55);return mm;});}});}
        v.assetActor={model,scale,minY:box.min.y};vehicleActors.push(v.assetActor);
      }
    });
    loadOptionalGLB('./assets/living_city/western_suburban_rake.glb').then(gltf=>{if(!gltf)return;
      const maxDetailedRakes=isTouch?4:trains.length;
      for(let i=0;i<Math.min(maxDetailedRakes,trains.length);i++){
        const model=gltf.scene.clone(true);model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});model.visible=layerVisible;scene.add(model);
        const doors=[];model.traverse(o=>{if(o.name.startsWith('Door_'))doors.push({obj:o,base:o.position.clone(),side:o.name.includes('_L_')?-1:1});});
        detailedRakes.push({model,train:trains[i],doors});
      }
      detailedTrainAvailable=true;trainRenderMeshes.forEach(m=>m.visible=false);
    });
    // Phase 3: street furniture GLBs (optional, CC0) -> instanced meshes at the precomputed placements.
    Promise.all([
      loadOptionalGLB('./assets/living_city/street_light.glb'),
      loadOptionalGLB('./assets/living_city/park_bench.glb'),
      loadOptionalGLB('./assets/living_city/market_stall.glb')
    ]).then(([lightG, benchG, stallG]) => {
      const parts = [['lights', lightG, 4.2], ['benches', benchG, 0.95], ['stalls', stallG, 1.27]];
      for (const [key, gltf, scale] of parts) {
        if (!gltf) continue;
        let geo = null, mat = null;
        gltf.scene.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry; mat = o.material; } });
        if (!geo) continue;
        const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, furnMax[key]));
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = layerVisible;
        scene.add(mesh);
        furnMeshes[key] = mesh;
        const box = new THREE.Box3().setFromObject(gltf.scene);
        if (key === 'lights') furnLightBox.copy(box);
        fillFurniture(mesh, furnPlacements[key], scale, box);
      }
      if (furnMeshes.lights) {
        furnGlowMesh.visible = layerVisible; furnPoolMesh.visible = layerVisible;
        scene.add(furnGlowMesh, furnPoolMesh);
        fillLampGlow(); fillLampPools();
      }
      if (furnMeshes.stalls) {
        furnStallGlow.visible = layerVisible;
        scene.add(furnStallGlow);
        fillStallLanterns();
      }
      furnitureQuality(furnQualityTier);
    });

    // Phase 3: real bird models (CC0) swap in over the triangle proxies when they load.
    Promise.all([loadOptionalGLB('./assets/living_city/crow.glb'),loadOptionalGLB('./assets/living_city/pigeon.glb')]).then(models=>{
      for(const [gltf,mesh,gs] of [[models[0],crowMesh,0.22],[models[1],pigeonMesh,0.2]]){
        if(!gltf)continue;let geo=null,mat=null;
        gltf.scene.traverse(o=>{if(o.isMesh&&!geo){geo=o.geometry;mat=o.material;}});
        if(!geo)continue;
        geo=geo.clone();geo.scale(gs,gs,gs);
        mesh.geometry=geo;if(mat)mesh.material=mat.clone();
        mesh.castShadow=true;mesh.receiveShadow=true;birdGlbLive=true;
      }
    });

    // Phase 3: real traffic light model (CC0) replaces the procedural pole+head; live state lamps stay.
    loadOptionalGLB('./assets/living_city/traffic_light.glb').then(gltf=>{if(!gltf)return;
      let geo=null,mat=null;gltf.scene.traverse(o=>{if(o.isMesh&&!geo){geo=o.geometry;mat=o.material;}});
      if(!geo)return;
      const box=new THREE.Box3().setFromObject(gltf.scene),h=(box.max.y-box.min.y)||1,sc=5.6/h;
      const mesh=new THREE.InstancedMesh(geo,mat,Math.max(1,junctions.length*2));
      mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=layerVisible;
      junctions.forEach((j,ji)=>{[[0,0],[1,Math.PI/2]].forEach(([hi,ry])=>{
        const[sx,sz]=sigXZ(j,hi);sigDummy.position.set(sx,groundY(sx,-sz)-box.min.y*sc,sz);sigDummy.rotation.set(0,ry,0);sigDummy.scale.setScalar(sc);sigDummy.updateMatrix();
        mesh.setMatrixAt(ji*2+hi,sigDummy.matrix);});});
      mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);sigModelMesh=mesh;
      sigPoleM.visible=false;sigHeadM.visible=false;
    });

    // Phase 3: palm trees (CC0) at parks and marketplace edges.
    loadOptionalGLB('./assets/living_city/palm_tree.glb').then(gltf=>{if(!gltf||!palmPlacements.length)return;
      let geo=null,mat=null;gltf.scene.traverse(o=>{if(o.isMesh&&!geo){geo=o.geometry;mat=o.material;}});
      if(!geo)return;
      const box=new THREE.Box3().setFromObject(gltf.scene),sc=9.5/((box.max.y-box.min.y)||1);
      palmMesh=new THREE.InstancedMesh(geo,mat,palmPlacements.length);
      palmMesh.castShadow=true;palmMesh.receiveShadow=true;palmMesh.visible=layerVisible;
      palmPlacements.forEach((it,i)=>{palmDummy.position.set(it.x,groundY(it.x,it.y)-box.min.y*sc,-it.y);palmDummy.rotation.set(0,it.yaw,0);palmDummy.scale.setScalar(sc);palmDummy.updateMatrix();palmMesh.setMatrixAt(i,palmDummy.matrix);});
      palmMesh.instanceMatrix.needsUpdate=true;scene.add(palmMesh);
    });

    // Phase 3 vegetation: street trees along major roads, bushes in parks and market edges (CC0).
    Promise.all([loadOptionalGLB('./assets/living_city/tree.glb'),loadOptionalGLB('./assets/living_city/bush.glb')]).then(models=>{
      const caps=[isTouch?90:240,isTouch?45:120];
      [[models[0],furnPlacements.trees,'treeMesh'],[models[1],furnPlacements.bushes,'bushMesh']].forEach(([gltf,items,slot],pi)=>{
        if(!gltf||!items.length)return;
        let geo=null,mat=null;gltf.scene.traverse(o=>{if(o.isMesh&&!geo){geo=o.geometry;mat=o.material;}});
        if(!geo)return;
        const box=new THREE.Box3().setFromObject(gltf.scene),h=(box.max.y-box.min.y)||1,sc=(pi?1.4:8.5)/h;
        const mesh=new THREE.InstancedMesh(geo,mat,Math.min(items.length,caps[pi]));
        mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=layerVisible;
        const n=Math.min(items.length,caps[pi]);
        for(let i=0;i<n;i++){const it=items[i];palmDummy.position.set(it.x,groundY(it.x,it.y)-box.min.y*sc,-it.y);palmDummy.rotation.set(0,it.yaw,0);palmDummy.scale.setScalar(sc);palmDummy.updateMatrix();mesh.setMatrixAt(i,palmDummy.matrix);}
        mesh.count=n;mesh.instanceMatrix.needsUpdate=true;scene.add(mesh);
        if(slot==='treeMesh')treeMesh=mesh;else bushMesh=mesh;
      });
    });

    const humanFiles=['human_regular_m','human_regular_f','human_teen_m','human_teen_f'];
    Promise.all(humanFiles.map(name=>loadOptionalGLB('./assets/living_city/'+name+'.glb'))).then(models=>{
      const templates={};humanFiles.forEach((name,i)=>{if(models[i])templates[name]=models[i];});
      if(!Object.keys(templates).length)return;
      const maxActors=isTouch?6:18;
      for(let i=0;i<Math.min(maxActors,npc.length);i++){
        const n=npc[i],key=(n.age==='teen'||n.age==='child'?'human_teen_':'human_regular_')+(n.gender==='woman'?'f':'m'),gltf=templates[key]||templates['human_regular_'+(n.gender==='woman'?'f':'m')]||Object.values(templates)[0];if(!gltf.animations||!gltf.animations.length)continue;
        const model=cloneSkinned(gltf.scene),box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),scale=1.72*n.scale/(size.y||1);
        model.scale.setScalar(scale);model.position.set(n.x,-box.min.y*scale,-n.y);model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});model.visible=layerVisible;scene.add(model);
        const mixer=gltf.animations.length?new THREE.AnimationMixer(model):null,findClip=re=>gltf.animations.find(c=>re.test(c.name)),clips={walk:findClip(/walk|run/i),idle:findClip(/idle|stand/i),sit:findClip(/sit|bench/i)};
        n.assetActor={model,mixer,scale,minY:box.min.y,clips,current:null,action:null};humanActors.push(n.assetActor);
      }
    });
    Promise.all([loadOptionalGLB('./assets/living_city/dog.glb'),loadOptionalGLB('./assets/living_city/cat.glb')]).then(models=>{
      const templates={dog:models[0],cat:models[1]};if(!templates.dog&&!templates.cat)return;
      const maxActors=isTouch?4:10;
      for(let i=0;i<Math.min(maxActors,animals.length);i++){
        const a=animals[i],gltf=templates[a.cat?'cat':'dog']||templates.dog||templates.cat;if(!gltf||!gltf.animations||!gltf.animations.length)continue;
        const model=cloneSkinned(gltf.scene),box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3()),target=(a.cat ? 0.55 : 0.9)*a.scale,scale=target/(Math.max(size.x,size.y,size.z)||1);
        model.scale.setScalar(scale);model.position.set(a.x,-box.min.y*scale,-a.y);model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});model.visible=layerVisible;scene.add(model);
        const mixer=gltf.animations.length?new THREE.AnimationMixer(model):null,walk=gltf.animations.find(c=>/walk|run/i.test(c.name)),idle=gltf.animations.find(c=>/idle|stand/i.test(c.name));
        a.assetActor={model,mixer,scale,minY:box.min.y,walk,idle,action:null,current:null};animalActors.push(a.assetActor);
      }
    });
  }
  function placeUmbrella(i,n,yaw,bob){ // Phase 3 weather: one umbrella per ~46% of pedestrians when rain is on
    const holder=((i*2654435761)>>>0)%1000<460;
    if(umbrellaOpenNow&&holder){dummy.position.set(n.x,(n.worldY||0)+1.86*n.scale+bob,-n.y);dummy.rotation.set(0,yaw,0.1+((i%5)-2)*.05);dummy.scale.set(1.15*n.scale,1.15*n.scale,1.15*n.scale);dummy.updateMatrix();umbCanopy.setMatrixAt(i,dummy.matrix);dummy.position.set(n.x,(n.worldY||0)+1.62*n.scale+bob,-n.y);dummy.rotation.set(0,0,0);dummy.scale.set(1,1.15*n.scale,1);dummy.updateMatrix();umbStick.setMatrixAt(i,dummy.matrix);umbOpenCount++;}
    else{umbCanopy.setMatrixAt(i,ZERO);umbStick.setMatrixAt(i,ZERO);}
  }
  // Phase 3: railway level crossings. Where the corridor crosses a major road,
  // a barrier pair stands on the road shoulders and drops while a train is
  // close along the corridor, lifting again once the last coach has cleared.
  // Barriers are visual only: road traffic is governed by the junction signals.
  const crossings=(function(){
    const roadHalf={0:5.5,1:5.0,2:4.5,3:4.0}, segs=[], cell=48, grid=new Map();
    (DATA.r||[]).forEach(r=>{const k=r[0];if(k>2||!r[2])return;const f=r[2];for(let i=0;i+3<f.length;i+=2)segs.push({x1:f[i],y1:f[i+1],x2:f[i+2],y2:f[i+3],k});});
    segs.forEach((sg,i)=>{const x0=Math.floor(Math.min(sg.x1,sg.x2)/cell),x1=Math.floor(Math.max(sg.x1,sg.x2)/cell),y0=Math.floor(Math.min(sg.y1,sg.y2)/cell),y1=Math.floor(Math.max(sg.y1,sg.y2)/cell);for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++){const key=gx+','+gy;let a=grid.get(key);if(!a){a=[];grid.set(key,a);}a.push(i);}});
    const segHit=(sg,px,py)=>{const dx=sg.x2-sg.x1,dy=sg.y2-sg.y1,L2=dx*dx+dy*dy||1;let t=((px-sg.x1)*dx+(py-sg.y1)*dy)/L2;t=Math.max(0,Math.min(1,t));return Math.hypot(px-(sg.x1+dx*t),py-(sg.y1+dy*t));};
    const nearHit=(q)=>{const gx=Math.floor(q.x/cell),gy=Math.floor(q.y/cell);for(let ax=-1;ax<=1;ax++){for(let ay=-1;ay<=1;ay++){const a=grid.get((gx+ax)+','+(gy+ay));if(!a)continue;for(const i of a){const sg=segs[i];if(segHit(sg,q.x,q.y)>=4.5)continue;const rl=Math.hypot(sg.x2-sg.x1,sg.y2-sg.y1)||1;if(Math.abs((sg.x2-sg.x1)*q.dx+(sg.y2-sg.y1)*q.dy)/rl>0.9)continue;return sg;}}}return null;};
    const out=[];
    for(const p of rails){
      let s=0;
      while(s<p.len&&out.length<16){
        const q=at(p,s),hit=nearHit(q);
        if(hit){
          const a=Math.atan2(q.dx,-q.dy),off=(roadHalf[hit.k]||4.5)+0.9,L=Math.max(2.2,off-3.4);
          out.push({p,s,x:q.x,y:q.y,a,off,L,ang:1.35});
          s+=45;
        } else s+=3;
      }
    }
    // per-path level crossings: which drivable paths run over each rail crossing,
    // at what distance, so vehicles can hold for a dropped barrier (mirrors the
    // per-path signal-crossing precompute above)
    const pgrid2=new Map();
    paths.forEach((p,pi)=>{for(const[x,y]of p.pts){const key=Math.round(x/cell)+','+Math.round(y/cell);let a=pgrid2.get(key);if(!a){a=[];pgrid2.set(key,a);}a.push(pi);}});
    for(const cr of out){
      const piSet=new Set();const gx=Math.round(cr.x/cell),gy=Math.round(cr.y/cell);
      for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){const arr=pgrid2.get((gx+a)+','+(gy+b));if(arr)for(const pi of arr)piSet.add(pi);}
      for(const pi of piSet){const p=paths[pi];let best=null,sAcc=0;
        for(let i=1;i<p.pts.length;i++){const A=p.pts[i-1],B=p.pts[i],l=Math.hypot(B[0]-A[0],B[1]-A[1])||1e-6;const t=clamp(((cr.x-A[0])*(B[0]-A[0])+(cr.y-A[1])*(B[1]-A[1]))/(l*l),0,1);const px=A[0]+(B[0]-A[0])*t,py=A[1]+(B[1]-A[1])*t;const d2=(px-cr.x)**2+(py-cr.y)**2;if(!best||d2<best.d2)best={d2,s:sAcc+t*l};sAcc+=l;}
        if(best&&best.d2<81)(p.lcs=p.lcs||[]).push({cr,s:best.s});}
    }
    for(const p of paths) if(p.lcs) p.lcs.sort((a,b)=>a.s-b.s);
    return out;
  })();
  const lcPostM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.24,3.4,0.24).translate(0,1.7,0),new THREE.MeshLambertMaterial({color:0x4a4a4e}),Math.max(2,crossings.length*2));
  const lcArmM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.16,0.16,1),new THREE.MeshLambertMaterial({color:0xd23b2f}),Math.max(2,crossings.length*2));
  lcPostM.count=lcArmM.count=crossings.length*2;
  const lcLampM=new THREE.InstancedMesh(new THREE.SphereGeometry(0.12,8,6),new THREE.MeshBasicMaterial({color:0xff2a1e}),Math.max(2,crossings.length*2)); // red warning lamp on each barrier post, flashing while the barrier is down
  lcLampM.count=crossings.length*2;lcLampM.frustumCulled=false;lcLampM.renderOrder=8;scene.add(lcLampM);
  for(let i=0;i<crossings.length*2;i++)lcLampM.setMatrixAt(i,ZERO);
  for(const m of [lcPostM,lcArmM]){m.frustumCulled=false;m.renderOrder=6;scene.add(m);}
  crossings.forEach((cr,ci)=>{
    for(let side=0;side<2;side++){
      const sgn=side?1:-1,px=cr.x+sgn*Math.sin(cr.a)*cr.off,py=cr.y-sgn*Math.cos(cr.a)*cr.off;
      dummy.position.set(px,groundY(px,py),-py);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
      lcPostM.setMatrixAt(ci*2+side,dummy.matrix);
    }
  });
  lcPostM.instanceMatrix.needsUpdate=true;
  const lcM1=new THREE.Matrix4(),lcM2=new THREE.Matrix4(),lcM3=new THREE.Matrix4();
  // Phase 3: railway colour-light signals guarding each station approach. One
  // per travel direction per station stop, 90 m before the station along the
  // travel direction, offset 3.2 m to the driver's left. The head shows red
  // while an active train on its path is within 240 m ahead of it along the
  // corridor or already inside the block up to the station (including dwell),
  // green when the approach is clear. Procedural placement, not a survey of
  // Indian Railways signalling positions.
  const railSignals=(function(){
    const out=[];
    for(const st of stops)for(const d of [1,-1]){
      const s0=((st.s-d*90)%st.p.len+st.p.len)%st.p.len,q=at(st.p,s0);
      const px=q.x+d*(-q.dy)*3.2,py=q.y+d*(q.dx)*3.2;
      const lx=px-q.dx*d*0.2,ly=py-q.dy*d*0.2;
      out.push({p:st.p,s:s0,dir:d,x:px,y:py,lx,ly,gy:groundY(px,py)});
    }
    return out;
  })();
  const rsMastM=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09,0.13,4.6,6).translate(0,2.3,0),new THREE.MeshLambertMaterial({color:0x3f4246}),railSignals.length);
  const rsHeadM=new THREE.InstancedMesh(new THREE.BoxGeometry(0.52,1.15,0.3),new THREE.MeshLambertMaterial({color:0x2b2d30}),railSignals.length);
  const rsLampR=new THREE.InstancedMesh(new THREE.SphereGeometry(0.15,8,6),new THREE.MeshBasicMaterial({color:0xff2a1e}),railSignals.length);
  const rsLampG=new THREE.InstancedMesh(new THREE.SphereGeometry(0.15,8,6),new THREE.MeshBasicMaterial({color:0x2ee06a}),railSignals.length);
  rsMastM.count=rsHeadM.count=rsLampR.count=rsLampG.count=railSignals.length;
  rsMastM.frustumCulled=false;rsMastM.renderOrder=6;
  for(const m of [rsHeadM,rsLampR,rsLampG]){m.frustumCulled=false;m.renderOrder=8;}
  scene.add(rsMastM,rsHeadM,rsLampR,rsLampG);
  railSignals.forEach((sg,i)=>{
    const q=at(sg.p,sg.s),yaw=Math.atan2(q.dx*sg.dir,-q.dy*sg.dir);
    dummy.position.set(sg.x,sg.gy,-sg.y);dummy.rotation.set(0,yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    rsMastM.setMatrixAt(i,dummy.matrix);
    dummy.position.set(sg.x,sg.gy+5.1,-sg.y);dummy.updateMatrix();
    rsHeadM.setMatrixAt(i,dummy.matrix);
    rsLampR.setMatrixAt(i,ZERO);rsLampG.setMatrixAt(i,ZERO);
  });
  rsMastM.instanceMatrix.needsUpdate=true;rsHeadM.instanceMatrix.needsUpdate=true;rsLampR.instanceMatrix.needsUpdate=true;rsLampG.instanceMatrix.needsUpdate=true;
  const rsM1=new THREE.Matrix4();let railSigT=0;
  // Lane discipline: India drives on the left. LANE is the per-class lateral
  // offset (road class widths 18/15/12/9.5 -> lane centres at quarter width) that
  // splits opposing traffic off the shared centreline; SIDEW puts pedestrians on
  // the sidewalk ribbons (class 0-2 centre at w/2+1.3) or the kerb (class 3).
  const LANE=[4.5,3.75,3,2.35],SIDEW=[10.3,8.8,7.3,4];
  // Zebra-crossing sites: for each band, the s on the matching road path where a
  // sidewalk pedestrian reaches it, so peds cross the road on the walk green.
  function buildCrossTriggers(junctions,activePaths,atFn,SIDEWtbl,cycle){
    const grid=new Map(),CELL=40,key=(x,y)=>Math.floor(x/CELL)+','+Math.floor(y/CELL),out=new Map();
    junctions.forEach((j,ji)=>{const k=key(j.x,j.y);let a=grid.get(k);if(!a){a=[];grid.set(k,a);}a.push(ji);});
    for(const p of activePaths){
      const hits=new Map();
      for(let s=0;s<p.len;s+=Math.max(2,Math.min(6,p.len/260))){
        const q=atFn(p,s),gx=Math.floor(q.x/CELL),gy=Math.floor(q.y/CELL);
        for(let ax=-1;ax<=1;ax++)for(let ay=-1;ay<=1;ay++){const a=grid.get((gx+ax)+','+(gy+ay));if(!a)continue;
          for(const ji of a){const j=junctions[ji],dx=q.x-j.x,dy=q.y-j.y;if(dx*dx+dy*dy<324){let arr=hits.get(ji);if(!arr){arr=[];hits.set(ji,arr);}arr.push(s);}}}
      }
      for(const[ji,arr]of hits){
        const j=junctions[ji];
        for(const axis of(j.hasB?[j.axisA,j.axisB]:[j.axisA])){
          const axx=axis==='ns'?0:1,axy=axis==='ns'?1:0;let ok=false;
          for(const ss of arr){const q=atFn(p,ss);if(Math.abs(q.dx*axx+q.dy*axy)>0.92&&(axis==='ns'?Math.abs(q.x-j.x):Math.abs(q.y-j.y))<3.2){ok=true;break;}}
          if(!ok)continue;
          const redStart=((axis===j.axisA?0:22)+20)%cycle,list=out.get(p)||[],sMid=arr[Math.floor(arr.length/2)];
          for(const sgn of[1,-1]){
            const bandC=axis==='ns'?j.y+sgn*10.5:j.x+sgn*10.5;
            for(let ss=Math.max(0,sMid-45);ss<Math.min(p.len,sMid+45);ss+=0.5){
              const q=atFn(p,ss),pos=axis==='ns'?q.y:q.x,lat=axis==='ns'?Math.abs(q.x-j.x):Math.abs(q.y-j.y),algn=Math.abs(q.dx*axx+q.dy*axy)>0.92;
              if(algn&&Math.abs(pos-bandC)<0.4&&lat<4.2){list.push({s:ss,j,axis,redStart});break;}
            }
          }
          if(list.length)out.set(p,list);
        }
      }
    }
    for(const l of out.values())l.sort((a,b)=>a.s-b.s);
    return out;
  }
  const crossTriggers=buildCrossTriggers(junctions,activePaths,at,SIDEW,SIG_CYCLE);
  // Bus shelter waits: per road path, the refined s of every mapped bus stop (nearestPath is a coarse sampler, refine with a 2 m scan) and which side of the road the shelter sits on.
  const busStops=(()=>{const m=new Map();for(const p of activePaths){if((p.kind??0)>3)continue;const list=[];for(const [sx,sy] of BUSSTOPS){const hit=nearestPath(sx,sy,[p]);if(!hit||hit.d>85*85)continue;let bs=hit.s,bd=hit.d;for(let ss=Math.max(0,hit.s-45),e=Math.min(p.len,hit.s+45);ss<=e;ss+=2){const q2=at(p,ss),d2=(q2.x-sx)**2+(q2.y-sy)**2;if(d2<bd){bd=d2;bs=ss;}}const side=Math.sign((sx-hit.q.x)*-hit.q.dy+(sy-hit.q.y)*hit.q.dx)||1;list.push({s:bs,x:sx,y:sy,side});}if(list.length)m.set(p,list);}return m;})();
  let crossCount=0;
  // Walk animation / traffic / train schedule.
  function update(dt, simTime, dayTime=12, cam=null, rainWet=0) {
    const CULL=2600;
    lastDayTime=dayTime||lastDayTime;
    if(dt>0){const dD=((dayTime-prevDayTime)%24+24)%24;if(prevDayTime===null||dD>0.5){prevDayTime=dayTime;dayRate=0;}else{dayRate=dayRate*0.85+(dD/dt)*0.15;prevDayTime=dayTime;}}
    const tSig=simTime||0; if(junctions.length&&Math.floor(tSig)!==lastSigSec){lastSigSec=Math.floor(tSig);refreshSignals(tSig);} // Phase 1.6: actors past this map distance from the camera skip their per-frame pose work and render as nothing
    boardTtl-=dt;if(boardTtl<=0){boardTtl=2;drawTrainBoards();}
    umbrellaOpenNow=rainWet>0.22;const shelterMul=1-Math.min(.62,rainWet*.62),rainDrive=1-rainWet*.18,pedHurry=1+rainWet*.3, birdOut=1-Math.min(1,rainWet*1.9);
    // Streets quiet down late: a pedestrian-activity curve that holds 1 through the
    // day and evening, eases to 0.15 across the late-night hours and ramps back at
    // dawn. The floor at ceil(npcCount*0.2) keeps the station crowd (and every train
    // rider, who all come from the station-index block) rendered while platforms thin.
    const pedF=(dayTime<4.5||dayTime>=22.5)?0.15:(dayTime<7?0.15+(dayTime-4.5)/2.5*0.85:(dayTime<21.5?1:1-(dayTime-21.5)*0.85));
    const stationGuard=Math.ceil(npcCount*0.2);
    const shown=Math.max(6,stationGuard,Math.round(qualityPeople*shelterMul*pedF));
    if(shown!==prevShown){bodies.count=heads.count=legsA.count=legsB.count=armsA.count=armsB.count=hair.count=shown;eyes.count=pupils.count=shown*2;prevShown=shown;}
    crowMesh.count=Math.round(Math.min(qualityCrows,crows.length)*birdOut);pigeonMesh.count=Math.round(Math.min(qualityPigeons,pigeons.length)*birdOut);
    umbOpenCount=0;
    cullStats.npc=cullStats.animals=cullStats.vehicles=0;
    const t=simTime||0;
    // Phase 2: footpath crowding. Same path+side walkers compress into queues behind slower peds instead of walking through them; a slow shuffle floor keeps any jam temporary.
    const pedGroups=new Map();
    for(let i=0;i<bodies.count;i++){const n=npc[i];if(n.riding||n.rideBus||!n.path||n.path.len<=0||n.cross)continue;let g=pedGroups.get(n.path);if(!g){g={0:[],1:[]};pedGroups.set(n.path,g);}g[i%2].push(n);}
    pedGroups.forEach(g=>{for(const side of [0,1]){const L=g[side];if(L.length<2)continue;L.sort((a,b)=>a.s-b.s);const eff=new Array(L.length);for(let k=L.length-1;k>=0;k--){const cur=L[k],ahead=L[(k+1)%L.length];const base=cur.mode==='walk'&&!cur.wait?cur.speed:0;const aEff=k===L.length-1?(ahead.mode==='walk'&&!ahead.wait?ahead.speed:0):eff[k+1];let gap=ahead.s-cur.s;if(k===L.length-1&&gap<0)gap+=cur.path.len;if(gap<1.5)eff[k]=Math.max(0.25,Math.min(aEff,base));else eff[k]=base;cur.followF=cur.speed>0.001?eff[k]/cur.speed:1;}}});
    for(let i=0;i<bodies.count;i++){
      const n=npc[i];n.phase+=dt*(n.mode==='walk'?n.speed*4:0.4);
      if(cam){const cd=Math.hypot(n.x-cam.x,n.y+cam.z);if(cd>CULL){cullStats.npc++;if(n.assetActor)n.assetActor.model.visible=false;if(!n.wasCulled){bodies.setMatrixAt(i,ZERO);heads.setMatrixAt(i,ZERO);hair.setMatrixAt(i,ZERO);legsA.setMatrixAt(i,ZERO);legsB.setMatrixAt(i,ZERO);armsA.setMatrixAt(i,ZERO);armsB.setMatrixAt(i,ZERO);for(let e=0;e<2;e++){eyes.setMatrixAt(i*2+e,ZERO);pupils.setMatrixAt(i*2+e,ZERO);}umbCanopy.setMatrixAt(i,ZERO);umbStick.setMatrixAt(i,ZERO);n.wasCulled=true;}continue;}}
      n.wasCulled=false;
      if(n.assetActor)n.assetActor.model.visible=true;
      if(n.riding){const rt=n.rideTrain, q=at(rt.p,rt.s-n.rideCoach*20.2*rt.dir);n.x=q.x+(n.rideSide||0);n.y=q.y+1.0;n.worldY=0.45;n.rideTime+=dt;if(n.rideTime>34){if(rt.stopTimer>0){const st=stops.filter(s=>s.p===rt.p).sort((a,b)=>Math.abs(a.s-rt.s)-Math.abs(b.s-rt.s))[0];const q2=st?at(st.p,st.s+(rand()*24-12)):null;if(q2){n.riding=false;n.worldY=0;n.x=q2.x;n.y=q2.y+14;n.boardTimer=0;const exitPath=nearestPath(n.x,n.y,activePaths);if(exitPath){n.path=exitPath.p;n.s=exitPath.s;}n.mode='idle';n.idle=2+rand()*3;disembarkCount++;}}}}
      else if(n.rideBus){const b=n.rideBus,q=at(b.p,b.s);n.x=q.x;n.y=q.y;}
      else if(n.vendor!==undefined){const st=furnStalls[n.vendor],sm=furnMeshes.stalls;if(!st||!sm||n.vendor>=sm.count){if(n.assetActor)n.assetActor.model.visible=false;bodies.setMatrixAt(i,ZERO);heads.setMatrixAt(i,ZERO);hair.setMatrixAt(i,ZERO);legsA.setMatrixAt(i,ZERO);legsB.setMatrixAt(i,ZERO);armsA.setMatrixAt(i,ZERO);armsB.setMatrixAt(i,ZERO);for(let e=0;e<2;e++){eyes.setMatrixAt(i*2+e,ZERO);pupils.setMatrixAt(i*2+e,ZERO);}umbCanopy.setMatrixAt(i,ZERO);umbStick.setMatrixAt(i,ZERO);continue;}n.x=st.x+Math.cos(st.yaw)*0.9;n.y=st.y+Math.sin(st.yaw)*0.9;n.yaw=Math.atan2(st.x-n.x,-(st.y-n.y));}
      else if(n.mode==='sit'||n.mode==='talk'){n.idle-=dt;if(n.idle<=0){n.mode='walk';n.idle=2+rand()*6;}}
      else if(n.mode==='idle'){n.idle-=dt;if(n.idle<=0){n.mode='walk';n.idle=2+rand()*6;}}
      else if(n.path&&n.path.len>0){
        if(n.cross){const c=n.cross,step=dt*n.speed*2.2,ddx=c.tx-n.x,ddy=c.ty-n.y,d=Math.hypot(ddx,ddy);if(d<=step||d<0.05){n.x=c.tx;n.y=c.ty;n.cross=null;n.crossCd=14;}else{n.x+=ddx/d*step;n.y+=ddy/d*step;n.yaw=Math.atan2(ddx,-ddy);}}
        else if(n.wait){n.waitT+=dt;const q=at(n.path,n.s),sw=(SIDEW[n.path.kind]??4)*(i%2?1:-1),fsw=sw>0?1:-1;n.yaw=Math.atan2(fsw*q.dy,fsw*q.dx);
          if(n.wait.bus){if(n.waitT>=n.busTtl){n.wait=null;n.stopCd=20;}else{const q0=at(n.path,n.wait.bus.s);for(const b of busDwellers){const bq=at(b.p,b.s);if((bq.x-n.wait.bus.x)**2+(bq.y-n.wait.bus.y)**2<225&&(Math.sign((bq.x-q0.x)*-q0.dy+(bq.y-q0.y)*q0.dx)||1)===n.wait.bus.side){n.wait=null;n.rideBus=b;n.boardS=b.lastStop;n.boardSign=(i%2?1:-1);n.mode='sit';break;}}}}
          else if(n.wait.lc){const lc=n.wait.lc;if(lc.cr.ang>=0.7){n.wait=null;n.crossCd=8;}else if(n.waitT>60){n.wait=null;n.crossCd=20;}}
          else{const trig=n.wait.trig,pst=sigState(trig.j,trig.axis,t);
            if(pst==='red'){const rem=24-(((t-trig.redStart)%SIG_CYCLE)+SIG_CYCLE)%SIG_CYCLE,crossTime=Math.hypot(2*sw,3)/(n.speed*2.2);if(rem>crossTime*1.2&&rand()<0.85){n.cross={tx:q.x-sw*-q.dy+q.dx*3,ty:q.y-sw*q.dx+q.dy*3};crossCount++;n.wait=null;}}
            if(n.wait&&n.waitT>25){n.wait=null;n.crossCd=14;}}
        }
        else{if(n.path.lcs&&n.path.lcs.length&&(!n.crossCd||n.crossCd<=0)){for(const lc of n.path.lcs){const dl=lc.s-n.s;if(dl>0.3&&dl<3&&lc.cr.ang<0.7){n.wait={lc};n.waitT=0;break;}}}if(n.browseCd>0)n.browseCd-=dt;else if(rainWet<0.3&&rand()<dt*0.008){const st=furnStalls.find(q=>(q.x-n.x)**2+(q.y-n.y)**2<49);if(st){n.mode='idle';n.idle=4+rand()*8;n.browseCd=90+rand()*90;}}n.s+=dt*n.speed*(n.followF||1)*(n.age==='child'?1.1:1)*pedHurry;if(n.crossCd>0)n.crossCd-=dt;if(n.stopCd>0)n.stopCd-=dt;const q=at(n.path,n.s);n.yaw=Math.atan2(q.dx,-q.dy);const sw=(SIDEW[n.path.kind]??4)*(i%2?1:-1);n.x=q.x+sw*-q.dy+Math.sin(n.phase*.35)*.7;n.y=q.y+sw*q.dx+Math.cos(n.phase*.35)*.7;// Phase 2 obstacle avoidance: a pedestrian walking beside traffic sidesteps away from any vehicle that closes inside 1.9 m (bus pulling in, tight-lane traffic, corner cutting) and turns to face it; the offset tops out at 0.65 m so the sidewalk line never breaks. Scanned only for walking peds within 150 m of the camera, so far pedestrians cost nothing.
if(cam){const cdD=Math.hypot(n.x-cam.x,n.y+cam.z);if(cdD<150){let bdD=3.61,vD=null;for(let viD=0;viD<vehicles.length;viD++){const vvD=vehicles[viD];if(!vvD||!vvD.p)continue;const dxD=n.x-vvD.x,dzD=n.y-vvD.y,ddD=dxD*dxD+dzD*dzD;if(ddD<bdD){bdD=ddD;vD=vvD;}}if(vD){const oxD=n.x-vD.x,oyD=n.y-vD.y,dD=Math.sqrt(bdD)||1,fD=(1.9-dD)/1.9*0.65;n.x+=oxD/dD*fD;n.y+=oyD/dD*fD;n.yaw=Math.atan2(oxD,-oyD);}}}
        const crossList=crossTriggers.get(n.path);
        if(crossList&&(!n.crossCd||n.crossCd<=0)&&n.s<n.path.len-8){for(const trig of crossList){if(Math.abs(trig.s-n.s)>=1.8)continue;const pst=sigState(trig.j,trig.axis,t);
          if(pst==='red'){const rem=24-(((t-trig.redStart)%SIG_CYCLE)+SIG_CYCLE)%SIG_CYCLE,crossTime=Math.hypot(2*sw,3)/(n.speed*2.2);if(rem>crossTime*1.2&&rand()<0.45){n.cross={tx:q.x-sw*-q.dy+q.dx*3,ty:q.y-sw*q.dx+q.dy*3};crossCount++;}}
          else if(rand()<0.3){n.wait={trig};n.waitT=0;const fsw=sw>0?1:-1;n.yaw=Math.atan2(fsw*q.dy,fsw*q.dx);}
          break;}}
        const stopList=busStops.get(n.path);
        if(!n.cross&&stopList&&(!n.stopCd||n.stopCd<=0)&&n.s<n.path.len-8&&rand()<0.25){for(const st of stopList){if(Math.abs(st.s-n.s)>=2)continue;if(st.side===(sw>0?1:-1)){n.wait={bus:st};n.waitT=0;n.busTtl=5+rand()*9;break;}if(rand()<0.12&&!n.wait){let danger=false;for(const vv of vehicles){if(!vv||vv.p!==n.path||(vv.type==='bus'&&vv.stopTimer>0))continue;const L=n.path.len,d=vv.dir>0?((st.s-vv.s+L)%L):((vv.s-st.s+L)%L);if(d<28&&(vv.speed===undefined||vv.speed>0.5)){danger=true;break;}}if(!danger){const mag=Math.abs(sw),sd=st.side;n.s=st.s;n.cross={tx:q.x-sd*mag*q.dy,ty:q.y+sd*mag*q.dx};crossCount++;break;}}}}
        if(n.s>n.path.len-5){n.s=0;n.mode=rand()<.18?'idle':'walk';n.idle=2+rand()*5;}}}
      else {n.x+=Math.cos(n.phase)*dt*n.speed;n.y+=Math.sin(n.phase)*dt*n.speed;}
      if(!n.riding)n.worldY=groundY(n.x,n.y);
      const yaw=n.yaw??(n.path?Math.atan2(n.path.pts[1][0]-n.path.pts[0][0],n.path.pts[1][1]-n.path.pts[0][1]):0);
      const walking=n.mode==='walk'&&!n.wait, sitting=n.mode==='sit', bob=walking?Math.abs(Math.sin(n.phase))*0.06:Math.sin(t+n.phase)*0.012;
      if(n.assetActor){const a=n.assetActor;a.model.position.set(n.x,(n.worldY||0)-a.minY*a.scale,-n.y);a.model.rotation.y=yaw;if(a.mixer){const state=sitting?'sit':walking?'walk':'idle',clip=a.clips[state]||a.clips.idle||a.clips.walk;if(clip&&clip!==a.current){if(a.action)a.action.fadeOut(.18);a.action=a.mixer.clipAction(clip);a.action.reset().fadeIn(.18).play();a.current=clip;}a.mixer.update(dt);}dummy.position.set(0,0,0);dummy.scale.set(0,0,0);dummy.updateMatrix();for(const mesh of [bodies,heads,legsA,legsB,armsA,armsB,hair])mesh.setMatrixAt(i,dummy.matrix);for(let e=0;e<2;e++){eyes.setMatrixAt(i*2+e,dummy.matrix);pupils.setMatrixAt(i*2+e,dummy.matrix);}placeUmbrella(i,n,yaw,bob);continue;}
      dummy.position.set(n.x,(n.worldY||0)+(sitting?0.82:0.98)*n.scale+bob,-n.y);dummy.rotation.set(0,yaw,0);dummy.scale.set(n.scale,n.scale,n.scale);dummy.updateMatrix();bodies.setMatrixAt(i,dummy.matrix);
      dummy.position.set(n.x,(n.worldY||0)+(sitting?1.36:1.58)*n.scale+bob,-n.y);dummy.updateMatrix();heads.setMatrixAt(i,dummy.matrix);
      if(n.gender==='woman'){dummy.position.set(n.x,(n.worldY||0)+(sitting?1.44:1.67)*n.scale+bob,-n.y);dummy.scale.set(n.scale,1.15*n.scale,n.scale);}else{dummy.position.set(n.x,(n.worldY||0)+1.72*n.scale+bob,-n.y);dummy.scale.set(.92*n.scale,.72*n.scale,.92*n.scale);}dummy.updateMatrix();hair.setMatrixAt(i,dummy.matrix);dummy.scale.set(1,1,1);
      dummy.position.set(n.x,(n.worldY||0)+1.61*n.scale+bob,-n.y);dummy.rotation.set(0,yaw,0);dummy.scale.set(n.scale,n.scale,n.scale);dummy.updateMatrix();for(let e=0;e<2;e++){TMP_M.multiplyMatrices(dummy.matrix,EYE_LOCAL[e]);eyes.setMatrixAt(i*2+e,TMP_M);TMP_M.multiplyMatrices(dummy.matrix,PUP_LOCAL[e]);pupils.setMatrixAt(i*2+e,TMP_M);}
      const swing=walking?Math.sin(n.phase)*0.32:0, gesture=n.mode==='talk'?Math.sin(t*3+n.phase)*0.55:walking?swing*.45:0;
      dummy.position.set(n.x+Math.sin(swing)*.16,(n.worldY||0)+(sitting ? 0.34 : 0.42)*n.scale,-n.y+(sitting ? 0.22 : Math.cos(swing)*0.1));dummy.rotation.set(sitting?1.12:swing, yaw, 0);dummy.updateMatrix();legsA.setMatrixAt(i,dummy.matrix);
      dummy.position.set(n.x-Math.sin(swing)*.16,(n.worldY||0)+(sitting ? 0.34 : 0.42)*n.scale,-n.y+(sitting ? 0.22 : -Math.cos(swing)*0.1));dummy.rotation.set(sitting?1.12:-swing,yaw,0);dummy.updateMatrix();legsB.setMatrixAt(i,dummy.matrix);
      dummy.position.set(n.x+.2*n.scale,(n.worldY||0)+.91*n.scale,-n.y);dummy.rotation.set(gesture,yaw,0);dummy.updateMatrix();armsA.setMatrixAt(i,dummy.matrix);
      dummy.position.set(n.x-.2*n.scale,(n.worldY||0)+.91*n.scale,-n.y);dummy.rotation.set(-gesture,yaw,0);dummy.updateMatrix();armsB.setMatrixAt(i,dummy.matrix);
      placeUmbrella(i,n,yaw,bob);
    }
    for(const m of [bodies,heads,eyes,pupils,legsA,legsB,armsA,armsB,hair])m.instanceMatrix.needsUpdate=true;
    umbCanopy.instanceMatrix.needsUpdate=true;umbStick.instanceMatrix.needsUpdate=true;
    // birds' day factor, shared with the animals' night rest below
    const dayF=clamp(Math.min((dayTime-5.5)/1.5,(19.5-dayTime)/1.5),0,1);
    for(let i=0;i<animalMesh.count;i++){
      const a=animals[i],anNight=clamp((0.25-dayF)/0.25,0,1);a.phase+=dt*a.speed*(1-anNight); if(anNight<=0&&Math.sin(a.phase*.13)>0.995){a.dx=rand()-.5;a.dy=rand()-.5;}
      if(cam){const cd=Math.hypot(a.x-cam.x,a.y+cam.z);if(cd>CULL){cullStats.animals++;if(a.assetActor)a.assetActor.model.visible=false;if(!a.wasCulled){animalMesh.setMatrixAt(i,ZERO);animalHeads.setMatrixAt(i,ZERO);animalTails.setMatrixAt(i,ZERO);for(let k=0;k<4;k++)animalLegs.setMatrixAt(i*4+k,ZERO);for(let k=0;k<2;k++)animalEars.setMatrixAt(i*2+k,ZERO);a.wasCulled=true;}continue;}}
      a.wasCulled=false;
      if(a.assetActor)a.assetActor.model.visible=true;
      a.panic=Math.max(0,(a.panic||0)-dt); // stray dodge: a dog or cat turns away from and hurries past nearby traffic
      for(let vi=0;vi<vehicles.length;vi++){const v=vehicles[vi];if(v.x===undefined)continue;const vx=a.x-v.x,vz=a.y-v.y,d2=vx*vx+vz*vz;if(d2<56.25){const d=Math.sqrt(d2)||1;a.dx+=vx/d*0.5;a.dy+=vz/d*0.5;const l=Math.hypot(a.dx,a.dy)||1;a.dx/=l;a.dy/=l;a.panic=1;}}
      a.x+=a.dx*dt*a.speed*2*(1-anNight)*(1+a.panic*0.9);a.y+=a.dy*dt*a.speed*2*(1-anNight)*(1+a.panic*0.9);
      const ay=groundY(a.x,a.y);
      if(a.assetActor){const m=a.assetActor;m.model.position.set(a.x,-m.minY*m.scale+ay,-a.y);m.model.rotation.y=Math.atan2(a.dx,-a.dy);if(m.mixer){const clip=anNight>0.5?(m.idle||m.walk):(m.walk||m.idle);if(clip&&clip!==m.current){if(m.action)m.action.fadeOut(.15);m.action=m.mixer.clipAction(clip);m.action.reset().fadeIn(.15).play();m.current=clip;}m.mixer.update(dt);}dummy.position.set(0,0,0);dummy.scale.set(0,0,0);dummy.updateMatrix();animalMesh.setMatrixAt(i,dummy.matrix);animalHeads.setMatrixAt(i,dummy.matrix);for(let k=0;k<4;k++)animalLegs.setMatrixAt(i*4+k,dummy.matrix);for(let k=0;k<2;k++)animalEars.setMatrixAt(i*2+k,dummy.matrix);animalTails.setMatrixAt(i,dummy.matrix);continue;}
      dummy.position.set(a.x,ay+.28*a.scale+Math.abs(Math.sin(a.phase))*0.04,-a.y);dummy.rotation.set(0,Math.atan2(a.dx,a.dy),0);dummy.scale.set(a.scale,a.scale,a.scale);dummy.updateMatrix();animalMesh.setMatrixAt(i,dummy.matrix);
      dummy.position.set(a.x,ay+.43*a.scale,-a.y-.39*a.scale);dummy.updateMatrix();animalHeads.setMatrixAt(i,dummy.matrix);
      for(let leg=0;leg<4;leg++){dummy.position.set(a.x+(leg % 2 ? 0.13 : -0.13)*a.scale,ay+.05*a.scale+Math.abs(Math.sin(a.phase+leg))*0.035,-a.y+(leg<2?-.25:.25)*a.scale);dummy.scale.set(a.scale,a.scale,a.scale);dummy.rotation.set(0,Math.atan2(a.dx,a.dy),0);dummy.updateMatrix();animalLegs.setMatrixAt(i*4+leg,dummy.matrix);}
      for(let ear=0;ear<2;ear++){dummy.position.set(a.x+(ear ? 0.12 : -0.12)*a.scale,ay+.62*a.scale,-a.y-.48*a.scale);dummy.scale.set(a.cat ? 0.9 : 0.55,a.cat ? 1.1 : 0.65,a.cat ? 0.9 : 0.55);dummy.updateMatrix();animalEars.setMatrixAt(i*2+ear,dummy.matrix);}
      dummy.position.set(a.x,ay+.45*a.scale,-a.y+.43*a.scale);dummy.rotation.set(Math.PI*.38,Math.atan2(a.dx,a.dy),Math.sin(a.phase)*.2);dummy.scale.set(a.scale,a.scale,a.scale);dummy.updateMatrix();animalTails.setMatrixAt(i,dummy.matrix);
    }
    for(const m of [animalMesh,animalHeads,animalLegs,animalEars,animalTails])m.instanceMatrix.needsUpdate=true;
    // birds
    if (furnMeshes.lights) { const glow = 1 - dayF; furnGlowMesh.material.opacity = glow * 0.95; furnPoolMesh.material.opacity = glow * 0.12; furnStallGlow.material.opacity = glow * 0.85; }
    for(let i=0;i<crowMesh.count&&i<crows.length;i++){const cr=crows[i];
      let flT=0; // flush: a crow bursts upward when a train nears its ground
      for(let ti=0;ti<activeTrainCount;ti++){const tr=trains[ti];if(!tr)continue;const tq=at(tr.p,tr.s);if((tq.x-cr.dayCx)**2+(tq.y-cr.dayCy)**2<22500){flT=1;break;}}
      cr.fl=cr.fl===undefined?flT:cr.fl+(flT-cr.fl)*Math.min(1,dt*2.5);
      cr.a+=cr.sp*dt;cr.ph+=dt*(dayF>0.5?7.5:2.5)+dt*cr.fl*8;
      const cx=cr.dayCx+(cr.nCx-cr.dayCx)*(1-dayF),cy=cr.dayCy+(cr.nCy-cr.dayCy)*(1-dayF);
      const r=cr.r+(cr.nR-cr.r)*(1-dayF),h=cr.h+(cr.nH-cr.h)*(1-dayF);
      const roost=clamp((0.25-dayF)/0.25,0,1),rr=r*(1-roost); // below dayF 0.25 the circle tightens to nothing and the crow lands
      const x=cx+Math.cos(cr.a)*rr,y=cy+Math.sin(cr.a)*rr,yy=groundY(cx,cy)+(h+Math.sin(cr.a*3)*1.2)*(1-roost)+0.33*roost+cr.fl*7;
      const dxx=-Math.sin(cr.a)*(cr.sp>0?1:-1),dyy=Math.cos(cr.a)*(cr.sp>0?1:-1);
      const yaw=Math.atan2(dxx,-dyy),flap=0.25+0.75*Math.abs(Math.sin(cr.ph)),wingY=birdGlbLive?1:(1-roost)*flap+roost*0.12;
      birdDummy.position.set(x,yy,-y);birdDummy.rotation.set(0,yaw,0);birdDummy.scale.set(1.5,wingY,1.5);birdDummy.updateMatrix();crowMesh.setMatrixAt(i,birdDummy.matrix);}
    crowMesh.instanceMatrix.needsUpdate=true;
    for(let i=0;i<pigeonMesh.count&&i<pigeons.length;i++){const pg=pigeons[i];pg.ph+=dt*(pg.mode==='fly'?14:7);pg.t+=dt;
      const pgRoost=clamp((0.25-dayF)/0.25,0,1); // pigeons settle at dusk like the crows
      if(pg.mode==='walk'){
        if(pgRoost<1){
          pg.dir+=(rand()-.5)*0.9*dt*(1-pgRoost);pg.x+=Math.cos(pg.dir)*0.55*dt*(1-pgRoost);pg.y+=Math.sin(pg.dir)*0.55*dt*(1-pgRoost);
          const dl=Math.hypot(pg.x-pg.z.x,pg.y-pg.z.y);if(dl>pg.z.radius*0.8)pg.dir=Math.atan2(pg.z.y-pg.y,pg.z.x-pg.x);
          if(pgRoost<=0){if(pg.calm>0)pg.calm-=dt;else{for(let ti=0;ti<activeTrainCount;ti++){const tr=trains[ti];if(!tr)continue;const tq=at(tr.p,tr.s),dxT=pg.x-tq.x,dyT=pg.y-tq.y;if(dxT*dxT+dyT*dyT<3600){pg.mode='fly';pg.t=0;pg.sx=pg.x;pg.sy=pg.y;const aw=Math.atan2(dyT,dxT),d=8+rand()*6;pg.tx=pg.x+Math.cos(aw)*d;pg.ty=pg.y+Math.sin(aw)*d;pg.calm=5;pg.nf=8+rand()*10;break;}}
          if(pg.mode==='walk')for(let k=0;k<npc.length;k++){const o=npc[k];if(o.riding||o.mode!=='walk')continue;const dx=pg.x-o.x,dy=pg.y-o.y;if(dx*dx+dy*dy<5.29){pg.mode='fly';pg.t=0;pg.sx=pg.x;pg.sy=pg.y;const aw=Math.atan2(pg.y-o.y,pg.x-o.x)+(rand()-.5)*.9,d=7+rand()*6;pg.tx=pg.x+Math.cos(aw)*d;pg.ty=pg.y+Math.sin(aw)*d;pg.calm=4;pg.nf=8+rand()*10;break;}}}
          if(pg.t>pg.nf){pg.mode='fly';pg.t=0;pg.sx=pg.x;pg.sy=pg.y;const ang=rand()*6.28,d=Math.min(6+rand()*10,pg.z.radius*0.8);pg.tx=pg.z.x+Math.cos(ang)*d;pg.ty=pg.z.y+Math.sin(ang)*d;}}
        }
        pg.hgt=(0.05+0.03*Math.abs(Math.sin(pg.ph*2)))*(1-pgRoost);
      }else{
        const u=Math.min(1,pg.t/2.4);pg.x=pg.sx+(pg.tx-pg.sx)*u;pg.y=pg.sy+(pg.ty-pg.sy)*u;pg.hgt=0.05+Math.sin(Math.PI*u)*3.2;
        if(u>=1){pg.mode='walk';pg.t=0;pg.nf=8+rand()*10;pg.calm=4;}
      }
      const yaw=pg.mode==='fly'?Math.atan2(pg.tx-pg.sx,-(pg.ty-pg.sy)):Math.atan2(Math.cos(pg.dir),-Math.sin(pg.dir));
      const flap=0.3+0.7*Math.abs(Math.sin(pg.ph));
      birdDummy.position.set(pg.x,groundY(pg.x,pg.y)+pg.hgt,-pg.y);birdDummy.rotation.set(0,yaw,0);birdDummy.scale.set(0.8,birdGlbLive?1:(pg.mode==='fly'?flap:0.55*(1-pgRoost)+0.15*pgRoost),0.8);birdDummy.updateMatrix();pigeonMesh.setMatrixAt(i,birdDummy.matrix);}
    pigeonMesh.instanceMatrix.needsUpdate=true;
    // Late-night traffic thins the way the crowds do: a vehicle curve holds the
    // full fleet through the day and evening, eases to a quarter of it across the
    // deep-night hours and ramps back at dawn.
    const trafF=(dayTime<4.5||dayTime>=22.5)?0.25:(dayTime<7?0.25+(dayTime-4.5)/2.5*0.75:(dayTime<21.5?1:1-(dayTime-21.5)*0.75));
    const vehShown=Math.max(2,Math.round((qualityVehicles||vehicleN)*trafF));
    carMesh.count=cabMesh.count=autoMesh.count=busMesh.count=truckMesh.count=bikeMesh.count=bikeRiderMesh.count=busWindows.count=autoWindows.count=vehShown;roadWheels.count=vehShown*6;vehHeadMesh.count=vehTailMesh.count=vehShown*2;vehHeadMesh.material.opacity=vehTailMesh.material.opacity=1-dayF;trainLampMesh.count=activeTrainCount*2;trainLampMesh.material.opacity=1-dayF;trainTailMesh.count=activeTrainCount*2;trainTailMesh.material.opacity=1;
    const vis={car:0,auto:0,bus:0,truck:0,bike:0};
    // Phase 2: car-following — each vehicle keeps a gap to the vehicle ahead in its lane (same path, same direction) and never passes through it.
    const LEN2={car:2.1,auto:1.3,bus:4.75,truck:3.75,bike:0.9};
    const lanes=new Map();
    for(let i=0;i<carMesh.count;i++){const v=vehicles[i];if(!v||!v.p)continue;v.gap=undefined;let a=lanes.get(v.p);if(!a){a={up:[],down:[]};lanes.set(v.p,a);}(v.dir>0?a.up:a.down).push(v);}
    for(const [p,a] of lanes){
      if(p.loop===undefined)p.loop=Math.hypot(p.pts[0][0]-p.pts[p.pts.length-1][0],p.pts[0][1]-p.pts[p.pts.length-1][1])<30;
      for(const list of [a.up,a.down]){
        if(list.length<2)continue;
        list.sort((x,y)=>x.s-y.s);
        const n=list.length;
        for(let i=0;i<n;i++){
          const v=list[i];let ld;
          if(p.loop)ld=list[(i+(v.dir>0?1:n-1))%n];
          else if(v.dir>0)ld=i<n-1?list[i+1]:null;
          else ld=i>0?list[i-1]:null;
          if(!ld)continue;
          const raw=v.dir>0?(ld.s-v.s+p.len)%p.len:(v.s-ld.s+p.len)%p.len;
          if(raw<0.5)continue; // coincident spawns: let them separate rather than deadlock
          v.gap=raw-LEN2[v.type]-LEN2[ld.type]-1.2;
        }
      }
    }
    const advCap=(v,base)=>{if(v.gap===undefined)return base;const cf=v.gap<=0.4?0:Math.min(1,(v.gap-0.4)/8);return Math.min(base*cf,Math.max(0,v.gap));};
      busDwellers=[];crossers.length=0;for(const cn of npc)if(cn.cross&&!cn.riding)crossers.push(cn);
    for(let i=0;i<carMesh.count;i++){
      const v=vehicles[i]; if(!v||!v.p)continue;if(v.type==='bus'&&v.stopTimer>0)busDwellers.push(v);
      let sigF=1,redInfo=null; // Phase 2: hold or ease down for red/amber signals on the path ahead
      if(v.p.sigs&&v.p.sigs.length){const L=v.p.len;let best=null;for(const sg of v.p.sigs){const dist=v.dir>0?(sg.s-v.s+L)%L:(v.s-sg.s+L)%L;if(dist<=45&&(!best||dist<best.dist))best={sg,dist};}if(best){const st=sigState(best.sg.j,best.sg.axis,t);if(st==='red')redInfo=best.dist;if(st!=='green'){if(best.dist<4.5)sigF=1;else if(best.dist<13)sigF=0;else if(best.dist<26)sigF=Math.min(1,(best.dist-13)/13);}}}
      let lcF=1; // level crossings: hold for a dropped barrier; clear through if already at the tracks
      if(v.p.lcs&&v.p.lcs.length){const L=v.p.len;let best=null;for(const lc of v.p.lcs){const dist=v.dir>0?(lc.s-v.s+L)%L:(v.s-lc.s+L)%L;if(dist<=26&&(!best||dist<best.dist))best={lc,dist};}if(best&&best.lc.cr.ang<0.7){const d=best.dist;if(d<4.5)lcF=1;else if(d<13)lcF=0;else lcF=Math.min(1,(d-13)/13);}}
      let pedHold=false; // hold for a pedestrian actually crossing this road
      if(crossers.length){const qa=at(v.p,(v.s+v.dir*6+v.p.len)%v.p.len);for(const cn of crossers){if((qa.x-cn.x)**2+(qa.y-cn.y)**2<9){pedHold=true;break;}}}
      if(v.type==='bus'&&v.stopTimer>0)v.stopTimer-=dt;
      else if(v.type==='bus'&&v.routeStops.length){const ahead=v.dir>0?v.routeStops.find(x=>x>=v.s)??v.routeStops[0]:[...v.routeStops].reverse().find(x=>x<=v.s)??v.routeStops[v.routeStops.length-1],distance=v.dir>0?(ahead-v.s+v.p.len)%v.p.len:(v.s-ahead+v.p.len)%v.p.len;if(distance<13&&ahead!==v.lastStop){v.s=ahead;v.lastStop=ahead;const q0=at(v.p,ahead),hasA=npc.some(pn=>pn.rideBus===v&&pn.boardS===ahead),hasW=npc.some(hw=>hw.wait&&hw.wait.bus&&(hw.wait.bus.x-q0.x)**2+(hw.wait.bus.y-q0.y)**2<625);if(hasA||hasW){v.stopTimer=6+rand()*8;for(const pn of npc){if(pn.rideBus===v&&pn.boardS!==v.lastStop){pn.rideBus=null;pn.path=v.p;pn.s=Math.min(v.p.len-6,Math.max(4,v.lastStop+2));pn.mode='walk';pn.crossCd=10;pn.stopCd=25;const q0=at(v.p,v.lastStop),al=(busStops.get(v.p)||[]).find(o=>Math.abs(o.s-v.lastStop)<1),swa=(SIDEW[v.p.kind]??4)*(al?al.side:(pn.boardSign||1));pn.cross={tx:q0.x-swa*q0.dy,ty:q0.y+swa*q0.dx};}}}}else{v.s=(v.s+advCap(v,pedHold?0:v.speed*rainDrive*dt*sigF*lcF)*v.dir)%v.p.len;if(v.s<0)v.s+=v.p.len;if(distance>30)v.lastStop=null;}}
      else{let spd=v.speed*dt*sigF*lcF*rainDrive;if(pedHold)spd=0;else if(v.type==='bike'&&redInfo!==null&&redInfo>5.2&&lcF>0&&spd===0)spd=0.65*dt;v.s=(v.s+advCap(v,spd)*v.dir)%v.p.len;if(v.s<0)v.s+=v.p.len;}
      if(v.type!=='bus'&&v.turnCd>0)v.turnCd-=dt;
      else if(v.type!=='bus'&&jPaths.size&&v.p.sigs){const L=v.p.len;for(const sg of v.p.sigs){const d=v.dir>0?(sg.s-v.s+L)%L:(v.s-sg.s+L)%L;if(d<1.5||d>L-1.5){const cands=(jPaths.get(sg.j)||[]).filter(o=>o.p!==v.p&&o.axis!==sg.axis);if(cands.length&&rand()<0.3){const o=cands[Math.floor(rand()*cands.length)];const s0=Math.max(0,o.s-6),s1=Math.min(o.p.len,o.s+6);let bs=o.s,bd=Infinity;for(let ss=s0;ss<=s1;ss+=0.5){const q2=at(o.p,ss),d2=(q2.x-v.x)**2+(q2.y-v.y)**2;if(d2<bd){bd=d2;bs=ss;}}v.p=o.p;v.s=bs;v.dir=rand()<.5?1:-1;v.gap=undefined;v.turnCd=14+rand()*14;}else v.turnCd=6+rand()*6;break;}}}
      const q=at(v.p,v.s),yaw=Math.atan2(q.dx*v.dir,-q.dy*v.dir),vy=groundY(q.x,q.y);v.x=q.x;v.y=q.y; // cached for the stray-dodge scan and any other proximity work this frame
      const lo=(LANE[v.p.kind]??2.35)*v.dir,ox=lo*-q.dy,oy=lo*q.dx; // left-hand side of the travel direction
      if(cam){const cd=Math.hypot(q.x+ox-cam.x,q.y+oy+cam.z);if(cd>CULL){cullStats.vehicles++;if(v.assetActor)v.assetActor.model.visible=false;if(!v.wasCulled){for(const mesh of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows])mesh.setMatrixAt(i,ZERO);for(let wi=0;wi<6;wi++)roadWheels.setMatrixAt(i*6+wi,ZERO);for(let li=0;li<2;li++){vehHeadMesh.setMatrixAt(i*2+li,ZERO);vehTailMesh.setMatrixAt(i*2+li,ZERO);}v.wasCulled=true;}continue;}}
      v.wasCulled=false;
      if(v.assetActor)v.assetActor.model.visible=true;
      if(v.assetActor){const a=v.assetActor;a.model.position.set(q.x+ox,-a.minY*a.scale+vy,-(q.y+oy));a.model.rotation.y=yaw;dummy.position.set(0,0,0);dummy.scale.set(0,0,0);dummy.updateMatrix();for(const mesh of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,vehHeadMesh,vehTailMesh])mesh.setMatrixAt(i,dummy.matrix);vehHeadMesh.setMatrixAt(i*2+1,dummy.matrix);vehTailMesh.setMatrixAt(i*2+1,dummy.matrix);continue;}
      dummy.position.set(q.x+ox,.2+vy,-(q.y+oy));dummy.rotation.set(0,yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();const vehicleM=dummy.matrix.clone();
      const set=(mesh,scale)=>{dummy.scale.set(...scale);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);};
      set(carMesh,v.type==='car'?[1,1,1]:[0,0,0]);set(cabMesh,v.type==='car'?[1,1,1]:[0,0,0]);
      set(taxiMesh,v.type==='taxi'?[1,1,1]:[0,0,0]);
      set(bikeMesh,v.type==='motorcycle'?[1,1,1]:[0,0,0]);
      set(scooterMesh,v.type==='scooter'?[1,1,1]:[0,0,0]);
      set(autoMesh,v.type==='auto'?[1,1,1]:[0,0,0]);
      set(busMesh,v.type==='bus'?[1,1,1]:[0,0,0]);
      set(truckMesh,v.type==='truck'?[1,1,1]:[0,0,0]);
      set(bikeMesh,v.type==='bike'?[1,1,1]:[0,0,0]);set(bikeRiderMesh,v.type==='bike'||v.type==='motorcycle'?[1,1,1]:[0,0,0]);
      set(busWindows,v.type==='bus'?[1,1,1]:[0,0,0]);set(autoWindows,v.type==='auto'?[1,1,1]:[0,0,0]);
      const wheelScale=v.type==='bus'||v.type==='truck'?1.25:v.type==='auto' ? 0.78 : v.type==='bike'||v.type==='motorcycle' ? 0.7 : v.type==='scooter' ? 0.62 : 1;
      const wp=v.type==='bus'||v.type==='truck'?[[1.1,-3.7],[-1.1,-3.7],[1.1,0],[-1.1,0],[1.1,3.7],[-1.1,3.7]]:v.type==='auto'?[[0,.9],[.62,-.55],[-.62,-.55]]:v.type==='bike'||v.type==='motorcycle'||v.type==='scooter'?[[0,.6],[0,-.6]]:[[.82,-1.3],[-.82,-1.3],[.82,1.3],[-.82,1.3]];
      for(let wi=0;wi<6;wi++){const p=wp[wi]||[0,0],wm=vehicleM.clone().multiply(new THREE.Matrix4().makeTranslation(p[0],.2,p[1]));if(wi>=wp.length)wm.multiply(new THREE.Matrix4().makeScale(0,0,0));else wm.multiply(new THREE.Matrix4().makeScale(wheelScale,wheelScale,wheelScale));roadWheels.setMatrixAt(i*6+wi,wm);}
      const lp=VLIGHTS[v.type]||VLIGHTS.car; // one headlight and one tail lamp per side, front is +z (the direction of travel)
      for(let li=0;li<2;li++){vehHeadMesh.setMatrixAt(i*2+li,vehicleM.clone().multiply(new THREE.Matrix4().makeTranslation(li?lp[0]:-lp[0],lp[1],lp[2])));vehTailMesh.setMatrixAt(i*2+li,vehicleM.clone().multiply(new THREE.Matrix4().makeTranslation(li?lp[0]:-lp[0],lp[1],-lp[2])));}
      vis[v.type]++;
    }
    for(const m of [carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh])m.instanceMatrix.needsUpdate=true;
    const counts={car:0,auto:0,bus:0,truck:0,bike:0};
    vehicles.forEach(v=>{if(v)counts[v.type]++;});
    if(!detailedTrainAvailable)for(const m of trainRenderMeshes)m.visible=true;
    for(let ti=0;ti<activeTrainCount;ti++){
      const tr=trains[ti];
      const near=stops.filter(s=>s.p===tr.p).map(s=>({s,d:Math.abs(s.s-tr.s)})).sort((a,b)=>a.d-b.d)[0];
      if(tr.stopTimer>0){tr.stopTimer-=dt;tr.currentSpeed+=(0-tr.currentSpeed)*Math.min(1,dt*1.8);}
      else if(near&&near.d<20&&tr.stopAt!==near.s){tr.s=near.s;tr.stopAt=near.s;tr.currentSpeed=0;let dwell=dispatchMode?5:18+rand()*8;if(!dispatchMode&&wrSched&&dayRate>0.02&&dayRate<0.5&&bhyStopInfo.has(near)){const dk=bhyDirKey(near,tr.dir);if(dk){const w=wrDwellFor(wrSched,dk,dayTime);if(w)dwell=w;}}tr.stopTimer=dwell;}
      else {tr.currentSpeed+=(tr.speed-tr.currentSpeed)*Math.min(1,dt*0.9);tr.s+=tr.currentSpeed*dt*tr.dir;if(tr.s>tr.p.len-30){tr.s=0;tr.stopAt=-1;}if(tr.s<0)tr.s=tr.p.len;if(tr.stopTimer<=0&&near&&near.d>90)tr.stopAt=-1;}
      for(let ci=0;ci<12;ci++){
        const s=tr.s-ci*20.4*tr.dir,q=at(tr.p,s),yaw=Math.atan2(q.dx*tr.dir,-q.dy*tr.dir),idx=tr.base+ci;
        dummy.position.set(q.x,2.0,-q.y);dummy.rotation.set(0,yaw,0);dummy.scale.set(1,1,1);dummy.updateMatrix();trainBodies.setMatrixAt(idx,dummy.matrix);
        // windows, seats and door panels use the same coach transform with side offsets
        const coachM=dummy.matrix.clone();trainRoofs.setMatrixAt(idx,coachM);for(let w=0;w<4;w++){const wm=coachM.clone().multiply(new THREE.Matrix4().makeTranslation(w%2?1.12:-1.12,-1.58,w<2?-6.6:6.6));trainWheels.setMatrixAt(idx*4+w,wm);}for(let side=0;side<2;side++){const x=side===0?-1.46:1.46;const low=coachM.clone().multiply(new THREE.Matrix4().makeTranslation(x,-.95,0));const high=coachM.clone().multiply(new THREE.Matrix4().makeTranslation(x,1.35,0));trainLowerWalls.setMatrixAt(idx*2+side,low);trainUpperWalls.setMatrixAt(idx*2+side,high);}const apply=(mesh,base,count,offset)=>{for(let j=0;j<count;j++){const local=new THREE.Matrix4().makeTranslation(offset(j).x,offset(j).y,offset(j).z);mesh.setMatrixAt(base+j,coachM.clone().multiply(local));}};
        apply(trainWindows,idx*12,12,j=>({x:(j<6?-1:1)*1.505,y:.42,z:-7.7+(j%6)*2.65}));
        apply(trainSeats,idx*8,8,j=>({x:(j%2?0.65:-0.65),y:-.45,z:-7.2+Math.floor(j/2)*3.4}));
        apply(trainDoors,idx*4,4,j=>({x:(j<2?-1:1)*1.53,y:-.12,z:-4.5+(j%2)*9+(tr.stopTimer>0?(j%2?0.6:-0.6):0)}));
        for(let j=0;j<12;j++){const seated=j<8,x=seated?(j%2?0.65:-0.65):(j%2?0.45:-0.45),z=seated?-7.2+Math.floor(j/2)*3.4:[-6.7,-2.2,2.2,6.7][j-8],bodyLocal=new THREE.Matrix4().makeTranslation(x,seated?-.12:.22,z),headLocal=new THREE.Matrix4().makeTranslation(x,seated ? 0.42 : 0.92,z);riderBodyMesh.setMatrixAt(idx*12+j,coachM.clone().multiply(bodyLocal));riderHeadMesh.setMatrixAt(idx*12+j,coachM.clone().multiply(headLocal));}
        trainFloors.setMatrixAt(idx,coachM);trainCeils.setMatrixAt(idx,coachM);trainStrips.setMatrixAt(idx,coachM);apply(trainPoles,idx*5,5,j=>({x:0,y:0,z:-8.5+j*4.25}));
        if(ci===0){trainGlow.setMatrixAt(tr.base+ci,dummy.matrix);trainLampMesh.setMatrixAt(ti*2,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(-0.85,-1.4,9.78)));trainLampMesh.setMatrixAt(ti*2+1,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(0.85,-1.4,9.78)));}if(ci===11){trainTailMesh.setMatrixAt(ti*2,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(-0.85,-1.4,-9.78)));trainTailMesh.setMatrixAt(ti*2+1,coachM.clone().multiply(new THREE.Matrix4().makeTranslation(0.85,-1.4,-9.78)));}
      }
    }
        for(const m of [...trainRenderMeshes,...passengerMeshes])m.instanceMatrix.needsUpdate=true;trainLampMesh.instanceMatrix.needsUpdate=true;trainTailMesh.instanceMatrix.needsUpdate=true;
    // Level crossings: barriers drop while a train is within 130 m ahead on the
    // corridor and stay down until the full 12-coach rake (about 257 m) has
    // cleared behind the crossing.
    if(crossings.length){
      const blink=Math.floor(tSig*1.6)%2===0; // warning lamps flash alternately at 1.6 Hz while a barrier is down
      for(let ci=0;ci<crossings.length;ci++){
        const cr=crossings[ci];let closed=false;
        for(let ti=0;ti<activeTrainCount;ti++){const tr=trains[ti];if(!tr||tr.p!==cr.p)continue;const L=tr.p.len,ahead=tr.dir>0?(cr.s-tr.s+L)%L:(tr.s-cr.s+L)%L;if(ahead<130||L-ahead<257){closed=true;break;} // 257 m: the full 12-coach rake (12x20.4) plus clearance, so the barriers hold until the last coach clears
        }
        cr.ang+=((closed?0.07:1.35)-cr.ang)*Math.min(1,dt*1.6);
        for(let side=0;side<2;side++){
          const sgn=side?1:-1,px=cr.x+sgn*Math.sin(cr.a)*cr.off,py=cr.y-sgn*Math.cos(cr.a)*cr.off;
          lcM1.makeTranslation(px,groundY(px,py)+2.4,-py);lcM2.makeRotationY(side?cr.a+Math.PI:cr.a);lcM3.makeRotationX(cr.ang);
          lcM1.multiply(lcM2).multiply(lcM3);lcArmM.setMatrixAt(ci*2+side,lcM1);
        }
        for(let side=0;side<2;side++){
          const sgn=side?1:-1,px=cr.x+sgn*Math.sin(cr.a)*cr.off,py=cr.y-sgn*Math.cos(cr.a)*cr.off;
          if(closed&&(side===0)===blink)lcLampM.setMatrixAt(ci*2+side,lcM1.makeTranslation(px,groundY(px,py)+3.05,-py));
          else lcLampM.setMatrixAt(ci*2+side,ZERO);
        }
      }
      lcArmM.instanceMatrix.needsUpdate=true;lcLampM.instanceMatrix.needsUpdate=true;
    }
    if(railSignals.length){
      railSigT+=dt;
      if(railSigT>=0.3){railSigT=0;
        for(let i=0;i<railSignals.length;i++){
          const sg=railSignals[i],L=sg.p.len;let red=false;
          for(let ti=0;ti<activeTrainCount;ti++){const tr=trains[ti];if(!tr||tr.p!==sg.p)continue;const ahead=sg.dir>0?(sg.s-tr.s+L)%L:(tr.s-sg.s+L)%L;if(ahead<240||ahead>L-90){red=true;break;}} // red while a train approaches within 240 m or sits in the block up to the station
          if(red){rsLampR.setMatrixAt(i,rsM1.makeTranslation(sg.lx,sg.gy+5.4,-sg.ly));rsLampG.setMatrixAt(i,ZERO);}
          else{rsLampR.setMatrixAt(i,ZERO);rsLampG.setMatrixAt(i,rsM1.makeTranslation(sg.lx,sg.gy+4.8,-sg.ly));}
        }
        rsLampR.instanceMatrix.needsUpdate=true;rsLampG.instanceMatrix.needsUpdate=true;
      }
    }
    if(detailedTrainAvailable){
      detailedRakes.forEach((entry,i)=>{const tr=entry.train;entry.model.visible=i<activeTrainCount;if(i>=activeTrainCount)return;const q=at(tr.p,tr.s-5.5*20.4*tr.dir);entry.model.position.set(q.x,0.02,-q.y);entry.model.rotation.set(0,Math.atan2(q.dx*tr.dir,-q.dy*tr.dir),0);entry.doors.forEach(d=>{d.obj.position.z=d.base.z+(tr.stopTimer>0?d.side*.48:0);});});
    }
    // Boarding crowd: station pedestrians cluster at platforms during dwell, then disperse after departure.
    platformPeople.forEach((n,i)=>{const tr=trains[i%Math.max(1,activeTrainCount)];if(!tr||!stops.length||n.riding)return;const st=stops.filter(s=>s.p===tr.p).sort((a,b)=>Math.abs(a.s-tr.s)-Math.abs(b.s-tr.s))[0];if(!st)return;const q=at(st.p,st.s+((i%5)-2)*5);if(tr.stopTimer>0){n.x+=(q.x-n.x)*Math.min(1,dt*.45);n.y+=(q.y+14-n.y)*Math.min(1,dt*.45);n.boardTimer=(n.boardTimer||0)+dt;if(n.boardTimer>6){n.riding=true;n.rideTrain=tr;n.rideCoach=i%12;n.rideSide=(i%2?0.45:-0.45);n.rideTime=0;n.boardTimer=0;boardCount++;}}else if(n.mode!=='sit'){const L=tr.p.len,dirAhead=tr.dir>0?(st.s-tr.s+L)%L:(tr.s-st.s+L)%L;if(dirAhead>4&&dirAhead<180){n.x+=(q.x-n.x)*Math.min(1,dt*.3);n.y+=(q.y+14-n.y)*Math.min(1,dt*.3);}}});
  }
  function setQuality(q='high'){const cfg={low:{people:Math.min(npcCount,isTouch?55:85),animals:Math.min(animalN,8),vehicles:Math.min(vehicleN,18),trains:2,crows:4,pigeons:6},med:{people:Math.min(npcCount,isTouch?95:160),animals:Math.min(animalN,16),vehicles:Math.min(vehicleN,42),trains:Math.min(4,trains.length),crows:8,pigeons:12},high:{people:npcCount,animals:animalN,vehicles:vehicleN,trains:trains.length,crows:crowN,pigeons:pigeonN},ultra:{people:npcCount,animals:animalN,vehicles:vehicleN,trains:trains.length,crows:crowN,pigeons:pigeonN}}[q]||{people:npcCount,animals:animalN,vehicles:vehicleN,trains:trains.length,crows:crowN,pigeons:pigeonN};qualityPeople=cfg.people;qualityVehicles=cfg.vehicles;qualityCrows=Math.min(cfg.crows||0,crows.length);qualityPigeons=Math.min(cfg.pigeons||0,pigeons.length);bodies.count=heads.count=legsA.count=legsB.count=armsA.count=armsB.count=hair.count=cfg.people;eyes.count=pupils.count=cfg.people*2;animalMesh.count=animalHeads.count=animalTails.count=cfg.animals;animalLegs.count=cfg.animals*4;animalEars.count=cfg.animals*2;carMesh.count=cabMesh.count=autoMesh.count=busMesh.count=truckMesh.count=bikeMesh.count=bikeRiderMesh.count=busWindows.count=autoWindows.count=cfg.vehicles;taxiMesh.count=scooterMesh.count=cfg.vehicles;roadWheels.count=cfg.vehicles*6;activeTrainCount=Math.min(cfg.trains,trains.length,detailedTrainAvailable?detailedRakes.length:trains.length);trainBodies.count=trainRoofs.count=activeTrainCount*12;trainLowerWalls.count=trainUpperWalls.count=activeTrainCount*24;trainWindows.count=activeTrainCount*144;trainSeats.count=activeTrainCount*96;trainDoors.count=activeTrainCount*48;trainGlow.count=activeTrainCount*12;trainWheels.count=activeTrainCount*48;trainFloors.count=trainCeils.count=trainStrips.count=activeTrainCount*12;trainPoles.count=activeTrainCount*60;riderBodyMesh.count=riderHeadMesh.count=activeTrainCount*144;crowMesh.count=Math.min(cfg.crows||0,crows.length);pigeonMesh.count=Math.min(cfg.pigeons||0,pigeons.length);furnitureQuality(q);umbCanopy.instanceMatrix.needsUpdate=true;umbStick.instanceMatrix.needsUpdate=true;}
  setQuality(isTouch?'med':'high');
  function setVisible(visible){layerVisible=visible;for(const o of [benchGroup,bodies,heads,eyes,pupils,legsA,legsB,armsA,armsB,hair,umbCanopy,umbStick,animalMesh,animalHeads,animalLegs,animalEars,animalTails,carMesh,cabMesh,autoMesh,busMesh,truckMesh,bikeMesh,bikeRiderMesh,taxiMesh,scooterMesh,busWindows,autoWindows,roadWheels,vehHeadMesh,vehTailMesh,sigPoleM,sigHeadM,sigLampR,sigLampA,sigLampGr,lcPostM,lcArmM,lcLampM,rsMastM,rsHeadM,rsLampR,rsLampG,shelterGroup,zebraM,pedLampR,pedLampG,crowMesh,pigeonMesh,...passengerMeshes])o.visible=visible;for(const o of trainRenderMeshes)o.visible=visible&&!detailedTrainAvailable;for(const a of [...humanActors,...animalActors,...vehicleActors])a.model.visible=visible;for(const a of detailedRakes)a.model.visible=visible;for(const o of [...Object.values(furnMeshes),furnGlowMesh,furnPoolMesh])if(o)o.visible=visible;if(sigModelMesh){sigModelMesh.visible=visible;sigPoleM.visible=false;sigHeadM.visible=false;}if(palmMesh)palmMesh.visible=visible;if(treeMesh)treeMesh.visible=visible;if(bushMesh)bushMesh.visible=visible;}
  function setDispatchMode(on){dispatchMode=!!on;for(const tr of trains)if(dispatchMode&&tr.stopTimer>5)tr.stopTimer=5;}
  // Phase 3 camera: follow-cam anchor, the lead rake's planar point and heading
  function followPoint() {
    if (activeTrainCount < 1) return null;
    const tr = trains[0]; if (!tr) return null;
    const q = at(tr.p, tr.s);
    return { x: q.x, y: q.y, dx: q.dx * tr.dir, dy: q.dy * tr.dir };
  }
  return {update,setQuality,setVisible,setDispatchMode,followPoint,timetable,junctionPts:()=>junctions.map(j=>({x:j.x,y:j.y})),stats:()=>({pedestrians:bodies.count,animals:animalMesh.count,vehicles:carMesh.count,trains:activeTrainCount,stops:stops.length,detailedTrain:detailedTrainAvailable,dispatchMode,animatedHumans:humanActors.length,animatedAnimals:animalActors.length,detailedVehicles:vehicleActors.length,culled:cullStats,signals:junctions.length,zebras:zebraM.count,crossings:crossings.length,railSignals:railSignals.length,birds:crowMesh.count+pigeonMesh.count,furniture:{lights:furnMeshes.lights?furnMeshes.lights.count:0,benches:furnMeshes.benches?furnMeshes.benches.count:0,stalls:furnMeshes.stalls?furnMeshes.stalls.count:0,palms:palmMesh?palmMesh.count:0,trees:treeMesh?treeMesh.count:0,bushes:bushMesh?bushMesh.count:0},boardings:boardCount,disembarks:disembarkCount,trainBoards:trainBoards.length,crossingsWalked:crossCount,umbrellas:umbOpenCount,peopleOut:bodies.count})};
}
