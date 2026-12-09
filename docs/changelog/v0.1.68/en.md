# [v0.1.68](https://lf.gim.ink/0.1.68)

by [**Gim**](https://gim.ink)

<!-- git-range: 52e3db79f..11bef2eec -->

Lightly push WASD

### Added

- Key force support (0~1): gamepad buttons use `GamepadButton.value`, stick directions use axis magnitude, keyboard is fixed at 1; the stick has a 0.12 dead zone and 0.22 activation hysteresis, with force 0 at the dead-zone edge; force changes are synchronized through `KEY_EVENT`
- Second key bindings in control settings: each action can have a primary and a secondary key, either can be cleared; in-game key hints show both
- Connection history in the server admin page: records player token, client info, address, room visits, online duration, with filtering and detail view
- Connection history persistence supports JSONL / SQLite / MySQL, switchable via config or environment variables

### Changed

- Gamepad stick/button force scales walking speed, and walking wait slows accordingly; Running Z-axis speed also scales with force
- Control settings now use per-row flex layout, fixing alignment between the control-type image and key labels; player name input is centered
- Survival leaderboards roll over daily / weekly / monthly
- Resolution presets are sorted by pixel count
- Adjusted key clear / reset / focus / scrolling interactions in settings

### Fixed

- Fixed key cells not losing focus
- Fixed hover state not clearing when the pointer leaves
- Fixed wheel scrolling being pulled back by focus
- Fixed left/right keys not working on some settings controls
- Fixed Bot single click being treated as a double click, and Bots not exiting at stage end
- Rewrote Bot weapon pickup and limited pickup distance
