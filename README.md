# City Pulse

A live 3D map of **Bhayander East and West** (Mira-Bhayander, Maharashtra) that runs in any modern browser. No build step, no API keys, no server.

**Live site:** https://jiteshoffice1234-star.github.io/city-pulse/

![Day](shot-day.jpg)
![Night](shot-night.jpg)
![Monsoon](shot-monsoon.jpg)

## What you can do

- **Explore** with drag, pan and zoom, or take the **drone tour** over both sides of the tracks, or **fly** with W A S D.
- **Time of day** slider and a clock that can run on its own: sunrise, dusk, night with lit windows and street lights.
- **Weather**: clear, rain, monsoon (with lightning).
- Cars on the main roads, driving on the left, and Western Railway trains on the real line.
- **Search** stations, areas, hospitals and your own tags. **Tap the map** to tag a place; tags are saved in your browser only (export and import as JSON).
- Works on phones (Low quality preset) and desktop. Quality adapts if the frame rate drops.

## How it works

- Map data comes from OpenStreetMap, taken from the Geofabrik India western-zone extract and baked once into `city.json` (about 18,600 buildings, 4,400 road segments, railway, creek, wetland, salt pans, landmarks). The site never calls a live map API.
- Building heights use `height` or `building:levels` where mapped (about 85 percent of buildings here) and a type based guess otherwise.
- Buildings, roads and lights are merged into 500 m chunks with distance culling, so a phone only draws what it needs.
- Rendering is [three.js](https://threejs.org) (MIT), vendored in this repo.

## Rebuilding the data

`bake.py` and `extract.py` (kept in `tools/` of the full source tree when present) read a Geofabrik `.pbf`, clip to the Bhayander window and write `city.json`.

## Credits and licences

- Map data: © OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright). Please keep this credit if you reuse `city.json`.
- three.js and OrbitControls: MIT.
- Code in this repo: MIT, see `LICENSE`.

## Data completeness

Measured against Overture Maps (OpenStreetMap plus Google Open Buildings and Microsoft ML footprints) inside the map window: about 98% of reference building footprints are drawn (31,215 of 31,885) and about 94% of road length. About half of the buildings have a real height or floor count; the rest are estimated from nearby buildings. Building footprints from Google and Microsoft are machine-learning derived. Google Open Buildings and Microsoft footprints are licensed ODbL / CC BY 4.0 via Overture Maps.
