# How Vault Graph is built

**Words.** To a person, everything they open is a **view**, grouped by what they want to know. In the code every view is one entry in `VIEWS` (`src/graph/view/20-maps.js`), defined in one call with its `kind`: a graph (`view("2d", {...})`), a map or scene (`scene("radar", {...})`, in `20-maps.js`, a file in `src/graph/scenes/`, or a block in a note), or a lens (an entry in `LENSES`, a report beside the picture). The definition holds everything about the view: name, icon, hint, which group of the picker it's in (`menu`, one of `VIEW_MENUS`), and for a scene its layout, drawing, legend, today strip, first-time toast and frame rate. The picker, the button, saved-view names and `openView` all read `VIEWS`; nothing else lists views by name, and a test fails on a second table (`tests/test_rules.js`). To add a view, write its definition and nothing else. Use "view" in anything a person reads.

One system, not bolted-on parts: one state, shared rules, one action path, shared helpers. Tests enforce most of what follows (`tests/test_rules.js`), so a change that breaks a rule fails the build instead of drifting.

## Layout

| Path | What it is |
|---|---|
| `src/core/rules.js` | The rulebook (`VGRules`): what's stale or a record, what's a map and which topic it claims, food-web levels, mention names, the Today list (`todayList`, `todayPick`) and when an item is done, scene-block words, search, the shared-state merge. Rule *data* (folder names, thresholds, patterns): the build puts in defaults; when the plugin loads, `loadRules` layers what the vault's Obsidian settings say (daily notes folder, new-note folder, where person notes live) and then the vault's rules file over them, and `VGRules.configure` rebuilds every rule. The settings tab shows each value and where it comes from, and writes a change into the rules file, which the analysis reads too. |
| `src/core/actions.js` | The one set of note actions (`VGActions`): Open, Focus, Link to…, Add to map, Still current, Add reference, Complete/Cancel tasks, Archive, Copy. |
| `src/hq/*.js`, `src/hq/hq.css` | Vault HQ (`mountVaultHQ`), the vault's home screen, as three screens: Today (what to do), Work (where each project stands) and Finished (what got done). Plain DOM, mounted by the plugin's `vault-graph-hq` view and the HQ test page. One closure in parts the build joins in name order (`00-core` to `70-frame`). Its lists are the Today list or the vault's own project notes and journals (`VGRules.hqKind` / `hqGather`, the rules file's `hq` block); its buttons are `VGActions.runToday` / `runMore` / `runBatch`. `10-kit.js` holds the only code that makes a row, a filter, a dialog or a button. |
| `src/graph/view/*.js`, `src/graph/view.css` | The renderer (`mountVaultGraph`): every view, lens, panel and the inspector, shared by the plugin and the standalone page. One closure in parts the build joins in name order (`00-core` … `70-shell`, listed at the top of `00-core.js`); tests read it through `build.viewSource()` / `viewParts()`. |
| `src/core/science.js` | `VGScience`: the methods behind the science views and lenses (Kaplan-Meier, log-rank, SIR as percolation, Tarjan, Newman-Ziff, leaky integrate-and-fire, reservoirs, brain anatomy), with nothing about Obsidian or the screen in them. `tests/test_science.js` holds them to published or closed-form answers. A view computes here and only draws the result. |
| `src/graph/view/12-gl.js` | The WebGL2 layer under the 2D canvas for the 3D graph and the 3D brain: a depth buffer, lit spheres, fog, shadows, the brain's mesh and its spiking network. No library. Positions come from `proj()`, so clicks land on what's drawn; labels and rings stay on the 2D canvas. No WebGL, a lost context, or a small pane: the 2D drawing as before. Everything else still draws in 2D; views marked 3D there lean back with CSS. |
| `src/graph/scenes/*.js` | Map views as components; the build puts each in its own scope at the `/*@scenes*/` marker. |
| `src/plugin/*.js` | The Obsidian plugin shell, in parts the build joins: setup, views, the plugin class (writes, surfaces, note actions, tasks and maps, analysis, shared state, HQ, reports), the live merge, settings. |
| `src/theme/obsidian.css` | Vault Modern, a theme for all of Obsidian. `build.js` `buildTheme` puts the tokens of `src/core/tokens.css` in front of it (each token's Obsidian variable gets the token's default, light and dark) and writes `dist/theme/theme.css` and `manifest.json`; main.js carries it as `VG_THEME`. The plugin installs it in `.obsidian/themes/Vault Modern/` only when it is picked in HQ's Obsidian theme menu (`chooseAppTheme`), and keeps an installed copy current on start. |
| `src/core/shared.js` | Small helpers every part uses, one copy of each: escaping, note names, dates, link text, running a job in a worker. It comes first in the bundle and is handed to workers. |
| `scripts/lib.js`, `tests/kit.js` | The same for the scripts and the tests. `tests/test_shared.js` and `test_kit.js` fail when a copy comes back. |
| `config/rules.json` | Default rule data (the sample vault's). A vault keeps its own copy; deploy checks it has every key this one has. |
| `build.js` | Joins the sources into `main.js` (rules + actions + view + scenes + plugin), `styles.css`, `manifest.json`, and `rules.js` (the rulebook alone, for a vault's own checks). Also builds the standalone page. |
| `tests/` | `run.js` (fast: build, `test_rules.js`, `smoke_page.js`; `--changed` and `--only` run part of it, picked by `select.js` from what each test loads; GitHub runs all of it), plus `click_all.js`, `layout_random.js`, `shots.js`, `polish_loop.js`. All run on `fixtures/` by default, or a real vault with `--vault`. `env.js` decides which. |
| `fixtures/` | `make_sample.js` generates the sample vault and, with `--analyse`, its graph data (`sample-graph.json`). |
| `src/core/engine.js` | `VGEngine`: the analysis. Topics, mentions, gaps, maps and the written reports, with nothing about Obsidian in them; the slow parts run in a worker. |
| `scripts/deploy.js` | Build with a vault's rules, test on its data, install, run the vault's own checks, reload in Obsidian. |

## Rules

- **Rules live in one place.** Rule data is a vault's rules file; rule code is `src/core/rules.js`. The engine gets what it needs from them. Change a rule there, never in a view.
- **Folder and file names** (inbox, daily, people, archive, skip, reports, scenes, cache, tooling folders, excluded folders; the data, dismissed and shared files) are in the rules file's `folders` and `files`. A test fails on a vault folder name in the code. Another vault edits that one block.

## One action path

- **Writes go through the plugin's `WRITE_ACTIONS`**, and those touch the vault only through `WRITE_PRIMITIVES` (`ioProcess`, `ioModify`, `ioFrontMatter`, `ioCreate`, `ioRename`…), which record each change. So every action can be undone: `VGActions.run` puts an Undo button on the message that confirms it (graph toast, sidebar notice), and an undo is refused if a file changed since. The undo list is this session's last 20 actions.
- Each action waits for Obsidian to re-index the change, re-merges the state once and redraws every surface (graphs, local pane, note embeds, sidebar) before it returns.
- A note in the inbox joins the graph once a topic note links to it, unless it's tagged `meta/*` or `type/report`. Links are written with `linkText()`, so same-name notes don't steal them.

## One state

- **Data is always live.** The plugin keeps one merged state (`graphData()`) that every surface redraws from: the engine's output plus Obsidian's own index (`liveMerge`), so links, tasks, tags, maps, new and deleted notes show at once. A desktop re-runs the engine after a pause in editing. There is no manual refresh step.
- **Shared state across devices** (review skips, today's three, saved views) is one synced file. Each save merges with the file on disk (`VGRules.mergeShared`, three-way, against what this view last read or wrote), and each device also keeps a ledger of its marks (`ledgerAdd` / `applyLedgers`), so a device whose copy Sync dropped loses nothing. Marks are keyed by path, so they follow a note when it moves: a rename goes in this device's ledger (`recordMoves`, `moved`), and every read goes through `followLedgers`, since Sync shows another device a move as a delete and a create.

## Shared parts, not per-surface copies

- `src/core/actions.js` is rendered by the inspector, the suggestions sidebar, every lens row's "⋯" menu and the Today panel; a test fails if a surface builds its own archive or close-all-tasks again.
- **One list of next steps.** `VGRules.todayList(data)` ranks every suggestion (link a pair, add a note to its map, write a wanted note, review a quiet relied-on note, give a topic a map, link an unlinked note); `VGActions.TODAY` does each one. The graph's Insights card and the sidebar draw that list; today's three are its first three (`todayPick`), kept for the day. It replaced the review queue, daily quests and missions, which were three overlapping lists. A test fails if a surface builds its own list again. It also holds the vault's own work from `data.hq` (today's journal tasks, the last standup's plan, carried-over tasks, scopes waiting on approval, drafts to review, failed or late jobs, the vault backlog, reports to tick); each item has a group (`VGRules.todayGroup`: today, needs, upkeep) and each surface filters by it: the graph shows upkeep, HQ and the sidebar show all. HQ's Later and a plan item's Done are marks in the shared file (`review.hq`), kept out of the device ledgers so Undo can take them back.
- Task lists stay open across redraws (`toggleTasks`); map labels stay inside the pane (`haloText` / `freeSpot` / `fitW`).
- Empty states point to a next step (`emptyNext`); the smoke test fails on a lens with nothing to click, on a 6-note vault and an empty one.

## Scenes

- **Scenes are components.** Each registers itself with `scene(key, {...})` (name, icon, hint, menu, toast, fps, layout, draw, legend, today strip, highlight, fit, `iso`, `press`), the five built-in maps (subway, weather, heat clock, radar, food web) included. 3D goes through the shared iso kit (`isoKit(R, k, "iso" | "tilt")`: project, wall, slab, block, hit, depth sort).
- Scenes share helpers instead of their own copies (a test enforces it): `topicNotes`, `topicBusy`, `topicPair`, `topicsWithNotes`, `daylight`, `topicLabel`, `backdrop`, `scatter`, `byImportance` / `byInfluence`, the `walker` figure, `windowSprite`, `MOTION`, `gridDims` and `chance`. Colours that carry a meaning, timings and sizes are in the renderer's one `UI` settings object.
- **A scene can host a view from the graphs library.** `src/graph/scenes/library.js` mounts a view from `views/` (built into `main.js` by `build.js`) on its own canvas over the plugin's: it passes the data, the fold and the selection, and takes back the opened note, the stat line, the Today strip and the actions the view names. `libHide` (in `src/graph/view/20-maps.js`) puts it away when any other view draws. The library's copy sits under its own key, with no menu entry, beside the plugin's own copy of the view, until it has been looked at in Obsidian and on a phone. `tests/test_library_views.js` clicks it for real.
- **A scene can be a game.** With `game: true`, `pointer`, `wheel` and `escape` it owns the canvas (`src/graph/scenes/dungeon.js`: a raycaster, levels generated from topics, every note an enemy). A game reads the vault and writes nothing. The class `is-playing` gives it the whole pane while it's played.
- **Time-lapse is one control for every view.** The toolbar's clock (or T) plays the notes in birth order, the slider goes to any point, Close returns to now. `replay` holds the point; `baseVisible` filters by it, so a view that draws through `mapShown`/`visible` follows without code of its own, and `st.timeAt` gives the date to views that redraw their own history. `tests/test_timelapse.js` checks every view draws nothing from the future.
- **2D and 3D are one control for every view** (`setDim`, `syncDim`). The graph swaps its layouts, a scene drawn through the iso kit changes angle, Neural lies flat or turns, and any other view leans back with a CSS perspective on the canvas, whose hit tests read `offsetX/Y`, which the browser un-projects. `tests/test_dimensions.js` checks every view.

## The analysis

`src/core/engine.js` works everything out, and a desktop writes it to the data file every device reads (`writeGraphFile`), after a pause in editing and at most every few hours. A phone reads that file and also works out what doesn't rest on meaning (mentions, tasks, people, series, follow-through). Topics and everything keyed by a topic's number stay the desktop's: each device has its own Smart Connections index, and a phone's can be far behind. `graphData` lays Obsidian's live index over it all (`liveMerge`).

The written reports come from the same step: `gapsReport`, `mapReport` and `stateNote`, through the commands `gaps-report`, `map-report` and `state-note`. A ticked map row applies through the write primitives (`applyMapRows`), so it can be undone.

Topic counts move with ordinary edits (Louvain: removing one link moved 6 of 537 notes), so don't compare runs by their counts. Where a link is in doubt, Obsidian's reading stands: `[[Old Folder/Note]]` that doesn't resolve isn't a link, and neither is a `[[Note|alias]]` in a table row with a raw pipe.

This was a Python analysis until 2026-11 (git history: `analysis/`). `tests/test_no_python.js` still compares every view against the sample data from its last run, `fixtures/sample-graph.json`.
