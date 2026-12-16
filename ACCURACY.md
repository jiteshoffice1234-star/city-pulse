# City Pulse - Geographic Accuracy Report

Date: 2026-12-12 (build v4.15)
Area: Bhayander East and West, Mira Road and surroundings, Maharashtra, India.
Window: 9,560 m x 8,940 m (~85.5 km2), origin 19.295 N, 72.855 E.

## Method and honest labeling

Metrics fall into three classes:

- **Source-coverage checks**: counts and lengths compared against the same
  underlying datasets the map is built from (OpenStreetMap and Overture Maps).
  These measure how much of the source data made it into the render, NOT how
  correct the source data is. They are not independent validation.
- **Independently measured**: compared against a separate reference dataset.
- **Unmeasured**: no independent reference available with free, license-clean
  data. These are excluded from any accuracy percentage.

No overall accuracy percentage is claimed. The 80% target in the project
brief is NOT claimed as met, because key metrics are unmeasured.

## Building footprints

| Metric | Value | Class |
| --- | --- | --- |
| Buildings rendered | 31,215 | source-coverage |
| Reference count (project brief) | 31,885 | - |
| Count coverage | 97.9% | source-coverage (same OSM/Overture pipeline) |
| Positional accuracy vs independent imagery | - | unmeasured |

## Performance architecture (Phase 1.6, started 2026-12-07, branch build)

