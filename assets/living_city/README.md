# Living City model assets

Place optional GLB models in this folder. The runtime keeps procedural fallbacks when a file is absent.

## Detailed suburban train

Generate the nine-coach Mumbai-style commuter rake with Blender 4.x:

```bash
blender -b --python blender_western_suburban_rake.py
```

This exports:

- `western_suburban_rake.glb`

The runtime detects this file automatically, displays the detailed nine-coach model, and slides the separate coach door meshes open during simulated station dwell. The generated model includes an interior with seats, grab poles, ceiling lights, fans, windows, bogies, wheels and roof equipment.

## Rigged human NPCs

Download the free Universal Base Characters models and compatible Universal Animation Library clips from Quaternius. Place the four base GLBs in `assets/source/humans/` and the matching-rig FBX/GLB animation clips in `assets/source/animations/`. Run:

\`\`\`bash
blender -b --python blender_build_living_city_npcs.py
\`\`\`

The script exports the four runtime filenames below. It transfers actions directly, so the source animations must use the same Universal Humanoid bone names. The runtime only uses these GLBs if they contain animation clips; otherwise the procedural animated NPCs remain visible.

## Optional third-party character / animal / road vehicle models

The next asset stage can add:
- `human_regular_m.glb`
- `human_regular_f.glb`
- `human_teen_m.glb`
- `human_teen_f.glb`
- `dog.glb`
- `cat.glb`
- `car_01.glb`, `car_02.glb`, `car_03.glb`
- `auto.glb`
- `bus.glb`
- `truck.glb`

For road vehicles, export with the vehicle's forward direction along local +Z, origin near the ground centre, and dimensions in metres. For the dog, use a Husky/Shiba Inu/Doge model from Quaternius Ultimate Animated Animal Pack and rename the exported GLB to `dog.glb`. For the cat, use one rigged cat from Vinish.Dev and rename it to `cat.glb`; include the CC BY 4.0 credit in the app credits. Alternatively use a static CC0 cat model, but it will not have walk/sit animation. Only use the free downloadable files and their included licence files. See the repository's `LIVING_CITY_ASSETS.md` for official CC0 sources and licence notes. Do not add paid source-kit files or assume an asset is CC0 without checking its actual download.
