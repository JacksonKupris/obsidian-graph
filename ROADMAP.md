# Roadmap

What Vault Graph should become, decided 2026-10-24 after a full self-review (30 findings across the renderer, the core and the tests).

## The goal

You open it and get three things, on any device, with nothing to install:

1. **What's worth doing today**: one short list (link these two notes, put this one on its map, this relied-on note went stale, this plan never got done), each with its one-click action and Undo.
2. **Search that finds what you half-remember**: words, misspellings, when, who, what kind of thing, "near" a note.
3. **A map you can trust**: your topics, the notes they rely on, and where they don't connect.

It never damages a note or says it did something it didn't. The scenes (city, palace, zombie, sand…) are a gallery you can enjoy, not the main way in.

## Decisions

- **Trust first.** Anything that can lose data, write stale state or report a change it didn't make is fixed before any new feature, each with a regression test.
- **One "next up" list instead of three.** The review queue, quests and missions overlap: one ranked list of next actions (from the same rules).
- **Fewer, deeper surfaces.** Core: Today (the list), Search, Map (2D/3D), and the lenses as questions you can ask. The 20 picture views move to a Scenes gallery; no new hand-coded scenes. New scenes come from scene blocks in notes (no code), which is the extension point.
- **The plugin is the engine.** The analysis moves from Python into the plugin (a background worker, step by step: graph and topics, then text similarity, then the rest), so phones analyse too and every rule exists once. The vault's reports and MCP read what the plugin writes. The Python copy is retired as each part moves.
- **Settings, not a compiled-in rules file.** Folder names, thresholds and systems come from a settings tab with sensible detection (Daily Notes' folder, the inbox, people by tag); the vault's rules file becomes an optional override.
- **Smaller pieces.** Done: the graph (`src/graph/view/`), HQ (`src/hq/`) and the plugin (`src/plugin/`) are each split into parts the build joins into one bundle, so each part can be read, tested and reviewed on its own.

**2026-11-01:** the picture views went from 25 to 11 built-in (2D, 3D, Neural, Cosmos, Subway, Weather, Food web, Heat clock, Radar, Cyberpunk, Dungeon) so the rest can go deep, at Jackson's request. Git holds the rest (`git log -- src/graph/scenes/sand.js`). Written-in-note scenes stay.

**2026-12-21, what changed since:** the analysis is in the plugin and Python is gone. The picture views are drawn by the graphs library in `views/`, which came back into this repository; the plugin keeps the map, Neural, Cosmos, Subway, Weather, Food web and Dungeon. A new view is built in the library, never as a second copy in `src/graph/scenes/`. Cas9 was the last view that existed twice.

## Order

1. **Trust** (done 2026-10-25: all 30 findings and the reviews' smaller notes fixed, each with a test that fails without the fix): fix the self-review's data-integrity and crash findings, then its shared-rule findings (one stale rule, one "reviewed" path, one add-to-map path), then the test harness (no hangs, a killed test is a failure).
2. **Focus** (done 2026-10-25: `VGRules.todayList` + `VGActions.TODAY` in the graph, its panel and the sidebar; the picker's Map and Scenes tabs): the Today list (merging review, quests and missions), the Scenes gallery, plain empty states with a next step everywhere.
3. **Structure** (done 2026-10-25: `src/graph/view/` in nine parts the build joins; `loadRules` + the settings tab): split the renderer; settings tab replacing compiled-in rules.
4. **Engine** (done 2026-11: `src/core/engine.js`; plan in the vault's `Vault Graph One System Plan 2026-11-03`): the analysis is in the plugin, and Python is gone.
5. **Share** (GitHub and releases done 2026-10-25: github.com/JacksonKupris/obsidian-graph, a version tag runs the tests and publishes a release BRAT installs; release 0.5.0): one vault's system words (stack names, platform tags) moved to the rules file's `stack` block 2026-10-25, with a test that fails on them in code. Still to do: a README for someone who isn't Jackson and a public plugin id. (`Start Here/` handling retired 2026-10-25.)