What was already in place before this phase: per-chunk distance culling for
buildings and roads (visible within the quality's cull radius + 500 m),
frustum culling on chunk meshes with computed bounding spheres, instanced
meshes for trees, boats, street furniture, train rakes and the living-city
crowd and traffic, per-quality caps on trees/lights/vehicles/people, and an
adaptive quality drop when measured fps falls below 26.

Added in this pass, both measurable GPU-cost cuts:

- The night bloom pass runs its mip chain at half canvas resolution. Bloom
  is a blur, so the visual result is unchanged while the pass costs roughly
  a quarter of the pixels it did.
- Shadow-caster windowing: building chunks more than 1,700 m from the
  camera stop casting shadows each frame. The sun's shadow camera covers
  about +/-520 m around the focus point, so far chunks were being prepared
  for a shadow pass that could not include them. (At very low sun angles a
  distant tall building can throw a long shadow; the 1,700 m window is
  deliberately generous about that.)

Fourth pass, Tue 8 Dec early hours: birds join the living city.
Twelve crows (7 on touch) circle overhead by day on wandering orbits
14-32 m up, and as night falls each eases down to a tight low roost at the
nearest park (day factor blends orbit radius, height and flap rate, so the
transition is continuous). Twenty pigeons (12 on touch) work the market,
station and park forecourts: they walk within their zone, steer back at the
edge, and every 8-18 s hop into a short flight with a smooth rise-and-fall
arc peaking around 3.2 m, verified in a node run (arc 0.05 -> 3.25 -> 0.05
m, state machine returns to walk). Birds are two instanced meshes sharing a
4-triangle swept-wing geometry whose Y-flap is driven per instance; quality
tiers set crow and pigeon counts, stats() reports the bird total. Vehicles carry headlights and tail lamps after dark (same pass): two warm-white
lamps at the front and two red at the rear of every shown vehicle, sized to each
archetype's body, fading in with the dusk glow. Road traffic thins late too (same Thu Dec 10 pass): a vehicle curve holds
the full fleet through the day and evening and eases to about a quarter of it
across the deep-night hours (23:00 to 04:30), ramping back at dawn. Streets
quiet down late (Thu Dec 10 early-hours pass): a pedestrian
activity curve holds full crowds through the day and evening, eases to about
15 percent across the late-night hours (22:30 to 04:30) and ramps back at
dawn, with a floor at the station-crowd block so train riders and platform
people stay rendered. Dogs and cats rest at night as well (Wed Dec 9 night pass): their walk
speed and gait ease to zero below the same day-factor 0.25 threshold, and a
GLB animal plays its idle clip while resting. Pigeons settle at night too (same Wed Dec 9 evening pass): their walk
speed eases to zero below the same day-factor 0.25 threshold, startle and
hop-flight triggers switch off while roosted, and the procedural bird's
standing wing squash eases to a roosted value; a pigeon already mid-flight
finishes landing. Crows land at night (Wed Dec 9 evening pass): once the day factor drops
below 0.25 their orbit radius eases to nothing and each crow settles on the
park ground about a third of a metre up, reversing smoothly at dawn; the
procedural fallback bird also folds its wings (wing squash eases to a fixed
perched value), while the GLB crow keeps its static spread-wing pose while
perched, a known visual limit. Before this pass crows circled tightly at
1.1-2.5 m all night instead of landing. A Wed Dec 9
afternoon pass added startle behaviour: a walking pedestrian closing to
about 2.3 m sends a ground pigeon into a short flight directly away from
the threat (7-13 m, slight jitter), with a 4 s calm-down after landing
before it can be startled again; sitting or riding actors and vehicles do
not trigger it.

Third pass, Mon night 8 Dec: traffic signals and junction behaviour.
Major-road junctions are detected from the shared-vertex data of road
classes 0-2 (131 junctions on the current data), each with a two-phase
signal cycle (44 s: green 17 s, amber 3 s, all-red 2 s, staggered per
junction). Signal state is a pure function of simulated time, so every
viewer sees the same phase. Vehicles precompute which junctions lie on
their path (417 path-junction crossings across 230 of the 2,291 drivable
paths) and hold or ease down approaching a red or amber light, clearing the
box if they are already in it. The phase logic was verified conflict-free
(opposite axes never both green) over four simulated cycles in a node run.
Signal geometry is instanced (two poles, two heads, three lamps per head)
and lamp states refresh once per second of simulated time. Car-following
(added the next morning) keeps stopped vehicles spaced. A Wed Dec 9 4:30 PM
pass moved each head off the junction centre onto its approach side, about
7 m out along its axis (the north-south head south of the centre, the
east-west head east of it), each on its own pole with the lamps facing the
approaching traffic; which side each axis takes is a stylized
approximation, not a survey of where real signals stand. The same pass
fixed a bug the 12:42 PM draping pass had introduced in the lamp refresh
(an out-of-scope height reference that would throw on every
simulated-second refresh in the browser; syntax checks cannot catch scope
errors, so tools/test_signals.mjs now extracts the signal block and runs
it against a minimal THREE stub, asserting placement, terrain draping and
lamp states over a full cycle).

Second pass, same day: the living-city layer distance-culls its actors.
Every simulated person, animal and vehicle more than 2,600 m (map distance)
from the camera skips its per-frame pose and animation work and renders as
nothing; simulation (walking, bus stops, train rides) keeps running so
actors resume exactly where they were when the camera comes back. The page
stats readout now reports how many actors were culled last frame, so the
number is verifiable in the browser console, not estimated. Far actors were
previously still paying full matrix-update cost each frame even though they
are sub-pixel from that distance.

Numbers: the only fps figures on file are from browser spot checks and are
device-dependent, so this file records the mechanism, not a claimed speedup.
Living-city actors and traffic counts are already capped per quality tier.

## Terrain / road / rail elevation alignment (added 2026-12-07, branch build)

The 24 m elevation grid (`terrain.bin`, Mapzen Terrarium / Copernicus GLO-30,
relief above a 20 m urban base) is now the height reference for roads, rail
and buildings, not only trees:

- Roads, their edge lines, sidewalks and centre dashes are draped on the
  relief vertex by vertex (roads are painted on the surface, not cut-and-fill
  terraces, so steep hillside stretches stay an approximation).
- Rail lines drape the same way; on the real data the whole corridor sits at
  0 m relief (the Western Railway line runs the coastal plain), so nothing
  moves there.
- Buildings sample the terrain at their centroid and four bbox corners and
  embed 0.5 m into the highest sample; on the flat plain the behaviour is
  byte-identical to before.

Measured on the current data: 2,022 of 31,215 buildings (6.5%) get a raised
base (max 93.3 m at the national-park edge), 748 of 31,351 road vertices sit
above 1 m relief (max 44.1 m), and rail relief is 0.00 m everywhere. These
are source-coverage numbers against the same elevation grid the render uses,
not independent validation. Living-city actors (pedestrians, animals,
birds and road vehicles) now sample the same elevation grid every frame and
follow the relief on the hilly east edge; on the flat plain the sampler
returns 0 m and behaviour is unchanged. Trains stay at plain level because
the mapped rail corridor sits at 0 m relief everywhere. Actor ground height
comes from bilinear sampling of the 24 m elevation grid while road paint
drapes vertex by vertex, so on steep hillside stretches feet and wheels can
sit a fraction of a metre off the painted road; no measured-height claim is
made for actors.

## Building archetypes (inferred, added 2026-12-07, branch build)

`archetypes.js` infers one of six archetypes for every building from geometry
only (height, footprint area, elongation): high-rise tower, high-rise slab
block, mid-rise block, walk-up building, low-rise building, small
sheet-roofed structure. This is an inference for rendering and the info card,
not a data field: the source datasets do not carry a per-building land-use
type into city.json, and every place it is shown says "inferred from shape,
not a data field".

Distribution on the current data (31,215 buildings): low-rise 21,736,
walk-up 3,697, small sheet-roofed 3,679, mid-rise 2,028, high-rise slab 63,
high-rise tower 12. The small tall-building counts follow from the data
itself: most dataset heights are low level defaults (see Building heights
above), so few buildings reach the >=24 m tower threshold.

Rendering changes driven by the archetype: small structures get corrugated
steel / rust sheet roofs instead of tile colours and read slightly darker;
parapet terraces now extend to tall and mid-rise blocks, not only buildings
under 14 m. The info card shows the archetype with the inference caveat.

## Cross-source overlap check (added 2026-12-07, branch build)

`node tools/compare_geo.mjs city.json` indexes every footprint on a 64 m grid,
finds pairs whose outlines actually overlap, and measures the overlap by
scanline sampling (2 m, refined to 0.5 m for near-identical pairs). Buildings
here were merged from OpenStreetMap and (via Overture) Google Open Buildings
and Microsoft ML Buildings, so a near-identical pair is most likely the same
real building ingested from two sources, and a heavily-overlapping but offset
pair is cross-source misalignment. The tool reports candidates; it does not
decide which copy is right.

| Metric | Value (7 Dec 2026) | Class |
| --- | --- | --- |
| Buildings indexed | 31,215 | source-coverage |
| Pairs with >=20% overlap of the smaller footprint | 100 | source-coverage |
| Near-duplicates (>=85% overlap) | 11 | source-coverage |
| Heavy overlap (50-85%) | 3 | source-coverage |
| Partial overlap (20-50%) | 86 | source-coverage |
| Centroid offset of dup/heavy pairs | p50 9.8 m, p90 44.3 m, max 48.5 m | source-coverage |
| Footprint area double-counted by near-duplicates | ~5,605 m2 | source-coverage |

Honest note: these are same-pipeline consistency numbers, not independent
validation. 11 duplicate candidates out of 31,215 buildings (0.04%) is small;
the 86 partial-overlap pairs are mostly adjacent structures sharing a wall and
need case-by-case review before any removal. Runs in CI on every data push.

## Building heights

| Metric | Value | Class |
| --- | --- | --- |
| Buildings with a dataset-provided height value | 15,816 (50.7%) | source-coverage |
| Buildings with estimated heights | 15,399 (49.3%) | estimated |
| Independently measured heights | 0 | unmeasured |

Honest note: many dataset-provided heights are small round values (3.0-4.0 m)
that are level-count defaults rather than physical measurements. The true
measured share is unknown and smaller than 50.7%. Estimated heights are never
labeled as measured in the app.

## Roads

| Metric | Value | Class |
| --- | --- | --- |
| Total road length rendered | 597.2 km | source-coverage |
| Highways/arterials (class 0-1) | 43.3 km | source-coverage |
| Major roads (class 2-3) | 90.0 km | source-coverage |
| Local streets (class 4-6) | 463.9 km | source-coverage |
| Road-length coverage (brief figure) | ~94% | source-coverage (same pipeline) |
| Road position vs independent reference | - | unmeasured |

## Railway

| Metric | Value | Class |
| --- | --- | --- |
| Track length rendered | 59.4 km (incl. yard sidings) | source-coverage |
| Stations | Bhayandar, Mira Road, Mira Road Station East rendered at OSM positions | source-coverage |
| Alignment vs independent reference | - | unmeasured |
| Level crossings rendered | 57 (computed from road/track geometry intersections) | derived, not surveyed |

## Landmarks and places

| Metric | Value | Class |
| --- | --- | --- |
| Named POIs (stations, hospitals, schools, banks, worship, etc.) | 1,016 | source-coverage (OSM) |
| Localities/villages labeled | 18 | source-coverage (OSM) |
| Bus stops | 59 (real OSM highway=bus_stop nodes) | source-coverage (OSM) |
| Position vs independent reference | - | unmeasured |

## Terrain

| Metric | Value | Class |
| --- | --- | --- |
| Source | Mapzen Terrarium tiles (AWS Open Data), includes Copernicus GLO-30 DEM | - |
| Grid | 24 m, window-wide | - |
| Elevation range in window | -20 m to 215 m | source data |
| Rendered relief | clamped above a 20 m urban base so the flat city core stays flat | rendering choice |
| Elevation accuracy vs independent reference | - | unmeasured (GLO-30 spec is ~10 m vertical, not verified locally) |

## Satellite imagery

| Metric | Value | Class |
| --- | --- | --- |
| Source | EOX Sentinel-2 cloudless 2016 (CC BY 4.0), zoom 14 | - |
| Ground resolution | ~10 m/px | source data |
| Alignment vs ground truth | - | unmeasured |
| Imagery date | 2016 mosaic | known limitation |

## Water, wetlands, coastline

Rendered from OSM water/river polygons (241 water polygons, 50 river/creek
segments, sea polygon). Coastline alignment vs independent reference:
unmeasured.

## Summary

Measured (source-coverage only): building count 97.9%, road length ~94%,
50.7% of buildings carry a dataset height value, 59 real bus stops, 57
derived level crossings, 1,016 POIs.

Unmeasured (excluded from any accuracy claim): building positional accuracy,
building height accuracy, road positional accuracy, railway alignment,
landmark positional accuracy, imagery alignment, terrain elevation accuracy,
coastline alignment.

Known limitations: 2016 imagery, ~10 m/px resolution, ~49% of building
heights estimated, level-crossing positions derived from geometry (a crossing
that is really a bridge may show a gate), hawker stalls and auto-rickshaw
queues are synthetic placements near stations (not surveyed), people and
vehicles are illustrative.

## Tue Dec 8, 4:28 AM IST - Phase 2: labelled simulated train timetable
- living_city.js exposes timetable(): per station (Bhayandar, Mira Road) the next up-to-3 arrivals from each active train's live position, speed and remaining dwell, with a boarding flag when a train is dwelling at that station. Intermediate-stop dwell (22 s est.) only applies when a rail serves more than two stops; with the current two-station geometry each station has exactly one stop per rail, so etas are travel time + remaining dwell only.
- main.js renders a "Timetable (simulated)" panel in the side panel, refreshed every 30 frames, arrival clock times from the city clock (env.st.t) at its 0.12 h/s rate, and hides the panel body while Real data only is on (trains are simulated extras).
- The panel is explicitly labelled simulated; the muted note says times follow the trains running in the scene, not a real-world schedule. No real IST timetable data is claimed anywhere.
- Verified: node --check on living_city.js and main.js; node test of the estimator on a two-station rail (boarding flag, wrap case, remaining dwell added, sorted etas, 3-shown cap); tools/validate_city_data.mjs passed. Cache bumped 4.17 -> 4.18.

## Tue Dec 8, 6:26 AM IST - Phase 2: car-following gap
- living_city.js now groups vehicles per path and direction each frame, sorts each lane by track position and gives every vehicle a gap to the vehicle directly ahead (circular adjacency on loop-shaped paths, open ends on straight roads so a wrap-teleport never counts as a neighbour). Gap = raw distance minus both half-lengths (car 4.2 m, auto 2.6, bus 9.5, truck 7.5, two-wheeler 1.8) minus a 1.2 m buffer.
- Movement is capped: a vehicle eases from full speed to a stop across an 8 m gap band and can never advance past its leader's rear. Buses between stops and plain traffic both use the same cap; bus-stop snaps and red-light clearing are untouched.
- Coincident spawns skip clamping so they separate instead of deadlocking; opposite directions never interact.
- Verified: node --check on living_city.js and main.js; node test (gap formula, follower never crosses a moving or stopped leader over 200 frames, loop wrap adjacency, coincident spawn separation, opposite-direction isolation); tools/validate_city_data.mjs passed. Cache bumped 4.18 -> 4.19.
### Phase 2: boarding / dwell / disembark state machine (commit under test)
- Boarding: station-platform pedestrians walk to the platform during a train's dwell and board after ~6 s on it (pre-existing).
- Disembark: a riding pedestrian keeps riding past a 34 s threshold but only steps off when its train is dwelling at a station (doors open). It steps onto the platform beside the train (same +14 m platform offset the boarding walk-in targets), picks the nearest pedestrian path, idles 2-5 s, then resumes normal walking. The old behaviour teleported the passenger to a random station the moment the threshold passed, regardless of the train's position.
- Full loop: disembarked passengers rejoin the platform pool and can board again on a later dwell.
- Counters: livingCity.stats() now reports boardings and disembarks, so the cycle is observable rather than assumed.
- Limits: passengers board/disembark as point actors; no per-door flow, no platform crowd density model. The train state machine (dwell 18-26 s, doors open during dwell) is unchanged.
- Verified: node --check; node test of the replica state machine (board during dwell, stays riding past the 34 s threshold while the train runs between stops, disembarks only at a dwell, re-boards on a later dwell, counters consistent). Note: the first test run failed due to a gating mistake in the test replica itself (the ride-position sync was run unconditionally), not in the module; the module's block is fully gated by the riding flag.

## Street furniture (Phase 3)

Street lamps, park benches and market stalls are CC0 models instanced at deterministic placements derived from real road and POI geometry: lamps every 55 m along class 0-1 roads, offset 5.4 m from the centreline on alternating sides, skipped within 15 m of a mapped junction or 25 m of another lamp (max 8 per road); up to 3 benches per mapped park zone, 1-2 stalls per marketplace zone, and a roofed waiting shelter at every mapped bus stop (set back 6.2 m from the nearest road centreline, aligned along it). Placement is decorative approximation from mapped geometry, not a survey of where real furniture stands. Counts are capped per quality tier (lamps 50/100/170, benches 12/22/32, stalls 4/8/12 for low/med/high). Lamp glow at night is an emissive approximation (warm spheres at the arm tips plus a faint additive ground pool), not real light sources. Furniture, palms, street trees, bushes and traffic signals are draped on the same elevation grid at placement time, so lamps, benches, stalls and signals no longer float over or sink into hilly ground. Like the actors, placement samples the 24 m grid, so on steep stretches a lamp or signal can sit a fraction of a metre off the draped road edge; on the plain the sampler returns 0 m and placement is unchanged.

- Two-wheelers creep to the front at a red light (Dec 11, 2026): while a bike is held fully at red (sigF 0, level-crossing barrier up, red-stop line still 5.2 m or more away) it creeps forward at 0.65 m/s instead of standing still, always capped by the gap to the vehicle ahead, so bikes bunch nose-to-tail toward the stop line. Amber never triggers a creep and the level-crossing hold is unaffected.
- Platform crowds gather before a train arrives (Dec 11, 2026): the platform crowd shares the same boarding slots the dwell-time boarding uses, and once a train is inbound to its nearest stop (4 to 180 m ahead on the corridor) the standing crowd drifts toward those slots at dt*.3, so people are already lined up along the platform edge when the train pulls in. Sitting NPCs stay seated until dwell, boarding and the dwell cluster are unchanged, and after departure the crowd resumes its normal wander.
- Buses skip empty stops (Dec 11, 2026): a bus only takes its 6 to 14 s dwell when someone on board is getting off at that stop or a passenger is waiting at the shelter within 25 m of the stop point; with neither, it cruises past and latches the stop as served. Passengers who never got picked up give up on their own existing timer, so a skipped stop reads as a miss, not a freeze.
- Footpath crowding (Dec 11, 2026): pedestrians on the same footpath lane no longer walk through each other. Walkers compress into queues behind anyone slower or standing (sitting, talking, waiting and idle peds count as stationary), capping their speed to the person ahead within 1.5 m, with a 0.25 m/s shuffle floor so any jam dissolves instead of freezing. Riders, bus riders and mid-road crossers are excluded; the per-ped follow factor is recomputed every frame.
## Sat Dec 12, 12:25 AM IST - rain changes how people move (inferred)
Rain is read live from the weather state (rainWet, same source as the umbrellas and crowd thinning notes below). Walking pedestrians hurry: up to 30% faster as rain peaks (child hurry unchanged). Road traffic slows by up to 18% in the same conditions, applied at the same two advance sites that carry the signal and level-crossing factors; the two-wheeler red-queue creep itself stays 0.65 m/s and dwell, boarding and level-crossing hold distances are untouched. No measured Bhayander speeds back this figure; it is a readable simulation convention.

## Sat Dec 12, 2:25 AM IST - market stall browsing (inferred)
Walking pedestrians who pass within 7 m of a market stall occasionally stop to browse: they idle 4-12 s at their current sidewalk spot, then rejoin the walk with a 90-180 s cooldown before browsing again. Queueing treats them like any stationary pedestrian, so small crowds gather around stalls. Browsing does not start once rain is meaningfully wet (same rainWet source as the umbrellas), and existing placements are untouched. The pause rate is a readable simulation convention, not a measured Bhayander figure.

## Sat Dec 12, 4:25 AM IST - road traffic yields to crossing pedestrians (inferred)
Road traffic now holds for a pedestrian who is actually mid-crossing on that road: each frame, vehicles (buses included) check the point 6 m ahead of them against a 3 m radius around every active crosser and stop until the crosser clears, instead of driving through the crossing. Signal-gated crossings were already vehicle-red on the ped walk, so this mainly covers mid-block crossings at bus stops and unsignalised spots. The two-wheeler red-queue creep does not run while a crossing pedestrian holds the lane, car-following gap, dwell and level-crossing hold distances are untouched, and riders (train/bus passengers) are never counted as road crossers. The 6 m / 3 m yield window is a readable simulation convention, not a measured Bhayander figure.

## Sat Dec 12, 6:25 AM IST - next-train indicator boards on platforms
Each station platform now carries a double-sided indicator board (canvas-rendered, 9x3.4 m plane at platform height) refreshed every 2 s of sim time from the same simulated timetable the stats API already exposes: station name, the next two arrivals as destination plus now boarding or whole minutes to go, and a SIMULATED label printed on the board itself so no viewer can mistake it for a real-world departure board. Boards mount on the platform side the crowd gathers on; no real schedule data is used.

### Railway level crossings (Dec 10, 2026)

Where the corridor crosses a major road, a barrier pair stands on the road shoulders and drops while a train is within 130 m ahead on the corridor (or until the full 12-coach rake, about 257 m, has cleared behind it), lifting again once it clears. Crossings are found geometrically (rail samples against the road-segment grid, near-parallel stretches rejected) and capped at 16. Each barrier post carries a red warning lamp that flashes alternately at about 1.6 Hz while the barrier is down and stays dark when it is up. Road traffic respects the barriers: drivable paths are matched to each crossing at build time (same grid search as the signal crossings) and a vehicle eases down from 26 m out, holds hard from 13 m, and clears through if it is already within 4.5 m of the tracks so nobody stops on them. The barrier trigger itself stays signal-independent (train position only). Vehicles read the barrier state one frame behind, which is visually irrelevant.

### Train headlamps at night (Dec 10, 2026)

Each rake's lead coach carries a warm headlamp pair at the front, fading in with dusk (same day-factor as the vehicle lamps) and hidden together with the procedural rake whenever the detailed GLB rake loads. Placement is stylized (two 16 cm spheres on the lead coach's front face), not measured from a real EMU headstock.

