# Living City asset shortlist and integration plan

The map is geographically anchored to the existing City Pulse data. These are free asset sources for the visual simulation layer. The current code still uses procedural fallback geometry; assets are not described as integrated until their files are actually imported, optimized and tested in the browser.

## Humanoid people

- [Quaternius Universal Base Characters](https://quaternius.com/packs/universalbasecharacters) — official page lists CC0, glTF/FBX, six rigged male/female adult/teen/superhero proportions, 20 hairstyles, average 13k triangles, compatible with the Universal Animation Library. Use regular and teen male/female as the core NPC base. The official page says only a portion of the kit is free, so use only the free downloadable content and retain its included licence file.
- [Quaternius Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter.html) — official page lists CC0 and 50+ animated, textured characters. Useful as animation/appearance variety, but each character has its own skeleton; retargeting and draw-call budgets need attention.
- [Quaternius Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) — use compatible locomotion/idle clips with the Universal Base humanoid rig. Check the current pack page and included licence at download time.

## Dogs and cats

- [Quaternius Ultimate Animated Animal Pack](https://quaternius.com/packs/ultimateanimatedanimals.html) — official page lists CC0, 12 animated animals, glTF/FBX/Blend and 12+ animation types per animal. The pack catalogue includes Husky, Shiba Inu and Doge-style dogs. Use one of these as the animated dog model.
- [Vinish.Dev animated cats](https://vinish.dev/free-3d-models/cats) — 12 rigged cats with Idle, Walk, Trot, Run, Sit and Meow clips, GLB/glTF, free under CC BY 4.0. Keep the required creator credit in the project credits.
- [Mint CC0 cats](https://mint.gg/free-3d-models/collection/cats) — static GLB cats under CC0 if a no-attribution fallback is preferred; use only a few close-up copies because the models are around 19k triangles each.
- Keep lightweight procedural dog/cat silhouettes as the fallback when a suitable rigged model is unavailable.

## Cars, buses and trains

- [Quaternius Cars Pack](https://quaternius.com/packs/cars.html) — official page lists CC0 and eight car models. Use as generic traffic models, not exact real-world brand replicas.
- [Quaternius Public Transport Pack](https://quaternius.com/packs/publictransport.html) — official page lists CC0 and 12 public-transport models including a train and bus.
- [Quaternius Modular Train Pack](https://quaternius.com/packs/modulartrain.html) — official page lists CC0 and 15 train pieces. Useful for a modular rail vehicle prototype.
- For Bhayander, the final local-train model should be a custom coach-based Mumbai suburban EMU with separated coach bodies, doors, windows, bogies, roof equipment, seats, handrails and interior camera access. Generic train packs are not accurate Western Railway rolling stock.

## City and street props

- [Quaternius Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) — official page lists CC0, 300+ modular urban pieces and glTF. It is a stylised Boston/NYC kit, so use only generic street furniture and small props, not its buildings as replacements for real Bhayander footprints.
- [Kenney Car Kit](https://kenney.nl/assets/car-kit) — CC0 low-poly vehicles for distant/mobile LOD only.

## Rules before importing

1. Download only the free version of each pack and retain the original licence/readme files.
2. Record source URL, author, licence, download date and original archive hash in `assets/THIRD_PARTY_ASSETS.md`.
3. Convert models to GLB with embedded textures, metre scale, consistent forward axis and compressed textures.
4. Build LODs: detailed near camera, simplified mid-distance, instanced silhouettes far away.
5. Keep a small pool of animated rigs near the camera and use instanced impostors for distant crowds. Do not run hundreds of independent skeletons on mobile.
6. Do not use real-person likenesses, scraped personal images, or unlicensed branded vehicle models.
7. Train doors, coach sections and seats must remain separate meshes. A single baked train mesh cannot support door movement, boarding or interior viewing.

## Current implementation status

The Living City simulation currently creates procedural fallback geometry for people, animals, road vehicles and suburban trains. It includes walking/idle/sitting human states, station crowd movement, a simulated boarding/riding loop, train coach interiors, wheels, and adaptive mobile counts. Third-party model files have not yet been imported into this repository. The train timetable and station dwell are visual simulation, not a live railway feed.
