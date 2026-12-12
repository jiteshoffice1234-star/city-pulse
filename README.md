# City Pulse

A live, Google Earth-style 3D digital twin of **Bhayander East and West** (Mira-Bhayander, Maharashtra, India) that runs in any modern browser. No build step, no API keys, no server.

**Live site:** https://jiteshoffice1234-star.github.io/city-pulse/
**Accuracy report:** [ACCURACY.md](ACCURACY.md)  
**Living City asset shortlist:** [LIVING_CITY_ASSETS.md](LIVING_CITY_ASSETS.md)  
**Train model generator:** [blender_western_suburban_rake.py](blender_western_suburban_rake.py)  
**NPC animation baker:** [blender_build_living_city_npcs.py](blender_build_living_city_npcs.py)  
**Optional model folder:** [assets/living_city/README.md](assets/living_city/README.md)  
**Third-party notices:** [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
**Datasets and options considered:** [DATASETS.md](DATASETS.md)  
**Real data only** switch (Settings, off by default) hides simulated extras.

## What you can do

- City Pulse opens directly into an aerial view of Bhayander; no loading screen or Earth intro is shown.
- **Explore** with drag, pan, zoom-to-cursor, right-drag tilt/rotate, double-click zoom, touch pan/pinch/twist, compass north reset and keyboard shortcuts (press `?` in the app).
- **Measure** straight-line distances by selecting two ground points; coordinates and distance appear in the place card.
- **Railway status** clearly labels the moving Western Railway scene as a visual simulation, with no implied official timetable or live feed.
- **Five-minute demo dispatch** shortens simulated station dwell; it is separate from any real timetable and does not claim live railway scheduling.
- **Modes**: Explore, Drone tour, Fly (W A S D, Q E up/down, Shift fast, camera banks into turns), Tag (drop your own pins, saved in your browser only).
- **Layers**: Satellite (Sentinel-2 photo ground) or clean Map style.
- **Time of day** slider and a clock that can run on its own: sunrise, dusk, night with lit windows, street lights and train headlights.
- **Weather**: clear, rain, monsoon (with lightning).
- **Real geography**: 31,215 building footprints, 597 km of roads, 59 km of railway with moving Western Railway trains and overhead catenary, creek, wetlands, salt pans, 1,016 named places, 59 real bus stops, 57 railway level crossings, and real terrain elevation (hills up to ~215 m at the national-park edge).
- **Search** stations, areas, hospitals, schools, banks and more, with category chips (Stations, Hospitals, Pharmacies, Banks, Schools, Hotels, Worship, Parks) that list the nearest matches with distance.
- **Living City simulation:** varied NPC ages and body sizes, male/female silhouettes, walking, idle, talking gestures and seated poses around benches; roaming street dogs and cats; distinct cars, autos, buses and trucks with windows and wheels; nine-coach commuter trains with visible seats, riders, doors, bogies and roof details. Trains dwell at mapped Bhayandar/Mira Road stops and platform crowds board, ride and disembark.
- **Optional detailed GLB assets:** the runtime can load rigged human/dog/cat GLBs and a detailed nine-coach rake when the documented files are added. The procedural simulation remains the fallback. A Blender 4.x script generates the detailed train rake.
- Works on phones (adaptive quality) and desktop.

## Architecture

- Static site: `index.html` + `style.css` + ES modules and vendored Three.js files at the repository root. No build step; GitHub Pages serves the repo root.
- Geographic data is served as flat files at the repository root and loaded once; the site calls no live map or tile API except the imagery and elevation tile CDNs listed below.
- `city.json`: buildings, roads, railway, water, landuse, places, POIs (window of 9,560 x 8,940 m around 19.295 N, 72.855 E; equirectangular metre offsets).
- `roadnames.json`, `crossings.json` (derived road/rail intersections), `busstops.json` (real OSM bus stops), `terrain.bin` (24 m elevation grid, Int16, 0.25 m units, relief above a 20 m urban base).
- Rendering: buildings, roads and lights merged into 500 m chunks with distance culling; instanced meshes for trees, procedural people, animals, road vehicles and train parts; optional rigged GLB actors and detailed train rake. Adaptive quality reduces actor and vehicle counts on phones and falls back automatically if the frame rate drops.

## Data sources and licences

| Data | Source | Licence |
| --- | --- | --- |
| Roads, railway, water, landuse, places, POIs, bus stops | OpenStreetMap (Geofabrik India extract + Overpass) | [ODbL](https://www.openstreetmap.org/copyright) |
| Building footprints and most heights | Google Open Buildings and Microsoft ML Buildings via Overture Maps, merged with OSM | ODbL / CDLA-Permissive |
| Satellite ground imagery | EOX Sentinel-2 cloudless 2016, zoom 14 (~10 m/px) | [CC BY 4.0](https://cloudless.eox.at), contains modified Copernicus Sentinel data 2016 |
| Terrain elevation | Mapzen Terrarium tiles (AWS Open Data, includes Copernicus GLO-30) | free open-data usage, see AWS registry |
| three.js, OrbitControls | three.js project | MIT |

No paid service, API key or billing is used anywhere. Nothing is scraped from Google Maps or Google Earth.

## Accuracy methodology

See [ACCURACY.md](ACCURACY.md). In short: coverage metrics are labeled
source-coverage checks (they compare against the same OSM/Overture data the
map is built from, so they are not independent validation). Building
positions, heights, road/rail alignment, landmark positions, imagery
alignment and terrain accuracy are marked **unmeasured** unless an
independent reference exists, and unmeasured metrics never count toward an
accuracy percentage. Estimated building heights are never presented as
measured.

## Deployment

1. Edit the existing root modules and assets.
2. Run JavaScript syntax and data validation locally.
3. Commit and push changes to `main`.
4. GitHub Pages serves the repository root. Verify the live URL after each change.

Branches: `main` is live. `dev` is for development. `backup-v3.3` is a rollback baseline pinned at the v3.3 build.

## Known limitations

- Imagery is a 2016 Sentinel-2 mosaic at ~10 m/px: new construction since 2016 is not visible and fine detail is soft.
- ~49% of building heights are estimates; many dataset heights are level-count defaults, not measurements.
- Level-crossing positions are derived from road/track intersections; a crossing that is really a bridge may show a gate.
- Hawker stalls, auto-rickshaw queues, pedestrians, animals, vehicles and train operations are illustrative procedural simulations, not surveyed people, live traffic feeds or official railway timetables. Vehicle shapes are generic archetypes, not exact branded models.
- No Street View or photoreal 3D mesh: Google's Photorealistic 3D Tiles require an API key and billing, which this project deliberately avoids.
- Mobile is tested in a desktop test browser at a phone profile, not yet on a physical phone.

## Rebuilding the data

`bake.py` and `extract.py` (in `tools/` of the full source tree when present) read a Geofabrik `.pbf`, clip to the Bhayander window and write `city.json`. `terrain.bin` is generated from Terrarium z=13 tiles (elevation = R*256 + G + B/256 - 32768, relief clamped above 20 m). `busstops.json` comes from an Overpass `highway=bus_stop` query.

## Reviewing new building-footprint candidates (safe, non-destructive)

The Overture exporter writes a separate candidate GeoJSON and summary; it never changes `city.json`:

```bash
pip install duckdb
python tools/export_overture_candidates.py
```

Compare those candidates with the current building footprints using Shapely 2:

```bash
pip install "shapely>=2.0"
python tools/compare_overture_candidates.py
```

The comparison writes `data-refresh/overture/review/candidate_comparison.csv` and `summary.json`. It classifies candidates by footprint intersection-over-union (IoU) and nearby-centroid distance. These are triage hints, not proof of accuracy: inspect likely additions and conflicts against suitable imagery or authoritative local references before considering any production merge. Neither script overwrites `city.json`.

The GitHub Actions workflow `.github/workflows/overture-review.yml` also runs this review on relevant pull-request changes and uploads the generated summaries and CSV as a 14-day workflow artifact. It is read-only with respect to the repository: it does not commit generated data or alter `city.json`.

## Credits

- Map data: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Please keep this credit if you reuse `city.json`.
- Code in this repo: MIT, see `LICENSE`. Three.js example loader utilities are documented in `THIRD_PARTY_NOTICES.md`.

## Main creek (Map and Terrain modes)
The wide Vasai/Ulhas creek is drawn from a water mask classified from the 2016 Sentinel-2 imagery (EOxCloudless, CC BY 4.0): smooth grey-brown surface, large connected area. It is a tide-dependent snapshot, not a surveyed shoreline. Satellite mode shows the imagery itself. Trees were not added: OSM has no tree nodes here and a vegetation mask from 10 m RGB imagery was too unreliable to place trees.