### Train coach interiors (Dec 8, 2026)

Coach interiors (floor, ceiling, handrail poles, ceiling light strip) are a procedural stylized approximation placed from the same coach transforms, not measured from real EMU carriages. Visible through the window band and when the camera enters a coach in Fly mode; hidden together with the procedural rake whenever the (still unbundled) detailed GLB rake loads.

### Lit windows at night (Dec 10, 2026)

After dark the town shows scattered lit windows: a single instanced layer of small warm/cool quads placed flush against building facades, candidates collected per facade slot and per floor then shuffled and capped (700/1800/3400 per low/med/high; touch halves the cap). Lit fraction (58 percent) and colours are random, and placement derives from the mapped building footprints, not a survey of where real windows are or which are actually lit. Daytime shows none (opacity 0); temples (ty 4) are skipped. On hilly terrain each window samples the elevation grid for its own height.

## Thu Dec 10, 6:50 PM IST - Phase 2: two-wheeler traffic archetype
- The road fleet gains a motorcycle/scooter archetype (about 20 percent of spawns, the most common powered two-wheeler share on Mumbai suburban roads is stylised, not measured): a procedural 0.62 x 0.55 x 1.7 m body with a dark rider block on the seat, two instanced wheels (wheel scale 0.7) on the centreline fore and aft, and eight saturated scooter paint colours picked per instance.
- Two-wheelers run the same road-aware traffic as everything else: car-following gap (half-length 0.9 m, the shortest in the fleet), red-light easing, level-crossing holds, night thinning and per-archetype lamp anchors (two small lamps at +-0.25 m, y 0.78, front/back +-0.8 m). Spawn speed 11.5 m/s, quicker than cars, slower than nothing.
- No GLB swap: two-wheelers stay procedural (the assets folder has no licensed two-wheeler model), so the asset-actor path zero-scales the bike layers exactly like the other procedural fallbacks.
- Verified: node --check on living_city.js; node test tools/test_bike.mjs (spawn mix, wheel slots, lamp anchors inside the silhouette, wiring in every mesh list); all twelve earlier node tests and validate_city_data.mjs pass. Cache bumped 4.44 -> 4.45.

## Thu Dec 10, 8:55 PM IST - Phase 3: zebra crossings at signal junctions
Every signalised junction now carries white zebra bands across each real approach leg: five 0.5 m stripes at 0.92 m pitch per leg, the band centred 10.5 m out from the junction centre, so it sits between the signal head (7 m) and the vehicle stop line (13 m hold). Stripe length spans the approach road's true width from its class (18/15/12 m for classes 0/1/2, minus a 1.5 m edge margin), draped on the relief at road-surface height +5 cm, with per-class surface offsets (0.3 + (6-k)*0.03). Legs are placed only on axes that actually carry a mapped road (the hasB gate records whether a cross-classified road was found), so bends and one-road junctions get no phantom stripes. One static InstancedMesh allocated at junctions*4*5 quads with the count trimmed to the real total (1,960 stripes across 131 junctions on the current data), added to the layer toggle and to stats(). Verified by the new tools/test_zebra.mjs (placement, pitch, rotation, draping, allocation, hasB leg counts against real city.json) plus extended assertions in tools/test_signals.mjs; all fourteen tests and validate_city_data pass. Cache 4.46.

