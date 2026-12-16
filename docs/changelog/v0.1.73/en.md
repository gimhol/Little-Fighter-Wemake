# [v0.1.73](https://lf.gim.ink/0.1.73)

by [**Gim**](https://gim.ink)

<!-- git-range: 61bcfb573..6a6e0462a -->

Faster rendering and rollback rework

### Added

- Background layers now support GLB/GLTF 3D models; added the Crystal Sanctum sample background
- New settings to toggle bot names and reserve counts
- More detailed reasons when loading fails

### Changed

- 2D entity sprites are instanced-batched by texture; each instance's transform and parameters are packed into a single interleaved buffer, with one buffer upload per batch
- Shadow batch capacity raised to 2048, and only the used instance range is uploaded
- Added the main sprite batch count to the performance overlay
- Rollback snapshots now use growable binary buffers and cover random state, teams and stage state; collision records are stored by reference in a dedicated store
- The editor and changelog are loaded on demand, and three / React are split into separate chunks
- Bots: Louis EX and Rudolf now dash more proactively
- Move demos and test cases use controllers that can process scripted input
- UI adjustments to the entry, VS preparation and test case pages

### Fixed

- Fixed team situation text not updating when the team changes or has no data
- Fixed bots reading attack boxes from the wrong object
- Fixed weapon-vs-weapon hit checks using the wrong type field
