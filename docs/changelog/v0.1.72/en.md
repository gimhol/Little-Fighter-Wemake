# [v0.1.72](https://lf.gim.ink/0.1.72)

by [**Gim**](https://gim.ink)

<!-- git-range: 90adc28cb..a9d13f531 -->

Prediction and lighter loads

### Added

- New "rollback sync" mode for online play
- Opoints support `hp_r`
- Move demos support custom demo entity properties
- 50v50 / 100v100 test cases are no longer platform-restricted
- Actions support setting velocity, setting facing and parallel execution
- New test cases for baseball smashing and heavy-weapon throwing clashes

### Changed

- Tweaked Mark's move usage
- Audio is transcoded per source
- Smaller data packs
- Bot behavior: attack ranges now follow actual hitboxes and speed; running and dashing are more proactive
- Camera and UI interpolation/zoom handling reworked
- Rendering: off-screen entities culled, empty passes skipped, redundant matrix updates removed
- Stat bar names and move demo values adjusted
- Weapon collision behavior adjusted
- Stick and baseball behavior adjusted

### Fixed

- Fixed Julian's D>A gradually losing height
- Fixed Bat defending when MP is insufficient
- Fixed bots almost never running at short/medium range
- Fixed camera and UI jitter at 30 UPS / 60 FPS
- Fixed camera bounds and centering on zoomed backgrounds