## Fri Dec 11, 8:25 AM IST - pedestrians wait at bus shelters

- Walking pedestrians that pass within 2 m of a mapped bus stop's refined s value, on the same side of the road as its shelter, pause there about 25% of the time for 5-14 s (n.wait={bus:st}, walk swing off, facing the road), then continue with a 20 s cooldown. Stop positions refine the coarse nearestPath projection with a 2 m local scan (step up to 45 m off), and the shelter side is computed from the stop's actual offset direction, so nobody waits across the road from the shelter.
- Pedestrians hold at level-crossing barriers: a walking ped 0.3-3 m short of a crossing whose barrier is down (cr.ang<0.7, the same gate vehicles use) stops and faces along the road (n.wait={lc}) until the barrier lifts (crosses on lift with an 8 s cross cooldown); a 60 s give-up keeps nobody frozen forever (20 s cooldown after giving up). The check honours the 14 s cross cooldown so freshly crossed peds do not double-wait. Peds already past the stop point keep walking through; new crossings cannot start while the wait holds. The wait branch now has three cases: bus, level crossing, signal.
- The wait branch now splits signal waits (kerb on walk red, from 82bc738) from shelter waits; the animation gate walking=n.mode==='walk'&&!n.wait covers both. Passengers board: shelter waiters board a dwelling bus within 15 m only when the bus is on the shelter side of the road (side sign gate, so an opposite-direction bus is never boarded), ride it standing, and alight at its next different stop, walking out to the sidewalk on that stop's shelter side when the stop is mapped (parity sign fallback). Far-side commuters: a ped on the opposite sidewalk passing a stop within 2 m jaywalks across (12% per eligible frame, dwelling buses excluded, no vehicle within 28 m approaching from either direction on the same road) to the shelter-side sidewalk at the stop, then waits there under the same rules.
- tools/test_shelter_wait.mjs: wiring assertions (map build, trigger, side check, refinement scan, cooldowns, kerb-wait strings intact).

## Fri Dec 11, 6:25 AM IST - station nameboards

