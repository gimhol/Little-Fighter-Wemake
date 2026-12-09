# [v0.1.71](https://lf.gim.ink/0.1.71)

by [**Gim**](https://gim.ink)

<!-- git-range: 108c113a6..6cdb3220f -->

Sync and bounds

### Added

- Client-side settings: the logical viewport, team outline and debug indicators are no longer part of the world dataset and are not synced online

### Changed

- Online key events now use a global `client#slot` player id, so inputs no longer land in another player's slot
- Match spawn points are computed from background data and the design width instead of the local window ratio and camera zoom
- Demo mode spawn points are adjusted the same way, no longer spawning off the map on wide windows
- Bot behavior and judgement tweaks: Jan healing allies, weapon pick distance, chasing and picking states
- Shadow and outline rendering tweaks

### Fixed

- Fixed desync caused by cheat codes / shortcuts modifying world data that was then rolled back or broadcast asynchronously
- Fixed desync caused by different spawn points at match start
- Fixed state handling when an entity is reset or its controller is disabled
