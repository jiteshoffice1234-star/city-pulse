# City Pulse - Geographic Accuracy Report

Date: 2026-12-05 (build v3.3)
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