- Each of the three built stations (Bhayandar, Mira Road, Mira Road Station East) now carries two Mumbai-local yellow nameboards: a canvas-rendered texture (#f6c500 background, black border, bold auto-shrinking station name from the real POI data) on a 3.4 x 1.05 m double-sided panel on a pole at the platform edge (6 m toward the track from platform centre), one at each end of the 200 m platform (s = +/-60 m along the track).
- Panels face along the platform normal; a second opposed plane makes the board readable from both sides. MeshLambert so the boards darken after dark with the rest of the scene.
- Cache hygiene fix: index.html's main.js?v tag had lagged at 4.44 while main.js had moved to 4.50 through six commits; bumped to 4.51 alongside the living_city import so both loaders version-lockstep again.
- tools/test_station_boards.mjs: wiring assertions (helper uniqueness, canvas texture, yellow background, auto-shrink, double-sided faces, board count and placement anchors).

## Fri Dec 11, 4:25 AM IST - pedestrians wait at the kerb on the walk red

- Of the pedestrians that reach a zebra band while the walk signal is red, about 30% stop at the kerb and face the road instead of walking past; they stand (walk-swing animation off, idle bob only) until their walk green arrives, then cross with the same red-time-remaining gate as direct crossers (85% take the first eligible window).
- Waiters give up after 25 s and continue along the sidewalk with the usual 14 s cooldown, so nobody waits forever at a band they arrived at late in the red phase.
- Waiting peds hold their along-path position (s frozen) while waiting; crossing resumes the normal walk state afterwards. Animation gate walking=n.mode==='walk'&&!n.wait covers both the procedural and GLB human paths.
- test_crossings.mjs wiring extended (n.wait={trig}, animation gate, 25 s give-up).

## Fri Dec 11, 2:25 AM IST - pedestrians cross at the zebra crossings

- Crossing sites: for each zebra band, the s value on the matching road path where a sidewalk pedestrian reaches it, found by grid-hash junction lookup, axis-alignment and per-sample lateral/along checks (buildCrossTriggers, 82 sites across 62 road paths).
- Pedestrians walking their sidewalk now cross the road at the band when the walk signal is green: crossing starts only while that approach holds vehicles at red with enough red time left to finish (distance over 2x the sidewalk offset at 2.2x walk speed plus a 20% buffer), some peds keep walking instead, and a cooldown stops immediate re-triggers. Crossing peds walk the diagonal from one sidewalk centre to the other plus 3 m forward, then rejoin normal walking.
- Vehicles already hold at red 13 m out with the bands at 10.5 m, so crossing peds cross in front of the stopped queue.
- New tools/test_crossings.mjs extracts buildCrossTriggers plus the shared at() sampler and verifies every trigger: on the aligned axis, 8-13 m along the axis from the junction centre, within 5 m lateral, red-start offset inside the 44 s cycle. Stats gains crossingsWalked.

## Fri Dec 11, 12:35 AM IST - pedestrian signal lamps

- Two 0.15 m sphere lamps (red 0xff3b30, green 0x30d158) mounted on each of the 262 signal poles at 2.4 m height, 0.4 m offset toward that approach's zebra crossing.
- Phase logic is the inverse of the vehicle phase on the same approach: walk green lights exactly while vehicles hold at red, walk red whenever vehicles see green or amber. Same per-second refreshSignals path, same InstancedMesh treatment (frustumCulled false, renderOrder 8), added to the visibility toggles.
- 131 junctions x 2 poles = 262 ped lamp pairs. New test tools/test_ped_signals.mjs checks the wiring; test_signals.mjs now asserts the inverse phase over 44 simulated seconds.

## Thu Dec 10, 10:35 PM IST - Phase 2: left-hand traffic lanes and sidewalk walking
Lane discipline on the road fleet, which until now drove strung out along the shared path centreline with opposing traffic overlapping head-on. Every vehicle now sits in the left-hand lane of its travel direction: the lateral offset is LANE[kind] (4.5/3.75/3/2.35 m, a quarter of the class-0-3 road widths 18/15/12/9.5), signed by travel direction (India drives left), applied at all three placement sites (camera cull, asset-actor GLB vehicles, procedural instanced vehicles; wheels and lamps follow the vehicle matrix). Also fixed in the same pass: road vehicles faced the path direction regardless of travel direction, so every dir<0 vehicle drove backwards; heading now flips with dir (yaw = atan2(q.dx*dir, -q.dy*dir)), the same correction the trains already had. Pedestrians leave the road centreline entirely: they now walk the sidewalk ribbons (SIDEW[kind] = w/2+1.3 for classes 0-2, matching the 2.4 m sidewalk geometry offsets in city.js buildRoads) or the kerb (4 m) on class-3 roads, sign by index parity, with the wander tightened from 2 m to 0.7 m so nobody drifts into traffic. Along-path logic (car-following gaps, signal and level-crossing holds, bus stop dwell distances) is unchanged - offsets are purely lateral. Verified by the new tools/test_lanes.mjs (tables, wiring at all five sites, stale-string absence, left-hand math for four sample headings, dir-flip forward vectors); all fifteen tests and validate_city_data pass. Cache 4.47.

- Crow flush (v4.64): crows circle on procedural paths; a crow whose ground sits within 150 m of an active train bursts about 7 m upward with faster wing flaps, easing in and out over ~0.4 s. Procedural, not an observed flock response; radius and rise are chosen for readability, not measured.

- Pigeon flush (v4.65): a pigeon whose ground sits within 60 m of an active train takes off in a short flight away from the track (8 to 14 m), with a 5 s calm-down before it settles again; the earlier flush from nearby pedestrians is unchanged. Procedural, not an observed flock response; radius chosen for readability, not measured.

- Stray dodge (v4.66): road vehicles cache their ground position each frame; a stray dog or cat within 7.5 m of a vehicle turns away from it (heading normalised) and hurries at up to about 1.9x its walk speed for about a second, then settles. The radius is chosen for readability, not measured from strays; night roosting and wander direction changes are unchanged.

- Stall keepers (v4.67): one vendor per market stall (up to 8) stands about 0.9 m off the stall facing it, anchored idle so the browsing crowd flows around them; vendor vi is hidden whenever stall vi is culled by the quality setting. Standing spots are procedural, not survey positions.

- Stall lanterns (v4.68): a warm lantern sphere (procedural, radius 0.16 m) glows above each market stall after dark, its opacity driven by the same night factor as the street-lamp glow (0.85 vs 0.95), so stalls stay findable at night; lantern count follows the stall quality tier (up to 12 visible on high). Lantern height 1.55 m above the stall ground is a placement estimate, not measured from the stall GLB. New test tools/test_stall_lanterns.mjs checks the wiring.

- Train tail lamps (v4.69): every active rake now carries a red tail lamp pair (procedural spheres, radius 0.14 m) on the last coach rear face at the same wall-band anchor the front headlamps use, always lit as on real EMU rakes, so a rake leaving or facing away is still recognisable as a train at a glance. The lamp mesh is wired beside the headlamp mesh with its own setup line; the existing headlamp wiring and test (tools/test_train_lamp.mjs) stay untouched. New test tools/test_train_tail_lamps.mjs checks the wiring. Lamp size and position are procedural placement, not measured from the coach mesh.

## Rail ballast and sleepers (v4.70)

- A dark gravel ballast band (4.2 m wide) and brown-grey sleepers (2.7 m ties every 2.5 m) are laid under each rail path in living_city.js, instanced once at init and following the terrain.
- Sleeper spacing 2.5 m is a VISUAL choice for readability at game-camera distances, not a measured Indian Railways spec (real broad-gauge spacing is much denser).
- Sleeper and ballast heights are chosen so their tops sit just below the EMU wheel bottoms (coach centre 2.0, wheels at -1.58, radius 0.38); they are placement estimates against the shipped geometry, not measured from the corridor.

## Railway colour-light signals (v4.71)

- Each station approach now carries a colour-light signal (mast, two-lamp head, red over green) on each travel direction, one per station stop.
- Signal placement is procedural, not a survey of Indian Railways signalling: 90 m before the station along the travel direction, 3.2 m to the driver's left of the track, mast 4.6 m, head at 5.1 m.
- The aspect logic is a readable simplification, not prototype signalling: red while an active train on the path is within 240 m ahead of the signal along the corridor or already inside the block up to the station (including dwell), green when the approach is clear. Real Western Line signalling uses permissive block sections and route locking that are not modelled here.

## 2026-12-13, 00:55 IST - taxi and scooter vehicle meshes completed (v4.73->v4.74)
Jitesh's Dec 12 traffic commit added placement lines for taxi and scooter vehicle types but the two instanced meshes they referenced were not declared, so the live traffic loop threw a ReferenceError on the first visible vehicle and the map froze. This run declared both meshes so the lines he wrote work: taxi is a kaali-peeli box (black body, yellow roof via per-face materials, car-sized 1.9x1.05x4.25 m); scooter is a small red two-wheeler box (0.42x0.75x1.55 m). Both are wired into the scene, cull, asset-actor, needs-update, visibility and quality-count lists alongside the existing archetypes. No vehicle is assigned a taxi or scooter type yet, so both stay invisible until traffic type assignment is added; colors and dimensions are procedural visual choices, not measured Mumbai vehicle data.

## 2026-12-13, 02:50 IST - traffic mix assigned to the taxi and scooter meshes (v4.74->v4.75)
Jitesh's taxi/motorcycle/scooter placement lines now get traffic: the spawn ladder assigns bus ~10%, auto ~16%, truck ~9%, bike ~17%, motorcycle ~14%, taxi ~10%, scooter ~8%, car ~17% of the fleet (sequential independent draws, so shares are approximate). Motorcycles reuse the bicycle mesh plus its rider, scooters get a smaller wheel scale (0.62) and the two-wheel layout, taxis run at car speed, and the VLIGHTS lamp-anchor table gains motorcycle, taxi and scooter entries. No surveyed share data stands behind these percentages: they are procedural visual choices for a lively street mix, not a count of real Bhayander traffic.

## 2026-12-13 04:55 IST - junction turns (v4.76 / build 4.57)
- Non-bus vehicles crossing a signalised junction on green may now swing onto a crossing street instead of always running straight through: a junction turn graph indexes which drivable paths meet at each signalised junction; ~30% of approaches turn when a cross street with a different axis exists.
- The vehicle switches path at the junction, picks the point on the target path closest to its current position (within +/-6 m of the junction's own nearest point), resets its following gap, and takes a fresh direction. Buses are excluded so their boarding routes stay intact.
- ESTIMATE, not surveyed: the 30% turn rate and the lane "swing" (an instant lane change onto the cross street, not a curved arc) are visual choices for a believable Bhayander street feel, not counts or geometries measured on real junctions.

## 2026-12-13 06:45 IST - scheduled UP/DOWN service modelling (v4.77 / build 4.58)
- Western Line corridor now runs a labelled simulated service pattern: UP = toward Churchgate (south), DOWN = toward Virar/Dahanu (north), following WR convention. Headway bands (min): UP 4 (05-11) / 9 (11-16) / 4 (16-21) / 12 (21-24) / 15 (00-05); DOWN 4.5 / 10 / 4.5 / 12 / 15.
- Timetable rows and platform boards now carry the direction tag (UP/DOWN per station latitude order, southern station receives UP) and a scheduled-pattern line ("UP every ~4 min, DOWN every ~10 min (sim)") that follows the sim clock via the dayTime living_city already receives. Arrival ETAs stay live-position estimates as before.
- ESTIMATE, not official: these are typical-pattern headways written into the sim, NOT an extracted official Western Railway timetable (the real one remains un-extracted, listed in IMPLEMENTATION_REPORT.md as not completed). The railway panel still states "no official timetable or live feed", which stays true.

## 2026-12-13 08:50 IST - railway headways fitted to a published timetable snapshot
Extracted the direct Virar<->Churchgate service times from a published Western Line timetable snapshot
(trainhelp.in, page updated 2026-08-08, extracted 2026-12-13) into data/wr_timetable_snapshot.json
(126 UP, 119 DOWN departures, with provenance). Derived average headway per band from that data and
replaced the invented bands in WR_SERVICE: UP 5-11h 8 min, 11-16h 9, 16-21h 11.5, 21-24h 11, 00-05h 57;
DOWN 5-11h 9, 11-16h 9.5, 16-21h 9.5, 21-24h 14.5, 00-05h 86.5.
ACCURACY: these are direct Virar<->Churchgate services only. Real corridor frequency at Bhayandar is
HIGHER, because locals originating at inner stations (Borivali and closer) also run; the snapshot sets a
floor, not the full service. Still labelled simulated; not the official timetable or a live feed.
The earlier 4/4.5 min peak figures were estimates and have been replaced by the fitted ones.
Next candidates: add the inner-origin (Borivali/Dadar/Andheri-origin) service layer from another
published timetable page to densify the fitted pattern; rake BLOCKED, never re-ask.

## 2026-12-13 10:45 IST - railway bands refitted to a full station-level Bhayandar snapshot
Replaced the direct-services-only fit with a station-level dataset: every train calling at Bhayandar,
pulled from mumbailifeline.com's timetable API (Western Line, dated May 2026 per the site footer,
extracted 2026-12-13) in 3-hour windows across the full day. data/wr_bhayandar_timetable.json now holds
165 UP + 260 DOWN train calls with stop time at Bhayandar, origin/destination, days and type, with
provenance; band fitting uses DAILY services (154 UP, 228 DOWN). New fitted WR_SERVICE bands:
UP 05-11h 6 / 11-16h 7.5 / 16-21h 10.5 / 21-24h 7.5 / 00-05h 29 min;
DOWN 05-11h 5 / 11-16h 5.5 / 16-21h 5 / 21-24h 6 / 00-05h 17.5 min.
This supersedes the 08:45 direct-services fit (trainhelp.in snapshot kept on file as provenance of that
step). ACCURACY: third-party snapshot, not the official Western Railway timetable or a live feed; the
railway panel's "no official timetable" line stays true. Non-daily (weekend/6-day) services recorded but
excluded from band fitting. Next candidates: exact scheduled departures driving the sim off the snapshot;
rake BLOCKED, never re-ask.

## 2026-12-13 12:45 IST - snapshot departures in the timetable card

The timetable card's Bhayandar row now lists the next real scheduled calls taken
directly from the station-level snapshot (data/wr_bhayandar_timetable.json,
mumbailifeline.com, Western Line dated May 2026): next 2 UP + next 2 DOWN DAILY
services after the sim clock, each rendered "HH:MM · to <destination> (UP/DOWN) ·
snapshot". Not an official WR timetable or a live feed. Honest limitation: the
scene's rakes still circulate on the band-driven pattern; they are NOT yet timed
to arrive at these scheduled call times, so a card time and an on-screen arrival
can differ. Making the rakes honor the snapshot schedule is future work.
## 2026-12-13 14:55 IST - rakes timed to snapshot departures at Bhayandar
When the city clock runs, scene rakes dwelling at Bhayandar now hold until their
departure lands on a snapshot call time (data/wr_bhayandar_timetable.json, DAILY
services) in sim-clock terms, measured against the live clock rate (0.12 sim-hours
per real second when Run the clock is on). Dwell is floored at 4 s and capped at 45 s
real time; calls closer than the floor or beyond the ceiling are skipped and the
band-driven dwell applies. With the clock paused, dispatch demo mode on, or the
snapshot missing, the band dwell applies unchanged. Direction comes from geography
(next stop south of Bhayandar = UP toward Churchgate). Only calls the floor can reach
are served, so rakes depart on a subset of snapshot calls; the timetable card still
lists the schedule regardless. Travel between stations stays real-time visual speed
and remains a stylized compression: the sim clock runs ~432x real time, so train
motion is not proportional to clock time. Not an official WR timetable or a live feed.

Building heights (Dec 13, 2026 16:49 IST): an OSM cross-check (tools/import_osm_heights.py, audit mode) matched 15,231 of the 15,587 OpenStreetMap buildings carrying an explicit height tag in the window to city.json footprints (unique bbox IoU >= 0.55). 7,334 (48%) already carry the exact OSM value and 752 agree within 33%, so half the mapped building heights are OSM-verified as-is. 7,145 disagreements are all "dataset 3.0 m vs OSM 1-2 m" (integers 1 and 2 dominate) on footprints with a median 157 m2 area: those read like storey-counts entered in the height field, so they were reported, not applied. The 15,399 estimated-height buildings (known=0) have no OSM footprint with a height tag, so they stay estimates until a survey-grade source lands. OSM mirror note: overpass-api.de has banned our queries; the mail.ru Overpass mirror serves them. Raw response kept out of the repo; re-fetch with the query in data/osm_building_heights.json.

Footprint coverage (Dec 13, 2026 18:45 IST): tools/add_osm_footprints.py added 29 OSM buildings the city was missing (gap audit: best bbox IoU < 0.2 against every existing footprint, ring fully inside the window, height 1-300 m, and not an integer height < 3 m on a footprint > 60 m2, the storey-count pattern from the height audit). 64 gap buildings were skipped under that storey-count rule, 256 sit outside the window, and the rest are already covered. New entries carry their OSM height as a dataset value (known=1) and type 1; the archetype still comes from shape per Phase 1.4. Provenance: data/osm_gap_footprints.json. Buildings now 31,244 (was 31,215).

Tree culling (Dec 13, 2026, Phase 1.6): trees were one instanced mesh of up to 22,000 instances with frustum culling off, so every tree rendered every frame wherever the camera pointed. They are now split into the same 500 m cells as the buildings: each cell is its own instanced mesh, off-screen cells are skipped by the renderer's frustum cull, cells beyond the quality cull radius (+500 m, matching buildings and roads) are hidden, and only cells within 1,700 m cast shadows. The quality tree cap stays a global first-N cap in the original list order (applied per cell through each cell's base index), and the placement draw order is unchanged, so the look is identical. Geometry, colours and positions are unchanged; this is a render-cost change, not an accuracy change.

