# [v0.1.69](https://lf.gim.ink/0.1.69)

by [**Gim**](https://gim.ink)

<!-- git-range: 11bef2eec..108c113a6 -->

View and depth

### Added

- World camera rect and camera zoom: the UI and the world viewport are decoupled
- Background layers gain a `depth` property
- The screen stays awake while the game runs
- Text uses SDF rendering
- Story and chapter data structures with XML parsing, preparing for future story mode

### Changed

- UI supports px units and a maximum size
- Resolution presets are sorted by pixel count and clamped to the device pixel size
- Beer restores 6 MP/tick
- Removed unused dev settings

### Fixed

- Fixed blurry text when scaled or on high-DPI screens
