import * as THREE from './three.module.js?v=4.22';
import { createLivingCity } from './living_city.js?v=4.86';
import { GLTFLoader } from './GLTFLoader.js?v=4.22';
import { OrbitControls } from './OrbitControls.js?v=4.22';
import { buildBuildings, makeBuildingMaterial, flatPolys, buildRoads, buildPoles, buildLines, makePath, sampleAt, rng, CH, ROAD_W, makeGroundMaterial, loadSatellite, bakeAO, treePositions, makeTreeGeometry, boatPositions, makeBoatGeometry, mergeGeoms, paintGeom } from './city.js?v=4.31';
import { createEnv, WEATHER } from './env.js?v=4.22';
import { openGlobe, globeOpen } from './globe.js?v=4.22';
import { setOrigin as geoSetOrigin, scale as geoScale, toLatLon as geoToLatLon, toXY as geoToXY } from './geo.js?v=4.22';
import { classifyBuilding, ARCH_LABEL } from './archetypes.js?v=4.22';
import { EffectComposer } from './post/postprocessing/EffectComposer.js?v=4.22';
import { RenderPass } from './post/postprocessing/RenderPass.js?v=4.22';
import { ShaderPass } from './post/postprocessing/ShaderPass.js?v=4.22';
import { UnrealBloomPass } from './post/postprocessing/UnrealBloomPass.js?v=4.22';
import { OutputPass } from './post/postprocessing/OutputPass.js?v=4.22';

const $ = (s) => document.querySelector(s);
const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errors.push('rej:' + String(e.reason)));

const hash = new URLSearchParams(location.hash.slice(1));
const isTouch = matchMedia('(pointer:coarse)').matches || innerWidth < 720;
const QUAL = {
  low: { pr: Math.min(devicePixelRatio, 1), cull: 3600, cars: 250, lights: 3500, wins: 700, trees: 3500, shadows: false, composer: false, label: 'Low' },
  med: { pr: Math.min(devicePixelRatio, 1.25), cull: 7500, cars: 650, lights: 9000, wins: 1800, trees: 9000, shadows: true, composer: true, label: 'Medium' },
  high: { pr: Math.min(devicePixelRatio, 1.75), cull: 1e9, cars: 1100, lights: 16000, wins: 3400, trees: 16000, shadows: true, composer: true, label: 'High' },
  ultra: { pr: Math.min(devicePixelRatio, 2), cull: 1e9, cars: 1500, lights: 22000, wins: 5000, trees: 22000, shadows: true, composer: true, label: 'Ultra' },
};
let quality = hash.get('q') || (isTouch ? ((navigator.deviceMemory || 8) <= 2 ? 'low' : 'med') : 'high');

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(QUAL[quality].pr);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
// Mobile GPUs drop WebGL contexts under memory pressure; recover with one clean reload instead of a frozen black canvas.
let ctxReloaded = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!ctxReloaded) { ctxReloaded = true; toast('Graphics reset. Reloading the city…'); setTimeout(() => location.reload(), 1200); } });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;

// ---------- post pass: night bloom + GTA-style colour grade (medium/high quality only) ----------
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.14 }, uCon: { value: 1.06 }, uWarm: { value: 0.02 }, uVig: { value: 0.2 }, uNight: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat,uCon,uWarm,uVig,uNight; varying vec2 vUv;
  void main(){
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    c = (c - 0.5) * uCon + 0.5;
    c += vec3(uWarm, uWarm * 0.45, -uWarm * 0.7);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat);
    vec2 q = vUv - 0.5;
    c *= 1.0 - uVig * dot(q, q) * (1.0 + uNight * 0.6);
    gl_FragColor = vec4(max(c, 0.0), 1.0);
  }`,
};
let composer = null, bloomPass = null, gradePass = null;
function buildComposer() {
  if (composer || !scene) return;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Phase 1.6: bloom mip chain at half canvas resolution; the pass blurs anyway, so this halves its cost with no visible change
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.55, 0.82);
  composer.addPass(bloomPass);
  gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
  composer.setSize(innerWidth, innerHeight);
}
renderer.setSize(innerWidth, innerHeight);
$('#app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 2, 45000);
camera.position.set(-1600, 1100, -3400);
const U = { night: { value: 0 } };
const env = createEnv(scene, camera, U);
env.st.t = parseFloat(hash.get('t') || '15.5');
env.st.weather = hash.get('w') || 'clear';

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 25; controls.maxDistance = 12000;
controls.screenSpacePanning = false;
// Google Earth-style controls: left-drag moves the map, right-drag tilts/rotates, scroll zooms toward the cursor
controls.zoomToCursor = true;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

let mode = 'init';
const layers = { buildings: [], roads: [] };
const wetMats = []; // Phase 3 weather: ground/land-cover materials darken when the ground is wet
let DATA = null, RNAMES = [], XINGS = [], BUSSTOPS = [], labels = [], tagMeshes = new THREE.Group(), tags = [], waterMat = null, livingCity = null;
// real elevation (Mapzen Terrarium / Copernicus GLO-30, AWS Open Data), relief above a 20 m urban base
let TERR = null;
function terrainHAt(mx, my) {
  if (!TERR) return 0;
  const gx = (mx - TERR.x0) / TERR.step, gy = (my - TERR.y0) / TERR.step;
  if (gx < 0 || gy < 0 || gx > TERR.nx - 1 || gy > TERR.nz - 1) return 0;
  const i = Math.min(TERR.nx - 2, Math.floor(gx)), j = Math.min(TERR.nz - 2, Math.floor(gy));
  const fx = gx - i, fy = gy - j, d = TERR.data, n = TERR.nx;
  return (d[j * n + i] * (1 - fx) + d[j * n + i + 1] * fx) * (1 - fy) / 4 + (d[(j + 1) * n + i] * (1 - fx) + d[(j + 1) * n + i + 1] * fx) * fy / 4;
}
function makeTerrain(groundMat) {
  if (!TERR) return;
  const { nx, nz, step, x0, y0, data } = TERR;
  const pos = [], idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) pos.push(x0 + i * step, data[j * nx + i] / 4 + 0.02, -(y0 + j * step));
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // skirt so hill edges do not show a gap from outside the window
  const edge = [];
  for (let i = 0; i < nx; i++) edge.push(i);
  for (let j = 1; j < nz; j++) edge.push(j * nx + nx - 1);
  for (let i = nx - 2; i >= 0; i--) edge.push((nz - 1) * nx + i);
  for (let j = nz - 2; j >= 1; j--) edge.push(j * nx);
  const b0 = pos.length / 3;
  for (const v of edge) pos.push(pos[3 * v], -2, pos[3 * v + 2]);
  for (let k = 0; k < edge.length; k++) {
    const v0 = edge[k], v1 = edge[(k + 1) % edge.length];
    idx.push(v0, b0 + k, v1, v1, b0 + k, b0 + ((k + 1) % edge.length));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mat = makeGroundMaterial();
  mat.depthWrite = true;
  mat.userData.sat = groundMat.userData.sat; // share satellite uniforms with the flat ground
  mat.userData.wetBase = mat.color.clone(); wetMats.push(mat); // Phase 3 weather
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true; m.renderOrder = 0; scene.add(m);
}
scene.add(tagMeshes);
const buildingMeshes = [];

const tick = () => new Promise((r) => setTimeout(r, 0));

// ---------- load ----------
async function load() {
  const res = await fetch('./city.json');
  DATA = await res.json();
  geoSetOrigin(DATA.origin[0], DATA.origin[1]); // the one geographic anchor for the whole app
  try { TERR = { nx: 399, nz: 373, step: 24, x0: DATA.win[0], y0: DATA.win[1], data: new Int16Array(await (await fetch('./terrain.bin')).arrayBuffer()) }; } catch (e) { TERR = null; }
  try { RNAMES = await (await fetch('./roadnames.json')).json(); } catch (e) { RNAMES = []; }
  try { XINGS = await (await fetch('./crossings.json')).json(); } catch (e) { XINGS = []; }
  try { BUSSTOPS = await (await fetch('./busstops.json')).json(); } catch (e) { BUSSTOPS = []; }
  await tick();

  const groundMat = makeGroundMaterial();
  groundMat.userData.wetBase = groundMat.color.clone(); wetMats.push(groundMat); // Phase 3 weather
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2), groundMat);
  const satFade = []; layerRefs = { groundMat, satFade };
  loadSatellite(groundMat, DATA.origin, DATA.win, geoScale(), () => { satFade.forEach((mm, ix) => { mm.material.transparent = true; mm.material.opacity = ix >= 1 ? 0 : 0.32; mm.visible = ix < 1; mm.material.needsUpdate = true; }); });
  ground.receiveShadow = true;
  ground.renderOrder = -1; ground.position.y = 0; scene.add(ground);
  makeTerrain(groundMat);
  const flatMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false });
  waterMat = new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false });
  waterMat.userData.uTime = { value: 0 };
  waterMat.userData.uWet = { value: 0 };
  waterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterMat.userData.uTime;
    sh.uniforms.uWet = waterMat.userData.uWet;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWw = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWet;\nvarying vec3 vWw;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      float w1 = sin(vWw.x * 0.11 + uTime * 0.9) * cos(vWw.z * 0.13 + uTime * 0.7);
      float w2 = sin(vWw.x * 0.031 - uTime * 0.5 + vWw.z * 0.041);
      float wetK = 1.0 + uWet * 0.9;\n      normal = normalize(normal + vec3((w1 * 0.055 + w2 * 0.05) * wetK, 0.0, (cos(vWw.x * 0.09 + uTime * 0.8) * 0.055 + w2 * 0.04) * wetK));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 0.93 + 0.07 * sin(vWw.x * 0.02 + vWw.z * 0.017 + uTime * 0.6);`);
  };
  const addFlat = (geom, order, y = 0, mat) => { const m = new THREE.Mesh(geom, mat || flatMat()); m.renderOrder = order; m.position.y = y; m.frustumCulled = false; scene.add(m); return m; };
  const LU = { 1: 0x86a878, 2: 0xa0c688, 3: 0xb9cd93, 4: 0xb8b0bb, 5: 0xc7bb9e };
  const luMesh = addFlat(flatPolys(DATA.lu.map(([k, f]) => ({ f, k })), 0, (i) => LU[i.k]), 1, 0.05);
  luMesh.material.userData.wetBase = luMesh.material.color.clone(); wetMats.push(luMesh.material); // Phase 3 weather
  satFade.push(luMesh);
  const WT = { 0: 0x8fb08f, 1: 0x4f8fb5, 2: 0xbccbd0 };
  const wtMesh = addFlat(flatPolys(DATA.w.filter((w) => w[0] !== 1).map(([k, f]) => ({ f, k })), 0, (i) => WT[i.k]), 2, 0.1);
  wtMesh.material.userData.wetBase = wtMesh.material.color.clone(); wetMats.push(wtMesh.material); // Phase 3 weather
  satFade.push(wtMesh);
  addFlat(flatPolys(DATA.w.filter((w) => w[0] === 1).map(([k, f]) => ({ f, k })), 0, (i) => WT[i.k]), 2, 0.1, waterMat);
  addFlat(flatPolys(DATA.sea.map((f) => ({ f, k: 0 })), 0, () => 0x3f82ad), 2, 0.12, waterMat);
  const RVW = [70, 25, 9, 600];
  addFlat(buildLines(DATA.rv.filter(([k]) => k !== 0).map(([k, f]) => ({ f, k })), (i) => RVW[i.k], () => 0x4f8fb5, () => 0, TERR ? terrainHAt : null), 3, 0.15, waterMat);
  // main creek in Map/Terrain modes: water mask classified from the Sentinel-2 imagery (smooth, grey-brown, large connected area)
  new THREE.TextureLoader().load('./creek.png?v=4.22', (t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; const u = groundMat.userData.sat; u.uCreek.value = t; u.uCreekTile.value.set(11505, 7294, 6, 5); u.uCreekOn.value = 1; });
  await tick();
  addFlat(buildLines(DATA.rail.map(([k, b, f]) => ({ f, k, b })), (i) => (i.k === 0 ? 4.2 : 3), () => 0x3b3a3c, () => 0, TERR ? terrainHAt : null), 4, 0.4);
  const roadChunks = buildRoads(DATA.r, TERR ? terrainHAt : null); // Phase 1.5: drape roads on the relief
  const roadMat = new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false });
  for (const c of roadChunks) { const m = new THREE.Mesh(c.geom, roadMat); m.renderOrder = 5; scene.add(m); layers.roads.push({ m, cx: c.cx, cz: c.cz }); }
  const poleChunks = buildPoles(DATA.r, TERR ? terrainHAt : null); // Phase 3: electric poles + sagging spans on major roads
  const poleMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const c of poleChunks) { const m2 = new THREE.Mesh(c.geom, poleMat); m2.renderOrder = 6; scene.add(m2); layers.roads.push({ m: m2, cx: c.cx, cz: c.cz }); }
  makeNamePlates(TERR ? terrainHAt : null); // Phase 3 depth: street name boards on named major roads
  window.__roadMat = roadMat;
  await tick();
  const bm = makeBuildingMaterial(U); bm.userData.sat = groundMat.userData.sat;
  try { bakeAO(groundMat, DATA.b, DATA.win); } catch (e) { console.warn('AO bake skipped', e); }
  const bc = buildBuildings(DATA.b, { hAt: TERR ? terrainHAt : null }); // Phase 1.5: raise buildings onto the relief in the hills
  for (const c of bc) { const m = new THREE.Mesh(c.geom, bm); m.renderOrder = 6; m.castShadow = true; m.receiveShadow = true; scene.add(m); layers.buildings.push({ m, cx: c.cx, cz: c.cz }); buildingMeshes.push(m); }
  makeWindowLights(); // Phase 3: scattered lit windows after dark
  await tick();
  const synth = [];
  const tag = (fn) => { const n0 = scene.children.length; fn(); for (let i = n0; i < scene.children.length; i++) synth.push(scene.children[i]); };
  tag(makeStreetLights);
  tag(makeLightPoles); // Phase 3 depth: physical poles under the street-light glows
  tag(makeTrees);
  tag(makeRoofProps);
  makeStations();
  tag(makeBoats);
  // Living-city layer replaces the old static crowd/traffic/train placeholders.
  tag(() => { livingCity = createLivingCity({ THREE, scene, DATA, BUSSTOPS, isTouch, GLTFLoader, terrainHAt }); });
  tag(makeAutoStands);
  makeLevelCrossings();
  makeSpeedBumps(); // Phase 3 depth: striped speed breakers on both approaches of every level crossing
  makeZebraCrossings(); // Phase 3 depth: zebra crossings beside bus shelters
  makeSacredRoofs(TERR ? terrainHAt : null); // Phase 3 depth: church steeples + mosque dome on mapped sacred POIs
  makeBusStops();
  tag(makeHawkers);
  tag(makeTapris);
  tag(makeUtilityPoles); // Phase 3 depth: utility poles + overhead cables on main roads
  tag(makeAtms); // Phase 3 depth: standalone ATM kiosks near marketplaces
  tag(makeParkProps); // Phase 3 depth: benches + play equipment in mapped parks
  tag(makePetrolPumps); // Phase 3 depth: petrol stations at mapped fuel POIs
  tag(makeConstructionSites); // Phase 3 depth: construction sites - scaffold, net, material piles
  tag(makeWaterTaps); // Phase 3 depth: public water taps near temples, markets, parks
  tag(makeCoconutCarts); // Phase 3 depth: coconut-water carts
  tag(makePaanStalls); // Phase 3 depth: paan (beeda) stalls
  tag(makeCobblerStalls); // Phase 3 depth: cobbler (mochi) stalls
  tag(makeFlowerStalls); // Phase 3 depth: flower-garland stalls near temples
  tag(makeCycleRepairStalls); // Phase 3 depth: cycle-repair stalls
  tag(makeMilkBooths); // Phase 3 depth: milk booths
  tag(makeBhuttaCarts); // Phase 3 depth: roasted bhutta carts
  tag(makeHoardings); // Phase 3 depth: rooftop billboards + street-pole boards
  tag(makeCycleStands); // Phase 3 depth: cycle stands with parked cycles at schools
  tag(makeThelaCarts); // Phase 3 depth: vendor carts (thelas) at hospitals and bus stops
  tag(makeMarketParking); // Phase 3 depth: parked two-wheelers at markets and bus stops
  tag(makeGuardrails); // Phase 3 depth: kerb guardrails at schools, hospitals, bus stops
  tag(makeHandcarts); // Phase 3 depth: wooden handcarts at markets and bus stops
  tag(makePhoneBooths); // Phase 3 depth: PCO telephone booths at markets and bus stops
  tag(makeRoadSigns); // Phase 3 depth: generic road signs at crossings, schools, hospitals and bends
  tag(makeNewsStands); // Phase 3 depth: roadside newspaper stands at markets and bus stops
  tag(makePostBoxes); // Phase 3 depth: red pillar post boxes at markets and bus stops
  tag(makeCones); // Phase 3 depth: traffic cones beside buildings under construction
  tag(makeWaterTanks); // Phase 3 depth: rooftop water tanks on buildings
  tag(makeDustbins); // Phase 3 depth: dustbin clusters at markets and bus stops
  tag(makeTrafficSignals); // Phase 3 depth: signal poles along main roads
  tag(makeManholes); // Phase 3 depth: RCC manhole covers + kerb drain slabs
  tag(makeCricket); // Phase 3 depth: gully-cricket pitches in mapped parks
  tag(makeTransformers); // Phase 3 depth: pole-mounted distribution transformers
  tag(makeClotheslines); // Phase 3 depth: clotheslines on facades
  tag(makeTempos); // Phase 3 depth: parked goods tempos at markets
  tag(makeWaterTankers); // Phase 3 depth: water tankers beside construction sites
  tag(makeVines); // Phase 3 depth: climbing creepers on facades
  tag(makeBarbers); // Phase 3 depth: street-side barber stalls
  tag(makeTailors); // Phase 3 depth: tailor stalls with cloth bolts
  tag(makePunctureStalls); // Phase 3 depth: puncture-repair stalls
  tag(makeLaundryCarts); // Phase 3 depth: laundry press carts
  tag(makeJuiceCarts); // Phase 3 depth: sugarcane juice carts
  tag(makeWelderStalls); // Phase 3 depth: welding and fabrication stalls
  tag(makeParking);

  makeCatenary();
  const realChk = $('#realonly');
  const applyReal = () => { const on = realChk.checked; for (const o of synth) o.visible = !on; if (livingCity) livingCity.setVisible(!on); try { localStorage.setItem('cp_real', on ? '1' : '0'); } catch (e) {} };
  realChk.checked = (() => { try { return localStorage.getItem('cp_real') === '1'; } catch (e) { return false; } })();
  realChk.onchange = () => { applyReal(); applyDetail(); }; applyReal();
  // Detail look: opt-in, stylized. Facade tiles and roof kit were modelled and rendered in Blender (see /blender), not measured.
  const detChk = $('#detail');
  const BUILD = ((document.querySelector('script[type="module"][src*="main.js"]') || {}).src || '').match(/v=([0-9.]+)/) ? RegExp.$1 : '4.9'; let dStat = 'off';
  const showBuild = () => { const e = document.getElementById('build'); if (e) e.textContent = 'Build ' + BUILD + ' \u00b7 Detail ' + dStat; const s = document.getElementById('detailstat'); if (s) s.textContent = 'Build ' + BUILD + '. Detail status: ' + dStat + '.'; };
  showBuild();
  let kitMeshes = null, kitLoading = false;
  const origGeo = {};
  function applyDetail() {
    const on = detChk.checked && !realChk.checked;
    if (kitMeshes && origGeo.tm && origGeo.sm) {
      for (const k of ['A', 'So', 'Di']) for (const c of roofCells.kit[k]) c.on = on;
      for (const c of roofCells.tanks) { c.mesh.geometry = on ? kitMeshes.geo.tank : origGeo.tm; c.mesh.material = on ? kitMeshes.vc : origGeo.tmm; }
      for (const c of roofCells.stairs) { c.mesh.geometry = on ? kitMeshes.geo.stair : origGeo.sm; c.mesh.material = on ? kitMeshes.vc : origGeo.smm; }
    }
    const u = layerRefs.groundMat.userData.sat; if (u.uAtlas.value) u.uDetail.value = on ? 1 : 0;
    try { localStorage.setItem('cp_detail', detChk.checked ? '1' : '0'); } catch (e) {}
    dStat = !detChk.checked ? 'off' : realChk.checked ? 'off (Real data only is on)' : (u.uAtlas.value && kitMeshes) ? 'on' : (u.uAtlas.value ? 'on, roof kit missing' : (kitLoading ? 'loading' : 'failed to load')); showBuild();
  }
  async function loadDetail() {
    if (kitLoading || kitMeshes) return; kitLoading = true; dStat = 'loading'; showBuild();
    const u = layerRefs.groundMat.userData.sat;
    await new Promise((res) => new THREE.TextureLoader().load('./facade_atlas.png?v=4.22', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; u.uAtlas.value = t; res(); }, undefined, res));
    try {
      const kit = await (await fetch('./roofkit.json?v=4.22')).json();
      const geo = {};
      for (const [n, d] of Object.entries(kit)) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3)); g.setIndex(d.i); g.computeBoundingSphere(); geo[n] = g; }
      const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
      const [tm0] = roofCells.tanks, [sm0] = roofCells.stairs; if (tm0 && sm0) Object.assign(origGeo, { tm: tm0.mesh.geometry, sm: sm0.mesh.geometry, tmm: tm0.mesh.material, smm: sm0.mesh.material });
      const d = new THREE.Object3D(); const rr = rng(5);
      const mk = (key, name, list) => { const cells = new Map(); list.forEach(([x, y, z]) => { const kx = Math.floor(x / CH), ky = Math.floor(-z / CH), key = kx + ',' + ky; let c = cells.get(key); if (!c) { c = { mats: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, on: false, mesh: null }; cells.set(key, c); } d.position.set(x, y, z); d.scale.set(1, 1, 1); d.rotation.set(0, Math.floor(rr() * 4) * Math.PI / 2, 0); d.updateMatrix(); c.mats.push(d.matrix.clone()); }); for (const c of cells.values()) { c.mesh = new THREE.InstancedMesh(geo[name], vc, c.mats.length); c.mats.forEach((m2, j) => c.mesh.setMatrixAt(j, m2)); c.mesh.instanceMatrix.needsUpdate = true; c.mesh.renderOrder = 8; c.mesh.visible = false; scene.add(c.mesh); roofCells.kit[key].push(c); } return [...cells.values()]; };
      kitMeshes = { geo, vc, A: mk('A', 'ac', roofLists.A), So: mk('So', 'solar', roofLists.So), Di: mk('Di', 'dish', roofLists.Di) };
    } catch (e) { console.warn('detail kit failed', e); }
    kitLoading = false; applyDetail();
  }
  detChk.onchange = () => { if (detChk.checked) { realChk.checked = false; applyReal(); loadDetail(); } applyDetail(); };
  // Detail look is on by default (stored choice wins), so it shows after a reload and on first visit
  { let st = null; try { st = localStorage.getItem('cp_detail'); } catch (e) {} if (st !== '0') { detChk.checked = true; realChk.checked = false; applyReal(); loadDetail(); } }
  window.__detail = { toggle: (on) => { detChk.checked = on; detChk.onchange(); } };
  window.__synth = synth;
  makeLabels();
  loadTags();
  buildSearchIndex();
}

// ---------- street lights ----------
let lightCells = []; // Phase 1.6: one THREE.Points per 500 m cell, so far cells skip render
let lightRows = []; // Phase 3 depth: street-light positions reused by makeLightPoles
function makeStreetLights() {
  const rows = [];
  const cap = QUAL.ultra.lights;
  for (const [k, , f] of DATA.r) {
    if (k > 4) continue;
    const step = k <= 3 ? 55 : 95;
    const p = makePath(f);
    for (let s = step / 2; s < p.len && rows.length < cap; s += step) {
      const o = {}; sampleAt(p, s, o);
      const side = ((s / step) | 0) % 2 ? 1 : -1;
      const w = k <= 3 ? 8 : 5;
      rows.push([o.x, o.y, o.x - o.dy * w * side, k <= 3 ? 8 : 6, -(o.y + o.dx * w * side)]);
    }
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d'); const gr = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,230,170,1)'); gr.addColorStop(0.25, 'rgba(255,200,110,0.55)'); gr.addColorStop(1, 'rgba(255,180,80,0)');
  cx.fillStyle = gr; cx.fillRect(0, 0, 64, 64);
  const mat = new THREE.PointsMaterial({ size: 22, sizeAttenuation: true, map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, fog: false });
  // Phase 1.6: street lights were one Points cloud with frustum culling off, so
  // all ~16k sprites rendered every frame wherever the camera looked. Split them
  // into 500 m cells like the trees: off-screen and far cells skip render. The
  // draw order is unchanged (single pass in road order, buffered per cell), so
  // the first-N quality cap keeps lighting the same lamps as before.
  const cells = new Map();
  rows.forEach((r2, i) => {
    const kx = Math.floor(r2[0] / CH), ky = Math.floor(r2[1] / CH), key = kx + ',' + ky;
    let c = cells.get(key);
    if (!c) { c = { pos: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, base: i }; cells.set(key, c); }
    c.pos.push(r2[2], r2[3], r2[4]);
  });
  lightCells = [];
  for (const c of cells.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
    g.computeBoundingSphere();
    const p = new THREE.Points(g, mat); p.renderOrder = 8; scene.add(p);
    c.pts = p; c.total = c.pos.length / 3; lightCells.push(c);
  }
  lightRows = rows; // Phase 3 depth: keep positions for the physical poles
}

let winCells = []; // Phase 1.6: one InstancedMesh per 500 m cell, so far cells skip render
function makeLightPoles() {
  // Phase 3 depth: physical street-light poles under the glow sprites - a grey
  // post with a dark lamp housing at the top, exactly where makeStreetLights
  // already hangs its light. Reuses lightRows so poles and glows never drift.
  if (!lightRows.length) { window.__cityPole = 0; return; }
  const pos = [], col = [], nrm = [];
  const POST = [0.35, 0.36, 0.38], HEAD = [0.2, 0.2, 0.22];
  for (const [rx, ry, px, h, pz] of lightRows) {
    const gY = TERR ? terrainHAt(px, -pz) : 0;
    vbox(pos, col, nrm, px, gY + (h - 0.3) / 2, pz, 0.14, h - 0.3, 0.14, 1, 0, POST);
    vbox(pos, col, nrm, px, h - 0.15, pz, 0.55, 0.3, 0.55, 1, 0, HEAD);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; scene.add(m); // no shadow cast: 16k thin poles would eat the shadow budget
  window.__cityPole = lightRows.length;
}

function makeWindowLights() {
  // Phase 3: after dark the town shows scattered lit windows. Candidates are
  // collected per facade slot and floor, then shuffled and capped, so lit
  // windows spread across the whole town instead of stopping at the first cap.
  const r = rng(20261);
  const cand = [];
  const step = 3.4, litP = 0.58;
  for (const [h, , f, ty] of DATA.b) {
    if (h < 2.6 || ty === 4) continue; // temples get spires, not window grids
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1; // fixes the outward normal for either winding
    const maxF = Math.max(1, Math.min(4, Math.floor((h - 2) / 3)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 2.2) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const cnt = Math.floor(L / step);
      for (let k = 0; k < cnt; k++) {
        const t = (k + 0.5) * (L / cnt);
        const px = xi + dx * t, py = yi + dy * t;
        const baseY = TERR && terrainHAt ? terrainHAt(px, py) : 0;
        for (let fl = 0; fl < maxF; fl++) {
          const wy = baseY + 1.9 + fl * 3.0;
          if (wy > baseY + h - 0.9 || r() > litP) continue;
          cand.push([px + nx * 0.07, wy, -(py + ny * 0.07), Math.atan2(nx, -ny), r() < 0.78 ? 0xffd28a : 0xbfd4ff]);
        }
      }
    }
  }
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  const cap = Math.min(cand.length, isTouch ? 1200 : 3600);
  const use = cand.slice(0, cap);
  // Phase 1.6: lit windows were one instanced mesh with frustum culling off, so
  // every glow quad rendered every frame wherever the camera looked. Split them
  // into 500 m cells like the trees: off-screen and far cells skip render. The
  // shuffled order is unchanged and the per-cell first-N cap keeps the same
  // windows lit, so the night look is identical.
  const cells = new Map(); const col = new THREE.Color();
  use.forEach((u, i) => {
    const kx = Math.floor(u[0] / CH), ky = Math.floor(-u[2] / CH), key = kx + ',' + ky;
    let c = cells.get(key);
    if (!c) { c = { rows: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, base: i }; cells.set(key, c); }
    c.rows.push(u);
  });
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  winCells = [];
  for (const c of cells.values()) {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.62), mat, c.rows.length);
    c.rows.forEach((u, j) => {
      dummy.position.set(u[0], u[1], u[2]); dummy.rotation.set(0, u[3], 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      mesh.setMatrixAt(j, dummy.matrix); mesh.setColorAt(j, col.set(u[4]));
    });
    mesh.renderOrder = 7;
    if (mesh.computeBoundingSphere) mesh.computeBoundingSphere();
    scene.add(mesh);
    c.mesh = mesh; c.total = c.rows.length; winCells.push(c);
  }
}