Light and window culling (Dec 13, 2026, Phase 1.6): the night street-light sprites (one Points cloud of up to ~16k points) and the after-dark lit-window quads (one instanced mesh of up to ~3,600 on desktop) both rendered every frame with frustum culling off, wherever the camera pointed. Both are now split into the same 500 m cells as the buildings and trees: each cell is its own object, off-screen cells are skipped by the renderer's frustum cull, and cells beyond the quality cull radius (+500 m) are hidden. The quality caps stay global first-N caps in the original draw order (applied per cell through each cell's base index) and the draw order is unchanged, so the same lamps glow and the same windows light up; only the render cost changed, not the look or any data.
Roof-prop cell culling (Dec 14, 2026, Phase 1.6): roof props were single InstancedMeshes with frustum culling off, so every tank, stair block, spire, and detail-kit AC unit / solar panel / dish rendered every frame wherever the camera looked. Tanks and stairs (up to 9,000 instances each), spires, and the detail-kit AC/solar/dish sets (up to 11,000 more with Detail on) are now split into the same 500 m cells as the buildings and trees, with renderer frustum culling and a distance cull at the quality cull radius plus 500 m. The applyDetail kit geometry/material swap now runs per tank/stair cell so Detail on/off still re-skins every cell. Draw order per set is unchanged (single pass in list order, matrices buffered per cell), so the look is identical; the frame-loop visibility pass keeps the kit cells additionally gated on the Detail switch. Wiring test: tools/test_roof_cells.mjs.

Culled-actor update skip (Dec 14, 2026, Phase 1.6): pedestrians, animals and vehicles past the 2,600 m map-distance cull had their full set of hidden-state zero matrices (13 per pedestrian, 9 per animal, 16 per vehicle) rewritten every frame even though nothing changed. The zero block now runs once on the transition into the culled state, tracked by a per-actor wasCulled flag, and the flag clears the frame the actor is in range again; positions and behaviour on the visible path are untouched. In the same pass the pedestrian eye/pupil offsets stopped allocating four Matrix4 objects per visible pedestrian per frame (they are prebuilt once and composed through one reusable temp matrix). Frame-by-frame visible output is identical; this is a CPU/render-cost change, not an accuracy change. Wiring test: tools/test_cull_skip.mjs.

Tree LOD (Dec 14, 2026, Phase 1.6): the last unshipped Phase 1.6 brief item, LOD, now
covers trees. Each 500 m tree cell swaps geometry by distance: beyond 2,200 m the cell
renders a one-canopy tree (a single icosahedron, 20 triangles) instead of the full
trunk + three canopies (80 triangles), so far cells draw roughly half the tree
triangles. Canopy radius and height are identical, near cells keep the detailed
geometry, and the swap runs in the same frame-loop pass that already toggles the
cells' visibility and shadow casting (guarded until both geometries exist, and a
no-op when the tier has not changed). Implemented in main.js with the exported
paintGeom/mergeGeoms helpers; city.js and living_city.js untouched. Wiring test:
tools/test_tree_lod.mjs (8 checks); test_tree_cells.mjs needle updated for the
extended frame-loop line, behaviour assertions unchanged.

Pedestrian obstacle avoidance (Dec 14, 2026, Phase 2): the last brief-named Phase 2
navigation behaviour without an implementation. A pedestrian walking beside traffic now
sidesteps away from any vehicle that closes inside 1.9 m (a bus pulling into a stop, a
tight-lane squeeze, corner cutting) and turns to face away from it; the offset tops out
at 0.65 m so sidewalk lines never break. The scan runs only for walking pedestrians
within 150 m of the camera, so far pedestrians cost nothing; vehicles already hold for
crossing pedestrians (pedHold) and stop for red signals, and animals already had their
own stray dodge. With this, every Phase 2 brief item is implemented except the
higher-detail rake, which stays blocked on Sketchfab. Wiring test:
tools/test_ped_dodge.mjs (9 checks).

## Tree variety (Dec 14, 2026, Phase 3)

Trees are no longer a single archetype. Alongside the default broadleaf (trunk + three canopies) there are now palms (7 procedural fronds on a 5 m trunk) and wide-canopy rain trees (short thick trunk, broad flat canopy plus two side blobs), ~14% palms and ~18% wide-canopy, drawn from their own rng stream so the default trees' scale/colour draws are unchanged. Each archetype carries its own near geometry and a cheap far-LOD geometry (single flattened canopy), swapped per 500 m cell at the same 2,200 m threshold; cells stay on the same grid, keyed per archetype, and the global first-N quality cap still applies per cell through the unchanged base index. All geometry is procedural, no external assets. Frond count, droop angle, canopy proportions and the archetype shares are visual choices, not a survey of Bhayander's street greenery.

## Street furniture: public dustbins (Dec 14, 2026, Phase 3)

A fourth street-furniture type joins the set: green public dustbins placed deterministically beside market zones (1-2 per zone) and park edges, same 500 m-free furniture instancing path as lights/benches/stalls. Built procedurally (tapered body, lid, rim ring, vertex-coloured Lambert material), no GLB dependency. Quality caps per tier (low 5 / med 11 / high 16, capped by placements), and the Real-data-only toggle hides them through the existing furniture visibility loop. Bin colours, sizes and placement counts are visual choices, not a survey of Bhayander's street furniture.

## Stilt-floor buildings (Dec 14, 2026, Phase 3)

Some mid-rise and walk-up buildings now get an open stilt ground floor with parking columns, a common Mumbai-suburb pattern. Eligibility is a visual inference from the Phase 1.4 archetype only: midrise or walkup, height 10 m or more, footprint at least 55 m2, regular building type (ty <= 1), not a hut, and about a third of the eligible set, picked by a deterministic hash of each building's centroid. The hash is independent of the shared rng(1234) stream, so every existing colour and detail draw is unchanged. Walls of a stilt building start 3 m up; columns (0.44 m square, one at each contour vertex and one on edges longer than 4.2 m) and a 0.32 m floor-plate band carry the raised body. The facade shader's ground-floor shopfront band is gated to lit < 1.5 and the columns carry lit = 2, so no shuttered-shop or signboard paint lands on bare stilt columns; the band was painted at world y 0.15-3.38, which no longer exists as wall on stilt buildings. Column count, sizes and the stilt share are visual choices, not a survey of which Bhayander buildings really have open ground floors.

## Wet ground and rain-chopped water (Dec 14, 2026, Phase 3)

Phase 3 lighting/weather polish. Until now the env's wet value (0 clear, 0.5 rain, 1 monsoon, eased over a few seconds) only darkened road strips. It now also darkens the flat ground (satellite imagery included, since the Lambert colour multiplies the satellite texture), the raised terrain mesh, the land-use polygons and the non-water water-body outlines (22% at full wet), with each material's base colour stored in userData.wetBase so the per-frame multiply never compounds. Water surfaces get choppier in rain through a new uWet uniform on the shared water material (wave amplitude scales 1 + 0.9 x wet). Colours, sizes and the 0.22/0.9 coefficients are visual choices, not measurements of real Bhayander wet-ground reflectance.

