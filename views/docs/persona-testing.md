# Persona testing the graph views

Made-up users look at and drive every view, flat (2D) and in 3D, and say what keeps it from being a finished product. The rules a machine can check are in `tests/pass.js`; the personas judge what it can't. Anyone can follow this by hand.

## The personas
| Agent (`.claude/agents/`) | Asks |
|---|---|
| `graph-3d-critic` | Does the 3D picture look like a finished product? |
| `graph-3d-engineer` | What could 3D do here that nobody has asked for, because they don't know it exists? |
| `graph-handler` | Can I turn, zoom, pick, return and switch 2D/3D without fighting it? |
| `graph-2d-reader` | Does the flat picture work as a map in its own right? |
| `graph-finder` | Can I find the note I know I have, and does the view help? |
| `graph-detail-inspector` | Does it hold up close: edges, type, colour, every state? |
| `graph-motion` | Does it arrive, answer and move like a finished thing? |
| `graph-buyer` | Would I pay for it, and which views would I cut? |

What "done" means is [finished-bar.md](finished-bar.md); read it before judging looks.

## Set up (once per run, before the personas start)
```
npm install
npm run look3d -- --label sample
npm run look3d -- --label vault --data <path to a vault-graph.json>     # optional: real size
```
Pictures land in `.out/look3d/<label>/`: `<desktop|phone>-<view>.png` (3D), `-turned.png` (3D, turned) and `-flat.png` (2D), with `sheet.html` and `result.json` (rules broken per view). Without a vault file, say in the report that nothing was judged at real size.

## Driving a view
Write your script in `.out/personas/<your name>/` and run it with `node`:
```js
import { openDev } from "../../../tests/kit.js";
const page = await openDev({ mobile: false });          // true: 420 x 900 touch
await page.mount("city");                               // ids: page.ev("VaultGraphViews.VIEWS.map(v => v.id)")
await page.ev("window.__views.tilt(true)");             // false: flat
await page.drag({ x: 700, y: 400 }, { x: 900, y: 360 });  // a real drag; page.click(p), page.tap(p), page.find("note")
await page.ev("window.__views.turn({ yaw: 2, pitch: 0.4, dist: 40 })");
// screenshot: const s = await page.send("Page.captureScreenshot", { format: "png" }); write s.result.data as base64
await page.close();
```
Read your screenshots. A claim about handling needs the two pictures (before and after the action) behind it.

## What has already gone wrong here (check for each, in every view)
- **3D that was only a tilted picture.** The whole image leaned like a card. Test: after a drag, near and far things must move by different amounts and cover each other differently.
- **A switch that did nothing.** The 2D button on several views changed nothing; a view said 3D and stayed flat; a drag slid a 3D view when it should turn it.
- **The sample hides what size does.** On a real vault attention marks buried the picture, star names piled up in one spot, and busy hubs swallowed their surroundings. Judge on the vault pictures too.
- **A wide window wasted.** Models filling a third of the pane.
- **Phone clashes.** A banner over the legend, names over a disc, a two-line count over the legend, side panes hiding the 2D/3D buttons.
- **Click and place drift.** After a camera change, a click or a placed item must still land where the finger points.
- **Stale after a change.** A filter changed and an open 3D view didn't redraw.
- **Flat overlays.** Rings and names drawn on top of everything, including things hidden behind other things.

## Limits of the test browser
It draws without a graphics card: frame times mean nothing, and the final look, smoothness and phone speed are judged in Obsidian and on a real phone. Say so; don't report speed from it.

## Known already
`tests/pass_rules.json` (rules not met per view) and the plain list: no shadows or contact shading, plain materials, glow washing to white, flat attention circles, hairball links, names colliding or ignoring depth, loose framing, stiff handling (drag and zoom only), controls covering each other, two drawing engines. Confirm these in one line per view at most. Your value is what is **not** on this list, and a precise, buildable answer to what is.

## Score each view, 1 to 5 (3 = acceptable in a side project, 5 = would pass in a paid product)
Only the rows that are yours: framing · depth you can feel · light and material · names · marks · links · controls and legend · handling · readable from a still · height means something · and the rows each polish persona names.

## Report (the agent's final message; change no repository files)
1. Could I do my job: done / with trouble / blocked.
2. A table: view, my scores, the one change that would lift it most.
3. Findings, most serious first: view and size, what I did, what I expected, what happened, evidence (screenshot path), the shared file that should own the fix (`src/stage.js`, `orbit.js`, `frame.js`, `run.js`, `views/src/models/parts.js`, or the scene), and how a test could catch it (a number that can be measured, where possible).
4. What works well and must not be lost.
5. Separate **bugs** (broken today) from **improvements**.

Rules: no repository changes outside `.out/`; never send anything about a vault's content to an outside service (a web search names techniques only); report only what you saw or can cite in the code, and mark guesses as guesses.
