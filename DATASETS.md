# Datasets and options

What City Pulse uses, and what was looked at and not used. Nothing here is paid and no API key is used.

## Used
| Layer | Source | Licence / terms |
|---|---|---|
| Buildings, roads, rail, water, landuse, places | OpenStreetMap | ODbL, credit in footer |
| Buildings (footprints, some heights) | Google Open Buildings and Microsoft ML Buildings via Overture Maps | per Overture release licences, credit in footer |
| Satellite imagery | EOxCloudless Sentinel-2 2016 | CC BY 4.0, credit in footer |
| Terrain | Mapzen Terrarium tiles (AWS Open Data) | credit in footer |

## Looked at, not used
- **Google Photorealistic 3D Tiles**: the Map Tiles API needs a billing account and an API key, and is billed per request. Excluded because this project must stay free and keyless. Source: https://developers.google.com/maps/documentation/tile/3d-tiles and https://developers.google.com/maps/documentation/tile/usage-and-billing
- **ISRO Bhuvan / NRSC CartoDEM**: NRSC says DEM at 30 m or coarser is a free download; finer products are restricted. Not used: 30 m is no better than the current 24 m terrain grid, and Bhuvan terms were not reviewed in full. Source: https://www.nrsc.gov.in/nrscnew/Dataproducts_Thematic_cartodem.php and https://bhuvan.nrsc.gov.in/terms.php
- **USGS SRTM 1 arc-second**: about 30 m posting. Same resolution limit, so no gain. Source: https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm-1

## CesiumJS vs Three.js
- CesiumJS is open source (Apache 2.0) and built for globes and streaming 3D Tiles (an OGC standard). Source: https://cesium.com/blog/2022/07/12/cesiumjs-10-years-of-open-source/ and https://www.ogc.org/standards/3dtiles/
- City Pulse uses Three.js with its own baked city data. Cesium would help only if a free, licence-clean 3D Tiles source of Bhayander existed. None was found, so the switch would add weight without more real data.

## Known limits
See ACCURACY.md. Heights, facade colours, windows, sky and weather are estimated or simulated. The "Real data only" switch hides the simulated extras (traffic, people, boats, trains, trees, street lights, roof props, hawkers, auto stands).