## Grade-pass time-of-day polish and rain halos (Dec 14, 2026, Phase 3)

Phase 3 lighting polish. The post-process grade pass now takes two inputs from the live scene instead of fixed constants: uWarm rises by up to 0.055 when the sun sits within the golden-hour elevation band (triangle window peaking at sun elevation 0.12, zero beyond 0.22 away from it, so it warms just after sunrise and before sunset), and uSat drops by up to 0.22 with the weather grey value so rain and monsoon wash colour out. Night grade drive is unchanged. Street-light halo sprites also grow up to 18% with the wet value, reading as backscatter in rain. The warmth/saturation/halo coefficients are visual choices, not measurements.

## Follow camera mode (Dec 14, 2026, Phase 3)

Phase 3 camera modes. New dock mode "Follow": the camera trails the lead Western Line rake at 55 m behind and 22 m up, position and look target both smoothed (lerp rates 2.5/s and 6/s), so the ride reads as a chase cam. living_city exposes a followPoint() giving the lead rake's planar point and heading (direction-aware), active only when at least one rake is active. Entering follow is refused with a toast while Real data only is on (rakes are hidden there) or when no rake is running; if the rake stops mid-mode the camera falls back to explore with the same toast. Escape leaves follow (and drone). Leaving follow restores the explore camera near the rake's last position. Follow-cam distances and smoothing rates are visual choices, not measured.

## Selective interiors: stilt-floor shops (Dec 14, 2026, Phase 3)

Phase 3 selective interiors. A deterministic subset of the stilt-floor buildings (the second centroid hash, about 45% of stilts, independent of the shared rng(1234) stream so every existing colour draw is unchanged) gets a lit ground-floor shop interior visible through the open bays: floor slab, back wall, three shelf boards with a goods row each, a counter, and a coloured signboard over the front, all pushed with the lit=2 sentinel so the facade shader's shopfront band stays off them, placed inside the footprint by a deepest-point grid search and facing the longest street edge. Shop contents, colours and the share are visual choices, not a survey of which Bhayander stilt buildings really hold shops.

## Mobile/desktop support pass, part 1: touch parity (Dec 15, 2026, Phase 3)
Camera-mode hints are now touch-aware: on touch devices the explore hint says pinch to zoom, two fingers to rotate and double-tap to zoom; the follow hint says "Tap Explore to leave" instead of naming the Esc key (Explore in the dock also exits on desktop). The Follow dock button now toggles the mode off when tapped again, so touch has a one-tap exit without any keyboard. Touch double-tap zoom: two quick taps (under 400 ms apart, within 48 px) zoom toward the tapped spot with the same tween the desktop double-click uses (extracted into zoomTowardPoint), and close any open building card first. The ? shortcut card gained a touch summary line (pinch, two-finger rotate, double-tap, tap Explore to leave Follow, tap ? in the dock). The 48 px / 400 ms double-tap windows and all hint wording are interface choices, not measured behaviour.

## Mobile pass part 2: auto quality drop hardening (Dec 15, 2026, Phase 3)
The existing adaptive-quality drop was loose: it could fire 4 seconds into a load, while shaders still compile and the frame rate reads artificially low, and it reacted to a single 3-second slow window. Now the auto drop waits out a 20-second warmup, needs two consecutive windows below 26 fps, and tells the user what it did ("Dropped to Medium quality to keep the frame rate up. You can change it in the panel."). A manual quality pick still turns auto off (autoQ = false), and there is no automatic re-raise, so quality never oscillates. Thresholds and wording are interface choices, not measured on-device values.

## Rooftop clotheslines (Dec 15, 2026, Phase 3 depth)
Low-rise roofs (h 2.5-12, area >= 45, footprint inradius fits the span) get rooftop
clotheslines: two poles, a sagging double line and hung cloth - the classic Mumbai
terrace look. Deterministic via the roof-prop rng(77) stream, about half of eligible
roofs. The rig (poles + 12 sagging line segments baked at a nominal 4.2 m span,
vertex-coloured) is one InstancedMesh per 500 m cell (cap 1200 desktop / 450 touch);
cloth pieces are separate coloured instances placed on the same rig curve so they
hang from the line (cap 4800 / 1800). Same cell culling as tanks/stairs/spires,
counted in stats. main.js cache v=4.77 -> 4.78. Sweep 57/57 (new
tools/test_clotheslines.mjs), validate clean, node --check OK.

## Facade balconies (Dec 15, 2026, Phase 3 depth)
Mid-rise buildings (h > 7 m, area > 60 sq m, about 55% of eligible) get stacked
balconies: slab, front and side rails and four posts, one merged vertex-coloured
geometry, instanced per 500 m cell (cap 9000 desktop / 3500 touch). Each building
uses its longest footprint edge as the facade: the balcony plane faces the outward
normal (verified away from the polygon centroid), width scales to the edge
(1.4-2.8 m), one balcony per floor up to six, some floors skipped (85% chance).
Same frame-loop cell culling as the other roof props, counted in stats. main.js
cache v=4.78 -> 4.79. Sweep 58/58 (new tools/test_balconies.mjs), validate clean,
node --check OK.

## Shopfront awnings (Dec 15, 2026, Phase 3 depth)
Every shop with a lit interior and signboard (the shopSeed < 0.45 subset) now gets
a sloped fabric awning over its front: top face, underside, front edge strip, two
side faces and a hanging valance, built through the same pushQuad pipeline as the
interior. Slope drops from y 2.36 at the wall to 2.02 at the outer edge (2.05 m
out), 2.9 m wide, colour keyed to the shop's goods palette (darkened underside and
valance) so one shop reads as one shop. pushQuad gained an optional lit parameter
(default 2, all existing interior calls unchanged); awning faces pass lit=0 so the
fabric does not glow at night. city.js cache v=4.24 -> 4.25 (main.js, env.js,
living_city.js), index.html main.js v=4.79 -> 4.80. Sweep 59/59 (new
tools/test_awnings.mjs), validate clean, node --check OK on city.js and main.js.

## Compound walls (Dec 15, 2026, Phase 3 depth)
Low-rise buildings (h < 7) on roomy plots (area 100-500 sq m, >= 3 m interior
clearance, ~38% via the rng(77) stream) get a plaster compound wall ring 2 m out
from the footprint bounding box, 1.55 m tall, 0.14 m thick, capped at 26 m per
side and skipped when its four corners sit less than 2.4 m from the footprint.
A 3.4 m gate gap opens on the side nearest the longest footprint edge midpoint.
Built as unit wall slabs (one per segment, length scaled per instance), one
InstancedMesh per 500 m cell per plaster tone choice, per-instance colour from a
4-tone palette, same frame-loop culling as the other prop sets. Visual inference
from the archetype, not a survey of which plots really hold compounds; rings are
bounding-box rectangles, so an L-shaped footprint's ring may cross a neighbouring
structure in dense blocks. index.html main.js v=4.80 -> 4.81; cull/stats needles
in test_roof_cells, test_balconies and test_clotheslines updated to include the
walls set. New tools/test_walls.mjs (WALLS_OK); sweep 60/60; validate clean;
node --check OK.

## Rolling shutters (Dec 15, 2026, Phase 3 depth)
Every lit shopfront (the shopSeed < 0.45 subset) gets a rolling shutter across
its front, in the same pushQuad pipeline as the shop interior and awning: four
horizontal metal strips with alternating brightness to fake corrugation, pushed
on both faces so the shutter reads from inside and outside, plus a darker bottom
rail. Shutter top sits at 2.06 m under the signboard; the opening height varies
per shop (0.95-1.4 m raised, from the shopSeed hash), so the lit interior still
reads below the shutter. Metal brightness varies per shop from the same hash.
Shutters sit at the shop box's front plane (b 1.0-1.05), recessed from the
building face. Visual inference from the archetype. city.js cache v=4.25 ->
4.26 (main.js, env.js, living_city.js), index.html main.js v=4.81 -> 4.82.
New tools/test_shutters.mjs (SHUTTERS_OK); sweep 61/61; validate clean;
node --check OK on city.js.

## Electric poles and wire spans (Dec 15, 2026, Phase 3 depth)
buildPoles() in city.js adds concrete electric poles with crossarms and three
sagging conductor spans along the major roads (k <= 2; bridge roads skipped).
Poles stand one per ~38 m on one side of the road (deterministic side and phase
from the polyline start), offset just past the sidewalk edge, 8.2 m tall with a
1.9 m crossarm at 7.45 m; base sits on the terrain height when the relief is
on. Each span hangs three conductors (offsets -0.7 / 0 / 0.7 m across the arm)
drawn as vertical ribbons with a parabolic sag (0.7-1.1 m) between pole tops.
Geometry is baked into the same chunked pipeline as roads with real per-face
normals and a DoubleSide Lambert material, and joins the road layer for chunk
culling. Archetype layout (spacing and offsets are modelled, not surveyed).
city.js cache 4.26 -> 4.27 (main.js, env.js, living_city.js), index.html
main.js 4.82 -> 4.83. New tools/test_poles.mjs (POLES_OK); sweep 62/62;
validate clean; node --check OK on city.js and main.js.

