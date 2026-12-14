// What a host imports. README.md has the table.
//   mountViews(el, { view, data, inputs, onOpen, onAction, onTilt, theme, motion }) -> { view, resize, update, mark, tilt, fits, turn, keyAt, noteAt, pageAt, stat, today, snapshot, extent, cost, api, dispose }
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
import { subway } from "./scenes/subway.js";
import { atom } from "./scenes/atom.js";
import { station } from "./scenes/station.js";
import { reactor } from "./scenes/reactor.js";
import { cosmos } from "./scenes/cosmos.js";

const SCENES = { cas9, genome, cones, loadpaths, modes, slime, clock, foodweb, subway, city, atom, station, reactor, cosmos };
export const VIEWS = Object.values(SCENES).map(s => ({ id: s.id, name: s.name, hint: s.hint, actions: s.actions || [], under: (s.home.minPitch || 0) < 0 }));

// Views merged into another one: a host's saved choice or a link to the old id opens the replacement, with the inputs that
// make it look as the old one did. What the host passes wins.
export const RETIRED = { cyberpunk: { view: "city", inputs: { night: true } }, radar: { view: "clock", inputs: {} } };

export function mountViews(el, { view = "city", data, inputs, onOpen, onAction, onTilt, theme, motion = false } = {}) {
  const old = RETIRED[view];
  if (old) { view = old.view; inputs = { ...old.inputs, ...inputs }; }
  const def = SCENES[view];
  if (!def) throw new Error(`vault-graph-views: no view "${view}" (there is ${Object.keys(SCENES).join(", ")})`);
  const problems = check(data);
  if (!problems.length) problems.push(...checkInputs(view, data, inputs));
  if (problems.length) throw new Error("vault-graph-views: " + problems.join("; "));
  if (typeof onOpen !== "function") throw new Error("vault-graph-views: onOpen is required");
  if ((def.actions || []).length && typeof onAction !== "function") throw new Error(`vault-graph-views: onAction is required for the ${def.name} view (it asks the host for: ${def.actions.join(", ")})`);
  return runScene(el, def, { data, inputs: inputs || {}, onOpen, onAction, onTilt, motion, theme: withTheme(theme) });
}
export { check, checkInputs, withTheme as hostTheme };
export { bench } from "./bench.js";
// The courtyard scene's rules, as data (no view yet): courtyard/model.js; host.js makes its host from VGRules and VGActions
export { courtyardModel } from "./courtyard/model.js";
export { vaultGraphHost } from "./courtyard/host.js";
