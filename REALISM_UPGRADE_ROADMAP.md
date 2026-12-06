# City Pulse Realism Upgrade Roadmap

Status: implementation plan for the `city-pulse-realism-upgrade` branch.
Baseline inspected: build 4.7, geographic report dated 2026-12-05.

## Goal

Make Bhayander East/West and Mira Road recognisable at neighbourhood, street and building scale. Prioritise verifiable geometry and current imagery before decorative detail. Never publish a single overall accuracy percentage unless every included metric has an independent reference and a documented method.

## Baseline constraints

- Existing renderer: Three.js, with custom city geometry and baked datasets.
- Existing footprint population: 31,215 buildings in the current window.
- Existing terrain: 24 m grid sourced through Mapzen Terrarium / Copernicus GLO-30.
- Existing imagery: EOX Cloudless Sentinel-2 2016, about 10 m/px.
- Existing building heights: about half carry a source height field, but many values are floor-count defaults; the remainder are estimates.
- Existing Blender scripts generate facade atlases and rooftop props. These are appearance assets, not surveyed building details.
- Keep the current Three.js renderer for now. A wholesale Cesium migration does not create better local data by itself.

## Data-source evaluation

### Primary open sources to test

1. **Overture Maps buildings and building parts**
   - Monthly GeoParquet releases, global coverage, conflated from multiple sources.
   - Query the project bounding box, preserve feature IDs, source provenance, height/level fields and building-part relationships.
   - Overture documents known lower footprint precision for ML-derived data, especially in the Global South. Do not treat its global coverage as proof of local completeness.
   - Docs: https://docs.overturemaps.org/guides/buildings/
   - Licence: ODbL for the buildings theme; retain attribution and comply with share-alike obligations.

2. **Microsoft Global ML Building Footprints**
   - Worldwide ML-derived footprints, distributed under CDLA Permissive 2.0.
   - Query the current release's tile index for the project extent. Compare with OSM/Overture rather than blindly appending duplicates.
   - Preserve null height/confidence values as null; do not replace them with fabricated measurements.
   - Repo and release index: https://github.com/microsoft/GlobalMLBuildingFootprints

3. **OpenStreetMap**
   - Continue using OSM for roads, rail, waterways, land use, addresses, amenities and manually mapped building detail.
   - Preserve OSM IDs and attribution. ODbL obligations apply.
   - Use local extracts or bounded Overpass queries; do not repeatedly hammer public Overpass instances.

4. **GOBS India building stock**
   - Potentially valuable for footprint, height, floors, built-up area and confidence flags.
   - Access requires an approved request. Published terms are non-commercial only, prohibit raw-data redistribution, and restrict use to the stated purpose.
   - Do not ingest unless the project use is eligible and the terms are accepted.
   - https://gobs.aeee.in/get-data

5. **Satellite imagery**
   - Replace the 2016-only visual baseline where a current, legal, openly accessible source is available.
   - Evaluate Sentinel-2 L2A (10 m bands) for current land cover and seasonal composites. It is not high-resolution enough to identify individual windows, narrow lanes or small rooftop structures.
   - Use imagery only under its actual provider licence and preserve date, resolution, cloud mask and attribution metadata.
   - Copernicus data: https://dataspace.copernicus.eu/

6. **Terrain**
   - Retain the existing DEM until a better legally accessible local elevation source is verified.
   - Copernicus DEM GLO-30 access conditions changed in 2026 for some services; confirm current access category before building an automated download dependency.
   - For urban building heights, a 30 m DEM is not a substitute for building-level height data.

7. **Ground truth and municipal sources**
   - Investigate publicly accessible municipal development plans, ward maps, road centreline data, public works drawings, station plans and building/land-use records for Mira-Bhayander.
   - Record source date, scale, coordinate reference system, licence and whether the source is authoritative.
   - Do not scrape restricted map tiles or reuse Google/other proprietary imagery outside their terms.

## Data fusion rules

For each building, retain:
- stable internal ID;
- original source IDs and source names;
- footprint geometry and source date;
- height value, height method (measured / source-provided / floor-derived / inferred / default), confidence and units;
- floor count and its source;
- geometry confidence and conflict flags;
- last validation date.

Do not average conflicting footprints. Keep source candidates, rank by documented provenance and geometry quality, and flag unresolved conflicts for review. Use OSM's manually mapped details where appropriate, but do not assume every OSM feature is surveyed.

Height priority:
1. Independently measured or authoritative height;
2. source-provided height with documented measurement method;
3. floor count multiplied by a locally calibrated floor-height model;
4. imagery-derived estimate with confidence;
5. conservative visual placeholder.

