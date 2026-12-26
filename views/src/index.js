// What a host imports. README.md has the table.
//   mountViews(el, { view, data, inputs, onOpen, onAction, onTilt, theme, motion }) -> { view, resize, update, mark, hide, tilt, fits, turn, keyAt, noteAt, pageAt, stat, today, snapshot, extent, cost, api, dispose }
//   view      one of VIEWS' ids (default "city")
//   data      the graph data (contract.js)
//   inputs    what that view needs beyond the data, and the host's selection (contract.js, checkInputs)
//   onOpen    (noteId) => void: the host's one detail panel, so every body opens the same detail
//   onAction  (name) => void: a view asking the host for something it doesn't own (VIEWS lists each view's actions)
//   onTilt    (on) => void: optional; the person pressed a view's own Tilt or Flat button
//   theme     { bg, fg, muted, accent, palette } from the host
//   motion    true to animate (lights on the models, a slow turn while the pointer is away); off by default, and always off when the person prefers reduced motion
import { check, checkInputs, theme as withTheme } from "./contract.js";
import { runScene } from "./run.js";
import { cas9 } from "./scenes/cas9.js";
import { genome } from "./scenes/genome.js";
import { cones } from "./scenes/cones.js";
import { loadpaths } from "./scenes/loadpaths.js";
import { modes } from "./scenes/modes.js";
import { slime } from "./scenes/slime.js";
import { city } from "./scenes/city.js";
import { clock } from "./scenes/clock.js";
import { foodweb } from "./scenes/foodweb.js";
import { neural } from "./scenes/neural.js";
import { subway } from "./scenes/subway.js";
import { weather } from "./scenes/weather.js";
import { atom } from "./scenes/atom.js";
import { station } from "./scenes/station.js";
import { reactor } from "./scenes/reactor.js";
import { cosmos } from "./scenes/cosmos.js";
import { blackhole } from "./scenes/blackhole.js";
import { courtyard } from "./courtyard/scene.js";

const SCENES = { neural, cas9, genome, cones, loadpaths, modes, slime, clock, foodweb, subway, weather, city, atom, station, reactor, cosmos, blackhole };
// time: its notes can be left out one by one (hide), so a host can play the vault growing in it
export const VIEWS = Object.values(SCENES).map(s => ({ id: s.id, name: s.name, goal: s.goal, hint: s.hint, actions: s.actions || [], under: (s.home.minPitch || 0) < 0, time: !!s.time }));
// Views drawn flat on a 2D pixel canvas, with their own runner (scene.mount): the same handle as a 3D view, but nothing to
// turn or tilt. Listed apart so the 3D views' checks (turning, depth, fog) aren't asked of them.
const FLAT = { courtyard };
export const FLAT_VIEWS = Object.values(FLAT).map(s => ({ id: s.id, name: s.name, goal: s.goal, hint: s.hint, actions: s.actions || [], flat: true }));

// Views merged into another one: a host's saved choice or a link to the old id opens the replacement, with the inputs that
// make it look as the old one did. What the host passes wins.
export const RETIRED = { cyberpunk: { view: "city", inputs: { night: true } }, radar: { view: "clock", inputs: {} } };

export function mountViews(el, { view = "city", data, inputs, onOpen, onAction, onTilt, theme, motion = false } = {}) {
  const old = RETIRED[view];
  if (old) { view = old.view; inputs = { ...old.inputs, ...inputs }; }
  const def = SCENES[view] || FLAT[view];
  if (!def) throw new Error(`vault-graph-views: no view "${view}" (there is ${[...Object.keys(SCENES), ...Object.keys(FLAT)].join(", ")})`);
  const problems = check(data);
  if (!problems.length) problems.push(...checkInputs(view, data, inputs));
  if (problems.length) throw new Error("vault-graph-views: " + problems.join("; "));
  if (typeof onOpen !== "function") throw new Error("vault-graph-views: onOpen is required");
  if ((def.actions || []).length && typeof onAction !== "function") throw new Error(`vault-graph-views: onAction is required for the ${def.name} view (it asks the host for: ${def.actions.join(", ")})`);
  const o = { data, inputs: inputs || {}, onOpen, onAction, onTilt, motion, theme: withTheme(theme) };
  return def.mount ? def.mount(el, o) : runScene(el, def, o);
}
export { check, checkInputs, withTheme as hostTheme };
export { bench } from "./bench.js";
// The courtyard's rules, as data (courtyard/model.js; host.js makes its host from VGRules and VGActions); the view is FLAT's courtyard
export { PLAY } from "./play.js";
export { clip } from "./text.js";   // how every view shortens a name
export { courtyardModel } from "./courtyard/model.js";
export { vaultGraphHost } from "./courtyard/host.js";
export { starField } from "./starfield.js";   // a picture layer for a host that keeps positions and actions itself