// ---------- trees ----------
let treeCells = []; // Phase 1.6: one InstancedMesh per 500 m cell, so far cells skip render and shadows
let treeGeoNear = null, treeGeoFar = null; // Phase 1.6 LOD: far tree cells swap to a one-canopy geometry
function polyClear(f, x, y) { // distance to the nearest edge if (x,y) is inside the footprint, else -1
  const n = f.length / 2; let inside = false, dmin = 1e9;
  for (let i = 0, j2 = n - 1; i < n; j2 = i++) {
    const xi = f[i * 2], yi = f[i * 2 + 1], xj = f[j2 * 2], yj = f[j2 * 2 + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi, L = dx * dx + dy * dy || 1; let t = ((x - xi) * dx + (y - yi) * dy) / L; t = Math.max(0, Math.min(1, t));
    dmin = Math.min(dmin, Math.hypot(x - (xi + t * dx), y - (yi + t * dy)));
  }
  return inside ? dmin : -1;
}
function interiorPt(f) { // grid search for the point deepest inside the footprint, so props never float over a courtyard or outside an L-shape
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < f.length; i += 2) { x0 = Math.min(x0, f[i]); x1 = Math.max(x1, f[i]); y0 = Math.min(y0, f[i + 1]); y1 = Math.max(y1, f[i + 1]); }
  let best = null, bd = -1;
  for (let a = 1; a < 12; a++) for (let b2 = 1; b2 < 12; b2++) { const x = x0 + ((x1 - x0) * a) / 12, y = y0 + ((y1 - y0) * b2) / 12, d = polyClear(f, x, y); if (d > bd) { bd = d; best = [x, y]; } }
  return best ? { x: best[0], y: best[1], d: bd } : null;
}
function makeRoofProps() {
  const r = rng(77), rac = rng(91), rp = rng(93), rt = rng(95), rk = rng(101), rw = rng(105), rs = rng(111), tanks = [], stairs = [], spires = [], flags = [], A = [], So = [], Di = [], cLines = [], balc = [], walls = [], Pg = [], AC = [], CAN = [], CLT = [], DISH = [], TWR = [], SHUT = [];
  const MKT = DATA.pois.filter((p) => p[1] === 'marketplace').map((p) => [p[2], p[3]]);
  for (const b of DATA.b) {
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (a < 45) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 1.6) continue;
    if (b[3] === 4) {
      if (a <= 700) { const ts = Math.min(1.25, 0.6 + Math.min(ip.d, 5) / 8); spires.push([ip.x, h, -ip.y, ts]); flags.push([ip.x, h + 3.3 * ts - 0.12, -ip.y, ts]); }
      continue;
    }
    const big = a > 200;
    const ok = (x, y, c) => polyClear(f, x, y) >= c;
    const tx = ip.x + (r() - 0.5) * 3, ty = ip.y + (r() - 0.5) * 3;
    if (r() < (h > 7 ? 0.7 : 0.35)) { const px = ok(tx, ty, 1.4) ? tx : ip.x, py = ok(tx, ty, 1.4) ? ty : ip.y; if (ip.d >= 1.4) tanks.push([px, h, -py, big ? 1.3 : 1]); }
    const sx = ip.x + 2 + r() * 2, sy = ip.y - 2 - r() * 2;
    if (h > 9 && r() < 0.8 && ok(sx, sy, 2.2)) stairs.push([sx, h, -sy, 1 + (a > 300 ? 0.6 : 0)]);
    const q = r();
    if (a > 120 && h > 6) { if (q < 0.45 && ok(ip.x - 4.5, ip.y + 1, 1.9)) A.push([ip.x - 4.5, h, -(ip.y + 1), 1]); else if (q < 0.65 && a > 200 && ok(ip.x - 5, ip.y - 3, 3.2)) So.push([ip.x - 5, h, -(ip.y - 3), 1]); else if (q < 0.75 && ok(ip.x + 3, ip.y + 3, 1)) Di.push([ip.x + 3, h, -(ip.y + 3), 1]); }
    // Phase 3 depth: rooftop DTH dish antennas - the classic sight on Mumbai roofs.
    if (h >= 2.5 && h <= 20 && rk() < 0.22) {
      const ang2 = rk() * 6.28, d2 = Math.min(ip.d - 1.0, 2.6);
      if (d2 > 0.6) { const cxp = ip.x + Math.cos(ang2) * d2, cyp = ip.y + Math.sin(ang2) * d2; if (ok(cxp, cyp, 0.8)) DISH.push([cxp, h, -cyp, rk() * 6.28]); }
    // Phase 3 depth: rooftop cell towers on tall buildings - a lattice mast
    // with an antenna head of white panels and a red beacon, the telecom
    // skyline every Mumbai suburb carries.
    if (h >= 15 && a > 220 && ip.d >= 2.6 && rw() < 0.09) {
      const ang3 = rw() * 6.28, d3 = Math.min(ip.d - 1.6, 3.4);
      if (d3 > 1.2) { const tx = ip.x + Math.cos(ang3) * d3, ty2 = ip.y + Math.sin(ang3) * d3; if (ok(tx, ty2, 2.2)) TWR.push([tx, h, -ty2, rw() * 6.28, 0.9 + rw() * 0.35]); }
    }
    }
    // Phase 3 depth: rooftop pigeon coops - wooden hutches near the parapet,
    // the classic Mumbai terrace pigeon-keeper setup.
    if (h >= 4 && h <= 15 && a > 60 && r() < 0.09) {
      const ang = r() * 6.28, d2 = Math.min(ip.d - 1.2, 3.2);
      if (d2 > 0.8) { const cxp = ip.x + Math.cos(ang) * d2, cyp = ip.y + Math.sin(ang) * d2; if (ok(cxp, cyp, 1.2)) Pg.push([cxp, h, -cyp, 0.9 + r() * 0.4]); }
    }
    // Phase 3 depth: rooftop clotheslines on low-rise roofs - two poles, a sagging
    // double line, cloth hung out to dry. The classic Mumbai terrace.
    if (h <= 12 && h >= 2.5 && r() < 0.5) {
      const ang = r() * Math.PI, L = 3 + r() * 1.4;
      const lx = ip.x + (r() - 0.5) * 2.5, ly = ip.y + (r() - 0.5) * 2.5;
      if (ip.d > L * 0.55 && ok(lx, ly, 1.2)) {
        const cs = [];
        for (let k = 0, nC = 3 + Math.floor(r() * 4); k < nC; k++) {
          const t = (r() * 1.6 - 0.8) * L, sag = 0.32 * (1 - (t / L) * (t / L));
          cs.push([lx + Math.cos(ang) * t, h + 1.48 - sag, -(ly + Math.sin(ang) * t), 0.42 + r() * 0.22, ang]);
        }
        cLines.push({ p: [lx, h, -ly, L, ang], c: cs });
      }
    }
    // Phase 3 depth: balconies on mid-rise facades - slab, rails and posts stacked
    // by floor on the longest facade edge.
    if (h > 7 && a > 60 && r() < 0.55) {
      let bl = 0, bi = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ex2 = f[j * 2] - f[i * 2], ey2 = f[j * 2 + 1] - f[i * 2 + 1]; const l2 = ex2 * ex2 + ey2 * ey2; if (l2 > bl) { bl = l2; bi = i; } }
      const j = (bi + 1) % n, el = Math.sqrt(bl);
      if (el > 2.4) {
        let dx = (f[j * 2] - f[bi * 2]) / el, dy = (f[j * 2 + 1] - f[bi * 2 + 1]) / el;
        const mx = (f[bi * 2] + f[j * 2]) / 2, my = (f[bi * 2 + 1] + f[j * 2 + 1]) / 2;
        let nx = dy, ny = -dx, cxs = 0, cys = 0;
        for (let i = 0; i < n; i++) { cxs += f[i * 2]; cys += f[i * 2 + 1]; }
        if (nx * (mx - cxs / n) + ny * (my - cys / n) < 0) { nx = -nx; ny = -ny; dx = -dx; dy = -dy; }
        const w = Math.min(2.8, Math.max(1.4, el * 0.55)), ry = Math.atan2(dy, dx);
        const bx = mx + nx * 0.6, by2 = my + ny * 0.6;
        for (let k = 1, nf = Math.min(6, Math.floor((h - 1.5) / 3)); k <= nf; k++) if (r() < 0.85) balc.push([bx, 3 * k, -by2, w, ry]);
      }
    }
    // Phase 3 depth: compound walls around low-rise plots - a plaster wall ring
    // 2 m out from the footprint with a gate gap facing the longest edge.
    if (h < 7 && a > 100 && a < 500 && ip.d >= 3 && r() < 0.38) {
      let wx0 = 1e9, wx1 = -1e9, wy0 = 1e9, wy1 = -1e9;
      for (let i = 0; i < n; i++) { wx0 = Math.min(wx0, f[i * 2]); wx1 = Math.max(wx1, f[i * 2]); wy0 = Math.min(wy0, f[i * 2 + 1]); wy1 = Math.max(wy1, f[i * 2 + 1]); }
      const bx0 = wx0 - 2, bx1 = wx1 + 2, by0 = wy0 - 2, by1 = wy1 + 2;
      if ((bx1 - bx0) < 26 && (by1 - by0) < 26 && polyClear(f, bx0, by0) >= 2.4 && polyClear(f, bx1, by0) >= 2.4 && polyClear(f, bx0, by1) >= 2.4 && polyClear(f, bx1, by1) >= 2.4) {
        let bl2 = 0, bmx2 = (wx0 + wx1) / 2, bmy2 = (wy0 + wy1) / 2;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ex3 = f[j * 2] - f[i * 2], ey3 = f[j * 2 + 1] - f[i * 2 + 1]; const l3 = ex3 * ex3 + ey3 * ey3; if (l3 > bl2) { bl2 = l3; bmx2 = (f[i * 2] + f[j * 2]) / 2; bmy2 = (f[i * 2 + 1] + f[j * 2 + 1]) / 2; } }
        const ci = Math.floor(r() * 4), G = 3.4;
        const dS = bmy2 - by0, dN = by1 - bmy2, dW = bmx2 - bx0, dE = bx1 - bmx2;
        if (Math.min(dS, dN) <= Math.min(dW, dE)) {
          const gy = dS < dN ? by0 : by1, gx = Math.max(bx0 + 1.8, Math.min(bx1 - 1.8, bmx2));
          const seg = (x0, x1) => { const L = x1 - x0; if (L > 0.8) walls.push([(x0 + x1) / 2, -gy, L, 0, ci]); };
          seg(bx0, gx - G / 2); seg(gx + G / 2, bx1);
          walls.push([bx0, -(by0 + by1) / 2, by1 - by0, Math.PI / 2, ci]);
          walls.push([bx1, -(by0 + by1) / 2, by1 - by0, Math.PI / 2, ci]);
        } else {
          const gx = dW < dE ? bx0 : bx1, gy = Math.max(by0 + 1.8, Math.min(by1 - 1.8, bmy2));
          const seg = (y0, y1) => { const L = y1 - y0; if (L > 0.8) walls.push([gx, -(y0 + y1) / 2, L, Math.PI / 2, ci]); };
          seg(by0, gy - G / 2); seg(gy + G / 2, by1);
          walls.push([(bx0 + bx1) / 2, -by0, bx1 - bx0, 0, ci]);
          walls.push([(bx0 + bx1) / 2, -by1, bx1 - bx0, 0, ci]);
        }
      }
    }
    // Phase 3 depth: window AC compressor boxes jutting from mid-rise facades,
    // the classic Mumbai housing-society read. A dedicated deterministic stream
    // so every other roof-prop draw stays byte-for-byte identical.
    if (h >= 7 && a > 60 && rac() < 0.45) {
      let blA = 0, biA = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; const exA = f[j * 2] - f[i * 2], eyA = f[j * 2 + 1] - f[i * 2 + 1]; const lA = exA * exA + eyA * eyA; if (lA > blA) { blA = lA; biA = i; } }
      const jA = (biA + 1) % n, elA = Math.sqrt(blA);
      if (elA > 3.5) {
        let dxA = (f[jA * 2] - f[biA * 2]) / elA, dyA = (f[jA * 2 + 1] - f[biA * 2 + 1]) / elA;
        const mxA = (f[biA * 2] + f[jA * 2]) / 2, myA = (f[biA * 2 + 1] + f[jA * 2 + 1]) / 2;
        let nxA = dyA, nyA = -dxA, cxsA = 0, cysA = 0;
        for (let i = 0; i < n; i++) { cxsA += f[i * 2]; cysA += f[i * 2 + 1]; }
        if (nxA * (mxA - cxsA / n) + nyA * (myA - cysA / n) < 0) { nxA = -nxA; nyA = -nyA; dxA = -dxA; dyA = -dyA; }
        const ryA = Math.atan2(dyA, dxA);
        for (let k = 2, nfA = Math.min(8, Math.floor((h - 1.6) / 3)); k <= nfA; k++) if (rac() < 0.45) {
          const sideA = (rac() < 0.5 ? 1 : -1) * elA * (0.2 + rac() * 0.2);
          const ax = mxA + dxA * sideA + nxA * 0.16, ay = myA + dyA * sideA + nyA * 0.16;
          AC.push([ax, 3 * k, -ay, ryA]);
        }
      }
    }
    // Phase 3 depth: entrance canopies - a concrete porch slab on two slim posts
    // over the main entrance of mid-rise buildings, with two front steps. A
    // dedicated deterministic stream so every other roof-prop draw is untouched.
    if (h >= 6 && a > 80 && rp() < 0.5) {
      let blC = 0, biC = 0;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; const exC = f[j * 2] - f[i * 2], eyC = f[j * 2 + 1] - f[i * 2 + 1]; const lC = exC * exC + eyC * eyC; if (lC > blC) { blC = lC; biC = i; } }
      const jC = (biC + 1) % n, elC = Math.sqrt(blC);
      if (elC > 4) {
        let dxC = (f[jC * 2] - f[biC * 2]) / elC, dyC = (f[jC * 2 + 1] - f[biC * 2 + 1]) / elC;
        const mxC = (f[biC * 2] + f[jC * 2]) / 2, myC = (f[biC * 2 + 1] + f[jC * 2 + 1]) / 2;
        let nxC = dyC, nyC = -dxC, cxsC = 0, cysC = 0;
        for (let i = 0; i < n; i++) { cxsC += f[i * 2]; cysC += f[i * 2 + 1]; }
        if (nxC * (mxC - cxsC / n) + nyC * (myC - cysC / n) < 0) { nxC = -nxC; nyC = -nyC; dxC = -dxC; dyC = -dyC; }
        const ryC = Math.atan2(dyC, dxC);
        CAN.push([mxC + nxC * 0.55, -(myC + nyC * 0.55), ryC]);
      }
    }
    // Phase 3 depth: shop shutters + awnings on ground floors near marketplaces -
    // a ribbed roll-down shutter, a fabric awning and a dark signboard band. A
    // dedicated deterministic stream so every other roof-prop draw is untouched.
    if (h >= 3 && a >= 45 && rs() < 0.62) {
      let cxsS2 = 0, cysS2 = 0;
      for (let i = 0; i < n; i++) { cxsS2 += f[i * 2]; cysS2 += f[i * 2 + 1]; }
      if (MKT.some(([mx0, my0]) => Math.hypot(mx0 - cxsS2 / n, my0 - cysS2 / n) < 140)) {
        let blS = 0, biS = 0;
        for (let i = 0; i < n; i++) { const jS = (i + 1) % n; const exS = f[jS * 2] - f[i * 2], eyS = f[jS * 2 + 1] - f[i * 2 + 1]; const lS = exS * exS + eyS * eyS; if (lS > blS) { blS = lS; biS = i; } }
        const jS = (biS + 1) % n, elS = Math.sqrt(blS);
        if (elS > 4) {
          let dxS = (f[jS * 2] - f[biS * 2]) / elS, dyS = (f[jS * 2 + 1] - f[biS * 2 + 1]) / elS;
          const mxS = (f[biS * 2] + f[jS * 2]) / 2, myS = (f[biS * 2 + 1] + f[jS * 2 + 1]) / 2;
          let nxS = dyS, nyS = -dxS;
          if (nxS * (mxS - cxsS2 / n) + nyS * (myS - cysS2 / n) < 0) { nxS = -nxS; nyS = -nyS; dxS = -dxS; dyS = -dyS; }
          const ryS = Math.atan2(dyS, dxS);
          SHUT.push([mxS + nxS * 0.09, -(myS + nyS * 0.09), ryS, Math.min(4.6, Math.max(2.4, elS * 0.6))]);
        }
      }
    }
    // Phase 3 depth: rooftop terrace clutter - red LPG cylinders and a blue
    // plastic water drum gathered on a corner of low-rise roofs. A dedicated
    // deterministic stream so every other roof-prop draw is untouched.
    if (h >= 2.5 && h <= 12 && rt() < 0.42) {
      const angT = rt() * 6.28, dT = Math.min(ip.d - 0.9, 2.2);
      if (dT > 0.7) {
        const cxT = ip.x + Math.cos(angT) * dT, cyT = ip.y + Math.sin(angT) * dT;
        if (ok(cxT, cyT, 0.7)) CLT.push([cxT, h, -cyT, 0.85 + rt() * 0.4]);
      }
    }
  }
  roofLists = { A: A.slice(0, isTouch ? 2500 : 6000), So: So.slice(0, isTouch ? 1200 : 3000), Di: Di.slice(0, isTouch ? 800 : 2000) };
  const cap = isTouch ? 3500 : 9000;
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, cap); };
  const T = shuffle(tanks), S = shuffle(stairs);
  // Phase 1.6: roof props were single InstancedMeshes with frustum culling off
  // (tanks/stairs up to 9k instances each, spires, and the detail-kit AC/solar/dish
  // sets up to 11k more), so every prop rendered every frame wherever the camera
  // looked. Each set is now split into the same 500 m cells as the buildings and
  // trees: off-screen and far cells skip render. Draw order per set is unchanged
  // (single pass in list order, matrices buffered per cell), so the look is identical.
  const d = new THREE.Object3D(), col = new THREE.Color();
  const mkRoofCells = (list, geo, mat, fill, colored) => {
    const cells = new Map();
    list.forEach((it) => {
      const kx = Math.floor(it[0] / CH), ky = Math.floor(-it[2] / CH), key = kx + ',' + ky;
      let c = cells.get(key);
      if (!c) { c = { mats: [], cols: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, geo, mat, mesh: null }; cells.set(key, c); }
      fill(it);
      d.updateMatrix();
      c.mats.push(d.matrix.clone());
      if (colored) c.cols.push(col.clone());
    });
    for (const c of cells.values()) {
      c.mesh = new THREE.InstancedMesh(c.geo, c.mat, c.mats.length);
      c.mats.forEach((m2, j) => { c.mesh.setMatrixAt(j, m2); if (colored) c.mesh.setColorAt(j, c.cols[j]); });
      c.mesh.instanceMatrix.needsUpdate = true;
      if (colored && c.mesh.instanceColor) c.mesh.instanceColor.needsUpdate = true;
      c.mesh.renderOrder = 8; c.mesh.frustumCulled = true;
      scene.add(c.mesh);
    }
    return [...cells.values()];
  };
  const tankGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.5, 10).translate(0, 0.75, 0), tankMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const stairGeo = new THREE.BoxGeometry(3, 2.6, 3).translate(0, 1.3, 0), stairMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const spireGeo = new THREE.ConeGeometry(1.5, 3.4, 8).translate(0, 1.7, 0), spireMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  roofCells.tanks = mkRoofCells(T, tankGeo, tankMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, 0, 0); col.set([0x1d1d20, 0x1c3d6e, 0x2a2a2a, 0xd9d9d4][Math.floor(r() * 4)]); }, true);
  roofCells.stairs = mkRoofCells(S, stairGeo, stairMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, 1, s); d.rotation.set(0, r() * 3, 0); col.setHSL(0.09, 0.08, 0.55 + r() * 0.2); }, true);
  roofCells.spires = mkRoofCells(spires, spireGeo, spireMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, r() * 3, 0); col.set([0xc65a1e, 0xd9a441, 0x9c3232][Math.floor(r() * 3)]); }, true);
  // Phase 3 depth: temple flags - a pole and a saffron pennant rising from the
  // spire tip of mapped temples, the classic Mumbai-suburb temple read
  const flagPieces = [];
  const fpole = new THREE.CylinderGeometry(0.03, 0.045, 1.7, 6).translate(0, 0.85, 0); paintGeom(fpole, 0x3a3d40); flagPieces.push(fpole);
  const fpenn = new THREE.PlaneGeometry(0.72, 0.4); fpenn.translate(0.37, 1.5, 0); paintGeom(fpenn, 0xe8621c); flagPieces.push(fpenn);
  const flagGeo = mergeGeoms(flagPieces), flagMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  roofCells.flags = mkRoofCells(flags, flagGeo, flagMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, r() * 6.28, 0); }, false);
  // Phase 3 depth: rooftop pigeon coops - wooden hutch with a slanted roof,
  // dark doorway and a landing perch, baked at unit scale and scaled per instance
  const coopPieces = [];
  const cbody = new THREE.BoxGeometry(0.78, 0.5, 0.62).translate(0, 0.3, 0); paintGeom(cbody, 0xa08355); coopPieces.push(cbody);
  const croof = new THREE.BoxGeometry(0.92, 0.06, 0.76).rotateX(0.18).translate(0, 0.63, 0.02); paintGeom(croof, 0x5d4326); coopPieces.push(croof);
  const cdoor = new THREE.BoxGeometry(0.16, 0.22, 0.03).translate(0, 0.32, 0.32); paintGeom(cdoor, 0x1e1e22); coopPieces.push(cdoor);
  const cperch = new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5).rotateZ(Math.PI / 2).translate(0, 0.2, 0.52); paintGeom(cperch, 0x6b4f2e); coopPieces.push(cperch);
  const coopGeo = mergeGeoms(coopPieces), coopMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  roofCells.coops = mkRoofCells(Pg, coopGeo, coopMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, r() * 6.28, 0); }, false);
  // Phase 3 depth: window AC compressor boxes - an off-white body with a dark
  // front grille plate, jutting from mid-rise facades. Instance tints are
  // near-white multipliers over the baked vertex colours.
  const acPieces = [];
  const acBody = new THREE.BoxGeometry(0.75, 0.55, 0.36).translate(0, 0.28, 0); paintGeom(acBody, 0xd8d5cf); acPieces.push(acBody);
  const acGrill = new THREE.BoxGeometry(0.66, 0.44, 0.03).translate(0, 0.27, 0.185); paintGeom(acGrill, 0x565a5e); acPieces.push(acGrill);
  const acGeo = mergeGeoms(acPieces), acMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ACCOLS = [0xffffff, 0xf2efe9, 0xe8e4dc, 0xd9d5cd];
  roofCells.acs = mkRoofCells(AC.slice(0, isTouch ? 2500 : 7000), acGeo, acMat, ([x, y, z, ry]) => { d.position.set(x, y, z); d.scale.set(1, 1, 1); d.rotation.set(0, ry, 0); col.set(ACCOLS[Math.floor(rac() * ACCOLS.length)]); }, true);
  // Phase 3 depth: entrance canopies - porch slab, front fascia, two slim posts
  // and two concrete steps, baked at unit scale and rotated to face the street.
  const canPieces = [];
  const canSlab = new THREE.BoxGeometry(2.8, 0.14, 1.2).translate(0, 2.55, 0.6); paintGeom(canSlab, 0xcfc9bd); canPieces.push(canSlab);
  const canFascia = new THREE.BoxGeometry(2.8, 0.22, 0.09).translate(0, 2.51, 1.19); paintGeom(canFascia, 0xc4bdb0); canPieces.push(canFascia);
  const canPostL = new THREE.BoxGeometry(0.1, 2.5, 0.1).translate(-1.2, 1.25, 1.05); paintGeom(canPostL, 0x3a3d40); canPieces.push(canPostL);
  const canPostR = new THREE.BoxGeometry(0.1, 2.5, 0.1).translate(1.2, 1.25, 1.05); paintGeom(canPostR, 0x3a3d40); canPieces.push(canPostR);
  const canStep1 = new THREE.BoxGeometry(1.7, 0.1, 0.3).translate(0, 0.05, 0.55); paintGeom(canStep1, 0xbdb6a9); canPieces.push(canStep1);
  const canStep2 = new THREE.BoxGeometry(1.7, 0.1, 0.3).translate(0, 0.15, 0.25); paintGeom(canStep2, 0xbdb6a9); canPieces.push(canStep2);
  const canGeo = mergeGeoms(canPieces), canMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  roofCells.can = mkRoofCells(CAN.slice(0, isTouch ? 1500 : 4000), canGeo, canMat, ([x, z, ry]) => { d.position.set(x, 0, z); d.scale.set(1, 1, 1); d.rotation.set(0, ry, 0); }, false);
  // Phase 3 depth: shop shutters + awnings near marketplaces - ribbed roll-down
  // shutter, fabric awning and dark signboard band, tinted per shop.
  const shutPieces = [];
  const shBody = new THREE.BoxGeometry(4.0, 2.5, 0.09).translate(0, 1.25, 0); paintGeom(shBody, 0xd8d5cf); shutPieces.push(shBody);
  for (const gy2 of [0.55, 1.05, 1.55, 2.05]) { const shRib = new THREE.BoxGeometry(4.0, 0.05, 0.03).translate(0, gy2, 0.055); paintGeom(shRib, 0x7d8083); shutPieces.push(shRib); }
  const shAwn = new THREE.BoxGeometry(4.2, 0.08, 0.62).translate(0, 2.74, 0.31); paintGeom(shAwn, 0xe8e4dc); shutPieces.push(shAwn);
  const shSign = new THREE.BoxGeometry(4.2, 0.24, 0.05).translate(0, 2.62, 0.6); paintGeom(shSign, 0x22262b); shutPieces.push(shSign);
  const shutGeo = mergeGeoms(shutPieces), shutMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const SHUTCOLS = [0xb3402f, 0x2e6b45, 0x2f5a8c, 0xc2912e, 0x7a3b52, 0x37787d];
  roofCells.shut = mkRoofCells(SHUT.slice(0, isTouch ? 1200 : 3500), shutGeo, shutMat, ([x, z, ry, w]) => { d.position.set(x, 0, z); d.scale.set(w / 4.0, 1, 1); d.rotation.set(0, ry, 0); col.set(SHUTCOLS[Math.floor(rs() * SHUTCOLS.length)]); }, true);
  // Phase 3 depth: rooftop terrace clutter - two LPG cylinders and a water
  // drum baked as one small cluster, rotated and scaled per instance.
  const clutPieces = [];
  const lp1 = new THREE.CylinderGeometry(0.16, 0.16, 0.62, 8).translate(-0.22, 0.31, 0.08); paintGeom(lp1, 0xb3352c); clutPieces.push(lp1);
  const lp2 = new THREE.CylinderGeometry(0.16, 0.16, 0.62, 8).translate(0.12, 0.31, -0.14); paintGeom(lp2, 0xc23f34); clutPieces.push(lp2);
  const lpCap1 = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 6).translate(-0.22, 0.665, 0.08); paintGeom(lpCap1, 0x2a2d30); clutPieces.push(lpCap1);
  const lpCap2 = new THREE.CylinderGeometry(0.055, 0.055, 0.09, 6).translate(0.12, 0.665, -0.14); paintGeom(lpCap2, 0x2a2d30); clutPieces.push(lpCap2);
  const wdDrum = new THREE.CylinderGeometry(0.2, 0.2, 0.58, 8).translate(0.28, 0.29, 0.12); paintGeom(wdDrum, 0x2b5e8e); clutPieces.push(wdDrum);
  const wdLid = new THREE.CylinderGeometry(0.205, 0.205, 0.07, 8).translate(0.28, 0.545, 0.12); paintGeom(wdLid, 0x24506f); clutPieces.push(wdLid);
  const clutGeo = mergeGeoms(clutPieces), clutMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  roofCells.clut = mkRoofCells(CLT.slice(0, isTouch ? 2000 : 6000), clutGeo, clutMat, ([x, y, z, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, rt() * 6.28, 0); }, false);
  // Phase 3 depth: rooftop DTH dish antennas - mount pole, arm, tilted bowl and
  // LNB baked at unit scale, per-instance yaw and color from the dish palette.
  const dishPieces = [];
  const dPole = new THREE.CylinderGeometry(0.035, 0.05, 0.85, 6).translate(0, 0.425, 0); paintGeom(dPole, 0x3a3d40); dishPieces.push(dPole);
  const dArm = new THREE.BoxGeometry(0.04, 0.04, 0.42).translate(0, 0.95, 0.18); paintGeom(dArm, 0x565a5e); dishPieces.push(dArm);
  const dBowl = new THREE.CylinderGeometry(0.46, 0.36, 0.13, 12).rotateX(Math.PI / 2).rotateX(-0.55).translate(0, 1.06, 0.42); paintGeom(dBowl, 0xd8d5cf); dishPieces.push(dBowl);
  const dLnb = new THREE.BoxGeometry(0.09, 0.09, 0.14).translate(0, 0.98, 0.72); paintGeom(dLnb, 0x26282b); dishPieces.push(dLnb);
  const dishGeo = mergeGeoms(dishPieces), dishMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const DISHCOLS = [0xd8d5cf, 0xb3402f, 0x565a5e, 0xe8e6e1];
  roofCells.dish = mkRoofCells(DISH.slice(0, isTouch ? 1200 : 3200), dishGeo, dishMat, ([x, y, z, ry]) => { d.position.set(x, y, z); d.scale.set(1, 1, 1); d.rotation.set(0, ry, 0); col.set(DISHCOLS[Math.floor(rk() * DISHCOLS.length)]); }, true);
  // Phase 3 depth: rooftop cell towers - dark lattice mast (three tapering
  // segments), a narrow platform ring, three vertical antenna panels around the
  // head and a small red beacon on the tip, all baked as one merged geometry.
  const twrPieces = [];
  const tBase = new THREE.CylinderGeometry(0.5, 0.62, 2.2, 6).translate(0, 1.1, 0); paintGeom(tBase, 0x43474b); twrPieces.push(tBase);
  const tMid = new THREE.CylinderGeometry(0.34, 0.5, 2.4, 6).translate(0, 3.4, 0); paintGeom(tMid, 0x4a4e52); twrPieces.push(tMid);
  const tTop = new THREE.CylinderGeometry(0.2, 0.34, 2.2, 6).translate(0, 5.7, 0); paintGeom(tTop, 0x52565a); twrPieces.push(tTop);
  const tPlat = new THREE.CylinderGeometry(0.72, 0.72, 0.1, 8).translate(0, 6.85, 0); paintGeom(tPlat, 0x3a3d40); twrPieces.push(tPlat);
  for (let k = 0; k < 3; k++) {
    const angp = (k * 2 * Math.PI) / 3, panel = new THREE.BoxGeometry(0.3, 1.7, 0.12);
    panel.rotateY(angp); panel.translate(Math.cos(angp) * 0.52, 7.8, -Math.sin(angp) * 0.52);
    paintGeom(panel, 0xdfe2e4); twrPieces.push(panel);
  }
  const tBeacon = new THREE.CylinderGeometry(0.07, 0.07, 0.3, 5).translate(0, 8.95, 0); paintGeom(tBeacon, 0xc23b2e); twrPieces.push(tBeacon);
  const twrGeo = mergeGeoms(twrPieces), twrMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  roofCells.tower = mkRoofCells(TWR.slice(0, isTouch ? 200 : 500), twrGeo, twrMat, ([x, y, z, ry, s]) => { d.position.set(x, y, z); d.scale.set(s, s, s); d.rotation.set(0, ry, 0); }, false);
  // clothesline rig geometry baked at a nominal 4.2 m span, scaled per instance
  const rigPieces = [];
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.065, 1.65, 6);
  for (const sx of [-1, 1]) { const pole = poleGeo.clone().translate(sx * 4.2, 0.825, 0); paintGeom(pole, 0x383c40); rigPieces.push(pole); }
  for (const z0 of [-0.18, 0.18]) for (let k = 0; k < 6; k++) {
    const t0 = -4.2 + (8.4 * k) / 6, t1 = -4.2 + (8.4 * (k + 1)) / 6;
    const y0 = 1.5 - 0.32 * (1 - (t0 / 4.2) * (t0 / 4.2)), y1 = 1.5 - 0.32 * (1 - (t1 / 4.2) * (t1 / 4.2));
    const seg = new THREE.BoxGeometry(Math.hypot(t1 - t0, y1 - y0) + 0.02, 0.028, 0.028);
    paintGeom(seg, 0x4a5055);
    seg.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.atan2(y1 - y0, t1 - t0)).setPosition((t0 + t1) / 2, (y0 + y1) / 2, z0));
    rigPieces.push(seg);
  }
  const rigGeo = mergeGeoms(rigPieces), rigMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const clothGeo = new THREE.PlaneGeometry(0.5, 0.62).translate(0, -0.31, 0);
  const clothMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const clothCols = [0xf1ede4, 0xd8e2f0, 0xe9bcc8, 0xf0d9a8, 0xbfe3c0, 0xcfd8dc];
  const shufL = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const CLr = shufL(cLines).slice(0, isTouch ? 450 : 1200), CL = [], CC = [];
  for (const rig of CLr) { CL.push(rig.p); for (const q2 of rig.c) CC.push(q2); }
  roofCells.lines = mkRoofCells(CL, rigGeo, rigMat, ([x, y, z, L, ang]) => { d.position.set(x, y, z); d.scale.set(L / 4.2, 1, 1); d.rotation.set(0, ang, 0); }, false);
  roofCells.cloth = mkRoofCells(CC.slice(0, isTouch ? 1800 : 4800), clothGeo, clothMat, ([x, y, z, w, ang]) => { d.position.set(x, y, z); d.scale.set(w / 0.5, 1, 1); d.rotation.set(0, ang, 0); col.set(clothCols[Math.floor(r() * clothCols.length)]); }, true);
  // balcony geometry: slab + front/side rails + posts, width scaled per instance
  const balcPieces = [];
  const bslab = new THREE.BoxGeometry(2.6, 0.12, 1.1); bslab.translate(0, 0.06, 0.55); paintGeom(bslab, 0xb9b2a6); balcPieces.push(bslab);
  const bcol = 0x39404a;
  const bfbar = new THREE.BoxGeometry(2.6, 0.05, 0.05); bfbar.translate(0, 0.95, 1.08); paintGeom(bfbar, bcol); balcPieces.push(bfbar);
  for (const sx of [-1, 1]) {
    const bsbar = new THREE.BoxGeometry(0.05, 0.05, 1.1); bsbar.translate(sx * 1.27, 0.95, 0.55); paintGeom(bsbar, bcol); balcPieces.push(bsbar);
    for (const zr of [0.02, 1.08]) { const bpost = new THREE.BoxGeometry(0.05, 0.95, 0.05); bpost.translate(sx * 1.27, 0.475, zr); paintGeom(bpost, bcol); balcPieces.push(bpost); }
  }
  const balcGeo = mergeGeoms(balcPieces), balcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  roofCells.balc = mkRoofCells(balc.slice(0, isTouch ? 3500 : 9000), balcGeo, balcMat, ([x, y, z, w, ry]) => { d.position.set(x, y, z); d.scale.set(w / 2.6, 1, 1); d.rotation.set(0, ry, 0); }, false);
  // compound walls: one unit plaster slab per segment, length scaled per instance
  const WALLC = [0xcfc5ab, 0xbfae94, 0xa8b0a4, 0xd6d0c2];
  const wallGeo = new THREE.BoxGeometry(1, 1.55, 0.14).translate(0, 0.775, 0), wallMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  roofCells.walls = mkRoofCells(walls.slice(0, isTouch ? 3500 : 9000), wallGeo, wallMat, ([x, z, len, ry, cidx]) => { d.position.set(x, 0, z); d.scale.set(len, 1, 1); d.rotation.set(0, ry, 0); col.set(WALLC[cidx]); }, true);
}
let roofCells = { tanks: [], stairs: [], spires: [], flags: [], coops: [], lines: [], cloth: [], balc: [], walls: [], acs: [], can: [], clut: [], dish: [], shut: [], kit: { A: [], So: [], Di: [] } }; // Phase 1.6: one InstancedMesh per 500 m cell per roof-prop set
let roofLists = null; const tm_ph = null;

// ---------- station nameboards (Mumbai-local yellow boards, canvas-rendered) ----------
function makeStationBoard(name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#f6c500'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#111'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 148);
  x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let size = 64; x.font = 'bold ' + size + 'px Arial, sans-serif';
  while (x.measureText(name).width > 460 && size > 34) { size -= 4; x.font = 'bold ' + size + 'px Arial, sans-serif'; }
  x.fillText(name, 256, 80);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

// ---------- station landmarks (railway stations as platform + blue canopy) ----------
function makeStations() {
  const names = ['Bhayandar', 'Mira Road', 'Mira Road Station East'];
  const spots = DATA.pois.filter((p) => names.includes(p[0]) && p[1] === 'station');
  const platMat = new THREE.MeshLambertMaterial({ color: 0xaaa69a });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x2e5fa3 });
  const colMat = new THREE.MeshLambertMaterial({ color: 0x8f8b80 });
  const fobMat = new THREE.MeshLambertMaterial({ color: 0x74889e });
  const fobRoofMat = new THREE.MeshLambertMaterial({ color: 0x3f6ea8 });
  const g = new THREE.Group();
  for (const [nm, , sx, sy] of spots) {
    let best = null;
    for (const [, , f] of DATA.rail) {
      for (let i = 0; i < f.length / 2 - 1; i++) {
        const x0 = f[2 * i], y0 = f[2 * i + 1], x1 = f[2 * i + 2], y1 = f[2 * i + 3];
        const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
        if (!L2) continue;
        let t = ((sx - x0) * dx + (sy - y0) * dy) / L2;
        t = Math.max(0, Math.min(1, t));
        const px = x0 + t * dx, py = y0 + t * dy, d2 = (sx - px) ** 2 + (sy - py) ** 2;
        if (!best || d2 < best.d2) best = { d2, px, py, ang: Math.atan2(dy, dx) };
      }
    }
    if (!best || best.d2 > 40000) continue;
    let nx = -Math.sin(best.ang), ny = Math.cos(best.ang);
    const side = Math.sign((sx - best.px) * nx + (sy - best.py) * ny) || 1;
    nx *= side; ny *= side;
    const cxp = best.px + nx * 14, cyp = best.py + ny * 14;
    const plat = new THREE.Mesh(new THREE.BoxGeometry(200, 1.4, 16), platMat);
    plat.position.set(cxp, 0.7, -cyp); plat.rotation.y = best.ang; plat.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(190, 0.7, 15), roofMat);
    roof.position.set(cxp, 7.4, -cyp); roof.rotation.y = best.ang; roof.castShadow = true;
    g.add(plat, roof);
    for (let s = -88; s <= 88; s += 22) {
      const cm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 7, 0.8), colMat);
      cm.position.set(best.px + nx * 14 + Math.cos(best.ang) * s, 3.7, -(best.py + ny * 14 + Math.sin(best.ang) * s));
      cm.castShadow = true;
      g.add(cm);
    }
    // foot overbridge crossing the tracks, with stairs at both ends
    const bx = best.px + Math.cos(best.ang) * 42, by = best.py + Math.sin(best.ang) * 42;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(64, 1.1, 4), fobMat);
    walk.position.set(bx, 8.6, -by); walk.rotation.y = best.ang + Math.PI / 2; walk.castShadow = true;
    const wr = new THREE.Mesh(new THREE.BoxGeometry(66, 0.5, 4.6), fobRoofMat);
    wr.position.set(bx, 11.6, -by); wr.rotation.y = best.ang + Math.PI / 2; wr.castShadow = true;
    g.add(walk, wr);
    for (const e of [-1, 1]) {
      const ex = bx + Math.cos(best.ang + Math.PI / 2) * 30 * e, ey = by + Math.sin(best.ang + Math.PI / 2) * 30 * e;
      const stairGeo = new THREE.BoxGeometry(3, 0.7, 17);
      stairGeo.rotateX(e * 0.53);
      const stair = new THREE.Mesh(stairGeo, fobMat);
      stair.position.set(ex, 4.5, -ey); stair.rotation.y = best.ang + Math.PI / 2; stair.castShadow = true;
      g.add(stair);
      for (const ps of [-0.32, 0.32]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), colMat);
        post.position.set(bx + Math.cos(best.ang + Math.PI / 2) * 14 * e + Math.cos(best.ang) * ps * 4, 4.5, -(by + Math.sin(best.ang + Math.PI / 2) * 14 * e + Math.sin(best.ang) * ps * 4));
        g.add(post);
      }
    }
    // station nameboards: two yellow boards per platform, double-sided, facing along the track normal
    const boardTex = makeStationBoard(nm);
    for (const sB of [-60, 60]) {
      const px2 = cxp - nx * 6 + Math.cos(best.ang) * sB, py2 = cyp - ny * 6 + Math.sin(best.ang) * sB;
      const pole2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.8, 0.14), colMat);
      pole2.position.set(px2, 2.3, -py2);
      const th = Math.atan2(nx, -ny);
      const face1 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), new THREE.MeshLambertMaterial({ map: boardTex }));
      face1.position.set(px2, 3.55, -py2); face1.rotation.y = th;
      const face2 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), new THREE.MeshLambertMaterial({ map: boardTex }));
      face2.position.set(px2, 3.55, -py2); face2.rotation.y = th + Math.PI;
      g.add(pole2, face1, face2);
    }
  }
  scene.add(g);
}

let boatMesh = null, boatList = [];
const _boatD = new THREE.Object3D();
function makeBoats() {
  const list = boatPositions(DATA, 220);
  if (!list.length) return;
  boatList = list;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  boatMesh = new THREE.InstancedMesh(makeBoatGeometry(), mat, list.length);
  const d = new THREE.Object3D(), col = new THREE.Color(), r = rng(31);
  const cols = [0xd84f3a, 0x2e6fb0, 0x3f9e4d, 0xe8c34a, 0xf0ede6, 0x27a3a8, 0xc75b93];
  list.forEach(([x, y, s, rot], i) => {
    d.position.set(x, 0.05, -y); d.scale.set(s, s, s); d.rotation.y = rot; d.updateMatrix();
    boatMesh.setMatrixAt(i, d.matrix);
    col.set(cols[(r() * cols.length) | 0]).multiplyScalar(0.85 + r() * 0.3);
    boatMesh.setColorAt(i, col);
  });
  boatMesh.renderOrder = 7; boatMesh.frustumCulled = false;
  scene.add(boatMesh);
}
function updateBoats(t) {
  if (!boatMesh) return;
  for (let i = 0; i < boatList.length; i++) {
    const [x, y, s, rot] = boatList[i];
    const ph = x * 0.37 + y * 0.53;
    _boatD.position.set(x, 0.05 + Math.sin(t * 0.9 + ph) * 0.055, -y);
    _boatD.rotation.set(Math.sin(t * 0.7 + ph) * 0.035, rot, Math.cos(t * 0.8 + ph * 1.3) * 0.045);
    _boatD.scale.set(s, s, s); _boatD.updateMatrix();
    boatMesh.setMatrixAt(i, _boatD.matrix);
  }
  boatMesh.instanceMatrix.needsUpdate = true;
}


// Phase 1.6 LOD: far tree cells (beyond 2,200 m) render a one-canopy tree: one
// icosahedron instead of trunk + three canopies, 20 triangles instead of 80. Same
// canopy radius and height, so the distant silhouette still reads as the same tree.
function makeTreeGeometryFar() {
  const c1 = new THREE.IcosahedronGeometry(2.6, 0); c1.translate(0, 4.7, 0);
  paintGeom(c1, 0x4f8a3c, 1);
  return mergeGeoms([c1]);
}

