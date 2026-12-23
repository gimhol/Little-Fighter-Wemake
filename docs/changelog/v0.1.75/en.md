# [v0.1.75](https://lf.gim.ink/0.1.75)

by [**Gim**](https://gim.ink)

<!-- git-range: 2dfdbf166..1a28a49b8 -->

Bot advantage sense and small fixes

### Added

- Bots now measure team advantage by map section (current, adjacent and forward sections), and action desire can be adjusted accordingly
- Bot actions support `wait` (press no key this frame and take priority over other actions) and `eray_id` for shared ray groups
- New GitHub Actions workflow: pushing to main or triggering it manually builds and deploys the demo to lf.gim.ink/demo

### Changed

- Bots: on Easy difficulty they now respond on two out of every three frames; Normal no longer performs spacing; bots in demo mode are fixed to Crazy
- Bot character data tweaks: MP-tiered move choices for Davis, Dennis and Firen, plus adjusted desire conditions for Bat, Firzen, Julian, LouisEX, Woody and others
- Settings and viewport dimensions moved from World to LFW and are now maintained by Viewport; the UI and renderer no longer depend directly on World for size and settings
- Field definitions now support object initializers, with new object reading and validation logic
- Removed obsolete callbacks and outdated definitions

### Fixed

- Fixed the Go! prompt staying on screen when switching in demo mode
- Fixed incorrect conversion of default x, `x: -1000` and facing for original stage objects, and adjusted the default spawn range
