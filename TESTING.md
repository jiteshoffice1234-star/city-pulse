# City Pulse Testing Report

Date: 2026-12-12

## Automated checks

- JavaScript syntax: pass for `main.js`, `city.js`, `living_city.js`, `geo.js`, `globe.js`, and `env.js`.
- `node tools/validate_city_data.mjs`: pass.
- `node tools/compare_geo.mjs city.json`: pass; results are source-coverage consistency checks, not independent accuracy validation.
- Local HTTP preview: pass for the page, modules, `city.json`, imagery, terrain, and available living-city assets.
- GitHub Pages CI: pass for the pushed commit.
- GitHub Pages deployment: pass after the deployment workflow completed.
- Build 4.14: pass for syntax, city-data validation, local HTTP asset requests, repository CI, and GitHub Pages deployment.
- Build 4.15 adds Ultra, Indian scooter/motorcycle/taxi traffic, pedestrian separation, and train acceleration/braking.

## Browser verification

- A local headless Chromium load successfully requested the page and main modules.
- Optional detailed-rake and cat models were not present and were correctly handled as optional fallbacks.
- Physical-device and physical-GPU testing remain pending.

## Feature status

- Search, place cards, coordinate display, satellite/map/terrain layers, weather, time, quality presets, tags, and navigation were present in the audited baseline.
- Straight-line measurement was added in build 4.13.
- Place cards now expose WGS84 coordinates and explicit source/verification status.
- Railway UI now explicitly states that the simulation has no official timetable and no live feed.
- Build 4.14 removes the loading/Earth intro and opens directly on the Bhayander aerial view.
- The 5-minute mode is a configurable visual dwell cycle, not a real departure timetable.

## 2026-12-12 integration build

Merged main's build 4.14 additions (distance measurement with WGS84 card details, railway status panel, direct-to-Bhayander open, 5-minute demo dispatch) into the living-city line. Cache markers bumped to main.js?v=4.53 / living_city.js?v=4.72 / style.css?v=4.25. Full sweep PASS=38 FAIL=0; validate_city_data passes; syntax checks pass.
- Build 4.54 fixes the integrated Ultra quality preset and restores Ultra in living-city quality configuration.
