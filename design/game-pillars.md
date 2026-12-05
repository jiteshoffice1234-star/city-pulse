# Game Pillars: City Pulse (Bhayander 3D map)

Filled in from the `game-pillars.md` template of Claude Code Game Studios (MIT, github.com/Donchitos/Claude-Code-Game-Studios). Template structure used: Document Status, Core Fantasy, Pillars with "this means / this rules out", Anti-pillars.

## Document Status
- Version: 1.0
- Status: Draft (written from the project's standing rules, not new decisions)

## Core Fantasy
Fly over your own neighbourhood, Bhayander East and West, the way you would in Google Earth, and trust what you see.

## Pillars
1. **Real data first.** Footprints, roads, rail, creek and terrain come from open datasets (OSM, Overture, Sentinel-2, Terrarium). Rules out: invented buildings, estimated heights shown as measured.
2. **Honest labels.** Anything stylized (Detail look, roof props, facade atlas) is opt-in or labelled, and credits stay in the footer. Rules out: claiming photogrammetry or "80% accurate".
3. **Free only.** No paid APIs, no keys, no Google imagery. Rules out: Google 3D tiles, paid plugins.
4. **Works on a mid-range phone.** Light assets (all kit files under 100 KB), tested on a real Android phone. Rules out: heavy models, GPU-only features.
5. **Live site never breaks.** Test the deployed build after each change; show the build label in the footer.

## Anti-pillars
- Not a game engine project. The map stays plain three.js in the browser.
- Not a generated-media project. No AI-made imagery presented as real.