// Phase 3 vegetation variety: trees are no longer one archetype. Alongside the
// default broadleaf (trunk + three canopies) there are now palms (coastal
// Bhayander) and wide-canopy rain trees, each with its own near geometry and a
// cheap far-LOD geometry, all procedural.
function makePalmGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, 5.0, 5); trunk.translate(0, 2.5, 0);
  paintGeom(trunk, 0x7a5a3a, 1);
  parts.push(trunk);
  for (let k = 0; k < 7; k++) {
    const f = new THREE.ConeGeometry(0.42, 2.6, 4);
    f.translate(0, 1.3, 0);
    f.rotateX(Math.PI / 2);
    f.rotateX(0.5);
    f.rotateY(k * (Math.PI * 2 / 7));
    f.translate(0, 5.05, 0.15);
    paintGeom(f, k % 2 ? 0x4f8a3c : 0x447d33, 1);
    parts.push(f);
  }
  return mergeGeoms(parts);
}
function makePalmGeometryFar() {
  const trunk = new THREE.CylinderGeometry(0.13, 0.24, 5.0, 4); trunk.translate(0, 2.5, 0);
  paintGeom(trunk, 0x7a5a3a);
  const head = new THREE.IcosahedronGeometry(1.5, 0); head.scale(1.5, 0.5, 1.5); head.translate(0, 5.1, 0);
  paintGeom(head, 0x4f8a3c, 1);
  return mergeGeoms([trunk, head]);
}
function makeCanopyTreeGeometry() {
  const trunk = new THREE.CylinderGeometry(0.38, 0.55, 2.4, 6); trunk.translate(0, 1.2, 0);
  paintGeom(trunk, 0x5d4630, 1);
  const c1 = new THREE.IcosahedronGeometry(3.3, 0); c1.scale(1.4, 0.6, 1.4); c1.translate(0, 4.4, 0);
  paintGeom(c1, 0x3f7031, 1);
  const c2 = new THREE.IcosahedronGeometry(1.9, 0); c2.translate(2.2, 3.4, 0.8);
  paintGeom(c2, 0x467a36, 1);
  const c3 = new THREE.IcosahedronGeometry(1.6, 0); c3.translate(-2.0, 3.6, -0.9);
  paintGeom(c3, 0x3a682e, 1);
  return mergeGeoms([trunk, c1, c2, c3]);
}
function makeFlameTreeGeometry() {
  // Phase 3 vegetation variety: gulmohar (flame tree) - dark trunk, wide
  // flat-topped canopy in red-orange tints, a couple of lower side clusters.
  const trunk = new THREE.CylinderGeometry(0.32, 0.48, 2.8, 6); trunk.translate(0, 1.4, 0);
  paintGeom(trunk, 0x6b4a33, 1);
  const c1 = new THREE.IcosahedronGeometry(3.1, 0); c1.scale(1.5, 0.5, 1.5); c1.translate(0, 4.2, 0);
  paintGeom(c1, 0xc7562a, 1);
  const c2 = new THREE.IcosahedronGeometry(1.7, 0); c2.translate(2.3, 3.2, 0.7);
  paintGeom(c2, 0xd4692f, 1);
  const c3 = new THREE.IcosahedronGeometry(1.5, 0); c3.translate(-2.1, 3.4, -0.8);
  paintGeom(c3, 0xb84a22, 1);
  return mergeGeoms([trunk, c1, c2, c3]);
}
function makeFlameTreeGeometryFar() {
  const c1 = new THREE.IcosahedronGeometry(3.1, 0); c1.scale(1.5, 0.5, 1.5); c1.translate(0, 4.2, 0);
  paintGeom(c1, 0xc7562a, 1);
  return mergeGeoms([c1]);
}
function makeCanopyTreeGeometryFar() {
  const c1 = new THREE.IcosahedronGeometry(3.3, 0); c1.scale(1.4, 0.6, 1.4); c1.translate(0, 4.4, 0);
  paintGeom(c1, 0x3f7031, 1);
  return mergeGeoms([c1]);
}

function makeTrees() {
  const list = treePositions(DATA, QUAL.ultra.trees);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // Phase 1.6: trees were one 22k-instance mesh with frustum culling off, so
  // every tree rendered every frame wherever the camera looked. Split them into
  // 500 m cells like the buildings: off-screen and far cells skip render, and
  // only nearby cells cast shadows. The draw rng order is unchanged (single pass
  // in list order, matrices buffered per cell), so the look is identical.
  // Phase 3: each tree gets an archetype from its own rng stream (a separate
  // stream, so the existing scale/colour draws and therefore the look of the
  // default trees are unchanged): 12% palms, 14% wide-canopy rain trees, 8%
  // gulmohar flame trees, the rest the default broadleaf. Cells stay on the same 500 m grid, keyed per
  // archetype, and each cell carries its own near/far LOD geometry pair.
  const archR = rng(87);
  const arch = list.map(() => { const u = archR(); return u < 0.12 ? 1 : u < 0.26 ? 2 : u < 0.34 ? 3 : 0; });
  const treeGeos = [
    [makeTreeGeometry(), makeTreeGeometryFar()],
    [makePalmGeometry(), makePalmGeometryFar()],
    [makeCanopyTreeGeometry(), makeCanopyTreeGeometryFar()],
    [makeFlameTreeGeometry(), makeFlameTreeGeometryFar()],
  ];
  const cells = new Map();
  list.forEach(([x, y], i) => {
    const a = arch[i];
    const kx = Math.floor(x / CH), ky = Math.floor(y / CH), key = a + '|' + kx + ',' + ky;
    let c = cells.get(key);
    if (!c) { c = { mats: [], cols: [], cx: (kx + 0.5) * CH, cz: -(ky + 0.5) * CH, base: i, nearGeo: treeGeos[a][0], farGeo: treeGeos[a][1] }; cells.set(key, c); }
  });
  const d = new THREE.Object3D(), col = new THREE.Color(), r = rng(8);
  list.forEach(([x, y, s, wood], i) => {
    const a = arch[i];
    const kx = Math.floor(x / CH), ky = Math.floor(y / CH), key = a + '|' + kx + ',' + ky;
    d.position.set(x, 0.2 + terrainHAt(x, y), -y); d.scale.set(s, s * (0.9 + r() * 0.5), s); d.rotation.y = r() * 6.28; d.updateMatrix();
    col.setHSL(0.24 + r() * 0.07, 0.35 + r() * 0.2, (wood === 2 ? 0.48 : wood ? 0.78 : 0.95) + r() * (wood === 2 ? 0.14 : 0.25));
    const c = cells.get(key); c.mats.push(d.matrix.clone()); c.cols.push(col.clone());
  });
  const geo = makeTreeGeometry();
  treeGeoNear = geo; treeGeoFar = makeTreeGeometryFar();
  treeCells = [];
  for (const c of cells.values()) {
    c.mesh = new THREE.InstancedMesh(c.nearGeo, mat, c.mats.length);
    c.mats.forEach((m2, j) => { c.mesh.setMatrixAt(j, m2); c.mesh.setColorAt(j, c.cols[j]); });
    c.mesh.instanceMatrix.needsUpdate = true;
    c.mesh.renderOrder = 7; c.mesh.castShadow = true; c.mesh.frustumCulled = true;
    scene.add(c.mesh);
    treeCells.push(c);
  }
}

// ---------- traffic ----------
let cars = null;
const dummy = new THREE.Object3D(); // shared dummy; traffic superseded by the living city

// ---------- auto-rickshaw stands at stations ----------
function makeAutoStands() {
  const names = ['Bhayandar', 'Mira Road', 'Mira Road Station East'];
  const spots = DATA.pois.filter((p) => names.includes(p[0]) && p[1] === 'station');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 4) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(77), o = {}, places = [];
  for (const [, , x, y] of spots) {
    let best = null;
    for (const p of paths) {
      for (let s = 0; s < p.len; s += 12) {
        sampleAt(p, s, o);
        const d = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y);
        if (!best || d < best.d) best = { d, p, s };
      }
    }
    if (!best) continue;
    const n = 6 + ((r() * 5) | 0);
    for (let i = 0; i < n; i++) {
      const s = Math.max(4, Math.min(best.p.len - 4, best.s - 20 + i * 3.6));
      sampleAt(best.p, s, o);
      places.push([o.x - o.dy * 4.4, o.y + o.dx * 4.4, Math.atan2(o.dx, -o.dy) + (r() - 0.5) * 0.25]);
    }
  }
  if (!places.length) return;
  const geo = new THREE.BoxGeometry(1.55, 1.05, 2.6); geo.translate(0, 0.8, 0);
  const cg = new THREE.BoxGeometry(1.45, 0.75, 1.7); cg.translate(0, 1.6, -0.2);
  const body = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0x14181f }), places.length);
  const cab = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color: 0xe8c34a }), places.length);
  const d = new THREE.Object3D();
  places.forEach(([x, y, a], i) => {
    d.position.set(x, 0.25, -y); d.rotation.set(0, a, 0); d.updateMatrix();
    body.setMatrixAt(i, d.matrix); cab.setMatrixAt(i, d.matrix);
  });
  for (const m of [body, cab]) { m.renderOrder = 7; scene.add(m); }
}

// ---------- level-crossing gates where roads cross the tracks ----------
function vbox(pos, col, nrm, cx, cy, cz, sx, sy, sz, vx, vy, color) {
  const yaw = Math.atan2(vx, -vy), c = Math.cos(yaw), s = Math.sin(yaw);
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const cs = [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]];
  const P = cs.map(([x, y, z]) => [cx + x * c + z * s, cy + y, cz - x * s + z * c]);
  const quads = [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [4, 0, 1, 5]];
  for (const [a, b, cc, d] of quads) {
    const ux = P[b][0] - P[a][0], uy = P[b][1] - P[a][1], uz = P[b][2] - P[a][2];
    const wx = P[cc][0] - P[a][0], wy = P[cc][1] - P[a][1], wz = P[cc][2] - P[a][2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const i of [a, b, cc, a, cc, d]) { pos.push(P[i][0], P[i][1], P[i][2]); col.push(color[0], color[1], color[2]); nrm.push(nx, ny, nz); }
  }
}
function makeLevelCrossings() {
  if (!XINGS.length) return;
  const pos = [], col = [], nrm = [];
  const POST = [0.93, 0.78, 0.12], POSTD = [0.12, 0.12, 0.13], RED = [0.82, 0.1, 0.1], WHITE = [0.93, 0.93, 0.9];
  const CABIN = [0.9, 0.86, 0.76], ROOF = [0.14, 0.28, 0.52], LIGHT = [0.95, 0.08, 0.08];
  for (const [x, y, ra, oa, cls, roadW] of XINGS) {
    const dx = Math.cos(oa), dy = Math.sin(oa);       // road direction (map)
    const nx = -dy, ny = dx;                            // road normal (map)
    const gateD = 6.5, side = roadW / 2 + 1.3;
    for (const s of [1, -1]) {
      const bx = x + dx * s * gateD, by = y + dy * s * gateD;
      for (const q of [1, -1]) {
        const px = bx + nx * q * side, py = by + ny * q * side;
        vbox(pos, col, nrm, px, 0.85, -py, 0.38, 1.7, 0.38, dx, dy, POST);
        vbox(pos, col, nrm, px, 1.78, -py, 0.46, 0.16, 0.46, dx, dy, POSTD);
        vbox(pos, col, nrm, px, 1.55, -py, 0.34, 0.34, 0.34, dx, dy, LIGHT);
      }
      // raised striped barrier arm from the post on the +n side, toward road centre
      const ax = bx + nx * side, ay = by + ny * side;
      for (let i = 0; i < 5; i++) {
        const hx = ax - nx * (0.55 + i * 0.48), hy = ay - ny * (0.55 + i * 0.48);
        vbox(pos, col, nrm, hx, 1.75 + (i + 0.5) * 1.18, -hy, 0.22, 1.15, 0.22, -nx, -ny, i % 2 ? WHITE : RED);
      }
    }
    if (cls <= 2) {
      const cx2 = x + dx * gateD * 1.5 + nx * (side + 2.6), cy2 = y + dy * gateD * 1.5 + ny * (side + 2.6);
      vbox(pos, col, nrm, cx2, 1.25, -cy2, 2.4, 2.5, 2.4, dx, dy, CABIN);
      vbox(pos, col, nrm, cx2, 2.62, -cy2, 2.8, 0.24, 2.8, dx, dy, ROOF);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
}

// ---------- speed breakers on both road approaches of each level crossing ----------
function makeSpeedBumps() {
  if (!XINGS.length) return;
  const hAt0 = TERR ? terrainHAt : null;
  const pos = [], col = [], nrm = [];
  const YELLOW = [0.91, 0.72, 0.15], DARK = [0.15, 0.15, 0.16];
  let placed = 0;
  for (const [x, y, ra, oa, cls, roadW] of XINGS) {
    const dx = Math.cos(oa), dy = Math.sin(oa);       // road direction (map)
    const nx = -dy, ny = dx;                            // road normal (map)
    for (const s of [1, -1]) {
      const bx = x + dx * s * 12, by = y + dy * s * 12;  // 12 m out, clear of the 6.5 m gate line
      const span = roadW * 0.85;
      const nSeg = Math.max(3, Math.round(span / 0.95));
      const segW = span / nSeg;
      for (let i = 0; i < nSeg; i++) {
        const off = (i - (nSeg - 1) / 2) * segW;
        vbox(pos, col, nrm, bx + nx * off, (hAt0 ? hAt0(bx + nx * off, by + ny * off) : 0) + 0.06, -(by + ny * off), segW, 0.09, 1.1, nx, ny, i % 2 ? DARK : YELLOW);
      }
      placed++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; scene.add(m);
  window.__citySpeedBumps = placed;
}


// ---------- zebra crossings beside bus shelters (OSM highway=bus_stop) ----------
function makeZebraCrossings() {
  if (!BUSSTOPS.length) return;
  const hAt0 = TERR ? terrainHAt : null;
  const pos = [], col = [], nrm = [];
  const WHITE = [0.93, 0.93, 0.9], WORN = [0.82, 0.82, 0.79];
  const rz = rng(103), o = {};
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 4) continue; const p = makePath(f); if (p.len >= 20) paths.push({ p, k }); }
  let placed = 0;
  for (const [x, y] of BUSSTOPS) {
    let best = null;
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 8) {
        sampleAt(p, st, o);
        const d = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y);
        if (!best || d < best.d) best = { d, x: o.x, y: o.y, dx: o.dx, dy: o.dy, k };
      }
    }
    if (!best || best.d > 70 * 70) continue;
    const roadW = ROAD_W[best.k];
    const sgn = rz() < 0.5 ? 1 : -1;
    const bx = best.x + best.dx * sgn * 7, by = best.y + best.dy * sgn * 7;
    const nx = -best.dy, ny = best.dx;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 1.0;
      const sx = bx + best.dx * off, sy = by + best.dy * off;
      vbox(pos, col, nrm, sx, (hAt0 ? hAt0(sx, sy) : 0) + 0.03, -sy, 0.5, 0.035, roadW * 0.92, nx, ny, i % 2 ? WORN : WHITE);
    }
    placed++;
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; scene.add(m);
  window.__cityZebra = placed;
}

// ---------- church steeples and a mosque dome on mapped sacred POIs ----------
// Anchored to real OSM POIs (pois2 kinds 'church' and 'mosque'); the steeple or
// dome sits on the nearest mapped building (within 90 m, at least 4 m tall and
// 30 sq m of footprint, never a temple-tagged building). Placement on the
// nearest building is a visual inference, not a measured tower.
function makeSacredRoofs(hAt) {
  const matCache = new Map();
  const mat = (c) => { if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c })); return matCache.get(c); };
  const g = new THREE.Group();
  const add = (geom, color, x, y, z) => { const m = new THREE.Mesh(geom, mat(color)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  let churches = 0, mosques = 0;
  const seen = new Set();
  for (const [n, k, px, py] of (DATA.pois2 || [])) {
    if (k !== 'church' && k !== 'mosque') continue;
    let best = null;
    for (const [h, known, flat] of DATA.b) {
      const nv = flat.length / 2;
      if (nv < 3) continue;
      let cx = 0, cy = 0, minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
      for (let i = 0; i < flat.length; i += 2) { cx += flat[i]; cy += flat[i + 1]; if (flat[i] < minx) minx = flat[i]; if (flat[i] > maxx) maxx = flat[i]; if (flat[i + 1] < miny) miny = flat[i + 1]; if (flat[i + 1] > maxy) maxy = flat[i + 1]; }
      cx /= nv; cy /= nv;
      if (h < 4 || (maxx - minx) * (maxy - miny) < 30) continue;
      const d = Math.hypot(cx - px, cy - py);
      if (d > 90) continue;
      if (!best || d < best.d) best = { d, cx, cy, h, minx, miny, maxx, maxy, k };
    }
    if (!best) continue;
    const ck = best.cx.toFixed(1) + ',' + best.cy.toFixed(1);
    if (seen.has(ck)) continue;
    seen.add(ck);
    let yb = 0;
    if (hAt) { let mx = 0; for (const [ex, ey] of [[best.cx, best.cy], [best.minx, best.miny], [best.maxx, best.miny], [best.minx, best.maxy], [best.maxx, best.maxy]]) { const eh = hAt(ex, ey); if (eh > mx) mx = eh; } yb = Math.max(0, mx - 0.5); }
    const roofY = yb + best.h, bx = best.cx, bz = -best.cy;
    if (best.k === 'mosque') {
      add(new THREE.CylinderGeometry(1.55, 1.55, 0.5, 12), 0xefe8da, bx, roofY + 0.25, bz);
      add(new THREE.SphereGeometry(1.4, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0x1f6e46, bx, roofY + 0.5, bz);
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), 0xc9a227, bx, roofY + 1.9, bz);
      add(new THREE.SphereGeometry(0.07, 6, 5), 0xc9a227, bx, roofY + 2.2, bz);
      mosques++;
    } else {
      add(new THREE.BoxGeometry(0.9, 4.2, 0.9), 0xd8cfc0, bx, roofY + 2.1, bz);
      const sp = add(new THREE.ConeGeometry(0.75, 1.9, 4), 0x4a4f57, bx, roofY + 4.2 + 0.95, bz); sp.rotation.y = Math.PI / 4;
      add(new THREE.BoxGeometry(0.07, 0.5, 0.07), 0xf2ede2, bx, roofY + 6.55, bz);
      add(new THREE.BoxGeometry(0.28, 0.07, 0.07), 0xf2ede2, bx, roofY + 6.42, bz);
      churches++;
    }
  }
  if (g.children.length) { scene.add(g); window.__citySacred = { churches, mosques }; }
}

// ---------- street name boards (MBMC-style blue plates on named major roads) ----------
const plateTexCache = new Map();
function makeNamePlate(name) {
  if (plateTexCache.has(name)) return plateTexCache.get(name);
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#1d4e9e'; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = '#e9e9e9'; x.lineWidth = 7; x.strokeRect(7, 7, 498, 146);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  // greedy two-line wrap for long names
  let lines = [name];
  let size = 52; x.font = 'bold ' + size + 'px Arial, sans-serif';
  if (x.measureText(name).width > 440) {
    const w = name.split(' '); let a = '';
    for (let i = 0; i < w.length; i++) { if (x.measureText(a + w[i]).width > 440 && a) { a = a.trimEnd(); break; } a += w[i] + ' '; }
    lines = [a.trim(), name.slice(a.length).trim()];
  }
  while (lines.some((L) => x.measureText(L).width > 440) && size > 26) { size -= 4; x.font = 'bold ' + size + 'px Arial, sans-serif'; }
  if (lines.length === 1) x.fillText(lines[0], 256, 80); else { x.fillText(lines[0], 256, 56); x.fillText(lines[1], 256, 112); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; plateTexCache.set(name, t); return t;
}
function makeNamePlates(hAt) {
  if (!RNAMES.length) return;
  const group = new THREE.Group();
  const postMat = new THREE.MeshLambertMaterial({ color: 0x3a3d40 });
  const backMat = new THREE.MeshLambertMaterial({ color: 0x2a2d30 });
  const seen = new Set(); let placed = 0;
  for (const [n, k, f] of RNAMES) {
    if (k > 2 || seen.has(n)) continue;
    seen.add(n);
    if (/flyover|bridge|creek/i.test(n)) continue; // no signposts under elevated structures
    const p = makePath(f);
    if (p.len < 260) continue;
    const w = ROAD_W[k];
    const side = Math.abs(Math.sin(f[0] * 12.9898 + f[1] * 78.233)) > 0.5 ? 1 : -1; // same deterministic side rule as the poles
    const off = side * (w / 2 + 2.2);
    const tex = makeNamePlate(n);
    for (let s = 150; s < p.len - 20; s += 300) {
      const o = {}; sampleAt(p, s, o);
      const px = o.x + (-o.dy) * off, py = o.y + o.dx * off;
      const base = hAt ? hAt(px, py) + 0.05 : 0.05;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.75, 0.09), postMat);
      post.position.set(px, base + 1.375, -py);
      const a = side > 0 ? Math.atan2(o.dy, o.dx) : Math.atan2(-o.dy, -o.dx);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.49, 0.04), backMat);
      back.position.set(px, base + 2.5, -py); back.rotation.y = a;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.42), new THREE.MeshLambertMaterial({ map: tex }));
      face.position.set(px - Math.sin(a) * 0.03, base + 2.5, -py - Math.cos(a) * 0.03); face.rotation.y = a;
      group.add(post, back, face); placed++;
    }
  }
  scene.add(group);
  window.__cityNameplates = placed;
}
// ---------- bus stops (OSM highway=bus_stop, 59 real stops) ----------
function makeBusStops() {
  if (!BUSSTOPS.length) return;
  const pos = [], col = [], nrm = [];
  const POSTC = [0.16, 0.17, 0.19], ROOF = [0.72, 0.12, 0.12], BENCH = [0.55, 0.56, 0.58], POLE = [0.5, 0.52, 0.55], SIGN = [0.1, 0.25, 0.6];
  // Phase 3 depth: MBMC-style green street dustbins beside the shelters
  const BIN = [0.16, 0.42, 0.22], BINLID = [0.12, 0.32, 0.17];
  const r = rng(97);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 4) continue; const p = makePath(f); if (p.len >= 20) paths.push(p); }
  const o = {};
  for (const [x, y] of BUSSTOPS) {
    let best = null;
    for (const p of paths) {
      for (let s = 0; s < p.len; s += 8) {
        sampleAt(p, s, o);
        const d = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y);
        if (!best || d < best.d) best = { d, p, s };
      }
    }
    if (!best) continue;
    sampleAt(best.p, best.s, o);
    const dx = o.dx, dy = o.dy;
    vbox(pos, col, nrm, x + dx * 1.6, 1.05, -(y + dy * 1.6), 0.14, 2.1, 0.14, dx, dy, POSTC);
    vbox(pos, col, nrm, x - dx * 1.6, 1.05, -(y - dy * 1.6), 0.14, 2.1, 0.14, dx, dy, POSTC);
    vbox(pos, col, nrm, x, 2.2, -y, 1.8, 0.12, 3.8, dx, dy, ROOF);
    vbox(pos, col, nrm, x, 0.55, -y, 0.6, 0.1, 3.0, dx, dy, BENCH);
    vbox(pos, col, nrm, x, 0.28, -y, 0.5, 0.45, 2.8, dx, dy, BENCH);
    const sx = x + dx * 2.5, sy = y + dy * 2.5;
    vbox(pos, col, nrm, sx, 1.4, -sy, 0.1, 2.8, 0.1, dx, dy, POLE);
    vbox(pos, col, nrm, sx, 2.62, -sy, 0.07, 0.5, 0.7, dx, dy, SIGN);
    // Phase 3 depth: green dustbin past the sign pole, sometimes a second one
    // at the far end of the shelter.
    vbox(pos, col, nrm, x + dx * 3.4, 0.4, -(y + dy * 3.4), 0.5, 0.8, 0.5, dx, dy, BIN);
    vbox(pos, col, nrm, x + dx * 3.4, 0.83, -(y + dy * 3.4), 0.58, 0.07, 0.58, dx, dy, BINLID);
    if (r() < 0.55) {
      vbox(pos, col, nrm, x - dx * 3.9, 0.4, -(y - dy * 3.9), 0.5, 0.8, 0.5, dx, dy, BIN);
      vbox(pos, col, nrm, x - dx * 3.9, 0.83, -(y - dy * 3.9), 0.58, 0.07, 0.58, dx, dy, BINLID);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
}

// ---------- hawker stalls near the railway stations ----------
function makeHawkers() {
  const names = ['Bhayandar', 'Mira Road', 'Mira Road Station East'];
  const spots = DATA.pois.filter((p) => names.includes(p[0]) && p[1] === 'station');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(1234), o = {}, pos = [], col = [], nrm = [];
  const AWN = [[0.85, 0.2, 0.15], [0.15, 0.45, 0.75], [0.9, 0.7, 0.1], [0.2, 0.6, 0.3], [0.75, 0.3, 0.6]];
  const COUNT = [0.85, 0.8, 0.7], GOODS = [0.9, 0.5, 0.15], CRATE = [0.6, 0.45, 0.3], POSTC2 = [0.2, 0.2, 0.22];
  let ni = 0;
  for (const [, , sx, sy] of spots) {
    const cands = [];
    for (const p of paths) {
      for (let s = 0; s < p.len; s += 10) {
        sampleAt(p, s, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 220) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    const n = Math.min(10, 6 + ((r() * 5) | 0), cands.length);
    for (let i = 0; i < n; i++) {
      const c = cands[Math.min(cands.length - 1, (i * 2.7) | 0)];
      const nx = -c[3], ny = c[2];
      const side = i % 2 ? 1 : -1;
      const x = c[0] + nx * side * 4.8, y = c[1] + ny * side * 4.8;
      const hx = -nx * side, hy = -ny * side; // face the road
      const awn = AWN[(ni++) % AWN.length];
      vbox(pos, col, nrm, x, 0.5, -y, 1.1, 1.0, 1.7, hx, hy, COUNT);
      vbox(pos, col, nrm, x, 1.06, -y, 0.9, 0.14, 1.4, hx, hy, GOODS);
      vbox(pos, col, nrm, x - hx * 0.6 + hy * 0.75, 1.0, -(y - hy * 0.6 - hx * 0.75), 0.08, 2.0, 0.08, hx, hy, POSTC2);
      vbox(pos, col, nrm, x - hx * 0.6 - hy * 0.75, 1.0, -(y - hy * 0.6 + hx * 0.75), 0.08, 2.0, 0.08, hx, hy, POSTC2);
      vbox(pos, col, nrm, x - hx * 0.35, 2.05, -(y - hy * 0.35), 1.9, 0.08, 2.1, hx, hy, awn);
      vbox(pos, col, nrm, x + hx * 1.1, 0.3, -(y + hy * 1.1), 0.6, 0.6, 0.6, hx, hy, CRATE);
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
}



function makeTapris() {
  // Phase 3 depth: roadside tea stalls (tapris) near marketplaces - a wooden
  // counter under a corrugated awning, an aluminium kettle on a stove box, a
  // glass rack and a tea crate, the corner chai stop every Mumbai lane carries.
  const spots = DATA.pois.filter((p) => p[1] === 'marketplace');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(107), o = {}, pos = [], col = [], nrm = [];
  const WOOD = [0.5, 0.35, 0.2], TOP = [0.2, 0.14, 0.1], POST = [0.2, 0.2, 0.22], STOVE = [0.25, 0.26, 0.28];
  const KETTLE = [0.75, 0.77, 0.78], GLASS = [0.85, 0.9, 0.92], CRATE = [0.6, 0.45, 0.3];
  const AWN2 = [[0.2, 0.5, 0.3], [0.85, 0.6, 0.15], [0.6, 0.2, 0.2], [0.15, 0.4, 0.65]];
  const placed = [];
  let ai = 0, count = 0;
  for (const [, , sx, sy] of spots) {
    const cands = [];
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 14) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 180) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    const n = Math.min(4, 2 + ((r() * 3) | 0), cands.length);
    for (let i = 0; i < n; i++) {
      const c = cands[Math.min(cands.length - 1, (i * 3.1) | 0)];
      const nx = -c[3], ny = c[2];
      const side = i % 2 ? 1 : -1;
      const x = c[0] + nx * side * 5.6, y = c[1] + ny * side * 5.6;
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 14)) continue;
      placed.push([x, y]);
      const hx = -nx * side, hy = -ny * side; // face the road
      const awn = AWN2[(ai++) % AWN2.length];
      vbox(pos, col, nrm, x, 0.45, -y, 1.6, 0.9, 0.8, hx, hy, WOOD);
      vbox(pos, col, nrm, x + hx * 0.05, 0.95, -(y + hy * 0.05), 1.7, 0.08, 0.9, hx, hy, TOP);
      vbox(pos, col, nrm, x - hx * 0.7 + hy * 0.5, 0.8, -(y - hy * 0.7 - hx * 0.5), 0.07, 1.6, 0.07, hx, hy, POST);
      vbox(pos, col, nrm, x - hx * 0.7 - hy * 0.5, 0.8, -(y - hy * 0.7 + hx * 0.5), 0.07, 1.6, 0.07, hx, hy, POST);
      vbox(pos, col, nrm, x - hx * 0.3, 1.62, -(y - hy * 0.3), 2.0, 0.07, 1.5, hx, hy, awn);
      vbox(pos, col, nrm, x + hx * 0.2, 1.1, -(y + hy * 0.2), 0.36, 0.3, 0.36, hx, hy, STOVE);
      vbox(pos, col, nrm, x + hx * 0.2, 1.36, -(y + hy * 0.2), 0.32, 0.22, 0.32, hx, hy, KETTLE);
      vbox(pos, col, nrm, x + hx * 0.2, 1.5, -(y + hy * 0.2), 0.2, 0.05, 0.2, hx, hy, KETTLE);
      vbox(pos, col, nrm, x + hx * 0.42, 1.38, -(y + hy * 0.42), 0.16, 0.06, 0.08, hx, hy, KETTLE);
      vbox(pos, col, nrm, x + hx * 0.35 + hy * 0.5, 1.2, -(y + hy * 0.35 - hx * 0.5), 0.26, 0.45, 0.26, hx, hy, GLASS);
      vbox(pos, col, nrm, x + hx * 0.9 + hy * 0.9, 0.3, -(y + hy * 0.9 - hx * 0.9), 0.5, 0.5, 0.5, hx, hy, CRATE);
      count++;
    }
  }
  if (!pos.length) { window.__cityTapri = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityTapri = count;
}


function makeUtilityPoles() {
  // Phase 3 depth: electric utility poles with distribution transformers and
  // sagging overhead cable runs along the main roads - the wire-tangled street
  // furniture every Mumbai arterial carries. Anchored to mapped roads (class
  // k<=2) at fixed spacing; heights, transformer share and cable sag are visual
  // choices, not a survey.
  const r = rng(109), o = {}, pos = [], col = [], nrm = [];
  const POLE = [0.38, 0.37, 0.36], ARM = [0.3, 0.3, 0.3], INS = [0.82, 0.8, 0.74];
  const TRANS = [0.47, 0.49, 0.46], FIN = [0.34, 0.36, 0.34], WIRE = [0.05, 0.05, 0.06];
  let count = 0;
  for (const [k, , f] of DATA.r) {
    if (k > 2 || count >= 400) continue;
    const p = makePath(f);
    if (p.len < 90) continue;
    const side = r() < 0.5 ? 1 : -1;
    let prev = null;
    for (let s = 24; s < p.len - 12 && count < 400; s += 42) {
      sampleAt(p, s, o);
      const nx = -o.dy, ny = o.dx;
      const x = o.x + nx * side * 7.2, y = o.y + ny * side * 7.2;
      if (prev && Math.hypot(x - prev[0], y - prev[1]) > 60) prev = null;
      // pole body, crossarm across the road, three pin insulators
      vbox(pos, col, nrm, x, 3.4, -y, 0.24, 6.8, 0.24, o.dx, o.dy, POLE);
      vbox(pos, col, nrm, x, 6.78, -y, 1.7, 0.09, 0.09, o.dx, o.dy, ARM);
      for (const t of [-0.62, 0, 0.62]) {
        vbox(pos, col, nrm, x + nx * t, 6.92, -(y + ny * t), 0.09, 0.12, 0.09, o.dx, o.dy, INS);
      }
      if (r() < 0.24) { // distribution transformer on a shelf bracket
        vbox(pos, col, nrm, x, 5.35, -y, 0.95, 0.08, 0.5, o.dx, o.dy, ARM);
        vbox(pos, col, nrm, x, 5.9, -y, 0.55, 0.9, 0.46, o.dx, o.dy, TRANS);
        for (const fy of [5.62, 5.9, 6.18]) {
          vbox(pos, col, nrm, x, fy, -y, 0.62, 0.1, 0.52, o.dx, o.dy, FIN);
        }
        vbox(pos, col, nrm, x - nx * 0.16, 6.45, -(y - ny * 0.16), 0.08, 0.14, 0.08, o.dx, o.dy, INS);
        vbox(pos, col, nrm, x + nx * 0.16, 6.45, -(y + ny * 0.16), 0.08, 0.14, 0.08, o.dx, o.dy, INS);
      }
      // sagging cable runs to the previous pole on this road
      if (prev) {
        const dxp = x - prev[0], dyp = y - prev[1];
        const dl = Math.hypot(dxp, dyp);
        const SEG = 5, TOP = 6.72, SAG = 0.7;
        for (const co of [-0.62, 0, 0.62]) {
          let ax = prev[0] + nx * co, ay = prev[1] + ny * co;
          for (let j = 1; j <= SEG; j++) {
            const t1 = j / SEG, t0 = (j - 1) / SEG;
            const bx = prev[0] + dxp * t1 + nx * co, by = prev[1] + dyp * t1 + ny * co;
            const y0 = TOP - 4 * SAG * t0 * (1 - t0), y1 = TOP - 4 * SAG * t1 * (1 - t1);
            const mx = (ax + bx) / 2, my = (ay + by) / 2, hmy = (y0 + y1) / 2;
            vbox(pos, col, nrm, mx, hmy, -my, 0.045, 0.045, dl / SEG + 0.05, dxp, dyp, WIRE);
            ax = bx; ay = by;
          }
        }
      }
      prev = [x, y, nx, ny];
      count++;
    }
  }
  if (!pos.length) { window.__cityPoles = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityPoles = count;
}


function makeAtms() {
  // Phase 3 depth: standalone ATM kiosks near marketplaces - a glass booth with
  // a blue sign band, corner posts and a step, the little machine box every
  // Mumbai bazaar street carries. Anchored to mapped marketplace POIs; booth
  // size, sign band and share are visual choices, not a survey.
  const spots = DATA.pois.filter((p) => p[1] === 'marketplace');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(113), o = {}, pos = [], col = [], nrm = [];
  const POST = [0.2, 0.22, 0.23], GLASS = [0.13, 0.19, 0.24], BLUE = [0.12, 0.39, 0.69], ROOF = [0.16, 0.18, 0.19], STEP = [0.63, 0.6, 0.56];
  const placed = [];
  let count = 0;
  for (const [, , sx, sy] of spots) {
    const cands = [];
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 14) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 180) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    const n = Math.min(2, 1 + ((r() * 2) | 0), cands.length);
    for (let i = 0; i < n; i++) {
      const c = cands[Math.min(cands.length - 1, (i * 2.3) | 0)];
      const nx = -c[3], ny = c[2];
      const side = i % 2 ? 1 : -1;
      const x = c[0] + nx * side * 6.6, y = c[1] + ny * side * 6.6;
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 28)) continue;
      placed.push([x, y]);
      const hx = -nx * side, hy = -ny * side; // face the road
      const rx = -hy, ry2 = hx; // along the road
      vbox(pos, col, nrm, x, 0.07, -(y + hy * 0.55), 1.5, 0.14, 0.7, hx, hy, STEP);
      for (const pu of [-1.05, 1.05]) for (const pv of [-0.72, 0.72]) {
        vbox(pos, col, nrm, x + rx * pu, 1.2, -(y + hy * pv), 0.09, 2.4, 0.09, hx, hy, POST);
      }
      vbox(pos, col, nrm, x, 1.15, -(y + hy * 0.75), 2.1, 1.9, 0.05, hx, hy, GLASS);
      vbox(pos, col, nrm, x, 1.15, -(y - hy * 0.75), 2.1, 1.9, 0.05, hx, hy, GLASS);
      vbox(pos, col, nrm, x + rx * 1.05, 1.15, -y, 0.05, 1.9, 1.5, hx, hy, GLASS);
      vbox(pos, col, nrm, x - rx * 1.05, 1.15, -y, 0.05, 1.9, 1.5, hx, hy, GLASS);
      vbox(pos, col, nrm, x, 2.2, -(y + hy * 0.72), 2.2, 0.32, 0.06, hx, hy, BLUE);
      vbox(pos, col, nrm, x, 2.2, -(y - hy * 0.72), 2.2, 0.32, 0.06, hx, hy, BLUE);
      vbox(pos, col, nrm, x, 2.44, -y, 2.4, 0.1, 1.7, hx, hy, ROOF);
      count++;
    }
  }
  if (!pos.length) { window.__cityAtm = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityAtm = count;
}