Only levels 1 and 2 may be described as measured/source-measured. Floor-derived and imagery-derived values must remain visibly classified as estimates.

## Blender detail pipeline

Use Blender for high-value detail, not to manually model all 30,000+ buildings.

### Asset priorities
1. Signature local landmarks and station buildings.
2. Building archetypes: Mumbai suburban apartment block, chawl, shop-house, commercial mid-rise, industrial shed, school/hospital, society tower.
3. Reusable facade modules: balconies, window grids, shutters, railings, AC units, pipes, sunshades and signage panels.
4. Rooftop modules: water tanks, mumty/stair head, solar panels, satellite dishes, parapets and utility clutter.
5. Street props: bus shelters, compound walls, gates, footpaths, streetlights, electric poles and shop awnings.

### Rules
- Build modular, instanced assets with low/medium/high LODs.
- Use physically plausible PBR materials and texture atlases; avoid one material/mesh per window.
- Derive facade archetypes from available building use, footprint size, floor count and neighbourhood context. Label these as procedural visual inference.
- Never invent exact shop names, logos, house numbers or residents.
- Keep collision geometry simpler than render geometry.
- Export GLB with compressed textures where supported; test loading and memory on mid-range Android devices.
- Generate deterministic variation from stable building IDs so colours and details do not change between reloads.
- Keep a data-only mode that hides all synthetic props and inferred facade details.

## Renderer and performance

- Keep Three.js for the current local-window renderer; evaluate CesiumJS only if a legal, useful 3D Tiles source becomes available.
- Add chunked loading and spatial culling for buildings, roads, vegetation and props.
- Use instancing/merged geometry for repeated street assets.
- Provide automatic mobile quality selection based on device capability and frame-time feedback.
- Use LODs: distant blocks as simplified masses, mid-range facades, close-range modular detail.
- Avoid loading all high-detail GLBs at startup.
- Test on an actual Android phone and a desktop browser; record load time, memory, FPS and thermal behaviour.

## Accuracy and validation dashboard

Report separate metrics, never one misleading aggregate:
- building footprint completeness against independent reference;
- footprint positional error (median and 95th percentile);
- building height error (MAE and median absolute error) on a sample with independent heights;
- road centreline positional error and road-class completeness;
- railway alignment error;
- POI positional error;
- coastline/water-boundary offset;
- imagery date and ground sample distance;
- terrain elevation error against independent checkpoints.

Every metric must state sample size, reference source, date, coordinate system and method. Keep source-coverage statistics separate from independent validation. If no independent reference exists, display **Not independently validated**.

## Implementation sequence

### Phase 1 — Data audit and ingestion
- Export the current city data and compute per-layer counts, null rates, duplicates and geometry validity.
- Download the latest legal Overture and Microsoft tiles intersecting the exact city bounds.
- Compare sources and produce a conflict report before changing the live dataset.
- Investigate eligible municipal/open data and GOBS access terms.
- Deliver a dated provenance manifest and a reproducible data build script.

### Phase 2 — Geographic accuracy
- Fix missing/duplicate footprints and geometry defects.
- Improve roads, rail, waterways and POI positions using authoritative references where available.
- Build a manually reviewed sample of representative neighbourhoods.
- Publish accuracy metrics and uncertainty classes.

### Phase 3 — Visual reconstruction
- Update the ground imagery layer where legal current imagery is available.
- Improve land-cover, vegetation, water and road materials.
- Build Blender landmark and facade archetype libraries.
- Add local architectural variation with deterministic procedural rules.

### Phase 4 — Exploration and optimisation
- Improve street-level camera, occlusion, LOD and chunk streaming.
- Tune mobile controls and quality scaling.
- Add an optional detail mode without changing the real-data-only baseline.
- Run desktop and Android performance tests.

## Acceptance criteria

- No paid API key is required for the default experience.
- Every imported dataset has source, date, licence and attribution recorded.
- No synthetic element is presented as surveyed reality.
- No height estimate is labelled as measured.
- Main branch remains untouched until a reviewed pull request is ready.
- Existing controls and current map coverage continue to work.
- Android and desktop builds are both tested before release.

## Source notes checked for this roadmap

- Overture buildings guide: https://docs.overturemaps.org/guides/buildings/
- Microsoft Global ML Building Footprints: https://github.com/microsoft/GlobalMLBuildingFootprints
- GOBS access and terms: https://gobs.aeee.in/get-data
- Copernicus Data Space: https://dataspace.copernicus.eu/