## Hut roof corrugation (Dec 15, 2026, Phase 3 depth)
Sheet-roofed hut structures (archetype 'hut') with flat roofs now carry
corrugated ridging: alternating-brightness bands of the roof's own colour laid
across the roof top at +0.02 m, repeating along the longer bbox axis (0.55 m
pitch, 0.62 coverage per band, 0.12 m inset from the bbox edges, count capped
at 26, lit=0). The bands sit above the triangulated roof face, so odd
footprint shapes still read as overhanging sheet edges rather than gaps.
Visual inference from the archetype; band pitch and coverage are visual
choices, not a survey of real sheet profiles. city.js cache 4.27 -> 4.28
(main.js, env.js, living_city.js), index.html main.js 4.83 -> 4.84. New
tools/test_hutcorr.mjs (HUTCORR_OK); sweep 63/63; validate clean; node
--check OK on city.js.

## Chawl verandas (Dec 15, 2026, Phase 3 depth)
Long low walk-up rows (ty <= 1, h 7-11 m, footprint >= 90 sq m, longest edge
>= 14 m, average cross-depth 4-10 m, ~60% via a deterministic centroid hash)
now get a chawl veranda: a shared covered walkway along their longest facade -
concrete slab (top, underside, outer fascia) at 2.41-2.55 m reaching 1.9 m out
from the wall, a 0.22 m plinth to 1.55 m out, and a colonnade of 0.14 m square
columns every ~3.2 m from plinth top to slab underside. All quads lit=0 with
per-face normals through a local pushQ (winding auto-corrected); stilt buildings
and huts are excluded so it never collides with the shopfront interiors or the
compound walls (walls only fire below 7 m). About 96 buildings qualify. The
veranda is a visual inference from the archetype; column spacing and heights
are visual choices, not a survey of real chawls. city.js cache 4.28 -> 4.29
(main.js, env.js, living_city.js), index.html main.js 4.84 -> 4.85. New
tools/test_chawl.mjs (CHAWL_OK); sweep 64/64; validate clean; node --check OK
on city.js.

## Rooftop hoardings (Dec 15, 2026, Phase 3 depth)
Flat mid-rise roofs (ty <= 1, h 12-22 m, footprint >= 120 sq m, longest edge
>= 9 m, not gabled, ~14% via a deterministic centroid hash, about 219
buildings) now get a rooftop hoarding: a steel-framed billboard panel along
the building's longest facade - 9 m max panel (edge length minus 1.6 m),
2.3 m tall, 0.14 m thick, set 1.25 m in from the facade on 0.12 m square
steel posts (2 posts, 3 on panels longer than 6 m), rising 0.9-3.2 m above
the roof line so it clears the parapet. Panel front, back, top and bottom
faces plus post faces are pushed quads with per-face normals, lit=0; skin
colour picks one of three faded paints (cream/red/blue) from the same hash.
The panel is a visual inference from the archetype; sizes, setbacks and the
share are visual choices, not a survey of which roofs really carry hoardings.
city.js cache 4.29 -> 4.30 (main.js, env.js, living_city.js), index.html
main.js 4.85 -> 4.86. New tools/test_bb.mjs (BB_OK); sweep 65/65; validate
clean; node --check OK on city.js.

## Transformer boxes + crossarm fix (Dec 15, 2026, Phase 3 depth)
Two changes in buildPoles on this pass:

1. Bug fix: the pole crossarm call passed more arguments than boxO accepts,
   so its height landed on 0 and crossarms drew as nothing since the poles
   shipped in e08e47c. The call now reads boxO(c, px, py, base + 7.45, dxn,
   dyn, 0.05, 0.95, 0.14, armC): a 1.9 m arm across the road, 0.14 m tall,
   0.05 m deep, at 7.45 m. No live screenshot had ever confirmed a crossarm,
   and the wiring test asserted the buggy call string; the needle is fixed.

2. New: pad-mounted transformer boxes beside every fifth pole on major roads
   (k <= 2, bridges skipped), one step further out from the road than the
   pole itself: a 1.4 x 1.0 x 1.15 m grey-green body oriented along the road
   on terrain-drapped ground, with a slightly larger lid band. Phase per road
   is deterministic from the polyline start hash. Box sizes and the share of
   poles are visual choices, not a survey of where real DTRs stand.

city.js cache 4.30 -> 4.31 (main.js, env.js, living_city.js), index.html
main.js 4.86 -> 4.87. test_poles.mjs needles updated (crossarm fix + 3 new
transformer checks); sweep 65/65; validate clean; node --check OK on city.js.

## Temple flags (Dec 16, 2026, Phase 3 depth)
Mapped temples (ty === 4) already carried instanced spires; each now also gets
a flagpole (1.7 m, dark steel) with a saffron pennant (0.72 x 0.4 m plane,
0xe8621c, double-sided) rising from the spire tip, scaled with the spire and
rotated to a deterministic per-temple heading. Flag instances live in the same
500 m cells as the other roof props (culling and the stats getter both count
them). Placement is anchored to the mapped temple footprint, not a survey of
where flags actually stand; heading and presence are visual choices.

main.js bump 4.87 -> 4.88 (city.js untouched). New tools/test_flags.mjs;
test_roof_cells.mjs needles updated for the flags entry in the roofCells
declaration, cull loop and stats getter; version needles bumped. Sweep 66/66;
validate clean (buildings 31244); node --check OK.

## Street name boards (Dec 16, 2026, Phase 3 depth)
Named major roads (k <= 2) in roadnames.json - 24 unique names after the
same dedupe the road labels use, paths of 260 m or more - now carry
MBMC-style blue street name boards: a 2.75 m dark post with a 1.35 x 0.42 m
blue plate (white English name, canvas-rendered, one texture per unique
name) at about 2.5 m above terrain, spaced every 300 m along the road and
offset to the roadside by the same deterministic side rule the electric
poles use, facing the road. Roads whose name marks an elevated structure
(flyover / bridge / creek) are skipped, so no signpost stands under a
flyover at ground level. About 76 boards across the map
(window.__cityNameplates). Placement comes from the real named-road
geometry; plate heights, spacing and the side rule are visual choices, not
a survey of where real MBMC plates stand.

main.js bump 4.88 -> 4.89 (city.js untouched, ROAD_W now imported by
main.js). New tools/test_nameplates.mjs (NAMEPLATES_OK); version needles
bumped in 14 test files. Sweep 67/67; validate clean (buildings 31244);
node --check OK.

## Rooftop pigeon coops (Dec 16, 2026, Phase 3 depth)
Mid-rise terraces (h 4-15 m, footprint over 60 sq m) now carry rooftop
pigeon coops on about 9% of eligible roofs via the deterministic rng(77)
stream: a wooden hutch near the parapet (offset toward the nearest edge,
kept 1.2 m inside the footprint with a clearance check), with a plywood
body, darker slanted roof slab, dark doorway and a landing perch, baked
at unit scale and scaled 0.9-1.3 per instance, random deterministic
heading. Coop instances live in the same 500 m roof-prop cells as the
other props (cull loop and the stats getter both count them). Placement
is a visual inference from the archetype; the share, sizes and headings
are visual choices, not a survey of which roofs really keep pigeons.

main.js bump 4.89 -> 4.90 (city.js untouched). New tools/test_coops.mjs
(COOPS_OK); stale version/roofCells needles updated in test_flags,
test_roof_cells and test_walls to match the added coops entry. Sweep
68/68; validate clean (buildings 31244); node --check OK.

## Speed breakers at level crossings (Dec 16, 2026, Phase 3 depth)
Every mapped road-rail crossing (57 in crossings.json) now gets a striped
speed breaker on BOTH road approaches, 12 m out from the crossing centre
(clear of the 6.5 m gate line): a strip spanning 85% of the road width,
built from alternating yellow (0.91,0.72,0.15) and charcoal (0.15) boxes
0.09 m high and 1.1 m deep along the road, 0.95 m segments, sitting
0.06 m over the terrain when terrain data is loaded. Strips are merged
into one Lambert mesh like the level-crossing gates, and the strip count
is exposed as window.__citySpeedBumps. Placement is data-anchored to the
mapped crossings; the 12 m distance, 85% span and segment size are
visual choices, not a survey of the real road.

main.js bump 4.90 -> 4.91 (city.js untouched). New
tools/test_speedbumps.mjs (SPEEDBUMPS_OK); version needles bumped
4.90 -> 4.91 in the 16 test files that pin the served index.html
version. Sweep 69/69; validate clean (buildings 31244); node --check OK.
## Church steeples + mosque dome (Wed Dec 16, 08:38 IST)
Anchored to mapped OSM POIs: 20 churches and 1 mosque in pois2. Each sacred POI
gets a steeple (stone tower, slate pyramid spire, cross) or a dome (drum, green
half-sphere, gold finial) on the nearest mapped building within 90 m that is at
least 4 m tall with 30+ sq m of footprint, never a temple-tagged building, one
per building, deduped. Placement on the nearest building is a visual inference,
not a measured tower height. Test tools/test_sacred_roofs.mjs.