// ---------- park benches + play equipment ----------
function makeParkProps() {
  // Phase 3 depth: benches, a swing frame, a slide and a seesaw inside the
  // mapped parks - the garden furniture every Bhayander park carries. Anchored
  // to mapped park POIs (nearby duplicates collapse into one park); ring
  // layout, counts and shares are visual choices, not a survey. Positions
  // stay clear of the mapped roads and of each other.
  const centers = [];
  for (const [, , sx, sy] of DATA.pois.filter((p) => p[1] === 'park')) {
    if (centers.some(([cx, cy]) => Math.hypot(cx - sx, cy - sy) < 60)) continue;
    centers.push([sx, sy]);
  }
  const r = rng(115), o = {}, pos = [], col = [], nrm = [];
  const WOOD = [0.52, 0.34, 0.2], METAL = [0.13, 0.3, 0.2], FRAME = [0.18, 0.22, 0.26], CHAIN = [0.15, 0.16, 0.18], RED = [0.72, 0.2, 0.16], CHUTE = [0.85, 0.45, 0.12];
  // mapped-road samples near the parks, for clearance
  const roadPts = [];
  for (const [k, , f] of DATA.r) {
    if (k > 3) continue;
    const p = makePath(f);
    for (let s2 = 0; s2 < p.len; s2 += 6) { sampleAt(p, s2, o); roadPts.push([o.x, o.y]); }
  }
  const clear = (x, y, d) => roadPts.every(([rx, ry]) => Math.hypot(rx - x, ry - y) >= d);
  const hAt = (x, y) => (TERR && terrainHAt ? terrainHAt(x, y) : 0);
  const put = (px, py, y0, lat, fwd, cy, sx, sy, sz, fx, fy, c) => {
    const wx = px - fy * lat + fx * fwd, wy = py + fx * lat + fy * fwd;
    vbox(pos, col, nrm, wx, y0 + cy, -wy, sx, sy, sz, fx, fy, c);
  };
  let benches = 0, play = 0;
  for (const [sx, sy] of centers) {
    const placed = [];
    const spot = (ring) => {
      for (let t = 0; t < 8; t++) {
        const a = r() * 6.28, R = ring + r() * 7;
        const x = sx + Math.cos(a) * R, y = sy + Math.sin(a) * R;
        if (!clear(x, y, 6.5)) continue;
        if (placed.some(([qx, qy]) => Math.hypot(qx - x, qy - y) < 5)) continue;
        placed.push([x, y]);
        return [x, y, a + Math.PI]; // face the park centre
      }
      return null;
    };
    const nb = 3 + ((r() * 3) | 0);
    for (let i = 0; i < nb; i++) {
      const s3 = spot(9);
      if (!s3) continue;
      const [px, py, a] = s3, fx = Math.cos(a), fy = Math.sin(a), y0 = hAt(px, py);
      for (const l of [-0.75, 0.75]) put(px, py, y0, l, 0.12, 0.2, 0.08, 0.4, 0.42, fx, fy, METAL);
      put(px, py, y0, 0, 0.02, 0.46, 1.7, 0.05, 0.16, fx, fy, WOOD);
      put(px, py, y0, 0, 0.22, 0.46, 1.7, 0.05, 0.16, fx, fy, WOOD);
      put(px, py, y0, 0, 0.34, 0.64, 1.7, 0.16, 0.05, fx, fy, WOOD);
      put(px, py, y0, 0, 0.34, 0.86, 1.7, 0.16, 0.05, fx, fy, WOOD);
      benches++;
    }
    if (r() < 0.75) { // swing frame: four legs, top bar, two hanging seats
      const s3 = spot(8);
      if (s3) {
        const [px, py, a] = s3, fx = Math.cos(a), fy = Math.sin(a), y0 = hAt(px, py);
        for (const l of [-1, 1]) for (const fw of [-0.5, 0.5]) put(px, py, y0, l, fw, 1.15, 0.09, 2.3, 0.09, fx, fy, FRAME);
        put(px, py, y0, 0, 0, 2.32, 2.3, 0.09, 0.09, fx, fy, FRAME);
        for (const l of [-0.45, 0.45]) {
          put(px, py, y0, l, -0.12, 1.5, 0.02, 1.5, 0.02, fx, fy, CHAIN);
          put(px, py, y0, l, 0.12, 1.5, 0.02, 1.5, 0.02, fx, fy, CHAIN);
          put(px, py, y0, l, 0, 0.62, 0.5, 0.05, 0.26, fx, fy, RED);
        }
        play++;
      }
    }
    if (r() < 0.6) { // slide: ladder, platform, sloping chute (stepped boxes)
      const s3 = spot(8);
      if (s3) {
        const [px, py, a] = s3, fx = Math.cos(a), fy = Math.sin(a), y0 = hAt(px, py);
        for (const l of [-0.28, 0.28]) put(px, py, y0, l, 0.5, 0.75, 0.05, 1.5, 0.05, fx, fy, FRAME);
        for (const h of [0.3, 0.65, 1.0, 1.35]) put(px, py, y0, 0, 0.5, h, 0.6, 0.04, 0.04, fx, fy, FRAME);
        put(px, py, y0, 0, 0.2, 1.52, 0.6, 0.06, 0.5, fx, fy, CHUTE);
        for (let i = 0; i < 4; i++) put(px, py, y0, 0, 1.0 + i * 0.8, 1.4 - i * 0.35, 0.6, 0.06, 0.8, fx, fy, CHUTE);
        play++;
      }
    }
    if (r() < 0.5) { // seesaw: fulcrum, plank, two handles and seat pads
      const s3 = spot(8);
      if (s3) {
        const [px, py, a] = s3, fx = Math.cos(a), fy = Math.sin(a), y0 = hAt(px, py);
        put(px, py, y0, 0, 0, 0.22, 0.3, 0.45, 0.4, fx, fy, FRAME);
        put(px, py, y0, 0, 0, 0.52, 3.2, 0.07, 0.5, fx, fy, WOOD);
        for (const l of [-1.2, 1.2]) {
          put(px, py, y0, l, 0, 0.72, 0.05, 0.4, 0.05, fx, fy, FRAME);
          put(px, py, y0, l, 0, 0.58, 0.4, 0.05, 0.3, fx, fy, RED);
        }
        play++;
      }
    }
  }
  if (!pos.length) { window.__cityPark = 0; window.__cityPlay = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityPark = benches; window.__cityPlay = play;
}



// ---------- petrol pumps at mapped fuel POIs ----------
function makePetrolPumps() {
  // Phase 3 depth: petrol stations on the mapped fuel POIs - a white canopy on
  // columns with a red fascia, two pump islands, a price totem and a small
  // office kiosk behind. Anchored to mapped 'fuel' POIs (pois2), set back from
  // the nearest main road. Sizes and layout are visual choices, not a survey;
  // colours stay generic, no brand logos.
  const spots = [...DATA.pois, ...(DATA.pois2 || [])].filter((p) => p[1] === 'fuel');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(117), o = {}, pos = [], col = [], nrm = [];
  const SLAB = [0.92, 0.92, 0.9], FASCIA = [0.72, 0.16, 0.14], COL = [0.85, 0.86, 0.88], ISL = [0.68, 0.66, 0.62],
    PGRN = [0.16, 0.34, 0.22], PRED = [0.45, 0.12, 0.1], TOT = [0.1, 0.25, 0.5], PANEL = [0.92, 0.93, 0.95],
    KIOSK = [0.88, 0.84, 0.76], GLASS = [0.13, 0.19, 0.24], ROOF = [0.35, 0.36, 0.38];
  const put = (px, py, lat, fwd, cy, sx, sy, sz, fx, fy, c) => {
    const wx = px - fy * lat + fx * fwd, wy = py + fx * lat + fy * fwd;
    vbox(pos, col, nrm, wx, cy, -wy, sx, sy, sz, fx, fy, c);
  };
  const placed = [];
  let count = 0;
  for (const [, , fx0, fy0] of spots) {
    if (placed.some(([px, py]) => Math.hypot(px - fx0, py - fy0) < 60)) continue;
    let best = null;
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 8) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - fx0, o.y - fy0);
        if (!best || d < best.d) best = { d, x: o.x, y: o.y, dx: o.dx, dy: o.dy };
      }
    }
    if (!best || best.d > 220) continue;
    const nx = -best.dy, ny = best.dx;
    const side = placed.length % 2 ? -1 : 1;
    const x = best.x + nx * side * 11, y = best.y + ny * side * 11;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 60)) continue;
    placed.push([x, y]);
    const fx = -nx * side, fy = -ny * side; // face the road
    // canopy: white slab with a red fascia band on front and back edges
    put(x, y, 0, 0, 4.6, 13, 0.45, 9, fx, fy, SLAB);
    put(x, y, 0, 4.5, 4.28, 13, 0.3, 0.14, fx, fy, FASCIA);
    put(x, y, 0, -4.5, 4.28, 13, 0.3, 0.14, fx, fy, FASCIA);
    for (const l of [-5.5, 0, 5.5]) for (const fw of [-3.5, 3.5]) put(x, y, l, fw, 2.17, 0.35, 4.35, 0.35, fx, fy, COL);
    // two pump islands with dispensers and a light band on top
    for (let i = 0; i < 2; i++) {
      const fw = i === 0 ? 1.8 : -1.8, pc = i === 0 ? PGRN : PRED;
      put(x, y, 0, fw, 0.12, 5, 0.25, 1.3, fx, fy, ISL);
      for (const l of [-1.4, 1.4]) {
        put(x, y, l, fw, 0.87, 0.55, 1.25, 0.45, fx, fy, pc);
        put(x, y, l, fw, 1.56, 0.55, 0.1, 0.45, fx, fy, PANEL);
      }
    }
    // price totem on the roadside corner
    put(x, y, -6.8, 3.5, 1.6, 0.45, 3.2, 0.25, fx, fy, TOT);
    put(x, y, -6.8, 3.5, 2.2, 0.38, 1.6, 0.05, fx, fy, PANEL);
    put(x, y, -6.8, 3.5, 3.32, 0.5, 0.3, 0.28, fx, fy, FASCIA);
    // small office kiosk behind the canopy
    put(x, y, 0, -6, 1.4, 6, 2.8, 4, fx, fy, KIOSK);
    put(x, y, 0, -4.1, 1.5, 5, 0.8, 0.08, fx, fy, GLASS);
    put(x, y, 0, -6, 2.87, 6.4, 0.15, 4.4, fx, fy, ROOF);
    count++;
  }
  if (!pos.length) { window.__cityFuel = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityFuel = count;
}


function makeConstructionSites() {
  // Phase 3 depth: buildings caught mid-construction - bamboo scaffolding on the
  // longest facade with a green safety-net lattice, plus sand, brick and cement
  // piles on the ground beside it. A visual archetype share, not a survey of
  // which plots are actually under construction.
  const r = rng(119), o = {}, pos = [], col = [], nrm = [];
  const BAM = [0.62, 0.48, 0.24], NET = [0.2, 0.5, 0.28], SAND = [0.85, 0.72, 0.5], BRICK = [0.7, 0.3, 0.2], CEM = [0.9, 0.9, 0.88];
  // coarse 20 m grid of major-road sample points for the proximity checks
  const cell = new Map();
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const p = makePath(f);
    for (let s2 = 0; s2 < p.len; s2 += 10) { sampleAt(p, s2, o); const key = Math.floor(o.x / 20) + ',' + Math.floor(o.y / 20); let arr = cell.get(key); if (!arr) { arr = []; cell.set(key, arr); } arr.push([o.x, o.y]); } }
  const nearRoad = (x, y, rad) => { const cx = Math.floor(x / 20), cy = Math.floor(y / 20), N = Math.ceil(rad / 20), r2 = rad * rad;
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const arr = cell.get((cx + i) + ',' + (cy + j)); if (arr) for (const [rx, ry] of arr) { const dx = rx - x, dy = ry - y; if (dx * dx + dy * dy < r2) return true; } } return false; };
  let count = 0;
  for (const b of DATA.b) {
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (b[3] === 4 || h < 5 || h > 18 || a < 90) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 3) continue;
    if (r() >= 0.015) continue;
    if (count >= 80) break;
    // longest facade edge, with its outward normal
    let best = null;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n;
      const L = Math.hypot(f[j * 2] - f[i * 2], f[j * 2 + 1] - f[i * 2 + 1]);
      if (!best || L > best.L) best = { x0: f[i * 2], y0: f[i * 2 + 1], x1: f[j * 2], y1: f[j * 2 + 1], L }; }
    if (!best || best.L < 8 || !nearRoad(ip.x, ip.y, 80)) continue;
    const ex = (best.x1 - best.x0) / best.L, ey = (best.y1 - best.y0) / best.L;
    let nx = ey, ny = -ex;
    const mx = (best.x0 + best.x1) / 2, my = (best.y0 + best.y1) / 2;
    if (nx * (mx - ip.x) + ny * (my - ip.y) < 0) { nx = -nx; ny = -ny; }
    const OFF = 0.7, top = Math.min(h + 1, 19);
    const gY = TERR ? terrainHAt(mx, my) : 0;
    const np = Math.min(10, Math.round(best.L / 2.2));
    // bamboo poles along the facade
    for (let i = 0; i <= np; i++) { const t = i / np, wx = best.x0 + (best.x1 - best.x0) * t + nx * OFF, wy = best.y0 + (best.y1 - best.y0) * t + ny * OFF;
      vbox(pos, col, nrm, wx, gY + top / 2, -wy, 0.09, top, 0.09, nx, ny, BAM); }
    // horizontal ledgers up the height
    for (let ly = 2.2; ly < top; ly += 2.2) vbox(pos, col, nrm, mx + nx * OFF, gY + ly, -(my + ny * OFF), best.L + 0.4, 0.07, 0.07, nx, ny, BAM);
    // green safety-net lattice just outside the poles
    for (let i = 0; i < np; i++) { const t = (i + 0.5) / np, wx = best.x0 + (best.x1 - best.x0) * t + nx * (OFF + 0.06), wy = best.y0 + (best.y1 - best.y0) * t + ny * (OFF + 0.06);
      vbox(pos, col, nrm, wx, gY + top / 2, -wy, 0.035, top, 0.035, nx, ny, NET); }
    for (let ly = 1.6; ly < top; ly += 1.8) vbox(pos, col, nrm, mx + nx * (OFF + 0.06), gY + ly, -(my + ny * (OFF + 0.06)), best.L, 0.035, 0.035, nx, ny, NET);
    // material piles just off the facade midpoint, clear of the road
    const gx = mx + nx * (OFF + 2.6), gy = my + ny * (OFF + 2.6);
    if (!nearRoad(gx, gy, 3.5)) {
      const gY2 = TERR ? terrainHAt(gx, gy) : 0;
      vbox(pos, col, nrm, gx, gY2 + 0.25, -gy, 2.2, 0.5, 1.8, nx, ny, SAND);
      vbox(pos, col, nrm, gx + 0.2, gY2 + 0.62, -(gy + 0.1), 1.5, 0.32, 1.3, nx, ny, SAND);
      vbox(pos, col, nrm, gx + 0.35, gY2 + 0.9, -(gy + 0.2), 0.9, 0.24, 0.8, nx, ny, SAND);
      for (const bx of [-1.6, 1.4]) for (let row = 0; row < 5; row++) vbox(pos, col, nrm, gx + bx, gY2 + 0.11 + row * 0.22, -(gy + 1.6), 0.9, 0.2, 0.5, nx, ny, BRICK);
      for (let bag = 0; bag < 3; bag++) vbox(pos, col, nrm, gx + 2.8, gY2 + 0.13 + bag * 0.26, -(gy + 1.2), 0.75, 0.24, 0.45, nx, ny, CEM);
    }
    count++;
  }
  if (!pos.length) { window.__citySite = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__citySite = count;
}

function makeWaterTaps() {
  // Phase 3 depth: public water taps (pyaau) near temples, markets and parks -
  // a concrete platform with a painted standpipe, spout and drain grate, the
  // street fixture every Mumbai neighbourhood runs on. Anchored to mapped POIs;
  // sizes are visual choices, not a survey.
  const spots = [
    ...DATA.pois.filter((p) => ['marketplace', 'park', 'place_of_worship'].includes(p[1])).map((p) => [p[2], p[3]]),
    ...(DATA.pois2 || []).filter((p) => p[1] === 'temple' || p[1] === 'worship').map((p) => [p[2], p[3]]),
  ];
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(121), o = {}, pos = [], col = [], nrm = [];
  const SLAB = [0.72, 0.7, 0.66], PIPE = [0.5, 0.52, 0.54], BAND = [0.15, 0.4, 0.68], GRATE = [0.28, 0.3, 0.31], BUCKET = [0.6, 0.2, 0.16];
  const placed = [];
  let count = 0;
  for (const [sx, sy] of spots) {
    if (count >= 60) break;
    if (placed.some(([px, py]) => Math.hypot(px - sx, py - sy) < 25)) continue;
    const cands = [];
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 14) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 160) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[0];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const x = c[0] + nx * side * 6.5, y = c[1] + ny * side * 6.5;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 25)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry2 = hx;
    // platform, standpipe, blue band, spout, drain grate
    vbox(pos, col, nrm, x, 0.07, -y, 1.3, 0.14, 1.0, hx, hy, SLAB);
    vbox(pos, col, nrm, x, 0.6, -(y - hy * 0.35), 0.16, 1.05, 0.16, hx, hy, PIPE);
    vbox(pos, col, nrm, x, 0.82, -(y - hy * 0.35), 0.2, 0.3, 0.2, hx, hy, BAND);
    vbox(pos, col, nrm, x, 0.85, -(y + hy * 0.22), 0.1, 0.09, 0.4, hx, hy, PIPE);
    vbox(pos, col, nrm, x, 0.16, -(y + hy * 0.42), 0.9, 0.04, 0.5, hx, hy, GRATE);
    if (r() < 0.55) vbox(pos, col, nrm, x + rx * 0.5, 0.16, -(y - hy * 0.1), 0.34, 0.3, 0.34, hx, hy, BUCKET);
    count++;
  }
  if (!pos.length) { window.__cityTap = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityTap = count;
}

function makeHoardings() {
  // Phase 3 depth: hoardings - rooftop H-frame billboards on larger buildings
  // and street-pole boards along main roads, generic colours with abstract
  // bands, no brand text. A visual archetype, not a survey of real inventory.
  const r = rng(123), o = {}, pos = [], col = [], nrm = [];
  const FRAME = [0.35, 0.36, 0.38], STRIPE = [0.93, 0.9, 0.85];
  const PANELS = [[0.82, 0.72, 0.28], [0.66, 0.28, 0.24], [0.24, 0.45, 0.66], [0.85, 0.85, 0.82]];
  let bCount = 0, pCount = 0;
  // rooftop H-frame billboards
  for (const b of DATA.b) {
    if (bCount >= 60) break;
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (b[3] === 4 || h < 8 || a < 160) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 4) continue;
    if (r() >= 0.04) continue;
    const yaw = r() * 6.28, fx = Math.sin(yaw), fy = -Math.cos(yaw);
    const rxv = Math.cos(yaw), ryv = Math.sin(yaw);
    const bx = ip.x + fx * 1.5, by = ip.y + fy * 1.5;
    const pc = PANELS[(r() * PANELS.length) | 0];
    for (const pu of [-2.8, 2.8]) vbox(pos, col, nrm, bx + rxv * pu, h + 1.3, -(by + ryv * pu), 0.28, 2.6, 0.28, fx, fy, FRAME);
    vbox(pos, col, nrm, bx, h + 2.52, -by, 6.2, 0.14, 0.14, fx, fy, FRAME);
    vbox(pos, col, nrm, bx, h + 2.6 + 1.35, -by, 7, 2.7, 0.16, fx, fy, pc);
    vbox(pos, col, nrm, bx + fx * 0.1, h + 3.55, -(by + fy * 0.1), 7, 0.45, 0.05, fx, fy, STRIPE);
    vbox(pos, col, nrm, bx + fx * 0.1, h + 4.45, -(by + fy * 0.1), 7, 0.45, 0.05, fx, fy, STRIPE);
    bCount++;
  }
  // street-pole boards along major roads
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const placed = [];
  for (const p of paths) {
    if (pCount >= 55) break;
    for (let s2 = 0; s2 < p.len; s2 += 90) {
      if (pCount >= 55) break;
      sampleAt(p, s2, o);
      if (r() >= 0.35) continue;
      const side = r() < 0.5 ? 1 : -1;
      const x = o.x - o.dy * side * 7.5, y = o.y + o.dx * side * 7.5;
      if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 140)) continue;
      placed.push([x, y]);
      const fx = o.dx, fy = o.dy;
      const gY = TERR ? terrainHAt(x, y) : 0;
      const pc = PANELS[(r() * PANELS.length) | 0];
      vbox(pos, col, nrm, x, gY + 2.3, -y, 0.16, 4.6, 0.16, fx, fy, FRAME);
      vbox(pos, col, nrm, x, gY + 4.68, -y, 0.3, 0.16, 0.3, fx, fy, FRAME);
      vbox(pos, col, nrm, x + fx * 0.07, gY + 4.6 + 0.75, -(y + fy * 0.07), 2.6, 1.5, 0.1, fx, fy, pc);
      vbox(pos, col, nrm, x + fx * 0.14, gY + 4.6 + 0.55, -(y + fy * 0.14), 2.6, 0.35, 0.03, fx, fy, STRIPE);
      pCount++;
    }
  }
  if (!pos.length) { window.__cityBoard = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityBoard = bCount + pCount;
}

function makeCycleStands() {
  // Phase 3 depth: cycle stands at schools and colleges - a galvanised rail
  // stand with a row of simple parked cycles, a small roof on some. Anchored
  // to mapped school/college POIs; the low-poly cycles are silhouettes, not
  // models, and placement is a visual choice, not a survey.
  const spots = (DATA.pois2 || []).filter((p) => p[1] === 'school' || p[1] === 'college');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 60) paths.push(p); }
  const r = rng(125), o = {}, pos = [], col = [], nrm = [];
  const RAIL = [0.55, 0.56, 0.58], WHEEL = [0.13, 0.13, 0.14], DARK = [0.16, 0.16, 0.17], ROOF = [0.35, 0.36, 0.38];
  const FRAMES = [[0.55, 0.16, 0.14], [0.16, 0.35, 0.55], [0.2, 0.4, 0.22], [0.2, 0.2, 0.22]];
  const placed = [];
  let count = 0;
  for (const [, , sx, sy] of spots) {
    if (count >= 70) break;
    if (r() >= 0.3) continue;
    const cands = [];
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 14) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 130) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[0];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const x = c[0] + nx * side * 6.5, y = c[1] + ny * side * 6.5;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 20)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry2 = hx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    // rail stand: 3 legs + long rail
    for (const lg of [-2.2, 0, 2.2]) vbox(pos, col, nrm, x + rx * lg, gY + 0.25, -(y + hy * 0.35), 0.06, 0.5, 0.06, hx, hy, RAIL);
    vbox(pos, col, nrm, x, gY + 0.5, -(y + hy * 0.35), 5.0, 0.06, 0.06, hx, hy, RAIL);
    if (r() < 0.4) { // flat shade roof on some stands
      for (const pu of [-2.3, 2.3]) vbox(pos, col, nrm, x + rx * pu, gY + 1.05, -(y - hy * 0.2), 0.08, 2.1, 0.08, hx, hy, RAIL);
      vbox(pos, col, nrm, x, gY + 2.08, -(y - hy * 0.2), 5.2, 0.07, 1.7, hx, hy, ROOF);
    }
    // parked cycles along the rail
    const nc = 4 + ((r() * 3) | 0);
    for (let i = 0; i < nc; i++) {
      const lat = -1.9 + (3.8 * i) / Math.max(1, nc - 1) + (r() - 0.5) * 0.12;
      const cxx = x + rx * lat, cyy = y + hy * 0.42;
      const jit = (r() - 0.5) * 0.24;
      const fx2 = rx * Math.cos(jit) + hx * Math.sin(jit), fy2 = ry2 * Math.cos(jit) + hy * Math.sin(jit);
      const fc = FRAMES[(r() * FRAMES.length) | 0];
      for (const wx of [-0.48, 0.48]) vbox(pos, col, nrm, cxx + fx2 * wx, gY + 0.32, -(cyy + fy2 * wx), 0.035, 0.62, 0.62, fx2, fy2, WHEEL);
      vbox(pos, col, nrm, cxx, gY + 0.5, -cyy, 0.78, 0.05, 0.04, fx2, fy2, fc);
      vbox(pos, col, nrm, cxx - fx2 * 0.16, gY + 0.68, -(cyy + fy2 * 0.16), 0.04, 0.42, 0.04, fx2, fy2, fc);
      vbox(pos, col, nrm, cxx - fx2 * 0.16, gY + 0.9, -(cyy + fy2 * 0.16), 0.13, 0.04, 0.09, fx2, fy2, DARK);
      vbox(pos, col, nrm, cxx + fx2 * 0.2, gY + 0.75, -(cyy + fy2 * 0.2), 0.04, 0.4, 0.04, fx2, fy2, fc);
      vbox(pos, col, nrm, cxx + fx2 * 0.2, gY + 0.95, -(cyy + fy2 * 0.2), 0.05, 0.04, 0.44, fx2, fy2, DARK);
    }
    count++;
  }
  if (!pos.length) { window.__cityCycle = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityCycle = count;
}

function makeThelaCarts() {
  // Phase 3 depth: street vendor carts (thelas) - a four-wheel wooden cart with
  // a tiered umbrella canopy, fruit and snack crates on the counter. Anchored to
  // mapped hospitals (fruit carts for waiting families) and bus stops (snack
  // carts for commuters); placement is a visual choice, not a survey.
  const spots = [];
  for (const p of DATA.pois) if (p[1] === 'hospital') spots.push([p[2], p[3], 'h']);
  for (const p of (DATA.pois2 || [])) if (p[1] === 'hospital') spots.push([p[2], p[3], 'h']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const p = makePath(f); if (p.len >= 40) paths.push(p); }
  const r = rng(127), o = {}, pos = [], col = [], nrm = [];
  const WOOD = [0.45, 0.32, 0.18], TOPC = [0.55, 0.5, 0.45], WHEEL = [0.15, 0.15, 0.16], POLE = [0.2, 0.2, 0.22], CRATE = [0.6, 0.45, 0.3];
  const CAN = [[0.9, 0.3, 0.25], [0.15, 0.5, 0.75], [0.95, 0.65, 0.15], [0.2, 0.55, 0.3], [0.8, 0.25, 0.5]];
  const FRUIT = [[0.9, 0.5, 0.1], [0.85, 0.2, 0.15], [0.3, 0.6, 0.2]];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 46) break;
    if (kind === 'h' && r() >= 0.55) continue;
    const reach = kind === 'h' ? 140 : 70;
    const cands = [];
    for (const p of paths) {
      for (let s2 = 0; s2 < p.len; s2 += 12) {
        sampleAt(p, s2, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const x = c[0] + nx * side * 5.2, y = c[1] + ny * side * 5.2;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 16)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry2 = hx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    const can = CAN[(r() * CAN.length) | 0];
    // four wheels + chassis
    for (const wl of [-0.5, 0.5]) for (const wf of [-0.32, 0.32])
      vbox(pos, col, nrm, x + rx * wl + hx * wf, gY + 0.3, -(y + ry2 * wl + hy * wf), 0.06, 0.6, 0.6, hx, hy, WHEEL);
    vbox(pos, col, nrm, x, gY + 0.34, -y, 1.25, 0.08, 1.0, hx, hy, WOOD);
    // cart body + counter top
    vbox(pos, col, nrm, x, gY + 0.62, -y, 1.5, 0.5, 1.0, hx, hy, WOOD);
    vbox(pos, col, nrm, x, gY + 0.92, -y, 1.62, 0.07, 1.1, hx, hy, TOPC);
    // side rail on the back edge
    vbox(pos, col, nrm, x - hx * 0.45, gY + 1.05, -(y - hy * 0.45), 0.05, 0.18, 1.0, hx, hy, WOOD);
    // goods on the counter: crates and fruit piles
    vbox(pos, col, nrm, x + rx * 0.45 + hx * 0.1, gY + 1.08, -(y + ry2 * 0.45 + hy * 0.1), 0.4, 0.24, 0.32, hx, hy, CRATE);
    vbox(pos, col, nrm, x - rx * 0.4 + hx * 0.05, gY + 1.08, -(y - ry2 * 0.4 + hy * 0.05), 0.44, 0.22, 0.34, hx, hy, CRATE);
    const fc = FRUIT[(r() * FRUIT.length) | 0];
    vbox(pos, col, nrm, x + hx * 0.25, gY + 1.05, -(y + hy * 0.25), 0.5, 0.12, 0.5, hx, hy, fc);
    vbox(pos, col, nrm, x - hx * 0.25 - rx * 0.35, gY + 1.05, -(y - hy * 0.25 - ry2 * 0.35), 0.36, 0.12, 0.36, hx, hy, FRUIT[(r() * FRUIT.length) | 0]);
    // umbrella: pole + tiered flat canopy
    vbox(pos, col, nrm, x, gY + 1.45, -y, 0.07, 1.1, 0.07, hx, hy, POLE);
    vbox(pos, col, nrm, x, gY + 2.02, -y, 2.1, 0.09, 2.1, hx, hy, can);
    vbox(pos, col, nrm, x, gY + 2.16, -y, 1.3, 0.08, 1.3, hx, hy, can);
    count++;
  }
  if (!pos.length) { window.__cityThela = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityThela = count;
}

function makeParking() {
  const names = ['Bhayandar', 'Mira Road', 'Mira Road Station East'];
  const spots = DATA.pois.filter((p) => names.includes(p[0]) && p[1] === 'station');
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const pp = makePath(f); if (pp.len >= 60) paths.push({ p: pp, k }); }
  const r = rng(777), o = {}, pos = [], col = [], nrm = [];
  const BODY = [[0.72, 0.22, 0.18], [0.93, 0.91, 0.88], [0.15, 0.16, 0.17], [0.17, 0.37, 0.56], [0.25, 0.45, 0.22]];
  const DARK = [0.15, 0.16, 0.17], TIRE = [0.1, 0.1, 0.12];
  const put = (x, y, zoff, cy, sx, sy, sz, dx, dy, c) => vbox(pos, col, nrm, x + dx * zoff, cy, -(y + dy * zoff), sx, sy, sz, dx, dy, c);
  let vi = 0;
  for (const [, , sx, sy] of spots) {
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 10) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 220) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    const side = r() < 0.5 ? 1 : -1;
    let n = Math.min(12, 8 + ((r() * 5) | 0));
    let last = null;
    for (const c of cands) {
      if (n <= 0) break;
      if (last && Math.hypot(c[0] - last[0], c[1] - last[1]) < 2.4) continue;
      last = c;
      const off = c[5] / 2 + 1.1;
      const x = c[0] + (-c[3]) * side * off, y = c[1] + c[2] * side * off;
      let dx = c[2], dy = c[3];
      if (r() < 0.5) { dx = -dx; dy = -dy; }
      const body = BODY[(vi++) % BODY.length];
      if (r() < 0.7) { // scooter: body slab, front apron, seat, handlebar, two tires
        put(x, y, 0, 0.45, 0.40, 0.50, 1.30, dx, dy, body);
        put(x, y, 0.55, 0.78, 0.34, 0.52, 0.26, dx, dy, body);
        put(x, y, -0.35, 0.86, 0.30, 0.13, 0.55, dx, dy, DARK);
        put(x, y, 0.72, 0.96, 0.56, 0.05, 0.06, dx, dy, DARK);
        put(x, y, 0.55, 0.19, 0.09, 0.34, 0.34, dx, dy, TIRE);
        put(x, y, -0.55, 0.19, 0.09, 0.34, 0.34, dx, dy, TIRE);
      } else { // bicycle: two spoked-card wheels, frame bar, saddle, handlebar
        put(x, y, 0.5, 0.30, 0.05, 0.56, 0.56, dx, dy, TIRE);
        put(x, y, -0.5, 0.30, 0.05, 0.56, 0.56, dx, dy, TIRE);
        put(x, y, 0, 0.52, 0.06, 0.06, 0.92, dx, dy, body);
        put(x, y, -0.15, 0.84, 0.09, 0.08, 0.26, dx, dy, DARK);
        put(x, y, 0.56, 0.92, 0.48, 0.05, 0.05, dx, dy, DARK);
      }
      n--;
    }
  }
  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
}

function makeMarketParking() {
  // Phase 3 depth: parked two-wheelers (scooters, a few bicycles) along the
  // kerb near marketplaces, malls, cinemas and bus stops - the everyday
  // Bhayander street edge. Same silhouettes as makeParking; placement is a
  // visual choice, not a survey.
  const spots = [];
  const KINDS = ['marketplace', 'mall', 'cinema', 'supermarket'];
  for (const p of DATA.pois) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(129), o = {}, pos = [], col = [], nrm = [];
  const BODY = [[0.72, 0.22, 0.18], [0.93, 0.91, 0.88], [0.15, 0.16, 0.17], [0.17, 0.37, 0.56], [0.25, 0.45, 0.22], [0.55, 0.55, 0.58], [0.85, 0.55, 0.1]];
  const DARK = [0.15, 0.16, 0.17], TIRE = [0.1, 0.1, 0.12];
  const put = (x, y, zoff, cy, sx, sy, sz, dx, dy, c) => vbox(pos, col, nrm, x + dx * zoff, cy, -(y + dy * zoff), sx, sy, sz, dx, dy, c);
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 40) break;
    if (kind === 'm' && r() >= 0.5) continue;
    const reach = kind === 'm' ? 130 : 70;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.0;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 24)) continue;
    placed.push([x, y]);
    let dx = c[2], dy = c[3];
    if (r() < 0.5) { dx = -dx; dy = -dy; }
    const rx = -dy, ry2 = dx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    const n = 3 + ((r() * 5) | 0);
    for (let i = 0; i < n; i++) {
      const lat = (i - (n - 1) / 2) * 0.85 + (r() - 0.5) * 0.1;
      const cxx = x + rx * lat, cyy = y + ry2 * lat;
      const body = BODY[(r() * BODY.length) | 0];
      if (r() < 0.85) { // scooter: body slab, front apron, seat, handlebar, two tires
        put(cxx, cyy, 0, gY + 0.45, 0.40, 0.50, 1.30, dx, dy, body);
        put(cxx, cyy, 0.55, gY + 0.78, 0.34, 0.52, 0.26, dx, dy, body);
        put(cxx, cyy, -0.35, gY + 0.86, 0.30, 0.13, 0.55, dx, dy, DARK);
        put(cxx, cyy, 0.72, gY + 0.96, 0.56, 0.05, 0.06, dx, dy, DARK);
        put(cxx, cyy, 0.55, gY + 0.19, 0.09, 0.34, 0.34, dx, dy, TIRE);
        put(cxx, cyy, -0.55, gY + 0.19, 0.09, 0.34, 0.34, dx, dy, TIRE);
      } else { // bicycle: two wheels, frame bar, saddle, handlebar
        put(cxx, cyy, 0.5, gY + 0.30, 0.05, 0.56, 0.56, dx, dy, TIRE);
        put(cxx, cyy, -0.5, gY + 0.30, 0.05, 0.56, 0.56, dx, dy, TIRE);
        put(cxx, cyy, 0, gY + 0.52, 0.06, 0.06, 0.92, dx, dy, body);
        put(cxx, cyy, -0.15, gY + 0.84, 0.09, 0.08, 0.26, dx, dy, DARK);
        put(cxx, cyy, 0.56, gY + 0.92, 0.48, 0.05, 0.05, dx, dy, DARK);
      }
      count++;
    }
  }
  if (!pos.length) { window.__cityMkPark = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityMkPark = count;
}

