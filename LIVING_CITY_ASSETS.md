# Living City asset shortlist

This is the candidate source list for replacing procedural placeholder meshes with recognisable, animated GLB assets. Do not download an entire catalogue blindly: preview each model, check its individual licence, scale, texture dependencies, triangle count and animation rig before bundling it.

## Humans and NPC animation

- [Quaternius Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter.html) — 52 textured, animated character models, FBX/OBJ/Blend, pack page lists CC0. Includes varied humanoid silhouettes, but the pack is stylised rather than photoreal and its character rigs are not all one shared skeleton. Convert selected models to GLB in Blender and test clips before use.
- [Quaternius Animated Women Pack](https://quaternius.com/packs/animatedwomen.html) — female character variants with their own animations; pack page lists CC0. Good for adding visibly distinct women rather than just recolouring one generic body.
- [Verdagris 3D Asset Catalog](https://3d.verdagris.com/catalog) — web-ready, meshopt-compressed GLBs, Y-up/metres, open CORS; catalogue currently reports CC0 assets and includes character and animal categories. Verify the individual model's source card and animation status before bundling.

## Dogs and cats

- [Verdagris catalog](https://3d.verdagris.com/catalog) — search the animal category for dog and cat models. Its catalogue exposes compact GLB assets; verify each asset card.
- [Quaternius Ultimate Animated Animals](https://quaternius.com/packs/ultimateanimatedanimals.html) — animated animal pack; published pack details list CC0 and glTF among formats. Select dog/cat only if the current download contains them and verify the included licence file.
- [Quaternius Farm Animal Pack](https://quaternius.com/packs/farmanimal.html) — seven animated animals, FBX/OBJ/Blend, CC0; useful for other street/edge-of-town animal variety, but not a substitute for dogs and cats.

## Cars and road vehicles

- [Kenney Car Kit](https://kenney.nl/assets/car-kit) — 45 low-poly vehicle assets; official page lists CC0. Includes different car/van/emergency-vehicle silhouettes. Great for distant traffic and mobile LOD, not close-up photoreal vehicles.
- [Mint CC0 realistic car and road vehicle collection](https://mint.gg/free-3d-models/style/realistic/cars) — a large set of realistic-style GLBs, catalogue reports CC0 1.0. Inspect individual model pages and dimensions before selection.
- [Mint CC0 bus collection](https://mint.gg/free-3d-models/collection/buses) — city buses, school buses, coaches and shuttles in GLB; catalogue reports CC0 1.0.
- [Mint realistic bus collection](https://mint.gg/free-3d-models/collection/buses/realistic) — realistic-style city transit bus candidates in GLB; verify individual model metadata.

## Railway

- [Mint train and tram collection](https://mint.gg/free-3d-models/collection/trains) — commuter cars, metro cars, passenger coaches and trams in GLB; catalogue reports CC0 1.0.
- [Mint realistic train collection](https://mint.gg/free-3d-models/style/realistic/trains-transit) — realistic-style rolling-stock candidates in GLB. These are generic train models, not an exact Mumbai suburban rake.
- [Quaternius Train Kit via Codelove model collection](https://models.codelove.in/models/collection/train-kit/) — CC0 modular rail pieces and electric train parts, useful for prototyping; inspect exact model geometry and source credit.

## Integration rules

1. Keep source URL, author, licence, download date and original licence file beside every bundled model.
2. Prefer GLB/glTF with embedded textures. Convert FBX/Blend only when the animation rig and clips survive conversion.
3. Create three LOD levels: detailed near camera, simplified mid-distance, billboard/instanced silhouette far away.
4. Use instancing for static or non-rigged vehicles. Use a capped pool of animated rigs for close human/animal NPCs; do not run hundreds of full skeletons on a phone.
5. Avoid branded vehicle badges and exact real-person likenesses. Use generic Mumbai-appropriate shapes and locally plausible colours.
6. A train asset must be coach-based or separable into coaches, with door/window/interior geometry. A single whole-train GLB cannot support independent doors, boarding or interior camera access without modification.

## Current implementation status

The first Living City PR uses procedural, lightweight placeholder geometry so the simulation can be integrated without adding large binary downloads. This asset shortlist is the next visual-quality pass. No third-party model files have been bundled yet, and no asset is described as integrated until it is actually imported and tested in the map.