function makeGuardrails() {
  // Phase 3 depth: pedestrian guardrail segments - the classic white/green
  // Mumbai kerb railings (posts + two horizontal bars) along major roads
  // outside schools, hospitals and bus stops. Placement is a visual choice,
  // not a survey of real fencing.
  const spots = [];
  for (const p of (DATA.pois2 || [])) if (p[1] === 'school' || p[1] === 'college') spots.push([p[2], p[3], 's']);
  for (const p of DATA.pois) if (p[1] === 'hospital') spots.push([p[2], p[3], 'h']);
  for (const p of (DATA.pois2 || [])) if (p[1] === 'hospital') spots.push([p[2], p[3], 'h']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const pp = makePath(f); if (pp.len >= 50) paths.push({ p: pp, k }); }
  const r = rng(131), o = {}, pos = [], col = [], nrm = [];
  const WHITE = [0.88, 0.88, 0.85], GREEN = [0.22, 0.45, 0.26], PAINT = [0.92, 0.78, 0.18];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 55) break;
    const take = kind === 'b' ? 0.3 : kind === 'h' ? 0.5 : 0.4;
    if (r() >= take) continue;
    const reach = kind === 'b' ? 70 : 150;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 10) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 0.9;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 30)) continue;
    placed.push([x, y]);
    const dx = c[2], dy = c[3]; // run along the road
    const rx = -dy, ry = dx; // lateral direction toward the road
    const gY = TERR ? terrainHAt(x, y) : 0;
    const ccol = r() < 0.7 ? WHITE : (r() < 0.6 ? GREEN : PAINT);
    const seg = 14 + ((r() * 9) | 0); // railing length in metres, 14-22
    const nPosts = Math.floor(seg / 1.6);
    for (let i = 0; i <= nPosts; i++) {
      const t = (i - nPosts / 2) * 1.6;
      const px2 = x + dx * t, py2 = y + dy * t;
      const pY = TERR ? terrainHAt(px2, py2) : gY;
      vbox(pos, col, nrm, px2, pY + 0.5, -py2, 0.09, 1.0, 0.09, dx, dy, ccol);
    }
    for (const h of [0.55, 0.95]) {
      const midX = x, midY = y;
      const mY = TERR ? terrainHAt(midX, midY) : gY;
      vbox(pos, col, nrm, midX, mY + h, -midY, 0.05, 0.07, seg, dx, dy, ccol);
    }
    count++;
  }
  if (!pos.length) { window.__cityRail = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityRail = count;
}

function makeHandcarts() {
  // Phase 3 depth: wooden handcarts (haath-gaadi) - two big wheels, a plank
  // deck with side rails and angled handles, sacks or crates stacked on some.
  // Parked at the kerb near marketplaces and bus stops. Placement is a visual
  // choice, not a survey.
  const spots = [];
  const KINDS = ['marketplace', 'supermarket', 'mall'];
  for (const p of DATA.pois) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(133), o = {}, pos = [], col = [], nrm = [];
  const WOOD = [0.48, 0.34, 0.19], DARKWOOD = [0.3, 0.21, 0.12], TIRE = [0.13, 0.13, 0.15], HUB = [0.35, 0.35, 0.38];
  const SACK = [0.62, 0.52, 0.35], SACK2 = [0.55, 0.3, 0.2], CRATE = [0.55, 0.42, 0.26];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 40) break;
    if (kind === 'm' && r() >= 0.45) continue;
    const reach = kind === 'm' ? 120 : 65;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.1;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 20)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry = hx; // lateral
    const gY = TERR ? terrainHAt(x, y) : 0;
    // two big wheels on the axle line
    for (const s of [-1, 1]) {
      vbox(pos, col, nrm, x + rx * s * 0.52, gY + 0.34, -(y + ry * s * 0.52), 0.09, 0.68, 0.68, hx, hy, TIRE);
      vbox(pos, col, nrm, x + rx * s * 0.52, gY + 0.34, -(y + ry * s * 0.52), 0.12, 0.14, 0.14, hx, hy, HUB);
    }
    vbox(pos, col, nrm, x, gY + 0.34, -y, 1.14, 0.09, 0.09, hx, hy, TIRE); // axle
    // deck + side rails
    vbox(pos, col, nrm, x, gY + 0.64, -y, 1.0, 0.08, 1.55, hx, hy, WOOD);
    for (const s of [-1, 1]) vbox(pos, col, nrm, x + rx * s * 0.5, gY + 0.76, -(y + ry * s * 0.5), 0.06, 0.1, 1.5, hx, hy, DARKWOOD);
    // two angled handles reaching back onto the kerb
    for (const s of [-1, 1]) vbox(pos, col, nrm, x - hx * 0.6 + rx * s * 0.4, gY + 0.82, -(y - hy * 0.6 + ry * s * 0.4), 0.05, 0.05, 0.75, hx, hy, WOOD);
    // cargo: sacks or crates on some carts
    const load = r();
    if (load < 0.4) {
      vbox(pos, col, nrm, x, gY + 0.9, -y, 0.55, 0.34, 0.5, hx, hy, SACK);
      vbox(pos, col, nrm, x, gY + 1.16, -y, 0.4, 0.22, 0.4, hx, hy, SACK2);
    } else if (load < 0.7) {
      vbox(pos, col, nrm, x, gY + 0.92, -y, 0.6, 0.36, 0.45, hx, hy, CRATE);
      vbox(pos, col, nrm, x + rx * 0.1, gY + 1.2, -(y + ry * 0.1), 0.45, 0.28, 0.4, hx, hy, SACK);
    }
    count++;
  }
  if (!pos.length) { window.__cityHcart = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityHcart = count;
}

function makePhoneBooths() {
  // Phase 3 depth: telephone / PCO booths - the glass-and-frame call box every
  // Indian market street once ran on: dark red frame, glass panels, yellow
  // band, flat roof slab, handset unit on the back wall. No signage text.
  // Anchored to mapped POIs and bus stops; sizes and shares are visual choices.
  const spots = [];
  const KINDS = ['marketplace', 'supermarket', 'mall'];
  for (const p of DATA.pois) if (KINDS.includes(p[1]) || p[1] === 'hospital') spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1]) || p[1] === 'hospital') spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(135), o = {}, pos = [], col = [], nrm = [];
  const FRAME = [0.55, 0.16, 0.13], GLASS = [0.55, 0.66, 0.68], BAND = [0.9, 0.72, 0.15], ROOF = [0.32, 0.2, 0.17], UNIT = [0.22, 0.22, 0.24];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 40) break;
    if (kind === 'm' && r() >= 0.4) continue;
    const reach = kind === 'm' ? 130 : 65;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.0;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 25)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry = hx; // lateral
    const gY = TERR ? terrainHAt(x, y) : 0;
    // floor slab
    vbox(pos, col, nrm, x, gY + 0.05, -y, 1.0, 0.1, 1.0, hx, hy, ROOF);
    // four corner posts (back pair taller -> flat roof with a slight pitch)
    for (const a of [-0.42, 0.42]) {
      for (const b of [-0.42, 0.42]) {
        vbox(pos, col, nrm, x + hx * b + rx * a, gY + 1.05, -(y + hy * b + ry * a), 0.1, 2.1, 0.1, hx, hy, FRAME);
      }
    }
    // glass panels: both sides + back, front open toward the road
    vbox(pos, col, nrm, x + rx * 0.42, gY + 1.05, -y, 0.05, 1.7, 0.9, hx, hy, GLASS);
    vbox(pos, col, nrm, x - rx * 0.42, gY + 1.05, -y, 0.05, 1.7, 0.9, hx, hy, GLASS);
    vbox(pos, col, nrm, x + hx * 0.42, gY + 1.05, -(y + hy * 0.42), 0.95, 1.7, 0.05, hx, hy, GLASS);
    // yellow band under the roof on the two sides
    vbox(pos, col, nrm, x + rx * 0.44, gY + 1.95, -y, 0.06, 0.2, 0.9, hx, hy, BAND);
    vbox(pos, col, nrm, x - rx * 0.44, gY + 1.95, -y, 0.06, 0.2, 0.9, hx, hy, BAND);
    // flat roof slab + phone unit on the back wall
    vbox(pos, col, nrm, x, gY + 2.2, -y, 1.2, 0.1, 1.2, hx, hy, ROOF);
    vbox(pos, col, nrm, x + hx * 0.3, gY + 1.15, -(y + hy * 0.3), 0.34, 0.42, 0.16, hx, hy, UNIT);
    count++;
  }
  if (!pos.length) { window.__cityPco = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityPco = count;
}

function makeRoadSigns() {
  // Phase 3 depth: generic road signage, shapes only (no text):
  //  - red octagonal stop boards on a pole at every level-crossing approach,
  //  - warning triangles (stacked-box silhouette) on poles near schools,
  //    colleges and hospitals,
  //  - chevron boards on the outside of sharp bends on k<=3 roads.
  // Left side of travel for every approach (India drives on the left).
  const r = rng(137), o = {}, pos = [], col = [], nrm = [];
  const RED = [0.72, 0.14, 0.13], WHITE = [0.92, 0.92, 0.9], YELLOW = [0.93, 0.74, 0.14], DARK = [0.16, 0.16, 0.17], GRAY = [0.55, 0.56, 0.58];
  const hAt = TERR ? terrainHAt : null;
  const placed = [];
  const free = (x, y, d) => !placed.some(([px, py]) => Math.hypot(px - x, py - y) < d);
  // sign helper: pole + plate + inner plate, plate facing along (ax, ay)
  function sign(x, y, ax, ay, w0, w1, kind) {
    if (!free(x, y, 14)) return;
    placed.push([x, y]);
    const gY = hAt ? hAt(x, y) : 0;
    const nx = -ay, ny = ax; // lateral axis (width direction of the plate)
    vbox(pos, col, nrm, x, gY + 1.25, -y, 0.12, 2.5, 0.12, nx, ny, GRAY);
    if (kind === 'stop') {
      // octagonal silhouette approximated: wide plate + clipped corners, red with white core
      vbox(pos, col, nrm, x, gY + 2.25, -y, w0, 0.62, 0.06, nx, ny, RED);
      vbox(pos, col, nrm, x, gY + 2.25, -y, w1, 0.4, 0.075, nx, ny, WHITE);
    } else if (kind === 'warn') {
      // triangle via stacked boxes, yellow with dark rim
      vbox(pos, col, nrm, x, gY + 2.6, -y, w0, 0.09, 0.06, nx, ny, DARK);
      vbox(pos, col, nrm, x, gY + 2.45, -y, w0 * 0.72, 0.11, 0.075, nx, ny, YELLOW);
      vbox(pos, col, nrm, x, gY + 2.32, -y, w0 * 0.44, 0.12, 0.075, nx, ny, YELLOW);
      vbox(pos, col, nrm, x, gY + 2.19, -y, w0 * 0.16, 0.12, 0.075, nx, ny, YELLOW);
    } else {
      // chevron: yellow plate with two dark bars angled in sequence
      vbox(pos, col, nrm, x, gY + 2.2, -y, w0, 0.55, 0.06, nx, ny, YELLOW);
      vbox(pos, col, nrm, x + nx * w0 * 0.16, gY + 2.2, -y, w0 * 0.5, 0.14, 0.08, nx, ny, DARK);
      vbox(pos, col, nrm, x - nx * w0 * 0.18, gY + 2.28, -y, w0 * 0.5, 0.14, 0.08, nx, ny, DARK);
    }
  }
  // 1. level-crossing approach stop boards, 20 m out, left side of travel
  for (const [x, y, ra, oa, cls, roadW] of XINGS) {
    const dx = Math.cos(oa), dy = Math.sin(oa);
    const nx = -dy, ny = dx;
    const off = (roadW || 6) / 2 + 1.2;
    for (const s of [1, -1]) {
      // travel direction toward the crossing is -s*(dx,dy); its left normal is (nx,ny)*s
      const bx = x + dx * s * 20 + nx * s * off, by = y + dy * s * 20 + ny * s * off;
      sign(bx, by, -dx * s, -dy * s, 0.85, 0.5, 'stop');
    }
  }
  // 2. warning triangles near schools, colleges and hospitals
  const warns = [];
  for (const p of DATA.pois2 || []) if (p[1] === 'school' || p[1] === 'college') warns.push([p[2], p[3]]);
  for (const p of DATA.pois) if (p[1] === 'hospital') warns.push([p[2], p[3]]);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  for (const [wx, wy] of warns) {
    let best = null;
    for (const { p } of paths) {
      for (let st = 0; st < p.len; st += 15) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - wx, o.y - wy);
        if (d < 120 && (!best || d < best.d)) best = { x: o.x, y: o.y, dx: o.dx, dy: o.dy, d, w: ROAD_W[p.k] };
      }
    }
    if (!best) continue;
    const nx = -best.dy, ny = best.dx;
    const off = (best.w || 6) / 2 + 1.2;
    sign(best.x + nx * off, best.y + ny * off, best.dx, best.dy, 0.8, 0, 'warn');
  }
  // 3. chevron boards on the outside of sharp bends (heading change > 0.35 rad)
  let bends = 0;
  for (const { p, k } of paths) {
    if (bends >= 14) break;
    let pdx = p.dx, pdy = p.dy;
    for (let st = 18; st < p.len - 18; st += 12) {
      sampleAt(p, st, o);
      if (Math.abs(Math.atan2(o.dy, o.dx) - Math.atan2(pdy, pdx)) > 0.35) {
        const nx = -o.dy, ny = o.dx;
        const turn = Math.atan2(o.dy, o.dx) > Math.atan2(pdy, pdx) ? 1 : -1;
        const off = (ROAD_W[k] || 6) / 2 + 1.2;
        sign(o.x + nx * turn * off, o.y + ny * turn * off, -o.dx, -o.dy, 0.9, 0, 'chev');
        bends++;
        pdx = o.dx; pdy = o.dy;
        if (bends >= 14) break;
      } else { pdx = o.dx; pdy = o.dy; }
    }
  }
  if (!pos.length) { window.__citySigns = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__citySigns = placed.length;
}

function makeNewsStands() {
  // Phase 3 depth: roadside newspaper stands - four posts, blue tarpaulin
  // roof, wooden deck with bundled stacks of paper in rows. No text.
  // Anchored to market POIs and bus stops; sizes and shares are visual choices.
  const spots = [];
  const KINDS = ['marketplace', 'supermarket', 'mall'];
  for (const p of DATA.pois) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(139), o = {}, pos = [], col = [], nrm = [];
  const TARP = [0.16, 0.3, 0.48], POST = [0.4, 0.28, 0.18], DECK = [0.55, 0.4, 0.25], PAPER = [0.88, 0.86, 0.8], BAND = [0.25, 0.25, 0.28];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 36) break;
    if (kind === 'm' && r() >= 0.45) continue;
    const reach = kind === 'm' ? 130 : 60;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.0;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 22)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side; // face the road
    const rx = -hy, ry = hx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    // four posts + tarpaulin roof slab
    for (const a of [-0.9, 0.9]) {
      for (const b of [-0.55, 0.55]) {
        vbox(pos, col, nrm, x + hx * b + rx * a, gY + 1.05, -(y + hy * b + ry * a), 0.08, 2.1, 0.08, hx, hy, POST);
      }
    }
    vbox(pos, col, nrm, x, gY + 2.15, -y, 2.0, 0.07, 1.3, hx, hy, TARP);
    // wooden deck counter at 0.9 m
    vbox(pos, col, nrm, x, gY + 0.9, -y, 2.0, 0.06, 1.0, hx, hy, DECK);
    // front skirt so the counter looks solid
    vbox(pos, col, nrm, x + hx * 0.5, gY + 0.45, -(y + hy * 0.5), 0.05, 0.85, 0.95, hx, hy, DECK);
    // paper bundle rows on the deck: 3 rows along the table, each a flat
    // light slab with a dark band; 2-3 bundles per row
    for (let row = 0; row < 3; row++) {
      const nB = 2 + (r() * 2 | 0);
      for (let bI = 0; bI < nB; bI++) {
        const lx = (bI - (nB - 1) / 2) * 0.28;
        const hgt = 0.1 + r() * 0.14;
        vbox(pos, col, nrm, x + hx * (-0.35 + row * 0.35) + rx * lx, gY + 0.93 + hgt / 2, -(y + hy * (-0.35 + row * 0.35) + ry * lx), 0.22, hgt, 0.3, hx, hy, PAPER);
        vbox(pos, col, nrm, x + hx * (-0.35 + row * 0.35) + rx * lx, gY + 0.93 + hgt * 0.75, -(y + hy * (-0.35 + row * 0.35) + ry * lx), 0.23, hgt * 0.22, 0.31, hx, hy, BAND);
      }
    }
    // a taller pile on the counter corner
    if (r() < 0.6) {
      vbox(pos, col, nrm, x - hx * 0.65 + rx * 0.6, gY + 1.12, -(y - hy * 0.65 + ry * 0.6), 0.3, 0.42, 0.36, hx, hy, PAPER);
    }
    count++;
  }
  if (!pos.length) { window.__cityNews = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityNews = count;
}

function makePostBoxes() {
  // Phase 3 depth: red pillar post boxes near markets, hospitals and bus
  // stops - rounded silhouette built from stacked boxes: dark plinth, red
  // body, cap on top, dark slot band on the front face. No text.
  const spots = [];
  const KINDS = ['marketplace', 'supermarket', 'mall'];
  for (const p of DATA.pois) if (KINDS.includes(p[1]) || p[1] === 'hospital') spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1]) || p[1] === 'hospital') spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(141), o = {}, pos = [], col = [], nrm = [];
  const RED = [0.72, 0.12, 0.12], DARK = [0.18, 0.16, 0.16], CAP = [0.62, 0.14, 0.13];
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 30) break;
    if (kind === 'm' && r() >= 0.3) continue;
    const reach = kind === 'm' ? 120 : 60;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 0.8;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 24)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side;
    const gY = TERR ? terrainHAt(x, y) : 0;
    // plinth, body (two stacked boxes to suggest a rounded pillar), cap, slot band
    vbox(pos, col, nrm, x, gY + 0.08, -y, 0.7, 0.16, 0.7, hx, hy, DARK);
    vbox(pos, col, nrm, x, gY + 0.6, -y, 0.52, 0.9, 0.52, hx, hy, RED);
    vbox(pos, col, nrm, x, gY + 1.22, -y, 0.44, 0.36, 0.44, hx, hy, RED);
    vbox(pos, col, nrm, x, gY + 1.46, -y, 0.56, 0.14, 0.56, hx, hy, CAP);
    // dark mail slot on the road-facing face, just under the cap
    vbox(pos, col, nrm, x + hx * 0.2, gY + 1.28, -(y + hy * 0.2), 0.05, 0.05, 0.3, hx, hy, DARK);
    count++;
  }
  if (!pos.length) { window.__cityPost = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityPost = count;
}

function makeCones() {
  // Phase 3 depth: orange traffic cones on the ground beside buildings under
  // construction - base plate + tapering stacked body with a white band,
  // lined up along the longest facade a little way out from the scaffold
  // line. Pure shapes, no text.
  const r = rng(143), o = {}, pos = [], col = [], nrm = [];
  const ORANGE = [0.95, 0.45, 0.08], WHITE = [0.92, 0.92, 0.9];
  const cell = new Map();
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const p = makePath(f);
    for (let s2 = 0; s2 < p.len; s2 += 10) { sampleAt(p, s2, o); const key = Math.floor(o.x / 20) + ',' + Math.floor(o.y / 20); let arr = cell.get(key); if (!arr) { arr = []; cell.set(key, arr); } arr.push([o.x, o.y]); } }
  const nearRoad = (x, y, rad) => { const cx = Math.floor(x / 20), cy = Math.floor(y / 20), N = Math.ceil(rad / 20), r2 = rad * rad;
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const arr = cell.get((cx + i) + ',' + (cy + j)); if (arr) for (const [rx, ry] of arr) { const dx = rx - x, dy = ry - y; if (dx * dx + dy * dy < r2) return true; } } return false; };
  let cones = 0;
  for (const b of DATA.b) {
    if (cones >= 90) break;
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (b[3] !== 4 || h < 5 || h > 18 || a < 90) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 3) continue;
    if (r() >= 0.03) continue;
    if (!nearRoad(ip.x, ip.y, 80)) continue;
    let best = null;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n;
      const L = Math.hypot(f[j * 2] - f[i * 2], f[j * 2 + 1] - f[i * 2 + 1]);
      if (!best || L > best.L) best = { x0: f[i * 2], y0: f[i * 2 + 1], x1: f[j * 2], y1: f[j * 2 + 1], L }; }
    if (!best || best.L < 8) continue;
    const ex = (best.x1 - best.x0) / best.L, ey = (best.y1 - best.y0) / best.L;
    let nx = ey, ny = -ex;
    const mx = (best.x0 + best.x1) / 2, my = (best.y0 + best.y1) / 2;
    if (nx * (mx - ip.x) + ny * (my - ip.y) < 0) { nx = -nx; ny = -ny; }
    const gY = TERR ? terrainHAt(mx, my) : 0;
    // 3 cones in a short line along the facade, further out than the scaffold
    const nC = 3, OFF = 1.6;
    const t0 = 0.3 + r() * 0.3;
    for (let i = 0; i < nC && cones < 90; i++) {
      const t = Math.min(0.95, t0 + i * 0.08);
      const wx = best.x0 + (best.x1 - best.x0) * t + nx * OFF, wy = best.y0 + (best.y1 - best.y0) * t + ny * OFF;
      vbox(pos, col, nrm, wx, gY + 0.03, -wy, 0.5, 0.06, 0.5, ex, ey, ORANGE);
      vbox(pos, col, nrm, wx, gY + 0.18, -wy, 0.3, 0.3, 0.3, ex, ey, ORANGE);
      vbox(pos, col, nrm, wx, gY + 0.42, -wy, 0.22, 0.1, 0.22, ex, ey, WHITE);
      vbox(pos, col, nrm, wx, gY + 0.55, -wy, 0.16, 0.2, 0.16, ex, ey, ORANGE);
      vbox(pos, col, nrm, wx, gY + 0.68, -wy, 0.07, 0.08, 0.07, ex, ey, ORANGE);
      cones++;
    }
  }
  if (!pos.length) { window.__cityCones = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityCones = cones;
}

function makeWaterTanks() {
  // Phase 3 depth: plastic water tanks on flat building roofs - the black
  // round Sintex-style tanks every Bhayander rooftop carries. Rounded body
  // approximated with stacked boxes: wide base, body, shoulder, lid. No text.
  const r = rng(145), pos = [], col = [], nrm = [];
  const TANK = [0.08, 0.1, 0.12], LID = [0.16, 0.18, 0.2];
  let tanks = 0;
  for (const b of DATA.b) {
    if (tanks >= 80) break;
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (b[3] === 4 || h < 5 || a < 60) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 2) continue;
    if (r() >= 0.06) continue;
    const gY = TERR ? terrainHAt(ip.x, ip.y) : 0;
    const top = gY + h;
    const nT = r() < 0.25 ? 2 : 1;
    for (let i = 0; i < nT; i++) {
      const tx = ip.x + 2.2 * (i === 0 ? 1 : -0.8), ty = ip.y + (i === 0 ? 1.4 : -1.2);
      vbox(pos, col, nrm, tx, top + 0.06, -ty, 0.78, 0.12, 0.78, 1, 0, TANK);
      vbox(pos, col, nrm, tx, top + 0.4, -ty, 0.66, 0.56, 0.66, 1, 0, TANK);
      vbox(pos, col, nrm, tx, top + 0.82, -ty, 0.56, 0.28, 0.56, 1, 0, TANK);
      vbox(pos, col, nrm, tx, top + 1.0, -ty, 0.72, 0.1, 0.72, 1, 0, LID);
      tanks++;
    }
  }
  if (!pos.length) { window.__cityTanks = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityTanks = tanks;
}

function makeDustbins() {
  // Phase 3 depth: municipal dustbins beside markets, hospitals and bus
  // stops - green or blue stacked-box bins with a lighter lid, in small
  // clusters on the kerb. No text.
  const spots = [];
  const KINDS = ['marketplace', 'supermarket', 'mall', 'hospital', 'school', 'bus_station'];
  for (const p of DATA.pois) if (KINDS.includes(p[1])) spots.push([p[2], p[3]]);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1])) spots.push([p[2], p[3]]);
  for (const [x, y] of BUSSTOPS) spots.push([x, y]);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(147), o = {}, pos = [], col = [], nrm = [];
  const GREEN = [0.16, 0.42, 0.2], BLUE = [0.16, 0.3, 0.5], LID = [0.75, 0.76, 0.74], DARK = [0.2, 0.2, 0.2];
  const placed = [];
  let count = 0;
  for (const [sx, sy] of spots) {
    if (count >= 40) break;
    if (r() >= 0.35) continue;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < 100) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.0;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 20)) continue;
    placed.push([x, y]);
    const hx = -nx * side, hy = -ny * side;
    const gY = TERR ? terrainHAt(x, y) : 0;
    const BIN = r() < 0.6 ? GREEN : BLUE;
    // cluster of 2-3 bins: dark kerb base, stacked body, shoulder, lighter lid
    const nB = 2 + (r() < 0.4 ? 1 : 0);
    for (let i = 0; i < nB; i++) {
      const bx = x + hx * i * 1.1, by = y + hy * i * 1.1;
      vbox(pos, col, nrm, bx, gY + 0.05, -by, 0.8, 0.1, 0.8, hx, hy, DARK);
      vbox(pos, col, nrm, bx, gY + 0.45, -by, 0.66, 0.7, 0.66, hx, hy, BIN);
      vbox(pos, col, nrm, bx, gY + 0.84, -by, 0.56, 0.14, 0.56, hx, hy, BIN);
      vbox(pos, col, nrm, bx, gY + 0.95, -by, 0.74, 0.08, 0.74, hx, hy, LID);
    }
    count++;
  }
  if (!pos.length) { window.__cityDustbins = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityDustbins = count;
}

function makeTrafficSignals() {
  // Phase 3 depth: traffic signal poles along the main roads - grey post with
  // a horizontal arm reaching over the carriageway and a three-light housing
  // facing back up the road. Static props for now (Phase 2 adds junction
  // behaviour); spacing and side are visual choices, not a survey. No text.
  const r = rng(149), o = {}, pos = [], col = [], nrm = [];
  // dedupe against the living city's animated junction signals: never place a
  // static pole within 30 m of a junction signal, so the same crossing never
  // carries two signal heads side by side
  const JP = (typeof livingCity !== 'undefined' && livingCity && livingCity.junctionPts) ? livingCity.junctionPts() : [];
  const POLE = [0.32, 0.32, 0.34], ARM = [0.3, 0.3, 0.3], BOX = [0.14, 0.14, 0.15];
  const RED = [0.85, 0.12, 0.1], AMBER = [0.92, 0.6, 0.1], GREEN = [0.12, 0.62, 0.22];
  let count = 0;
  for (const [k, , f] of DATA.r) {
    if (k > 2 || count >= 40) continue;
    const p = makePath(f);
    if (p.len < 200) continue;
    const side = r() < 0.5 ? 1 : -1;
    for (let s = 120; s < p.len - 40 && count < 40; s += 140) {
      sampleAt(p, s, o);
      const nx = -o.dy, ny = o.dx;
      const x = o.x + nx * side * ((ROAD_W[k] || 6) / 2 + 1.2), y = o.y + ny * side * ((ROAD_W[k] || 6) / 2 + 1.2);
      let nearJunction = false;
      for (let ji = 0; ji < JP.length; ji++) { const dx2 = x - JP[ji].x, dy2 = y - JP[ji].y; if (dx2 * dx2 + dy2 * dy2 < 900) { nearJunction = true; break; } }
      if (nearJunction) continue;
      // facing back up the road: the housing's light face points toward
      // oncoming traffic travelling the direction we came from
      const hx = -o.dx, hy = -o.dy;
      const gY = TERR ? terrainHAt(x, y) : 0;
      vbox(pos, col, nrm, x, gY + 2.7, -y, 0.2, 5.4, 0.2, hx, hy, POLE);
      vbox(pos, col, nrm, x + o.dx * 1.8, gY + 5.1, -(y + o.dy * 1.8), 3.8, 0.12, 0.12, o.dx, o.dy, ARM);
      vbox(pos, col, nrm, x + o.dx * 3.5, gY + 4.45, -(y + o.dy * 3.5), 0.35, 1.25, 0.42, hx, hy, BOX);
      vbox(pos, col, nrm, x + o.dx * 3.28, gY + 4.85, -(y + o.dy * 3.28), 0.08, 0.3, 0.3, hx, hy, RED);
      vbox(pos, col, nrm, x + o.dx * 3.28, gY + 4.45, -(y + o.dy * 3.28), 0.08, 0.3, 0.3, hx, hy, AMBER);
      vbox(pos, col, nrm, x + o.dx * 3.28, gY + 4.05, -(y + o.dy * 3.28), 0.08, 0.3, 0.3, hx, hy, GREEN);
      count++;
    }
  }
  if (!pos.length) { window.__citySignal = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__citySignal = count;
}

function makeManholes() {
  // Phase 3 depth: RCC manhole covers mid-road and kerb drain-cover slabs along
  // the smaller roads - square slabs with a lighter inner panel, dark slit
  // strips on the drain covers. Generic street furniture, no text.
  const r = rng(151), o = {}, pos = [], col = [], nrm = [];
  const DARK = [0.2, 0.2, 0.21], PANEL = [0.32, 0.32, 0.33], SLAB = [0.5, 0.5, 0.49], SLIT = [0.15, 0.15, 0.16];
  let count = 0;
  for (const [k, , f] of DATA.r) {
    if (k > 3 || count >= 60) continue;
    const p = makePath(f);
    for (let s = 30; s < p.len - 30 && count < 60; s += 55) {
      if (r() > 0.45) continue;
      sampleAt(p, s, o);
      const nx = -o.dy, ny = o.dx;
      const halfW = (ROAD_W[k] || 5) / 2 - 1.2;
      if (halfW < 0.6) continue;
      const off = (r() * 2 - 1) * halfW;
      const x = o.x + nx * off, y = o.y + ny * off;
      const gY = TERR ? terrainHAt(x, y) : 0;
      vbox(pos, col, nrm, x, gY + 0.045, -y, 0.78, 0.05, 0.78, nx, ny, DARK);
      vbox(pos, col, nrm, x, gY + 0.062, -y, 0.52, 0.05, 0.52, nx, ny, PANEL);
      count++;
      if (r() < 0.25 && count < 60) {
        const kOff = halfW - 0.35;
        const kx = o.x + nx * kOff, ky = o.y + ny * kOff;
        const kY = TERR ? terrainHAt(kx, ky) : 0;
        vbox(pos, col, nrm, kx, kY + 0.04, -ky, 1.8, 0.05, 0.55, o.dx, o.dy, SLAB);
        vbox(pos, col, nrm, kx, kY + 0.055, -ky, 1.55, 0.03, 0.14, o.dx, o.dy, SLIT);
        vbox(pos, col, nrm, kx, kY + 0.055, -ky, 1.55, 0.03, 0.14, o.dx, o.dy, SLIT);
        count++;
      }
    }
  }
  if (!pos.length) { window.__cityManhole = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; scene.add(m);
  window.__cityManhole = count;
}

function makeCricket() {
  // Phase 3 depth: gully-cricket pitches inside the mapped parks - a worn tan
  // pitch strip with wooden stumps and bails at one or both ends, plus a
  // taped-ball looking dark sphere resting near the crease. Anchored to mapped
  // park POIs (nearby duplicates collapse into one park); take rate, yaw and
  // offsets are visual choices, not a survey. Positions stay clear of the
  // mapped roads. No text, no logos.
  const centers = [];
  for (const [, , sx, sy] of DATA.pois.filter((p) => p[1] === 'park')) {
    if (centers.some(([cx, cy]) => Math.hypot(cx - sx, cy - sy) < 60)) continue;
    centers.push([sx, sy]);
  }
  const r = rng(153), o = {}, pos = [], col = [], nrm = [];
  const TAN = [0.62, 0.52, 0.38], WOOD = [0.78, 0.66, 0.45], DARKWOOD = [0.45, 0.33, 0.2], BALL = [0.16, 0.17, 0.18];
  const roadPts = [];
  for (const [k, , f] of DATA.r) {
    if (k > 3) continue;
    const p = makePath(f);
    for (let s2 = 0; s2 < p.len; s2 += 6) { sampleAt(p, s2, o); roadPts.push([o.x, o.y]); }
  }
  const clear = (x, y, d) => roadPts.every(([rx, ry]) => Math.hypot(rx - x, ry - y) >= d);
  const hAt = (x, y) => (TERR && terrainHAt ? terrainHAt(x, y) : 0);
  let count = 0;
  for (const [sx, sy] of centers) {
    if (r() > 0.4 || count >= 14) continue;
    for (let t = 0; t < 8; t++) {
      const a = r() * 6.28, R = 6 + r() * 8;
      const px = sx + Math.cos(a) * R, py = sy + Math.sin(a) * R;
      if (!clear(px, py, 6.5)) continue;
      if (!clear(px + Math.cos(a) * 4, py + Math.sin(a) * 4, 6)) continue;
      const yaw = r() * 6.28, fx = Math.cos(yaw), fy = Math.sin(yaw), nx = -fy, ny = fx;
      const y0 = hAt(px, py);
      // worn pitch strip down the middle
      vbox(pos, col, nrm, px, y0 + 0.03, -py, 7, 0.04, 1.35, fx, fy, TAN);
      // stumps at both ends: three pale stumps + two dark bails each
      for (const endS of [1, -1]) {
        if (endS === -1 && r() < 0.45) continue;
        const ex = px + fx * endS * 3.3, ey = py + fy * endS * 3.3;
        for (const lo of [-0.1, 0, 0.1]) {
          const wx = ex + nx * lo, wy = ey + ny * lo;
          vbox(pos, col, nrm, wx, y0 + 0.38, -wy, 0.07, 0.76, 0.07, fx, fy, WOOD);
        }
        for (const bo of [-0.05, 0.05]) {
          const wx = ex + nx * bo, wy = ey + ny * bo;
          vbox(pos, col, nrm, wx, y0 + 0.79, -wy, 0.1, 0.03, 0.03, fx, fy, DARKWOOD);
        }
      }
      // taped ball resting a little off the pitch
      const bx = px + nx * (1.4 + r() * 0.8), by = py + ny * (1.4 + r() * 0.8);
      vbox(pos, col, nrm, bx, y0 + 0.075, -by, 0.15, 0.15, 0.15, fx, fy, BALL);
      count++;
      break;
    }
  }
  if (!pos.length) { window.__cityCricket = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityCricket = count;
}

function makeTransformers() {
  // Phase 3 depth: distribution transformers on street-light poles - the green
  // finned box with ceramic insulators and a cable stub that hangs at eye
  // height on utility poles across Bhayander. Attached to existing lightRows
  // poles (every 9th, capped), so no new poles appear and nothing needs its
  // own clearance check. Take pattern is a visual choice, not a survey.
  if (!lightRows.length) { window.__cityTrafo = 0; return; }
  const pos = [], col = [], nrm = [];
  const BODY = [0.42, 0.48, 0.4], FIN = [0.3, 0.36, 0.29], INS = [0.85, 0.8, 0.66], WIRE = [0.08, 0.08, 0.09];
  let count = 0;
  for (let i = 2; i < lightRows.length; i += 9) {
    if (count >= 26) break;
    const [ , , px, h, pz] = lightRows[i];
    const gY = TERR && terrainHAt ? terrainHAt(px, -pz) : 0;
    const cy = gY + Math.min(2.4, h * 0.34);
    const ax = Math.cos(i * 0.7), az = Math.sin(i * 0.7); // hang it beside the pole
    const bx = px + ax * 0.42, bz = pz + az * 0.42;
    vbox(pos, col, nrm, bx, cy, bz, 0.85, 1.05, 0.55, ax, az, BODY);
    for (let f2 = -1; f2 <= 1; f2++) {
      vbox(pos, col, nrm, bx + az * 0.3, cy + f2 * 0.3, bz - ax * 0.3, 0.06, 0.55, 0.06, ax, az, FIN);
      vbox(pos, col, nrm, bx - az * 0.3, cy + f2 * 0.3, bz + ax * 0.3, 0.06, 0.55, 0.06, ax, az, FIN);
    }
    for (const io of [-0.2, 0.2]) {
      vbox(pos, col, nrm, bx + ax * io, cy + 0.62, bz + az * io, 0.1, 0.22, 0.1, ax, az, INS);
    }
    vbox(pos, col, nrm, bx - ax * 0.3, cy + 0.5, bz - az * 0.3, 0.28, 0.1, 0.28, ax, az, WIRE);
    count++;
  }
  if (!pos.length) { window.__cityTrafo = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; scene.add(m); // with the light poles: no shadow cast
  window.__cityTrafo = count;
}

function makeClotheslines() {
  // Phase 3 depth: clotheslines with drying clothes strung off building
  // facades - a taut dark line 0.4 m off the wall with a row of hanging
  // garments below it, on the lower floors of mapped buildings. Anchored to
  // the same facade-edge math makeWindowLights uses (outward normal fixed for
  // either winding). Take rate, floor choice and garment colours are visual
  // choices, not a survey. No text, no logos.
  const r = rng(159), o = {};
  const pos = [], col = [], nrm = [];
  const LINE = [0.16, 0.17, 0.19];
  const CLOTH = [[0.9, 0.88, 0.8], [0.76, 0.8, 0.86], [0.82, 0.24, 0.2], [0.9, 0.55, 0.15], [0.2, 0.44, 0.68], [0.48, 0.66, 0.34], [0.7, 0.65, 0.5]];
  let lines = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (lines >= 90) break;
    if (h < 3.2 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 3) continue;
      if (r() > 0.22) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.42, my = yi + dy * t + ny * 0.42;
      const baseY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const ly = baseY + 2.5 + (r() < 0.3 && h > 6.2 ? 3 : 0);
      // the line itself
      vbox(pos, col, nrm, mx, ly, -my, L * 0.62, 0.02, 0.02, ux, uy, LINE);
      // garments hanging below it
      const ng = 3 + ((r() * 4) | 0);
      for (let g2 = 0; g2 < ng; g2++) {
        const gt = (g2 + 0.5) / ng - 0.5 + (r() - 0.5) * 0.04;
        const gx = mx + ux * gt * L * 0.62, gy2 = my + uy * gt * L * 0.62;
        const c = CLOTH[(r() * CLOTH.length) | 0];
        vbox(pos, col, nrm, gx, ly - 0.32, -gy2, 0.05, 0.55, 0.38 + r() * 0.12, ux, uy, c);
      }
      lines++;
      if (lines >= 90) break;
    }
  }
  if (!pos.length) { window.__cityClothes = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityClothes = lines;
}

function makeTempos() {
  // Phase 3 depth: parked goods tempos (Tata Ace-style mini trucks) at the
  // kerb near marketplaces, malls and bus stops - the delivery workhorse of
  // every Bhayander market lane. Generic silhouette, no branding, no text.
  const spots = [];
  const KINDS = ['marketplace', 'mall', 'supermarket'];
  for (const p of DATA.pois) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const p of (DATA.pois2 || [])) if (KINDS.includes(p[1])) spots.push([p[2], p[3], 'm']);
  for (const [x, y] of BUSSTOPS) spots.push([x, y, 'b']);
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 3) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const r = rng(161), o = {}, pos = [], col = [], nrm = [];
  const CAB = [[0.9, 0.9, 0.87], [0.87, 0.6, 0.12], [0.72, 0.16, 0.14], [0.2, 0.36, 0.6]];
  const CARGO = [[0.15, 0.45, 0.42], [0.72, 0.16, 0.14], [0.2, 0.36, 0.6], [0.28, 0.48, 0.24]];
  const DARK = [0.16, 0.17, 0.18], TIRE = [0.1, 0.1, 0.12], WOOD = [0.45, 0.33, 0.2];
  const GLASS = [0.5, 0.58, 0.6], TARP = [0.28, 0.38, 0.55], SACK = [0.6, 0.5, 0.34], LIGHT = [0.92, 0.88, 0.6];
  const put = (x, y, zoff, cy, sx, sy, sz, dx, dy, c) => vbox(pos, col, nrm, x + dx * zoff, cy, -(y + dy * zoff), sx, sy, sz, dx, dy, c);
  const placed = [];
  let count = 0;
  for (const [sx, sy, kind] of spots) {
    if (count >= 22) break;
    if (kind === 'm' ? r() >= 0.5 : r() >= 0.3) continue;
    const reach = kind === 'm' ? 120 : 70;
    const cands = [];
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 14) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - sx, o.y - sy);
        if (d < reach) cands.push([o.x, o.y, o.dx, o.dy, d, ROAD_W[k]]);
      }
    }
    cands.sort((a, b) => a[4] - b[4]);
    if (!cands.length) continue;
    const c = cands[Math.min(cands.length - 1, (r() * Math.min(3, cands.length)) | 0)];
    const nx = -c[3], ny = c[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (c[5] || 6) / 2 + 1.5;
    const x = c[0] + nx * side * off, y = c[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 30)) continue;
    placed.push([x, y]);
    let dx = c[2], dy = c[3];
    if (r() < 0.5) { dx = -dx; dy = -dy; }
    const rx = -dy, ry2 = dx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    const cab = CAB[(r() * CAB.length) | 0], cargo = CARGO[(r() * CARGO.length) | 0];
    const P = (l, zoff, cy, sx2, sy2, sz2, c) => put(x + rx * l, y + ry2 * l, zoff, cy, sx2, sy2, sz2, dx, dy, c);
    // chassis + cargo deck
    P(0, 0, gY + 0.5, 1.55, 0.16, 4.2, DARK);
    P(0, -0.85, gY + 0.72, 1.68, 0.1, 2.7, WOOD);
    // cargo walls: three slats per side, corner posts, tailgate
    for (const s of [-0.84, 0.84]) {
      for (let i = 0; i < 3; i++) P(s, -0.85, gY + 1.0 + i * 0.38, 0.05, 0.3, 2.7, cargo);
      for (const pz of [-2.1, 0.45]) P(s, pz, gY + 1.35, 0.07, 1.25, 0.08, DARK);
    }
    P(0, -2.2, gY + 1.3, 1.75, 1.1, 0.07, cargo);
    // cab, windshield, side windows, bumper, headlights
    P(0, 1.45, gY + 1.05, 1.7, 1.05, 1.5, cab);
    P(0, 2.2, gY + 1.3, 1.42, 0.5, 0.05, GLASS);
    for (const s of [-0.86, 0.86]) P(s, 1.45, gY + 1.35, 0.05, 0.4, 0.8, GLASS);
    P(0, 2.3, gY + 0.42, 1.6, 0.2, 0.08, DARK);
    for (const s of [-0.6, 0.6]) P(s, 2.3, gY + 0.62, 0.16, 0.12, 0.06, LIGHT);
    // tarpaulin roof on half; sacks or crates in the open bed otherwise
    const tarped = r() < 0.5;
    if (tarped) P(0, -0.85, gY + 1.95, 1.78, 0.07, 2.75, TARP);
    else {
      const n = 2 + ((r() * 2) | 0);
      for (let i = 0; i < n; i++) P((r() - 0.5) * 0.5, -1.55 + i * 0.75, gY + 1.05, 0.5, 0.55, 0.7, SACK);
    }
    // wheels: two front, two rear
    for (const s of [-0.78, 0.78]) {
      P(s, 1.55, gY + 0.33, 0.2, 0.66, 0.66, TIRE);
      P(s, -1.55, gY + 0.33, 0.2, 0.66, 0.66, TIRE);
    }
    count++;
  }
  if (!pos.length) { window.__cityTempos = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityTempos = count;
}

function makeWaterTankers() {
  // Phase 3 depth: water tanker trucks parked beside construction sites -
  // the steel bowser that feeds every masonry crew in Bhayander. Chassis,
  // cab, cylindrical tank with end caps and hatch, rear ladder, six wheels.
  // Generic silhouette, no branding, no text. Shares the construction-site
  // building criteria so it parks where the scaffolding is.
  const r = rng(163), o = {}, pos = [], col = [], nrm = [];
  const cell = new Map();
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const p = makePath(f);
    for (let s2 = 0; s2 < p.len; s2 += 10) { sampleAt(p, s2, o); const key = Math.floor(o.x / 20) + ',' + Math.floor(o.y / 20); let arr = cell.get(key); if (!arr) { arr = []; cell.set(key, arr); } arr.push([o.x, o.y]); } }
  const nearRoad = (x, y, rad) => { const cx = Math.floor(x / 20), cy = Math.floor(y / 20), N = Math.ceil(rad / 20), r2 = rad * rad;
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const arr = cell.get((cx + i) + ',' + (cy + j)); if (arr) for (const [rx, ry] of arr) { const dx2 = rx - x, dy2 = ry - y; if (dx2 * dx2 + dy2 * dy2 < r2) return true; } } return false; };
  const paths = [];
  for (const [k, , f] of DATA.r) { if (k > 2) continue; const pp = makePath(f); if (pp.len >= 40) paths.push({ p: pp, k }); }
  const DARK = [0.16, 0.17, 0.18], TIRE = [0.1, 0.1, 0.12], CAB = [0.85, 0.5, 0.12];
  const GLASS = [0.5, 0.58, 0.6], LAD = [0.35, 0.37, 0.4], LIGHT = [0.92, 0.88, 0.6];
  const put = (x, y, zoff, cy, sx, sy, sz, dx, dy, c) => vbox(pos, col, nrm, x + dx * zoff, cy, -(y + dy * zoff), sx, sy, sz, dx, dy, c);
  const tPieces = [];
  const tBody = new THREE.CylinderGeometry(0.95, 0.95, 3.6, 10).rotateX(Math.PI / 2); paintGeom(tBody, 0xe2e6ea); tPieces.push(tBody);
  for (const zz of [1.75, -1.75]) { const cap = new THREE.CylinderGeometry(0.97, 0.97, 0.16, 10).rotateX(Math.PI / 2).translate(0, 0, zz); paintGeom(cap, 0x2e5a8a); tPieces.push(cap); }
  const hatch = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 8).translate(0, 0.98, 0.6); paintGeom(hatch, 0x2e5a8a); tPieces.push(hatch);
  const tankerGeo = mergeGeoms(tPieces), tankerMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const placed = [];
  let count = 0;
  for (const b of DATA.b) {
    if (count >= 16) break;
    const [h, , f] = b; const n = f.length / 2; if (n < 3) continue;
    let a = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    a = Math.abs(a) / 2;
    if (b[3] === 4 || h < 5 || h > 18 || a < 90) continue;
    const ip = interiorPt(f); if (!ip || ip.d < 3) continue;
    if (!nearRoad(ip.x, ip.y, 90)) continue;
    if (r() >= 0.015) continue;
    if (r() >= 0.25) continue;
    let best = null;
    for (const { p, k } of paths) {
      for (let st = 0; st < p.len; st += 12) {
        sampleAt(p, st, o);
        const d = Math.hypot(o.x - ip.x, o.y - ip.y);
        if (d < 90 && (!best || d < best[4])) best = [o.x, o.y, o.dx, o.dy, d, ROAD_W[k]];
      }
    }
    if (!best) continue;
    const nx = -best[3], ny = best[2];
    const side = r() < 0.5 ? 1 : -1;
    const off = (best[5] || 8) / 2 + 1.8;
    const x = best[0] + nx * side * off, y = best[1] + ny * side * off;
    if (placed.some(([px, py]) => Math.hypot(px - x, py - y) < 45)) continue;
    placed.push([x, y]);
    let dx = best[2], dy = best[3];
    if (r() < 0.5) { dx = -dx; dy = -dy; }
    const rx = -dy, ry2 = dx;
    const gY = TERR ? terrainHAt(x, y) : 0;
    const P = (l, zoff, cy, sx2, sy2, sz2, c) => put(x + rx * l, y + ry2 * l, zoff, cy, sx2, sy2, sz2, dx, dy, c);
    P(0, 0, gY + 0.55, 1.6, 0.2, 6.2, DARK); // chassis
    P(0, 2.35, gY + 1.05, 1.8, 1.1, 1.6, CAB); // cab
    P(0, 3.12, gY + 1.3, 1.6, 0.45, 0.05, GLASS); // windshield
    P(0, 3.2, gY + 0.45, 1.7, 0.2, 0.08, DARK); // bumper
    for (const s of [-0.62, 0.62]) P(s, 3.2, gY + 0.65, 0.16, 0.12, 0.06, LIGHT); // headlights
    P(0, 1.1, gY + 0.95, 1.3, 0.5, 0.25, DARK); // tank cradle front
    P(0, -1.1, gY + 0.95, 1.3, 0.5, 0.25, DARK); // tank cradle rear
    for (const s of [0.62, 0.78]) P(s, -1.9, gY + 1.5, 0.06, 1.9, 0.06, LAD); // ladder rails
    for (let i2 = 0; i2 < 4; i2++) P(0.7, -1.9, gY + 0.75 + i2 * 0.42, 0.16, 0.05, 0.05, LAD); // rungs
    P(-0.5, -2.15, gY + 0.5, 0.08, 0.35, 0.08, DARK); // hose stub
    for (const s of [-0.78, 0.78]) for (const wz of [2.2, -1.1, -1.9]) P(s, wz, gY + 0.4, 0.22, 0.8, 0.8, TIRE);
    const tm = new THREE.Mesh(tankerGeo, tankerMat);
    tm.position.set(x, gY + 1.62, -y);
    tm.rotation.y = Math.atan2(dx, -dy);
    tm.castShadow = true; tm.renderOrder = 7;
    scene.add(tm);
    count++;
  }
  if (!pos.length) { window.__cityTankers = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 7; m.castShadow = true; scene.add(m);
  window.__cityTankers = count;
}

function makeVines() {
  // Phase 3 depth, vegetation variety: climbing creepers on building
  // facades - a thin dark stem hugging the wall with leafy green clusters
  // staggered up the lower floors. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding). Take
  // rate, climb height and leaf counts are visual choices, not a survey.
  // No text, no logos.
  const r = rng(165), o = {};
  const pos = [], col = [], nrm = [];
  const STEM = [0.22, 0.34, 0.16];
  const LEAF = [[0.24, 0.48, 0.18], [0.3, 0.56, 0.2], [0.38, 0.62, 0.22], [0.28, 0.52, 0.26]];
  let vines = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (vines >= 120) break;
    if (h < 3.2 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 3) continue;
      if (r() > 0.12) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.2 + r() * 0.6;
      const mx = xi + dx * t + nx * 0.18, my = yi + dy * t + ny * 0.18;
      const baseY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const top = Math.min(h - 0.6, 1.6 + r() * 3.2);
      if (top < 1.2) continue;
      // the stem hugging the wall
      vbox(pos, col, nrm, mx, baseY + top / 2, -my, 0.04, top, 0.04, ux, uy, STEM);
      // leafy clusters staggered up the climb
      const nl = 3 + ((r() * 4) | 0);
      for (let l2 = 0; l2 < nl; l2++) {
        const ly = baseY + 0.4 + (l2 + 0.5) * (top - 0.4) / nl;
        const lw = 0.35 + r() * 0.5;
        const lt = (r() - 0.5) * 0.5;
        const c = LEAF[(r() * LEAF.length) | 0];
        vbox(pos, col, nrm, mx + ux * lt, ly, -(my + uy * lt), lw, 0.16 + r() * 0.1, 0.12, ux, uy, c);
      }
      vines++;
    }
  }
  if (!pos.length) { window.__cityVines = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityVines = vines;
}

function makeBarbers() {
  // Phase 3 depth: street-side barber stalls against building walls - a tin
  // back panel with side walls, striped awning, mirror, chair and a shelf of
  // bottles. The one-chair salons that dot every Bhayander street. Anchored
  // to the same facade-edge math makeClotheslines uses (outward normal fixed
  // for either winding), sitting on the pavement side of the wall. Take rate
  // and palette are visual choices, not a survey. No text, no logos.
  const r = rng(167), o = {};
  const pos = [], col = [], nrm = [];
  const TIN = [0.25, 0.38, 0.58], TIN2 = [0.55, 0.24, 0.2], PLAT = [0.42, 0.42, 0.44];
  const MIR = [0.72, 0.78, 0.82], CHAIR = [0.45, 0.14, 0.12], SHELF = [0.8, 0.8, 0.78];
  const AWN = [0.85, 0.82, 0.75], BOTTLE = [0.85, 0.5, 0.2], BOTTLE2 = [0.2, 0.5, 0.3];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 25) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.02) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.85, my = yi + dy * t + ny * 0.85;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const tin = r() < 0.55 ? TIN : TIN2;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // platform and tin enclosure against the wall
      P(0, 0, 0, gY + 0.06, 1.9, 0.12, 1.5, PLAT);
      P(0, 0, 0, gY + 1.15, 1.9, 2.2, 0.07, tin); // back panel on the wall
      P(-0.92, 0.07, 0, gY + 1.15, 0.07, 2.2, 1.45, tin); // side wall
      P(0.92, 0.07, 0, gY + 1.15, 0.07, 2.2, 1.45, tin); // side wall
      P(0, 0, 0.72, gY + 2.0, 1.9, 0.07, 0.5, tin); // lintel
      P(0, 0, 1.05, gY + 2.32, 2.1, 0.07, 1.5, AWN); // awning, slight forward lean
      // mirror on the back panel
      P(0, 0.06, 0, gY + 1.45, 0.75, 0.95, 0.04, MIR);
      // chair: seat, backrest, legs
      P(0.35, 0, 0.45, gY + 0.48, 0.55, 0.1, 0.5, CHAIR);
      P(0.35, 0, 0.68, gY + 0.85, 0.5, 0.6, 0.08, CHAIR);
      for (const lx of [0.18, 0.52]) for (const ly of [0.28, 0.62]) P(lx, ly, 0, gY + 0.24, 0.05, 0.35, 0.05, CHAIR);
      // shelf with bottles beside the mirror
      P(-0.65, 0.07, 0, gY + 1.05, 0.4, 0.04, 0.3, SHELF);
      P(-0.65, 0.07, 0, gY + 1.2, 0.09, 0.26, 0.09, BOTTLE);
      P(-0.5, 0.07, 0, gY + 1.18, 0.09, 0.22, 0.09, BOTTLE2);
      stalls++;
    }
  }
  if (!pos.length) { window.__cityBarbers = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityBarbers = stalls;
}

function makeTailors() {
  // Phase 3 depth: street-side tailor stalls against building walls - a tin
  // back panel with side walls, a rack of cloth bolts, a sewing machine on
  // its table and a stool. The one-man darzi shops that sit under every
  // arcade in Bhayander. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and palette are visual
  // choices, not a survey. No text, no logos.
  const r = rng(169), o = {};
  const pos = [], col = [], nrm = [];
  const TIN = [0.34, 0.42, 0.36], PLAT = [0.42, 0.42, 0.44], WOOD = [0.45, 0.32, 0.18];
  const MACH = [0.2, 0.21, 0.23], METAL = [0.3, 0.32, 0.34], STOOL = [0.4, 0.16, 0.14];
  const CLOTH = [[0.75, 0.25, 0.2], [0.2, 0.4, 0.6], [0.85, 0.75, 0.4], [0.35, 0.55, 0.3], [0.6, 0.6, 0.62], [0.5, 0.25, 0.45]];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 22) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.015) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.85, my = yi + dy * t + ny * 0.85;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // platform and tin enclosure against the wall
      P(0, 0, 0, gY + 0.06, 1.8, 0.12, 1.4, PLAT);
      P(0, 0, 0, gY + 1.1, 1.8, 2.1, 0.07, TIN); // back panel on the wall
      P(-0.88, 0.07, 0, gY + 1.1, 0.07, 2.1, 1.35, TIN); // side wall
      P(0.88, 0.07, 0, gY + 1.1, 0.07, 2.1, 1.35, TIN); // side wall
      P(0, 0, 0.66, gY + 1.95, 1.8, 0.06, 0.4, TIN); // lintel
      // cloth-bolt rack along one side wall: frame + bolts in six colours
      P(-0.6, 0.55, 0, gY + 1.3, 0.06, 2.3, 0.06, METAL); // rack post
      P(-0.6, 0.55, 0.5, gY + 1.3, 0.06, 2.3, 0.06, METAL); // rack post
      for (let sh = 0; sh < 2; sh++) P(-0.6, 0.55, 0.25, gY + 0.55 + sh * 0.55, 0.05, 0.05, 0.55, METAL);
      for (let b2 = 0; b2 < 5; b2++) { const c = CLOTH[(r() * CLOTH.length) | 0]; P(-0.6, 0.55, 0.25 + (b2 % 2) * 0.1 - 0.05, gY + 0.68 + ((b2 / 2) | 0) * 0.55, 0.14, 0.14, 0.85, c); }
      // sewing machine on its table
      P(0.35, 0.35, 0, gY + 0.78, 0.7, 0.06, 0.45, WOOD); // table top
      for (const lx of [0.08, 0.62]) for (const ly of [0.18, 0.52]) P(lx, ly, 0, gY + 0.4, 0.05, 0.72, 0.05, WOOD); // table legs
      P(0.5, 0.35, 0, gY + 0.9, 0.22, 0.14, 0.34, MACH); // machine body
      P(0.38, 0.35, 0, gY + 1.02, 0.1, 0.16, 0.1, MACH); // machine arm
      P(0.42, 0.35, 0, gY + 1.13, 0.04, 0.06, 0.04, METAL); // needle bar
      // stool and a hanging measure tape (thin strip)
      P(0.05, 0.95, 0, gY + 0.32, 0.32, 0.06, 0.32, STOOL);
      for (const lx of [-0.08, 0.18]) for (const ly of [0.82, 1.08]) P(lx, ly, 0, gY + 0.16, 0.04, 0.3, 0.04, STOOL);
      P(-0.3, 0.06, 0.2, gY + 1.5, 0.02, 0.5, 0.02, CLOTH[2]); // tape strip
      stalls++;
    }
  }
  if (!pos.length) { window.__cityTailors = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityTailors = stalls;
}

function makePunctureStalls() {
  // Phase 3 depth: roadside puncture-repair stalls against building walls -
  // a stack of worn tyres, a blue water tub, an air compressor and a wooden
  // work bench with loose wheels. The puncher-wala shops that sit beside
  // every garage strip in Bhayander. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and layout are visual
  // choices, not a survey. No text, no logos, no branded signage.
  const r = rng(171), o = {};
  const pos = [], col = [], nrm = [];
  const TIN = [0.36, 0.4, 0.37], PLAT = [0.42, 0.42, 0.44], WOOD = [0.4, 0.28, 0.15];
  const TYRE = [0.13, 0.13, 0.14], TUB = [0.2, 0.4, 0.65], COMP = [0.5, 0.18, 0.16], METAL = [0.35, 0.36, 0.38];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 16) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 6) continue;
      if (r() > 0.01) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.85, my = yi + dy * t + ny * 0.85;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // platform, tin back panel and open side walls
      P(0, 0, 0, gY + 0.06, 2.2, 0.12, 1.6, PLAT);
      P(0, 0, 0, gY + 1.0, 2.2, 1.9, 0.07, TIN); // back panel on the wall
      P(-1.06, 0.07, 0, gY + 1.0, 0.07, 1.9, 1.55, TIN); // side wall
      P(1.06, 0.07, 0, gY + 1.0, 0.07, 1.9, 1.55, TIN); // side wall
      P(0, 0, 0.76, gY + 1.8, 2.2, 0.06, 0.4, TIN); // lintel
      // tyre stack: three worn tyres plus one on top, slightly askew
      for (let t2 = 0; t2 < 3; t2++) P(-0.7, 0.3, 0, gY + 0.12 + t2 * 0.14, 0.85, 0.13, 0.85, TYRE);
      P(-0.64, 0.24, 0, gY + 0.54, 0.72, 0.13, 0.72, TYRE);
      // second loose tyre leaning against the wall
      P(1.25, 0.55, 0.05, gY + 0.45, 0.8, 0.13, 0.55, TYRE);
      // blue water tub (dip tank)
      P(0.2, -0.3, 0, gY + 0.3, 0.6, 0.5, 0.55, TUB);
      // compressor with its upright tank and hose loop
      P(0.85, -0.35, 0, gY + 0.28, 0.35, 0.5, 0.3, COMP);
      P(0.85, -0.35, 0, gY + 0.62, 0.16, 0.2, 0.16, METAL); // tank dome
      P(0.6, -0.15, 0, gY + 0.9, 0.03, 0.03, 0.5, METAL); // hose
      // work bench with two loose wheels
      P(-0.2, 0.5, 0.1, gY + 0.72, 1.1, 0.06, 0.4, WOOD);
      for (const lx of [-0.6, 0.2]) for (const ly of [0.15, 0.85]) P(lx, ly, 0.1, gY + 0.36, 0.05, 0.68, 0.05, WOOD);
      P(-0.45, 0.4, 0.15, gY + 0.84, 0.3, 0.12, 0.3, TYRE);
      P(0.0, 0.55, 0.2, gY + 0.85, 0.26, 0.12, 0.26, TYRE);
      // tools tray
      P(-0.2, 0.5, 0.1, gY + 0.79, 0.35, 0.05, 0.2, METAL);
      stalls++;
    }
  }
  if (!pos.length) { window.__cityPuncture = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityPuncture = stalls;
}

function makeLaundryCarts() {
  // Phase 3 depth: street laundry-press carts against building walls - a
  // wooden counter with a cast-iron press, a stack of folded bundles, a
  // charcoal iron and a hanging shirt line. The press-wala carts that sit
  // under awnings across Bhayander. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and layout are visual
  // choices, not a survey. No text, no logos.
  const r = rng(173), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], IRON = [0.22, 0.22, 0.24], METAL = [0.34, 0.35, 0.37];
  const TIN = [0.38, 0.4, 0.38], PLAT = [0.42, 0.42, 0.44], CHAR = [0.15, 0.14, 0.13];
  const BUND = [[0.75, 0.7, 0.65], [0.6, 0.62, 0.64], [0.3, 0.45, 0.6], [0.75, 0.5, 0.3], [0.5, 0.55, 0.5]];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 18) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.012) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.85, my = yi + dy * t + ny * 0.85;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // platform and tin hood on two thin posts
      P(0, 0, 0, gY + 0.06, 1.7, 0.12, 1.3, PLAT);
      P(0, 0, 0.55, gY + 2.05, 1.7, 0.05, 0.8, TIN); // hood
      P(-0.7, 0.5, 0.55, gY + 1.05, 0.05, 2.0, 0.05, METAL); // hood post
      P(0.7, 0.5, 0.55, gY + 1.05, 0.05, 2.0, 0.05, METAL); // hood post
      // counter with a cast-iron press: lower slab, arm, handle knob
      P(0, 0.35, 0, gY + 0.72, 1.4, 0.07, 0.6, WOOD); // counter top
      for (const lx of [-0.62, 0.62]) for (const ly of [0.0, 0.7]) P(lx, ly, 0, gY + 0.38, 0.05, 0.7, 0.05, WOOD); // legs
      P(0, 0.35, 0, gY + 0.88, 0.7, 0.06, 0.5, IRON); // press lower plate
      P(0, 0.35, -0.05, gY + 1.18, 0.7, 0.06, 0.5, IRON); // press upper plate (raised)
      P(-0.28, 0.28, -0.05, gY + 1.34, 0.05, 0.24, 0.05, IRON); // press arm
      P(-0.34, 0.28, -0.05, gY + 1.45, 0.14, 0.07, 0.07, CHAR); // handle knob
      // stacked folded bundles beside the press
      for (let b = 0; b < 4; b++) { const c = BUND[(r() * BUND.length) | 0]; P(0.62, 0.35, 0, gY + 0.85 + b * 0.11, 0.4, 0.1, 0.32, c); }
      // charcoal iron resting on the counter
      P(-0.55, 0.15, 0, gY + 0.8, 0.16, 0.14, 0.22, CHAR);
      P(-0.55, 0.15, 0, gY + 0.89, 0.05, 0.1, 0.14, IRON); // handle
      // hanging shirts on a rod across the hood
      P(0, 0.5, 0.5, gY + 1.85, 1.5, 0.03, 0.03, METAL);
      for (let s2 = 0; s2 < 3; s2++) { const c = BUND[(r() * BUND.length) | 0]; P(-0.45 + s2 * 0.45, 0.5, 0.5, gY + 1.6, 0.35, 0.5, 0.05, c); }
      stalls++;
    }
  }
  if (!pos.length) { window.__cityLaundry = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityLaundry = stalls;
}

function makeJuiceCarts() {
  // Phase 3 depth: roadside sugarcane-juice carts against building walls -
  // a wheeled cart with a striped awning, a roller press, a cane basket and
  // a stack of glasses. The ganne-ka-ras thelas that park under every
  // arcade in Bhayander. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and layout are visual
  // choices, not a survey. No text, no logos, no brand colours.
  const r = rng(175), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.45, 0.32, 0.18], METAL = [0.34, 0.35, 0.37], DARK = [0.16, 0.16, 0.18];
  const CANE = [0.55, 0.7, 0.25], GLASS = [0.75, 0.78, 0.8], WHEEL = [0.12, 0.12, 0.13];
  const AWN = [[0.75, 0.3, 0.25], [0.85, 0.85, 0.82], [0.25, 0.45, 0.65]];
  let carts = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (carts >= 20) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.015) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.95, my = yi + dy * t + ny * 0.95;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // cart body on two axles with four wheels
      P(0, 0, 0, gY + 0.72, 1.8, 0.18, 1.0, WOOD); // deck
      for (const lx of [-0.7, 0.7]) { // sides
        P(lx, 0.5, 0, gY + 0.92, 0.1, 0.4, 1.0, WOOD);
        P(lx, -0.5, 0, gY + 0.92, 0.1, 0.4, 1.0, WOOD);
      }
      P(0, 0, 0, gY + 0.92, 1.8, 0.4, 0.1, WOOD); // back panel toward wall
      for (const wx of [-0.55, 0.55]) for (const wy of [-0.42, 0.42]) { P(wx, wy, 0, gY + 0.28, 0.56, 0.56, 0.08, WHEEL); }
      P(-0.75, 0, 0.6, gY + 0.6, 0.25, 0.25, 0.9, METAL); // handle bar toward street
      // striped awning on two poles
      P(-0.8, 0.45, 0.45, gY + 1.6, 0.05, 1.6, 0.05, METAL);
      P(0.8, 0.45, 0.45, gY + 1.6, 0.05, 1.6, 0.05, METAL);
      for (let a = 0; a < 5; a++) P(-0.8 + a * 0.4, 0.45, 0.45, gY + 2.3, 0.4, 0.04, 0.85, AWN[a % AWN.length]);
      // roller press machine on the deck
      P(0.35, 0.1, 0, gY + 0.85, 0.4, 0.3, 0.45, METAL);
      P(0.3, 0.1, 0.06, gY + 1.02, 0.06, 0.1, 0.35, DARK); // roller 1
      P(0.42, 0.1, 0.06, gY + 1.02, 0.06, 0.1, 0.35, DARK); // roller 2
      P(0.35, 0.1, 0, gY + 1.2, 0.1, 0.2, 0.1, METAL); // crank
      // cane basket with upright stalks
      P(-0.5, 0.1, 0, gY + 0.9, 0.5, 0.35, 0.4, WOOD);
      for (let c2 = 0; c2 < 6; c2++) P(-0.62 + c2 * 0.05, 0.1 + (c2 % 2) * 0.1 - 0.05, 0, gY + 1.15, 0.04, 0.8, 0.04, CANE);
      // stacked glasses beside the press
      for (let g2 = 0; g2 < 3; g2++) P(0.75, -0.25, 0, gY + 0.85 + g2 * 0.1, 0.14, 0.1, 0.14, GLASS);
      carts++;
    }
  }
  if (!pos.length) { window.__cityJuice = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityJuice = carts;
}

function makeWelderStalls() {
  // Phase 3 depth: roadside welding and fabrication stalls against building
  // walls - a frame shop with blue welding screens hanging on a rod, gas
  // cylinders, a work bench with angle-grinder cut-offs and a scrap pile of
  // metal offcuts. The fabrication holes that fix shutters and grilles on
  // every market street in Bhayander. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and layout are visual
  // choices, not a survey. No text, no logos, no sparks at rest.
  const r = rng(177), o = {};
  const pos = [], col = [], nrm = [];
  const SCREEN = [0.2, 0.3, 0.45], METAL = [0.36, 0.37, 0.39], DARK = [0.2, 0.2, 0.22];
  const WOOD = [0.38, 0.27, 0.14], PLAT = [0.42, 0.42, 0.44], CYL = [0.3, 0.42, 0.3];
  const RUST = [0.45, 0.3, 0.2], SCRAP = [0.42, 0.44, 0.46];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 14) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 6) continue;
      if (r() > 0.008) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.25 + r() * 0.5;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // platform and a steel A-frame against the wall
      P(0, 0, 0, gY + 0.06, 2.4, 0.12, 1.7, PLAT);
      for (const lx of [-1.05, 1.05]) { P(lx, 0.6, 0, gY + 1.1, 0.06, 2.2, 0.06, METAL); P(lx, -0.6, 0, gY + 1.1, 0.06, 2.2, 0.06, METAL); }
      P(0, 0.6, 0, gY + 2.15, 2.3, 0.06, 0.06, METAL); // top bar
      // blue welding screens hanging from the rod
      for (let s2 = 0; s2 < 3; s2++) P(-0.7 + s2 * 0.7, 0.55, 0, gY + 1.7, 0.5, 0.85, 0.02, SCREEN);
      // gas cylinders standing in the corner
      P(1.2, -0.4, 0, gY + 0.55, 0.22, 1.0, 0.22, CYL);
      P(1.2, -0.15, 0, gY + 0.5, 0.2, 0.9, 0.2, RUST);
      // work bench with a vice and cut-off angle pieces
      P(-0.3, 0.5, 0, gY + 0.75, 1.0, 0.06, 0.45, WOOD);
      for (const lx of [-0.72, 0.12]) for (const ly of [0.2, 0.8]) P(lx, ly, 0, gY + 0.38, 0.05, 0.72, 0.05, WOOD);
      P(-0.5, 0.65, 0, gY + 0.88, 0.12, 0.16, 0.12, DARK); // vice
      P(0.05, 0.55, 0.1, gY + 0.86, 0.45, 0.04, 0.04, SCRAP); // angle strip
      // scrap pile of offcuts on the street side
      for (let s3 = 0; s3 < 5; s3++) { const c = [SCRAP, METAL, RUST][(r() * 3) | 0]; P(1.15 - r() * 0.5, -0.75 + r() * 0.3, 0, gY + 0.08 + s3 * 0.03, 0.35, 0.05, 0.25, c); }
      // coil of welding cable (flat ring of thin boxes)
      for (let c2 = 0; c2 < 8; c2++) { const ang = c2 * Math.PI / 4; P(-0.95 + Math.cos(ang) * 0.25, -0.2 + Math.sin(ang) * 0.2, 0, gY + 0.14, 0.1, 0.05, 0.1, DARK); }
      stalls++;
    }
  }
  if (!pos.length) { window.__cityWelder = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityWelder = stalls;
}

function makeCoconutCarts() {
  // Phase 3 depth: roadside coconut-water carts against building walls - a
  // wheeled handcart with a striped canvas canopy, a green mound of young
  // coconuts, a cane basket of husks, a straw canister and a chopping knife
  // on the counter. The corner nariyal-pani sellers on every main road in
  // Bhayander. Anchored to the same facade-edge math makeClotheslines uses
  // (outward normal fixed for either winding), sitting on the pavement side
  // of the wall. Take rate and layout are visual choices, not a survey.
  // No text, no logos.
  const r = rng(181), o = {};
  const pos = [], col = [], nrm = [];
  const COCO = [0.25, 0.45, 0.2], CANOPY = [0.85, 0.4, 0.15], WOOD = [0.45, 0.32, 0.16];
  const METAL = [0.4, 0.42, 0.44], BASKET = [0.72, 0.58, 0.35], KNIFE = [0.75, 0.75, 0.78];
  const STRAW = [0.78, 0.66, 0.3], DARK = [0.2, 0.2, 0.22], WHEEL = [0.15, 0.15, 0.17];
  let carts = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (carts >= 12) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.006) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) => vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // cart body with a top counter and two wheels
      P(0, 0, 0, gY + 0.55, 2.0, 0.5, 0.9, WOOD);
      P(0, 0, 0, gY + 0.86, 2.0, 0.06, 1.0, METAL); // counter
      for (const ly of [-0.55, 0.55]) P(0, ly, 0, gY + 0.45, 0.06, 0.9, 0.06, METAL);
      P(-0.6, 0, 0, gY + 0.45, 0.55, 0.55, 0.08, WHEEL);
      P(-0.6, 0, 0, gY + 0.78, 0.06, 0.06, 0.06, METAL); // axle hub
      // striped canopy on four posts
      for (const lx of [-0.9, 0.9]) for (const ly of [-0.4, 0.4]) P(lx, ly, 0, gY + 1.05, 0.05, 0.7, 0.05, METAL);
      P(0, 0, 0, gY + 1.45, 2.2, 0.04, 1.0, CANOPY);
      P(0, 0, 0, gY + 1.42, 2.2, 0.1, 0.06, CANOPY);
      // mound of young coconuts and a husk basket on the counter
      for (let c2 = 0; c2 < 9; c2++) {
        const cl = -0.6 + (c2 % 3) * 0.18, cw = -0.15 + ((c2 / 3) | 0) * 0.15;
        P(cl, cw, 0, gY + 0.95 + ((c2 / 9) | 0) * 0.14, 0.14, 0.16, 0.14, COCO);
      }
      P(0.75, -0.25, 0, gY + 1.0, 0.32, 0.26, 0.3, BASKET);
      for (let h2 = 0; h2 < 3; h2++) P(0.75, -0.25 + r() * 0.1, 0, gY + 1.16, 0.14, 0.1, 0.14, COCO);
      // straw canister and the chopping knife on the counter
      P(0.75, 0.3, 0, gY + 1.0, 0.16, 0.26, 0.16, STRAW);
      P(0.3, 0.35, 0.05, gY + 0.9, 0.3, 0.03, 0.05, KNIFE);
      P(0.2, 0.35, 0, gY + 0.94, 0.06, 0.08, 0.06, WOOD);
      // stacking ring of glasses under the counter
      for (let g2 = 0; g2 < 3; g2++) P(-0.3, 0, 0, gY + 0.28 + g2 * 0.05, 0.14, 0.04, 0.14, STRAW);
      carts++;
    }
  }
  if (!pos.length) { window.__cityCoconut = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityCoconut = carts;
}

function makePaanStalls() {
  // Phase 3 depth: roadside paan (beeda) stalls against building walls - a
  // wooden counter with a glass display cabinet of paans, a strip of hanging
  // snack packets, a jar and a small stool, the little red-light kiosk on
  // every Mumbai footpath. Same facade-edge anchoring makeClotheslines uses
  // (outward normal fixed for either winding), sitting on the pavement side
  // of the wall. Take rate and layout are visual choices, not a survey.
  // No text, no logos.
  const r = rng(183), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.45, 0.32, 0.16], METAL = [0.35, 0.36, 0.38], GLASS = [0.72, 0.86, 0.9];
  const RED = [0.75, 0.15, 0.15], GREEN = [0.2, 0.5, 0.2], PK1 = [0.85, 0.55, 0.1];
  const PK2 = [0.6, 0.2, 0.5], PK3 = [0.2, 0.5, 0.7];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 16) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.008) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // counter base with a metal top slab
      P(0, 0, 0, gY + 0.55, 1.4, 0.6, 1.0, WOOD);
      P(0, 0, 0, gY + 1.1, 1.5, 0.7, 0.06, METAL);
      // glass display cabinet with a metal frame cap
      P(0, 0.05, 0, gY + 1.55, 1.3, 0.5, 0.8, GLASS);
      P(0, 0.05, 0, gY + 1.99, 1.4, 0.6, 0.08, METAL);
      // rows of paans inside the cabinet, red and green alternating
      for (let p2 = 0; p2 < 8; p2++) {
        const pc = p2 % 2 ? GREEN : RED;
        P(-0.45 + (p2 % 4) * 0.3, 0.05, 0, gY + 1.4 + ((p2 / 4) | 0) * 0.3, 0.12, 0.08, 0.16, pc);
      }
      // strip of snack packets hanging off the cabinet's street side
      const PK = [PK1, PK2, PK3];
      for (let s2 = 0; s2 < 4; s2++) P(-0.55 + s2 * 0.34, 0.32, 0, gY + 1.32, 0.1, 0.16, 0.04, PK[s2 % 3]);
      // jar on the counter and a small stool beside
      P(0.55, 0, 0, gY + 1.25, 0.12, 0.12, 0.26, GLASS);
      P(0.95, 0.25, 0, gY + 0.42, 0.4, 0.4, 0.07, WOOD);
      for (const lx of [-0.15, 0.15]) for (const ly of [0.1, 0.4]) P(0.95 + lx, 0.25 + (ly - 0.25), 0, gY + 0.2, 0.05, 0.05, 0.35, WOOD);
      stalls++;
    }
  }
  if (!pos.length) { window.__cityPaan = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityPaan = stalls;
}

function makeCobblerStalls() {
  // Phase 3 depth: roadside cobbler (mochi) stalls against building walls - a
  // low work stool with shoe lasts and sandals, a line of hanging shoes, a
  // slanted tin shade on two posts and a tin of polish, the corner shoe-
  // repair spot on every Bhayander footpath. Same facade-edge anchoring
  // makeClotheslines uses (outward normal fixed for either winding), sitting
  // on the pavement side of the wall. Take rate and layout are visual
  // choices, not a survey. No text, no logos.
  const r = rng(185), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], TIN = [0.5, 0.52, 0.55], LEATHER = [0.45, 0.3, 0.18];
  const SHOE = [0.25, 0.2, 0.17], SANDAL = [0.62, 0.45, 0.28], POLISH = [0.15, 0.15, 0.18];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 14) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.007) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // low work stool on four legs
      P(0, 0, 0, gY + 0.42, 1.1, 0.6, 0.07, WOOD);
      for (const lx of [-0.45, 0.45]) for (const ly of [-0.22, 0.22]) P(lx, ly, 0, gY + 0.2, 0.06, 0.06, 0.36, WOOD);
      // shoe lasts and a half-repaired shoe on the work surface
      for (let l2 = 0; l2 < 3; l2++) P(-0.3 + l2 * 0.28, -0.1, 0, gY + 0.55, 0.1, 0.07, 0.16, SHOE);
      P(0.25, 0.12, 0, gY + 0.55, 0.2, 0.08, 0.07, LEATHER);
      // sandals on the pavement in front of the stool
      for (const sl of [-0.2, 0.2]) P(0.3, 0.45 + sl * 0.5, 0, gY + 0.05, 0.24, 0.09, 0.03, SANDAL);
      // line above the stool with two hanging shoes
      P(0, 0.28, 0, gY + 1.55, 0.9, 0.02, 0.02, POLISH);
      for (const hl of [-0.3, 0.1]) P(hl, 0.28, 0, gY + 1.4, 0.09, 0.05, 0.13, SHOE);
      // slanted tin shade on two posts against the wall
      for (const lx of [-0.5, 0.5]) P(lx, 0.3, 0, gY + 0.8, 0.05, 0.05, 1.6, TIN);
      P(0, 0.25, 0, gY + 1.75, 1.5, 0.05, 0.5, TIN);
      // polish tin and a brush on the stool
      P(-0.45, 0.15, 0, gY + 0.5, 0.08, 0.08, 0.06, POLISH);
      P(-0.3, 0.15, 0, gY + 0.49, 0.14, 0.05, 0.04, WOOD);
      stalls++;
    }
  }
  if (!pos.length) { window.__cityCobbler = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityCobbler = stalls;
}

function makeFlowerStalls() {
  // Phase 3 depth: roadside flower-garland stalls near temples - a wooden
  // frame stall with hanging marigold garlands, garland coils on a shelf and
  // flower baskets at the base, the little phool-wallah cart beside every
  // Mumbai temple gate. Anchored to the same facade-edge math
  // makeClotheslines uses (outward normal fixed for either winding), only on
  // edges within 90 m of a mapped worship POI. Take rate and layout are
  // visual choices, not a survey. No text, no logos.
  const worship = [];
  for (const p of DATA.pois) if (p[1] === 'place_of_worship') worship.push([p[2], p[3]]);
  for (const p of (DATA.pois2 || [])) if (p[1] === 'temple' || p[1] === 'worship') worship.push([p[2], p[3]]);
  const r = rng(187), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], MARIG = [0.9, 0.55, 0.1], MARIG2 = [0.95, 0.75, 0.15];
  const JASM = [0.92, 0.92, 0.88], BASKET = [0.6, 0.45, 0.3], CLOTH = [0.75, 0.3, 0.35];
  const PINK = [0.85, 0.4, 0.6];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 10) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + (dy / L * sgn) * 0.9, my = yi + dy * t + (-dx / L * sgn) * 0.9;
      let near = false;
      for (const [wx, wy] of worship) { if (Math.hypot(wx - mx, wy - my) < 90) { near = true; break; } }
      if (!near) continue;
      if (r() > 0.03) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // wooden frame: two side posts and a top crossbar
      for (const lx of [-0.6, 0.6]) P(lx, 0.15, 0, gY + 1.1, 0.07, 0.07, 2.2, WOOD);
      P(0, 0.15, 0, gY + 2.15, 1.35, 0.06, 0.08, WOOD);
      // slanted cloth awning over the frame
      P(0, 0.25, 0, gY + 2.35, 1.5, 0.05, 0.9, CLOTH);
      // hanging marigold garlands from the crossbar, jasmine between
      for (let s2 = 0; s2 < 4; s2++) {
        const gc = s2 % 2 ? JASM : (s2 === 1 ? PINK : MARIG);
        for (let b2 = 0; b2 < 4; b2++) P(-0.45 + s2 * 0.3, 0.2, 0, gY + 1.85 - b2 * 0.28, 0.09, 0.09, 0.2, gc);
      }
      // garland coils on a shelf against the wall
      P(-0.35, 0.1, 0, gY + 1.0, 0.9, 0.35, 0.05, WOOD);
      for (let c2 = 0; c2 < 2; c2++) {
        const cl = -0.15 + c2 * 0.45;
        for (let a3 = 0; a3 < 6; a3++) {
          const ang = a3 * Math.PI / 3;
          P(cl + Math.cos(ang) * 0.14, 0.1 + Math.sin(ang) * 0.14, 0, gY + 1.12, 0.1, 0.1, 0.09, a3 % 2 ? MARIG2 : MARIG);
        }
      }
      // two flower baskets at the base
      P(-0.35, 0.55, 0, gY + 0.25, 0.4, 0.3, 0.3, BASKET);
      P(0.35, 0.55, 0, gY + 0.25, 0.4, 0.3, 0.3, BASKET);
      for (const bl of [-0.35, 0.35]) {
        for (let f2 = 0; f2 < 5; f2++) P(bl - 0.14 + f2 * 0.07, 0.55, 0, gY + 0.44, 0.06, 0.06, 0.06, f2 % 2 ? MARIG : PINK);
      }
      stalls++;
    }
  }
  if (!pos.length) { window.__cityFlower = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityFlower = stalls;
}

function makeCycleRepairStalls() {
  // Phase 3 depth: roadside cycle-repair stalls against building walls - a
  // work bench with a spanner rack and a hand pump, a spare wheel ring on the
  // wall, inner tubes hanging and a bucket, the little cycle mechanic every
  // Mumbai lane leans on. Same facade-edge anchoring makeClotheslines uses
  // (outward normal fixed for either winding), sitting on the pavement side
  // of the wall. Take rate and layout are visual choices, not a survey.
  // No text, no logos.
  const r = rng(189), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], METAL = [0.4, 0.42, 0.44], RUBBER = [0.14, 0.14, 0.16];
  const RIM = [0.7, 0.7, 0.72], BUCKET = [0.55, 0.2, 0.15], DARK = [0.2, 0.2, 0.22];
  let stalls = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (stalls >= 14) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.006) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // work bench with metal legs
      P(0, 0, 0, gY + 0.85, 1.4, 0.6, 0.07, WOOD);
      for (const lx of [-0.6, 0.6]) P(lx, 0, 0, gY + 0.42, 0.06, 0.5, 0.8, METAL);
      // spanner rack and tools on the bench
      for (let s2 = 0; s2 < 4; s2++) P(-0.5 + s2 * 0.13, 0, 0, gY + 0.93, 0.05, 0.04, 0.02, METAL);
      // spare wheel ring hung on the wall (rim ring in small boxes)
      for (let a3 = 0; a3 < 10; a3++) {
        const ang = a3 * Math.PI / 5;
        P(-0.6 + Math.cos(ang) * 0.3, 0.12 + Math.sin(ang) * 0.1, 0, gY + 1.5 + Math.sin(ang) * 0.08, 0.08, 0.08, 0.08, RIM);
      }
      // inner tubes hanging below the wheel
      for (const tl of [-0.55, -0.25]) P(tl, 0.08, 0, gY + 1.0, 0.12, 0.05, 0.34, RUBBER);
      // hand pump beside the bench
      P(0.6, 0.15, 0, gY + 0.5, 0.09, 0.09, 0.95, DARK);
      P(0.6, 0.15, 0, gY + 1.05, 0.16, 0.05, 0.06, METAL);
      // stool and a bucket on the ground
      P(0.9, 0.35, 0, gY + 0.38, 0.38, 0.38, 0.06, WOOD);
      P(0.9, 0.35, 0, gY + 0.18, 0.3, 0.3, 0.05, METAL);
      P(-0.85, 0.4, 0, gY + 0.16, 0.3, 0.3, 0.3, BUCKET);
      stalls++;
    }
  }
  if (!pos.length) { window.__cityCycleRep = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityCycleRep = stalls;
}

function makeMilkBooths() {
  // Phase 3 depth: roadside milk (doodh) booths against building walls - a
  // small kiosk counter with a tin awning, stacked steel milk cans, a crate
  // and an umbrella, the morning milk stop every Mumbai lane carries. Same
  // facade-edge anchoring makeClotheslines uses (outward normal fixed for
  // either winding), sitting on the pavement side of the wall. Take rate and
  // layout are visual choices, not a survey. No text, no logos.
  const r = rng(191), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], METAL = [0.4, 0.42, 0.44], STEEL = [0.82, 0.83, 0.85];
  const AWNING = [0.16, 0.3, 0.45], CRATE = [0.55, 0.2, 0.15], DARK = [0.2, 0.2, 0.22];
  const MILK = [0.92, 0.92, 0.9];
  let booths = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (booths >= 12) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.005) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // kiosk: back wall panel + counter top and shelf
      P(0, 0.15, 0, gY + 1.0, 1.3, 0.12, 1.9, AWNING);
      P(0, 0, 0, gY + 0.9, 1.1, 0.5, 0.07, WOOD);
      for (const lx of [-0.5, 0.5]) P(lx, 0, 0, gY + 0.45, 0.06, 0.5, 0.9, METAL);
      // lower shelf with milk packets/bottles (white rows)
      P(0, 0.2, 0, gY + 0.45, 0.95, 0.3, 0.04, MILK);
      // tin awning over the counter
      P(0, 0, 0, gY + 1.55, 1.5, 0.05, 0.9, METAL);
      for (const px of [-0.7, 0.7]) P(px, 0, 0, gY + 1.2, 0.05, 0.75, 0.05, METAL);
      // stacked steel milk cans beside the counter
      for (let cI = 0; cI < 3; cI++) {
        const cy = gY + 0.22 + cI * 0.36;
        P(1.05, 0.1, 0, cy, 0.3, 0.3, 0.34, STEEL);
        P(1.05, 0.1, 0, cy + 0.2, 0.24, 0.24, 0.04, DARK);
      }
      // crate and a plastic bag on the ground
      P(-1.0, 0.55, 0, gY + 0.14, 0.4, 0.26, 0.28, CRATE);
      P(0.45, 0.7, 0, gY + 0.12, 0.24, 0.22, 0.24, MILK);
      booths++;
    }
  }
  if (!pos.length) { window.__cityMilk = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityMilk = booths;
}

function makeBhuttaCarts() {
  // Phase 3 depth: roadside roasted bhutta (corn) carts - a charcoal grill
  // box with corn cobs roasting, a small spice tin and a cloth-covered stool,
  // the monsoon-evening snack cart every Mumbai street corner knows. Same
  // facade-edge anchoring makeClotheslines uses (outward normal fixed for
  // either winding), sitting on the pavement side of the wall. Take rate and
  // layout are visual choices, not a survey. No text, no logos, no glow.
  const r = rng(193), o = {};
  const pos = [], col = [], nrm = [];
  const WOOD = [0.42, 0.3, 0.16], METAL = [0.4, 0.42, 0.44], GRILL = [0.18, 0.18, 0.2];
  const COAL = [0.12, 0.1, 0.1], CORN = [0.85, 0.65, 0.2], TIN = [0.6, 0.62, 0.65];
  const CLOTH = [0.7, 0.25, 0.2], DARK = [0.2, 0.2, 0.22];
  let carts = 0;
  for (const [h, , f, ty] of DATA.b) {
    if (carts >= 10) break;
    if (h < 3 || ty === 4) continue;
    const n = f.length / 2; if (n < 3) continue;
    let a2 = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; a2 += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
    const sgn = a2 >= 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const xi = f[i * 2], yi = f[i * 2 + 1], dx = f[j * 2] - xi, dy = f[j * 2 + 1] - yi;
      const L = Math.hypot(dx, dy) || 1;
      if (L < 5) continue;
      if (r() > 0.004) continue;
      const nx = dy / L * sgn, ny = -dx / L * sgn;
      const ux = dx / L, uy = dy / L;
      const t = 0.3 + r() * 0.4;
      const mx = xi + dx * t + nx * 0.9, my = yi + dy * t + ny * 0.9;
      const gY = TERR && terrainHAt ? terrainHAt(mx, my) : 0;
      const P = (l, w, dpt, cy, sx, sy, sz, c) =>
        vbox(pos, col, nrm, mx + ux * l, cy, -(my + uy * l), sx, sy, sz, ux, uy, c);
      // charcoal grill on a metal stand
      P(0, 0, 0, gY + 0.85, 0.9, 0.45, 0.1, GRILL);
      P(0, 0, 0, gY + 0.78, 0.8, 0.1, 0.35, COAL);
      for (const lx of [-0.4, 0.4]) for (const lz of [-0.1, 0.1]) P(lx, lz, 0, gY + 0.4, 0.05, 0.05, 0.8, METAL);
      // corn cobs roasting on the grill
      for (let c2 = 0; c2 < 4; c2++) P(-0.3 + c2 * 0.2, 0.05, 0, gY + 0.93, 0.07, 0.07, 0.22, CORN);
      // spice tin and a salt shaker beside the grill
      P(0.65, 0, 0, gY + 1.0, 0.14, 0.14, 0.08, TIN);
      P(0.75, 0, 0, gY + 0.98, 0.06, 0.06, 0.1, METAL);
      // cloth-covered stool
      P(-0.75, 0.25, 0, gY + 0.45, 0.4, 0.4, 0.06, CLOTH);
      P(-0.75, 0.25, 0, gY + 0.22, 0.06, 0.06, 0.44, DARK);
      P(-0.75, 0.25, 0, gY + 0.03, 0.3, 0.3, 0.05, METAL);
      // small charred husk pile on the ground
      P(0.3, 0.55, 0, gY + 0.05, 0.25, 0.04, 0.3, COAL);
      carts++;
    }
  }
  if (!pos.length) { window.__cityBhutta = 0; return; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
  m.renderOrder = 6; m.castShadow = true; scene.add(m);
  window.__cityBhutta = carts;
}

// ---------- trains ----------




const trains = [];
function makeTrains() {
  const lines = DATA.tl.slice(0, 3).map(makePath);
  const CO = 9, L = 20.5;
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(3.1, 3.5, 20).translate(0, 2.4, 0), new THREE.MeshLambertMaterial({ color: 0xf1f1ef }), lines.length * CO * 2);
  const stripe = new THREE.InstancedMesh(new THREE.BoxGeometry(3.14, 0.8, 20.04).translate(0, 1.6, 0), new THREE.MeshLambertMaterial({ color: 0x1b4fa0 }), lines.length * CO * 2);
  const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.7, 0.2).translate(0, 3.2, 10.1), new THREE.MeshBasicMaterial({ color: 0xfff6d0, fog: false }), lines.length * CO * 2);
  for (const m of [body, stripe, glow]) { m.frustumCulled = false; m.renderOrder = 7; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
  lines.forEach((p, li) => {
    [1, -1].forEach((dir, di) => trains.push({ p, dir, s: (p.len * (0.2 + 0.5 * di + 0.1 * li)) % p.len, v: 17 + li * 2, CO, L, base: (li * 2 + di) * CO, o: {} }));
  });
  trains.meshes = { body, stripe, glow };
}
const tr = new THREE.Object3D();
function updateTrains(dt, night) {
  if (!trains.meshes) return;
  trains.meshes.glow.visible = night > 0.15 || WEATHER[env.st.weather].grey > 0.5;
  for (const t of trains) {
    t.s += t.v * dt * t.dir;
    if (t.s > t.p.len + t.CO * t.L) t.s = 0; else if (t.s < -t.CO * t.L) t.s = t.p.len;
    for (let i = 0; i < t.CO; i++) {
      let s = t.s - i * t.L * t.dir;
      const vis = s >= 0 && s <= t.p.len;
      s = Math.min(t.p.len, Math.max(0, s));
      const o = t.o; o.seg = 0; sampleAt(t.p, s, o);
      const hx = o.dx * t.dir, hy = o.dy * t.dir;
      tr.position.set(o.x, vis ? 0.5 : -50, -o.y);
      tr.rotation.set(0, Math.atan2(hx, -hy), 0); tr.updateMatrix();
      const idx = t.base + i;
      trains.meshes.body.setMatrixAt(idx, tr.matrix); trains.meshes.stripe.setMatrixAt(idx, tr.matrix);
      trains.meshes.glow.setMatrixAt(idx, tr.matrix);
    }
  }
  for (const m of Object.values(trains.meshes)) m.instanceMatrix.needsUpdate = true;
}

// ---------- overhead catenary (portal masts + contact wires along the tracks) ----------
function makeCatenary() {
  const lines = DATA.tl.slice(0, 3).map(makePath);
  const SPAN = 46, LAT = 4.1, o = {};
  let nSpans = 0;
  for (const p of lines) nSpans += Math.max(0, Math.floor(p.len / SPAN) - 1);
  if (!nSpans) return;
  const colG = new THREE.BoxGeometry(0.32, 7.0, 0.32); colG.translate(0, 3.5, 0);
  const beamG = new THREE.BoxGeometry(LAT * 2 + 0.9, 0.3, 0.3); beamG.translate(0, 6.5, 0);
  const mMat = new THREE.MeshLambertMaterial({ color: 0x4a4d52 });
  const cols = new THREE.InstancedMesh(colG, mMat, nSpans * 2);
  const beams = new THREE.InstancedMesh(beamG, mMat, nSpans);
  const d = new THREE.Object3D();
  const wirePts = [];
  let ci = 0;
  for (const p of lines) {
    const n = Math.max(0, Math.floor(p.len / SPAN) - 1);
    let prev = null;
    for (let s = 0; s <= p.len; s += 8) {
      sampleAt(p, Math.min(s, p.len), o);
      const sag = 0.22 * Math.abs(Math.sin((Math.PI * s) / SPAN));
      const y = 5.6 - sag;
      if (prev) wirePts.push(prev[0], prev[1], prev[2], o.x, y, -o.y);
      prev = [o.x, y, -o.y];
    }
    for (let i = 1; i <= n; i++) {
      const s = i * SPAN;
      if (s > p.len - 4) break;
      sampleAt(p, s, o);
      const rot = Math.atan2(o.dx, -o.dy);
      d.position.set(o.x - o.dy * LAT, 0.1, -(o.y + o.dx * LAT)); d.rotation.set(0, rot, 0); d.updateMatrix();
      cols.setMatrixAt(ci * 2, d.matrix);
      d.position.set(o.x + o.dy * LAT, 0.1, -(o.y - o.dx * LAT)); d.updateMatrix();
      cols.setMatrixAt(ci * 2 + 1, d.matrix);
      d.position.set(o.x, 0.1, -o.y); d.updateMatrix();
      beams.setMatrixAt(ci, d.matrix);
      ci++;
    }
  }
  cols.count = ci * 2; beams.count = ci;
  for (const m of [cols, beams]) { m.renderOrder = 7; m.frustumCulled = false; scene.add(m); }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  const wires = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2c2e }));
  wires.renderOrder = 7; wires.frustumCulled = false; scene.add(wires);
}

// ---------- labels ----------
function makeLabels() {
  const box = $('#labels');
  const add = (name, cls, x, y, maxd, big, dx, dy) => {
    const el = document.createElement('div'); el.className = 'lbl ' + cls; el.textContent = name; el.style.display = 'none';
    box.appendChild(el); labels.push({ el, name, x, z: -y, maxd, cls, dx, dy, v: new THREE.Vector3() });
  };
  const ICONS = { station: '🚉', halt: '🚉', hospital: '🏥', pharmacy: '💊', mall: '🛍️', cinema: '🎬', marketplace: '🛒', school: '🏫', college: '🎓', park: '🌳', hotel: '🏨', guest_house: '🏨', hostel: '🏨', bank: '🏦', atm: '🏧', fuel: '⛽', police: '🚓', fire_station: '🚒', gym: '💪', cafe: '☕', temple: '🛕', church: '⛪', mosque: '🕌', place_of_worship: '🛕', worship: '🛕', theme_park: '🎡', historic: '🏛️', artwork: '🎨' };
  const ic = (k) => (ICONS[k] ? ICONS[k] + ' ' : '');
  for (const [n, k, x, y] of DATA.places) add(n, k === 'suburb' || k === 'village' ? 'place' : 'sub', x, y, k === 'suburb' || k === 'village' ? 14000 : 4200);
  for (const [n, k, x, y] of DATA.pois) {
    if (k === 'station' || k === 'halt') add(ic(k) + n, 'stn', x, y, 5200);
    else add(ic(k) + n, 'poi', x, y, k === 'hospital' ? 800 : 1100);
  }
  for (const [n, k, x, y] of (DATA.pois2 || [])) add(ic(k) + n, 'poi2', x, y, k === 'hospital' || k === 'mall' ? 700 : 420);
  // street names along the major roads, spaced like Google Maps
  const seen = new Set();
  for (const [n, k, f] of RNAMES) {
    if (seen.has(n)) continue;
    let best = null;
    for (const [n2, k2, f2] of RNAMES) if (n2 === n && (!best || f2.length > best.length)) best = f2;
    if (!best || best.length < 8) continue;
    seen.add(n);
    const p = makePath(best);
    if (p.len < 150) continue;
    const maxd = k <= 1 ? 5200 : k === 2 ? 3600 : 2400;
    for (let s = 275; s < p.len; s += 550) { const o = {}; sampleAt(p, s, o); add(n, 'road r' + k, o.x, o.y, maxd, 0, o.dx, o.dy); }
  }
}
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
// scale bar + camera altitude readout, like Google Earth's bottom bar
const _hud = { txt: '' };
function updateScaleHud() {
  const d = camera.position.distanceTo(controls.target);
  const mpp = (2 * d * Math.tan(((camera.fov * Math.PI) / 180) / 2)) / innerHeight;
  if (mpp <= 0) return;
  const target = 100 * mpp;
  const steps = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
  let best = steps[0];
  for (const s of steps) if (Math.abs(s - target) < Math.abs(best - target)) best = s;
  const px = Math.round(best / mpp);
  const label = best >= 1000 ? best / 1000 + ' km' : best + ' m';
  const alt = camera.position.y >= 1000 ? (camera.position.y / 1000).toFixed(1) + ' km' : Math.round(camera.position.y) + ' m';
  const txt = label + '|' + px + '|' + alt;
  if (txt !== _hud.txt) {
    _hud.txt = txt;
    $('#scalebar').style.width = px + 'px';
    $('#scalelabel').textContent = label;
    $('#altitude').textContent = 'Camera ' + alt;
  }
  if (DATA) {
    const [lat, lon] = geoToLatLon(controls.target.x, -controls.target.z);
    const ct = lat.toFixed(5) + ', ' + lon.toFixed(5);
    if (ct !== _hud.ct) { _hud.ct = ct; $('#coords').textContent = ct; }
  }
}
function updateLabels() {
  const w = innerWidth, h = innerHeight;
  const placed = [];
  for (const l of labels) {
    _v.set(l.x, 12, l.z);
    const d = _v.distanceTo(camera.position);
    if (d > l.maxd || d < 20) { if (l.shown) { l.el.style.display = 'none'; l.shown = false; } continue; }
    _v.project(camera);
    if (_v.z > 1 || _v.x < -1.05 || _v.x > 1.05 || _v.y < -1.05 || _v.y > 1.05) { if (l.shown) { l.el.style.display = 'none'; l.shown = false; } continue; }
    const px = ((_v.x + 1) * 0.5 * w) | 0, py = ((1 - _v.y) * 0.5 * h) | 0;
    const hw = l.name.length * 3.1 + 6, hh = 8;
    let clash = false;
    for (const q of placed) { if (Math.abs(q[0] - px) < q[2] + hw && Math.abs(q[1] - py) < q[3] + hh) { clash = true; break; } }
    if (clash) { if (l.shown) { l.el.style.display = 'none'; l.shown = false; } continue; }
    placed.push([px, py, hw, hh]);
    if (!l.shown) { l.el.style.display = 'block'; l.shown = true; }
    let rot = '';
    if (l.dx !== undefined) {
      _v2.set(l.x + l.dx * 40, 12, l.z - l.dy * 40).project(camera);
      let deg = Math.atan2(-((_v2.y - _v.y) * 0.5 * h), (_v2.x - _v.x) * 0.5 * w) * 180 / Math.PI;
      if (deg > 90) deg -= 180; else if (deg < -90) deg += 180;
      rot = ` translate(-50%,-50%) rotate(${deg.toFixed(1)}deg)`;
    }
    l.el.style.transform = `translate(${px}px,${py}px)` + (rot || ' translate(-50%,-100%)');
    l.el.style.opacity = String(Math.min(1, (l.maxd - d) / (l.maxd * 0.3)));
  }
  for (const t of tags) if (t.el) {
    _v.set(t.x, t.h + 14, -t.y); const d = _v.distanceTo(camera.position);
    _v.project(camera);
    const ok = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && d < 9000;
    t.el.style.display = ok ? 'block' : 'none';
    if (ok) t.el.style.transform = `translate(${((_v.x + 1) * 0.5 * w) | 0}px,${((1 - _v.y) * 0.5 * h) | 0}px) translate(-50%,-100%)`;
  }
}

// ---------- tags (saved in this browser) ----------
const TAGKEY = 'citypulse.tags.v1';
function loadTags() {
  try { tags = JSON.parse(localStorage.getItem(TAGKEY) || '[]'); } catch (e) { tags = []; }
  tags.forEach(renderTag); refreshTagList();
}
function saveTags() { try { localStorage.setItem(TAGKEY, JSON.stringify(tags.map(({ id, name, x, y, h }) => ({ id, name, x, y, h })))); } catch (e) { /* storage may be blocked */ } buildSearchIndex(); }
const pinGeo = new THREE.ConeGeometry(2.2, 9, 12).rotateX(Math.PI);
function renderTag(t) {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(pinGeo, new THREE.MeshBasicMaterial({ color: 0xff4d6d, fog: false })); cone.position.y = 4.5;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(3, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff4d6d, fog: false })); ball.position.y = 11;
  g.add(cone, ball); g.position.set(t.x, t.h, -t.y); g.renderOrder = 9; tagMeshes.add(g); t.mesh = g;
  const el = document.createElement('div'); el.className = 'lbl tag'; el.textContent = t.name; $('#labels').appendChild(el); t.el = el;
}
function addTag(name, x, y, h) {
  const t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, x, y, h };
  tags.push(t); renderTag(t); saveTags(); refreshTagList();
}
function removeTag(id) {
  const i = tags.findIndex((t) => t.id === id); if (i < 0) return;
  const t = tags[i]; tagMeshes.remove(t.mesh); t.el && t.el.remove(); tags.splice(i, 1); saveTags(); refreshTagList();
}
function refreshTagList() {
  const ul = $('#taglist'); ul.innerHTML = '';
  if (!tags.length) { ul.innerHTML = '<li class="muted">No tags yet. Click or tap the map to add one.</li>'; return; }
  for (const t of tags) {
    const li = document.createElement('li');
    const b = document.createElement('button'); b.className = 'lnk'; b.textContent = t.name; b.onclick = () => flyTo(t.x, t.y, 260);
    const d = document.createElement('button'); d.className = 'x'; d.textContent = '×'; d.title = 'Delete tag'; d.onclick = () => removeTag(t.id);
    li.append(b, d); ul.appendChild(li);
  }
}
const raycaster = new THREE.Raycaster();
function pickPoint(clientX, clientY) {
  const nd = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(nd, camera);
  raycaster.far = 15000;
  const hit = raycaster.intersectObjects(buildingMeshes, false)[0];
  if (hit) return { x: hit.point.x, y: -hit.point.z, h: hit.point.y };
  const dirn = raycaster.ray.direction;
  if (dirn.y >= -0.001) return null;
  const t = -raycaster.ray.origin.y / dirn.y;
  const p = raycaster.ray.origin.clone().addScaledVector(dirn, t);
  return { x: p.x, y: -p.z, h: 0 };
}
let down = null;
let lastTap = 0, lastTapX = 0, lastTapY = 0; // Phase 3 mobile: double-tap zoom tracking

renderer.domElement.addEventListener('pointerdown', (e) => {
  down = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (mode === 'drone') setMode('explore');
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || mode === 'fly') { down = null; return; }
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t;
  down = null;
  if (moved > 6 || dt > 500) return;
  const nowMs = performance.now();
  const isDoubleTap = isTouch && nowMs - lastTap < 400 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 48;
  lastTap = nowMs; lastTapX = e.clientX; lastTapY = e.clientY;
  if (isDoubleTap) { lastTap = 0; $('#card').hidden = true; zoomTowardPoint(e.clientX, e.clientY); return; }
  if (measureMode) { const p = pickPoint(e.clientX, e.clientY); if (p) addMeasurePoint(p); return; }
  if (!tagMode) { const q = pickPoint(e.clientX, e.clientY); if (q) showBuildingCard(q.x, q.y); return; }
  const p = pickPoint(e.clientX, e.clientY);
  if (!p) return;
  openTagBox(e.clientX, e.clientY, p);
});
let tagMode = false;
let measureMode = false;
const measurePoints = [];
const measureMarkers = [];
let measureLine = null;
function clearMeasurement() {
  measurePoints.length = 0;
  for (const marker of measureMarkers) scene.remove(marker);
  measureMarkers.length = 0;
  if (measureLine) { scene.remove(measureLine); measureLine.geometry.dispose(); measureLine.material.dispose(); measureLine = null; }
}
function addMeasurePoint(p) {
  const point = new THREE.Vector3(p.x, Math.max(p.h + 2, 2), -p.y);
  measurePoints.push(point);
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xf2b66d, depthTest: false })
  );
  marker.position.copy(point); marker.renderOrder = 20; scene.add(marker); measureMarkers.push(marker);
  if (measurePoints.length === 1) {
    const [lat, lon] = geoToLatLon(p.x, p.y);
    $('#cardname').textContent = 'Distance measurement';
    $('#cardkind').textContent = 'Point 1 selected';
    $('#cardmeta').textContent = lat.toFixed(6) + ', ' + lon.toFixed(6) + '\nSelect a second point';
    $('#card').hidden = false;
  } else if (measurePoints.length === 2) {
    const geometry = new THREE.BufferGeometry().setFromPoints(measurePoints);
    measureLine = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xf2b66d, depthTest: false }));
    measureLine.renderOrder = 20; scene.add(measureLine);
    const metres = measurePoints[0].distanceTo(measurePoints[1]);
    const label = metres >= 1000 ? (metres / 1000).toFixed(3) + ' km' : metres.toFixed(1) + ' m';
    $('#cardname').textContent = label;
    $('#cardkind').textContent = 'Straight-line distance';
    const a = geoToLatLon(measurePoints[0].x, -measurePoints[0].z);
    const b = geoToLatLon(measurePoints[1].x, -measurePoints[1].z);
    $('#cardmeta').textContent = 'Point 1: ' + a[0].toFixed(6) + ', ' + a[1].toFixed(6) +
      '\nPoint 2: ' + b[0].toFixed(6) + ', ' + b[1].toFixed(6);
  } else {
    clearMeasurement();
    addMeasurePoint(p);
  }
}
function toggleMeasure(on) {
  measureMode = typeof on === 'boolean' ? on : !measureMode;
  $('#measurebtn').classList.toggle('on', measureMode);
  if (!measureMode) clearMeasurement();
  if (measureMode) {
    if (tagMode) { tagMode = false; $('#tagbtn').classList.remove('on'); }
    clearMeasurement();
    $('#card').hidden = true;
    toast('Measure: tap point 1, then point 2. Press M or tap Measure to finish.');
  }
  window.__cp && (window.__cp.measureMode = measureMode);
}
function openTagBox(cx, cy, p) {
  const box = $('#tagbox'); box.hidden = false;
  box.style.left = Math.min(innerWidth - 250, Math.max(8, cx - 120)) + 'px'; box.style.top = Math.min(innerHeight - 120, cy + 12) + 'px';
  const inp = $('#tagname'); inp.value = ''; inp.focus();
  box.dataset.p = JSON.stringify(p);
}
$('#tagsave').onclick = () => {
  const name = $('#tagname').value.trim(); const p = JSON.parse($('#tagbox').dataset.p || 'null');
  if (name && p) addTag(name.slice(0, 40), p.x, p.y, p.h);
  $('#tagbox').hidden = true;
};
$('#tagcancel').onclick = () => { $('#tagbox').hidden = true; };
$('#tagname').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#tagsave').click(); if (e.key === 'Escape') $('#tagcancel').click(); e.stopPropagation(); });
$('#tagexport').onclick = () => {
  const blob = new Blob([JSON.stringify(tags.map(({ id, name, x, y, h }) => ({ id, name, x, y, h })), null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'city-pulse-tags.json'; a.click();
};
$('#tagimport').onchange = async (e) => {
  try {
    const arr = JSON.parse(await e.target.files[0].text());
    for (const t of arr) if (t && typeof t.name === 'string' && Number.isFinite(t.x) && Number.isFinite(t.y)) addTag(String(t.name).slice(0, 40), t.x, t.y, Number(t.h) || 0);
  } catch (err) { alert('Could not read that file.'); }
  e.target.value = '';
};

// layer switcher: satellite ground vs clean map style (like Google Maps layers)
let layerRefs = null, satOn = true, terOn = false, layerMode = 0;
$('#layerbtn').onclick = () => {
  if (!layerRefs) return;
  layerMode = (layerMode + 1) % 3; // 0 satellite, 1 map, 2 terrain
  satOn = layerMode === 0; terOn = layerMode === 2;
  const u = layerRefs.groundMat.userData.sat;
  u.uOn.value = satOn && u.uSat.value ? 1 : 0;
  u.uTer.value = terOn ? 1 : 0;
  layerRefs.satFade.forEach((mm, ix) => { mm.material.transparent = true; mm.material.opacity = satOn ? (ix >= 1 ? 0 : 0.32) : 1; mm.visible = !(satOn && ix >= 1); mm.material.needsUpdate = true; });
  $('#layerbtn').textContent = ['Map', 'Terrain', 'Satellite'][layerMode];
  toast(['Satellite ground', 'Clean map style', 'Terrain elevation tint'][layerMode]);
};
window.__layer = () => $('#layerbtn').click();
// ---------- search ----------
let index = [];
function buildSearchIndex() {
  index = [];
  if (DATA) {
    for (const [n, k, x, y] of DATA.places) index.push({ n, k: k === 'suburb' || k === 'village' ? 'Area' : 'Neighbourhood', x, y, d: 700 });
    for (const [n, k, x, y] of DATA.pois) index.push({ n, k: k === 'station' || k === 'halt' ? 'Station' : k.replace('_', ' '), x, y, d: 260 });
    for (const [n, k, x, y] of (DATA.pois2 || [])) index.push({ n, k, x, y, d: 200 });
  }
  for (const t of tags) index.push({ n: t.name, k: 'Your tag', x: t.x, y: t.y, d: 260 });
}
const sIn = $('#search'), sOut = $('#results');
function runSearch() {
  const q = sIn.value.trim().toLowerCase(); sOut.innerHTML = '';
  if (!q) { sOut.hidden = true; return; }
  const res = index.filter((i) => i.n.toLowerCase().includes(q)).slice(0, 8);
  sOut.hidden = false;
  if (!res.length) { sOut.innerHTML = '<li class="muted">No match</li>'; return; }
  for (const r of res) {
    const li = document.createElement('li'); li.innerHTML = '';
    const b = document.createElement('button'); b.textContent = r.n; const s = document.createElement('span'); s.textContent = r.k;
    b.appendChild(s); b.onclick = () => { flyTo(r.x, r.y, r.d + 250); sOut.hidden = true; sIn.value = r.n; sIn.blur(); showCard(r); };
    li.appendChild(b); sOut.appendChild(li);
  }
}
// category chips (like Google Maps): list the nearest places of a kind
const CHIPS = { stations: ['Station'], hospitals: ['hospital'], pharmacies: ['pharmacy'], banks: ['bank'], schools: ['school', 'college'], hotels: ['hotel', 'guest_house', 'guest house', 'hostel'], food: ['cafe'], temples: ['temple', 'place of worship', 'worship', 'church', 'mosque'], parks: ['park'] };
function runChip(key) {
  const kinds = CHIPS[key]; sOut.innerHTML = ''; sOut.hidden = false;
  const c = controls.target;
  const res = index.filter((i) => kinds.includes(i.k)).map((i) => ({ ...i, dist: Math.hypot(i.x - c.x, i.y + c.z) })).sort((a, b) => a.dist - b.dist).slice(0, 8);
  if (!res.length) { sOut.innerHTML = '<li class="muted">Nothing nearby</li>'; return; }
  for (const r of res) {
    const li = document.createElement('li'); const b = document.createElement('button'); b.textContent = r.n;
    const sp = document.createElement('span'); sp.textContent = (r.dist >= 1000 ? (r.dist / 1000).toFixed(1) + ' km' : Math.round(r.dist) + ' m'); b.appendChild(sp);
    b.onclick = () => { flyTo(r.x, r.y, r.d + 250); sOut.hidden = true; sIn.value = r.n; sIn.blur(); showCard(r); };
    li.appendChild(b); sOut.appendChild(li);
  }
}
document.querySelectorAll('#chips [data-chip]').forEach((b) => (b.onclick = () => runChip(b.dataset.chip)));
// place info card

function showBuildingCard(x, y) {
  let hit = null;
  for (const b of DATA.b) {
    const f = b[2], n = f.length / 2; let inside = false, mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
    for (let i = 0; i < n; i++) { const X = f[i * 2], Y = f[i * 2 + 1]; if (X < mnx) mnx = X; if (X > mxx) mxx = X; if (Y < mny) mny = Y; if (Y > mxy) mxy = Y; }
    if (x < mnx - 1 || x > mxx + 1 || y < mny - 1 || y > mxy + 1) continue;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = f[i * 2], yi = f[i * 2 + 1], xj = f[j * 2], yj = f[j * 2 + 1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) { hit = b; break; }
  }
  const cd = $('#card');
  if (!hit) { cd.hidden = true; return; }
  const f = hit[2], n = f.length / 2; let a = 0, mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
  for (let i = 0; i < n; i++) { const X = f[i * 2], Y = f[i * 2 + 1]; if (X < mnx) mnx = X; if (X > mxx) mxx = X; if (Y < mny) mny = Y; if (Y > mxy) mxy = Y; }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += f[i * 2] * f[j * 2 + 1] - f[j * 2] * f[i * 2 + 1]; }
  const [lat, lon] = geoToLatLon(x, y);
  $('#cardname').textContent = 'Building';
  $('#cardkind').style.textTransform = 'none';
  $('#cardkind').innerHTML = 'Likely type: ' + ARCH_LABEL[classifyBuilding(hit[0], Math.abs(a) / 2, mxx - mnx, mxy - mny)] + ' (inferred from shape, not a data field)' +
    '<br>' + (hit[1] === 1 ? 'Height ' + hit[0].toFixed(1) + ' m (dataset value)' : 'Height ~' + hit[0].toFixed(1) + ' m (estimated, not measured)') +
    '<br>Footprint ~' + Math.round(Math.abs(a) / 2) + ' m\u00b2';
  $('#cardmeta').textContent = lat.toFixed(6) + ', ' + lon.toFixed(6) +
    '\nSource: OSM / Google Open Buildings / Microsoft via Overture.\nVerification: source coverage only; height may be estimated.';
  cd.hidden = false;
}
function showCard(r) {
  const cd = $('#card');
  const [lat, lon] = geoToLatLon(r.x, r.y);
  $('#cardname').textContent = r.n; $('#cardkind').style.textTransform = ''; $('#cardkind').textContent = r.k + ' \u00b7 Bhayander';
  $('#cardmeta').textContent = lat.toFixed(6) + ', ' + lon.toFixed(6) +
    (r.k === 'Your tag' ? '\nSaved locally in this browser.' : '\nSource: OpenStreetMap. Location/verification status: source coverage, not independently surveyed.');
  cd.hidden = false;
}
window.__bcard = showBuildingCard;
$('#cardclose').onclick = () => { $('#card').hidden = true; if (measureMode) toggleMeasure(false); };
sIn.addEventListener('input', runSearch);
sIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const b = sOut.querySelector('button'); if (b) b.click(); } });

// ---------- camera modes ----------
let tween = null;
function flyTo(x, y, dist) {
  if (mode !== 'explore') setMode('explore');
  const to = new THREE.Vector3(x, 0, -y);
  const dir = camera.position.clone().sub(controls.target); dir.y = 0; if (dir.lengthSq() < 1) dir.set(0.4, 0, 1); dir.normalize();
  const toPos = to.clone().addScaledVector(dir, dist * 0.8); toPos.y = dist * 0.5;
  tween = { t: 0, dur: 1.8, fromT: controls.target.clone(), toT: to, fromP: camera.position.clone(), toP: toPos };
}
// smooth camera re-poses (north reset, top-down, home) like Google Earth's view controls
function tweenTo(toT, toP, dur) {
  tween = { t: 0, dur: dur || 1.0, fromT: controls.target.clone(), toT: toT.clone(), fromP: camera.position.clone(), toP: toP.clone() };
}
function resetNorth() {
  const off = camera.position.clone().sub(controls.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta = Math.round(sph.theta / (Math.PI * 2)) * Math.PI * 2;
  tweenTo(controls.target, controls.target.clone().add(new THREE.Vector3().setFromSpherical(sph)), 0.9);
}
function topDown() {
  const off = camera.position.clone().sub(controls.target);
  const sph = new THREE.Spherical().setFromVector3(off);
  sph.phi = 0.05;
  tweenTo(controls.target, controls.target.clone().add(new THREE.Vector3().setFromSpherical(sph)), 0.9);
}
function resetView() {
  tweenTo(new THREE.Vector3(-200, 0, -1100), new THREE.Vector3(-1600, 1100, -3400), 1.6);
}
// zoom +/− buttons, like Google Earth's
function zoomStep(f) {
  const off = camera.position.clone().sub(controls.target);
  off.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, off.length() * f)));
  tweenTo(controls.target, controls.target.clone().add(off), 0.45);
}
$('#zin').onclick = () => zoomStep(0.55);
$('#zout').onclick = () => { if (camera.position.distanceTo(controls.target) > controls.maxDistance * 0.9) openGlobe({}); else zoomStep(1.8); };
{ const gb = document.createElement('button'); gb.className = 'zbtn'; gb.id = 'earthbtn'; gb.title = 'See the whole planet'; gb.setAttribute('aria-label', 'See the whole planet'); gb.textContent = '\u{1F30D}'; gb.onclick = () => openGlobe({}); document.body.appendChild(gb); window.__globe = openGlobe; }
$('#compass').onclick = () => resetNorth();
const _cv = new THREE.Vector3(), _cn = new THREE.Vector3(), _cEl = $('#compass');
function updateCompass() {
  _cv.copy(controls.target).project(camera);
  _cn.set(controls.target.x, controls.target.y, controls.target.z - 100).project(camera);
  const deg = Math.atan2(_cn.x - _cv.x, _cn.y - _cv.y) * 180 / Math.PI;
  _cEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
}
// double-click / double-tap zooms toward the spot, like Google Earth
function zoomTowardPoint(clientX, clientY) {
  if (mode !== 'explore') return;
  const rect = renderer.domElement.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), camera);
  if (ray.ray.direction.y >= -0.02) return;
  const t = -ray.ray.origin.y / ray.ray.direction.y;
  const pt = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
  const toT = controls.target.clone().lerp(pt, 0.7);
  const toP = pt.clone().add(camera.position.clone().sub(pt).multiplyScalar(0.45));
  toP.y = Math.max(toP.y, 20);
  tweenTo(toT, toP, 1.1);
}
renderer.domElement.addEventListener('dblclick', (e) => zoomTowardPoint(e.clientX, e.clientY));
function groundPointAhead() {
  const d = new THREE.Vector3(); camera.getWorldDirection(d);
  if (d.y < -0.05) { const t = -camera.position.y / d.y; return camera.position.clone().addScaledVector(d, Math.min(t, 6000)).setY(0); }
  return camera.position.clone().addScaledVector(d, 500).setY(0);
}
// drone tour
let droneCurve = null, droneU = 0, droneLook = new THREE.Vector3();
let followLook = new THREE.Vector3(); // Phase 3 camera: follow mode
function buildDrone() {
  const names = ['Bhayandar', 'Jesal Park', 'Bhayander West', 'Murdha', 'Subhash Chandra Bose Ground', 'Mira Road', 'Gaondevi', 'Anand Nagar', 'Ketkipada', 'Kashimira', 'Mira', 'Bhayander East'];
  const all = [...DATA.places, ...DATA.pois];
  const pts = [];
  names.forEach((n, i) => { const f = all.find((p) => p[0] === n); if (f) pts.push(new THREE.Vector3(f[2], 170 + (i % 3) * 55, -f[3])); });
  droneCurve = new THREE.CatmullRomCurve3(pts.length > 3 ? pts : [new THREE.Vector3(-300, 200, -1600), new THREE.Vector3(800, 220, 400), new THREE.Vector3(-800, 200, 600)], true, 'centripetal');
  droneLen = droneCurve.getLength();
}
let droneLen = 1;
function setMode(m) {
  if (m === mode) return;
  if (m === 'follow') { // Phase 3 camera: follow needs the living city and the trains it animates
    if (!$('#realonly') || $('#realonly').checked) { toast('Turn off Real data only to follow a train.'); return; }
    if (!livingCity || !livingCity.followPoint()) { toast('No train running right now.'); return; }
  }
  const prev = mode; mode = m;
  if (measureMode) toggleMeasure(false);
  if (prev === 'drone' || prev === 'fly') { controls.target.copy(groundPointAhead()); }
  if (prev === 'follow') { const fp = livingCity && livingCity.followPoint(); if (fp) { controls.target.set(fp.x, 0, -fp.y); camera.position.set(fp.x - fp.dx * 120, 60, -fp.y + fp.dy * 120); } }
  if (m === 'follow') { const fp = livingCity.followPoint(); if (fp) { camera.position.set(fp.x - fp.dx * 70, 24, -fp.y + fp.dy * 70); followLook.set(fp.x, 8, -fp.y); } }
  controls.enabled = m === 'explore'; document.body.dataset.mode = m;
  if (m === 'drone') { if (!droneCurve) buildDrone(); let best = 0, bd = 1e12; for (let u = 0; u < 1; u += 0.01) { const d = droneCurve.getPointAt(u).distanceTo(camera.position); if (d < bd) { bd = d; best = u; } } droneU = best; droneLook.copy(droneCurve.getPointAt((best + 0.01) % 1)); }
  if (m === 'fly') { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); fly.yaw = e.y; fly.pitch = e.x; }
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  if (m !== 'explore' && tagMode) { tagMode = false; tagBtn.classList.remove('on'); }
  $('#hint').textContent = (isTouch ? {
    explore: 'Drag to move. Pinch to zoom, two fingers to rotate. Double-tap zooms in. Tap ? in the dock for shortcuts.',
    drone: 'Drone tour. Touch the screen to take control.',
    fly: 'Fly: drag to look, use the arrows to move.',
    follow: 'Follow mode: the camera rides with a local. Tap Explore to leave.',
  } : {
    explore: 'Drag to move the map. Scroll or pinch to zoom, right-drag or twist to tilt and rotate. Double-click zooms in. Press ? for shortcuts.',
    drone: 'Drone tour. Touch the screen to take control.',
    fly: 'Fly: drag to look, W A S D to move, Q E up or down, Shift is fast. On touch use the arrows.',
    follow: 'Follow mode: the camera rides with a local. Press Esc to leave.',
  })[m];
}
const fly = { yaw: 0, pitch: 0, keys: {}, speed: 120, drag: false, lx: 0, ly: 0, fwd: 0 };
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
  fly.keys[e.key.toLowerCase()] = true;
  if (e.key === 'h' || e.key === 'H') { document.body.classList.toggle('nohud'); return; }
  if (e.key === '/') { e.preventDefault(); sIn.focus(); return; }
  if (e.key === 'm' || e.key === 'M') { toggleMeasure(); return; }
  if (e.key === '?') { const hp = $('#help'); hp.hidden = !hp.hidden; return; }
  if (e.key === 'Escape' && (mode === 'follow' || mode === 'drone')) { setMode('explore'); return; }
  if (e.key === 'Escape') { $('#help').hidden = true; return; }
  if (mode === 'drone' && e.key === ' ') { setMode('explore'); return; }
  if (mode !== 'explore') return;
  const off = camera.position.clone().sub(controls.target);
  const dir = controls.target.clone().sub(camera.position); dir.y = 0;
  if (dir.lengthSq() < 1) dir.set(0, 0, -1); dir.normalize();
  const right = new THREE.Vector3(-dir.z, 0, dir.x);
  const panStep = Math.max(8, off.length() * 0.14);
  const pan = (fx, rx) => {
    const m = dir.clone().multiplyScalar(fx).addScaledVector(right, rx);
    controls.target.add(m); camera.position.add(m);
  };
  const rot = (a) => { off.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); camera.position.copy(controls.target).add(off); };
  const tilt = (dp) => {
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.phi = Math.max(0.05, Math.min(controls.maxPolarAngle, sph.phi + dp));
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  };
  const dolly = (f) => {
    off.multiplyScalar(f);
    off.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, off.length())));
    camera.position.copy(controls.target).add(off);
  };
  tween = null;
  switch (e.key) {
    case 'ArrowUp': if (e.shiftKey) tilt(-0.12); else pan(panStep, 0); e.preventDefault(); break;
    case 'ArrowDown': if (e.shiftKey) tilt(0.12); else pan(-panStep, 0); e.preventDefault(); break;
    case 'ArrowLeft': if (e.shiftKey) rot(0.15); else pan(0, -panStep); e.preventDefault(); break;
    case 'ArrowRight': if (e.shiftKey) rot(-0.15); else pan(0, panStep); e.preventDefault(); break;
    case 'PageUp': dolly(0.85); e.preventDefault(); break;
    case 'PageDown': dolly(1.18); e.preventDefault(); break;
    case 'n': case 'N': resetNorth(); break;
    case 'u': case 'U': topDown(); break;
    case 'r': case 'R': resetView(); break;
  }
});
addEventListener('keyup', (e) => { fly.keys[e.key.toLowerCase()] = false; });
renderer.domElement.addEventListener('pointerdown', (e) => { if (mode === 'fly') { fly.drag = true; fly.lx = e.clientX; fly.ly = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); } });
renderer.domElement.addEventListener('pointermove', (e) => { if (mode === 'fly' && fly.drag) { fly.yaw -= (e.clientX - fly.lx) * 0.004; fly.pitch = Math.max(-1.4, Math.min(1.4, fly.pitch - (e.clientY - fly.ly) * 0.004)); fly.lx = e.clientX; fly.ly = e.clientY; } });
renderer.domElement.addEventListener('pointerup', () => { fly.drag = false; });
renderer.domElement.addEventListener('wheel', (e) => { if (mode === 'fly') fly.speed = Math.max(20, Math.min(900, fly.speed * (e.deltaY < 0 ? 1.15 : 0.87))); }, { passive: true });
for (const [id, v] of [['fwdbtn', 1], ['backbtn', -1]]) {
  const b = $('#' + id);
  b.addEventListener('pointerdown', (e) => { fly.fwd = v; e.preventDefault(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { fly.fwd = 0; });
}
for (const [id, v] of [['upbtn', 1], ['dnbtn', -1]]) {
  const b = $('#' + id);
  b.addEventListener('pointerdown', (e) => { fly.vy = v; e.preventDefault(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { fly.vy = 0; });
}
$('#streetbtn').onclick = () => {
  const p = camera.position.clone(); setMode('fly'); camera.position.set(p.x, 2, p.z); fly.speed = 14; fly.pitch = 0;
  toast('Street level. Drag to look, arrows to walk, speed buttons change pace.');
};
function updateCamera(dt) {
  if (tween) {
    tween.t += dt / tween.dur; const k = Math.min(1, tween.t), e = k * k * (3 - 2 * k);
    controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromP, tween.toP, e);
    if (k >= 1) tween = null;
  }
  updateCompass();
  if (mode === 'explore') { controls.update(); if (camera.position.y < 4) camera.position.y = 4; }
  else if (mode === 'drone') {
    droneU = (droneU + (62 * dt) / droneLen) % 1;
    const p = droneCurve.getPointAt(droneU), la = droneCurve.getPointAt((droneU + 0.012) % 1); la.y = Math.max(0, la.y - 90);
    camera.position.lerp(p, Math.min(1, dt * 4));
    droneLook.lerp(la, Math.min(1, dt * 2.5));
    camera.lookAt(droneLook);
  } else if (mode === 'fly') {
    const k = fly.keys, sp = fly.speed * (k.shift ? 3 : 1) * dt;
    const yawRate = dt > 0 ? (fly.yaw - (fly.prevYaw == null ? fly.yaw : fly.prevYaw)) / dt : 0;
    fly.prevYaw = fly.yaw;
    const targetRoll = Math.max(-0.4, Math.min(0.4, -yawRate * 0.3));
    fly.roll = (fly.roll || 0) + (targetRoll - (fly.roll || 0)) * Math.min(1, dt * 4);
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    const r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const strafe = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
    fly.rollStrafe = (fly.rollStrafe || 0) + (-strafe * 0.06 - (fly.rollStrafe || 0)) * Math.min(1, dt * 5);
    camera.quaternion.setFromEuler(new THREE.Euler(fly.pitch, fly.yaw, fly.roll + fly.rollStrafe, 'YXZ'));
    const fw = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) + fly.fwd;
    camera.position.addScaledVector(f, fw * sp).addScaledVector(r, strafe * sp);
    camera.position.y += ((k.e ? 1 : 0) - (k.q ? 1 : 0) + (fly.vy || 0)) * sp; if (camera.position.y < 3) camera.position.y = 3;
  } else if (mode === 'follow') { // Phase 3 camera: trail behind the lead rake, smoothed
    const fp = livingCity ? livingCity.followPoint() : null;
    if (!fp) { setMode('explore'); toast('No train running right now.'); }
    else {
      camera.position.lerp(new THREE.Vector3(fp.x - fp.dx * 55, 22, -fp.y + fp.dy * 55), Math.min(1, dt * 2.5));
      followLook.lerp(new THREE.Vector3(fp.x, 8, -fp.y), Math.min(1, dt * 6));
      camera.lookAt(followLook);
    }
  }
}

// ---------- UI ----------
document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => setMode(mode === 'follow' && b.dataset.mode === 'follow' ? 'explore' : b.dataset.mode)));
const tagBtn = $('#tagbtn');
tagBtn.onclick = () => {
  if (measureMode) toggleMeasure(false);
  tagMode = !tagMode;
  tagBtn.classList.toggle('on', tagMode);
  toast(tagMode ? 'Tag mode on. Tap the map to drop a pin.' : 'Tag mode off');
};
$('#measurebtn').onclick = () => toggleMeasure();
const helpEl = $('#help');
$('#helpbtn').onclick = () => { helpEl.hidden = !helpEl.hidden; };
helpEl.addEventListener('click', (e) => { if (e.target === helpEl) helpEl.hidden = true; });
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 3200); }
let meMarker = null;
$('#locbtn').onclick = () => {
  if (!navigator.geolocation) { toast('Location is not available on this device'); return; }
  toast('Finding you');
  navigator.geolocation.getCurrentPosition((p) => {
    const [x, y] = geoToXY(p.coords.latitude, p.coords.longitude);
    const [x0, y0, x1, y1] = DATA.win;
    if (x < x0 || x > x1 || y < y0 || y > y1) { toast('You are outside the Bhayander map'); return; }
    if (!meMarker) { meMarker = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 12), new THREE.MeshBasicMaterial({ color: 0x2f8cff, fog: false })); meMarker.renderOrder = 9; scene.add(meMarker); }
    meMarker.position.set(x, 8, -y); flyTo(x, y, 380); toast('You are here');
  }, () => toast('Could not get your location. Check permission.'), { enableHighAccuracy: true, timeout: 10000 });
};
document.querySelectorAll('[data-weather]').forEach((b) => (b.onclick = () => { env.st.weather = b.dataset.weather; document.querySelectorAll('[data-weather]').forEach((x) => x.classList.toggle('on', x === b)); }));
const tSlider = $('#time'), tLabel = $('#timelabel'), auto = $('#auto');
const ttBody = $('#ttbody');
tSlider.oninput = () => { env.st.t = parseFloat(tSlider.value); };
const fmt = (t) => { const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
const qSel = $('#quality');
function applyQuality(q) {
  quality = q; const Q = QUAL[q]; renderer.setPixelRatio(Q.pr); renderer.setSize(innerWidth, innerHeight);
  if (cars) cars.count = Q.cars; if (livingCity) livingCity.setQuality(q); qSel.value = q;
  for (const c of treeCells) if (c.mesh) c.mesh.count = Math.max(0, Math.min(c.mats.length, Q.trees - c.base)); // same global first-N cap as before, per cell
  env.st.shadows = Q.shadows;
  if (Q.composer) { buildComposer(); if (composer) composer.setSize(innerWidth, innerHeight); }
}
qSel.onchange = () => { autoQ = false; applyQuality(qSel.value); };
let autoQ = true;
let railStatusUpdated = -10;
function updateRailStatus() {
  if (!livingCity || T - railStatusUpdated < 3) return;
  railStatusUpdated = T;
  const s = livingCity.stats();
  $('#railstatus').textContent = s.trains ? s.trains + ' active' : 'No train';
  $('#railmeta').textContent =
    'Visual simulation only \u00b7 ' + s.stops + ' mapped station stops \u00b7 ' +
    s.trains + ' rakes \u00b7 no official timetable or live railway feed.' +
    (s.dispatchMode ? ' 5-minute demo dwell enabled.' : '');
}
const fiveMinuteDispatch = $('#fiveMinuteDispatch');
fiveMinuteDispatch.checked = false;
fiveMinuteDispatch.onchange = () => {
  if (livingCity) livingCity.setDispatchMode(fiveMinuteDispatch.checked);
  railStatusUpdated = -10;
  toast(fiveMinuteDispatch.checked ? '5-minute demonstration dispatch enabled' : 'Normal simulated train dwell restored');
};
$('#dockmenu').onclick = () => { $('#panel').classList.toggle('open'); document.body.classList.toggle('nopanel'); };
$('#nohud').onclick = () => document.body.classList.toggle('nohud');
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight); });
document.querySelectorAll('[data-weather]').forEach((x) => x.classList.toggle('on', x.dataset.weather === env.st.weather));

// ---------- main loop ----------
const clock = new THREE.Clock(); let T = 0, frame = 0, fpsAcc = 0, fpsN = 0, fps = 60, lastQ = 20, lowStreak = 0; // Phase 3 mobile: 20 s warmup before any auto quality drop
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, clock.getDelta()); T += dt; frame++;
  if (auto.checked) { env.st.t = (env.st.t + dt * 0.12) % 24; tSlider.value = env.st.t; }
  updateCamera(dt);
  env.st.focus = mode === 'explore' ? controls.target : camera.position;
  const e = env.update(dt, T);
  if (waterMat) { waterMat.userData.uTime.value = T; waterMat.userData.uWet.value = e.wet; } // Phase 3 weather: rain chops the water
  tLabel.textContent = fmt(env.st.t);
  const Q = QUAL[quality], cp = camera.position;
  for (const l of layers.buildings) { const d = Math.hypot(l.cx - cp.x, l.cz - cp.z); l.m.visible = d < Q.cull + 500; const sh = d < 1700; if (l.m.castShadow !== sh) l.m.castShadow = sh; }
  for (const l of layers.roads) { const d = Math.hypot(l.cx - cp.x, l.cz - cp.z); l.m.visible = d < Q.cull + 500; }
  for (const c of treeCells) { if (!c.mesh) continue; const d = Math.hypot(c.cx - cp.x, c.cz - cp.z); const vis = d < Q.cull + 500; if (c.mesh.visible !== vis) c.mesh.visible = vis; const sh = d < 1700; if (c.mesh.castShadow !== sh) c.mesh.castShadow = sh; if (c.nearGeo && c.farGeo) { const lodGeo = d > 2200 ? c.farGeo : c.nearGeo; if (c.mesh.geometry !== lodGeo) c.mesh.geometry = lodGeo; } }
  for (const grp of [roofCells.tanks, roofCells.stairs, roofCells.spires, roofCells.flags, roofCells.coops, roofCells.lines, roofCells.cloth, roofCells.balc, roofCells.walls, roofCells.acs, roofCells.can, roofCells.clut, roofCells.dish, roofCells.shut, roofCells.tower, roofCells.kit.A, roofCells.kit.So, roofCells.kit.Di]) for (const c of grp) { if (!c.mesh) continue; const dR = Math.hypot(c.cx - cp.x, c.cz - cp.z); const vis = (c.on !== false) && dR < Q.cull + 500; if (c.mesh.visible !== vis) c.mesh.visible = vis; }
  if (window.__roadMat) window.__roadMat.color.setScalar(1 - e.wet * 0.35);
  const wetK = 1 - e.wet * 0.22; for (const m of wetMats) m.color.copy(m.userData.wetBase).multiplyScalar(wetK); // Phase 3 weather: wet ground darkens
  if (lightCells.length) { const lm = lightCells[0].pts.material; lm.opacity = Math.min(1, U.night.value * 1.1); lm.size = 22 * (1 + e.wet * 0.18); const litN = U.night.value > 0.02; for (const c of lightCells) { const d = Math.hypot(c.cx - cp.x, c.cz - cp.z); const vis = litN && d < Q.cull + 500; if (c.pts.visible !== vis) c.pts.visible = vis; c.pts.geometry.setDrawRange(0, Math.max(0, Math.min(c.total, Q.lights - c.base))); } } // same global first-N cap as before, per cell
  if (winCells.length) { const wm = winCells[0].mesh; wm.material.opacity = Math.min(0.92, U.night.value * 1.05); const litW = U.night.value > 0.02; for (const c of winCells) { const d = Math.hypot(c.cx - cp.x, c.cz - cp.z); const vis = litW && c.total > 0 && d < Q.cull + 500; if (c.mesh.visible !== vis) c.mesh.visible = vis; c.mesh.count = Math.max(0, Math.min(c.total, Q.wins - c.base)); if (vis) c.mesh.instanceMatrix.needsUpdate = true; } } // same global first-N cap as before, per cell
  if (livingCity) livingCity.update(dt, T, env.st.t, camera.position, e.wet); // Phase 1.6: distance-cull far actors
  updateRailStatus();
  updateBoats(T);
  if (frame % 2 === 0) updateLabels();
  updateScaleHud();
  if (ttBody && livingCity && frame % 30 === 0) {
    const realChkEl = document.getElementById('realonly');
    if (realChkEl && realChkEl.checked) ttBody.textContent = 'Hidden while Real data only is on.';
    else {
      const rows = livingCity.timetable();
      ttBody.innerHTML = rows.map((r) => '<b>' + r.name + '</b>' + (r.arrivals.length ? '<br>' + r.arrivals.map((a) => (a.boarding ? 'boarding &middot; to ' + a.dest : fmt((env.st.t + a.eta * 0.12) % 24) + ' &middot; to ' + a.dest) + (a.dir ? ' (' + a.dir + ')' : '')).join('<br>') : '<br>no train scheduled') + (r.pattern ? '<br>' + r.pattern : '') + (r.scheduled && r.scheduled.length ? '<br>' + r.scheduled.map((s) => fmt((s.time % 1440) / 60) + ' &middot; to ' + s.dest + ' (' + s.dir + ') &middot; snapshot').join('<br>') : '')).join('<br><br>');
    }
  }
  if (composer && quality !== 'low') {
    const Wn = WEATHER[env.st.weather];
    if (bloomPass) bloomPass.strength = 0.3 + 0.9 * U.night.value + 0.35 * Wn.grey;
    if (gradePass) { gradePass.uniforms.uNight.value = U.night.value; const golden = Math.max(0, 1 - Math.abs(e.el - 0.12) / 0.22); gradePass.uniforms.uWarm.value = 0.02 + golden * 0.055; gradePass.uniforms.uSat.value = 1.14 - Wn.grey * 0.22; } // Phase 3 lighting polish: warm tint at golden hour, rain desaturates
    composer.render();
  } else renderer.render(scene, camera);
  // adaptive quality: 20 s warmup, then two consecutive slow windows drop a tier
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 3) {
    fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; $('#fps').textContent = Math.round(fps) + ' fps';
    lowStreak = fps < 26 ? lowStreak + 1 : 0;
    const stepDown = { ultra: ['high', 'High'], high: ['med', 'Medium'], med: ['low', 'Low'] };
    if (autoQ && lowStreak >= 2 && T - lastQ > 4 && stepDown[quality]) {
      const [next, label] = stepDown[quality];
      applyQuality(next); lastQ = T;
      toast('Dropped to ' + label + ' quality to keep the frame rate up. You can change it in the panel.');
    }
  }
}

window.__cp = { toast, fly, setMode, flyTo, env, camera, controls, errors, get tween() { return tween && { t: tween.t, dur: tween.dur, toP: tween.toP.toArray(), toT: tween.toT.toArray() }; }, snapTo: (px, py, pz, tx, ty, tz) => { tween = null; camera.position.set(px, py, pz); controls.target.set(tx, ty, tz); controls.update(); }, get mode() { return mode; }, get tags() { return tags; }, setQuality: applyQuality, get fps() { return fps; }, addTag, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geoms: renderer.info.memory.geometries, buildingChunks: layers.buildings.length, treeCells: treeCells.length, lightCells: lightCells.length, winCells: winCells.length, roofCells: roofCells.tanks.length + roofCells.stairs.length + roofCells.spires.length + roofCells.flags.length + roofCells.coops.length + roofCells.lines.length + roofCells.cloth.length + roofCells.balc.length + roofCells.walls.length + roofCells.acs.length + roofCells.can.length + roofCells.clut.length + roofCells.dish.length + roofCells.shut.length + roofCells.tower.length + roofCells.kit.A.length + roofCells.kit.So.length + roofCells.kit.Di.length, living: livingCity ? livingCity.stats() : null }), tagMode: (v) => { tagMode = v; } };

load().then(() => {
  applyQuality(quality);
  if (fiveMinuteDispatch.checked && livingCity) livingCity.setDispatchMode(true);
  camera.position.set(-1600, 1100, -3400); controls.target.set(-200, 0, -1100); // overview, then settle toward Bhayandar station
  const s = DATA.pois.find((p) => p[0] === 'Bhayandar');
  tSlider.value = env.st.t;
  const m = hash.get('mode') || 'explore';
  if (m === 'drone') { setMode('drone'); } else if (m === 'fly') { camera.position.set(-300, 220, -2300); camera.lookAt(-242, 0, -1500); setMode('fly'); } else { setMode('explore'); if (s) flyTo(s[2] + 200, s[3] + 100, 1500); }
  document.body.dataset.ready = '1';
  const boot = document.getElementById('cp-boot'); if (boot) { boot.classList.add('cp-hide'); setTimeout(() => boot.remove(), 600); } // Uiverse boot loader out
}).catch((e) => { errors.push('load:' + e.message); console.error('Could not finish loading City Pulse data', e); document.body.dataset.ready = 'error'; const bm = document.getElementById('cp-bootmsg'); if (bm) bm.textContent = 'Could not load the city. Refresh to retry.'; });
loop();
