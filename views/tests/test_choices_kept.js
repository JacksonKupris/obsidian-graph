// An edit to a note mounts a view again (the host: keep(), mount, turn()). Whatever was chosen inside it -- a button pressed --
// is still chosen afterwards: the view says the same thing and offers the same buttons.   node tests/test_choices_kept.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "choices kept", { ok, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME, "no browser");
const { ev } = page;
const says = () => ev(`[(document.querySelector(".vgv-stat") || {}).innerText || "", [...document.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent).map(b => b.title).join("|")].join(" ## ")`);
const titles = () => ev(`[...document.querySelectorAll(".vgv-controls button")].filter(b => b.offsetParent && !b.disabled).map(b => b.title)`);
let pressed = 0;
for (const view of await ev(`VaultGraphViews.VIEWS.map(v => v.id)`)) {
  if (await page.mount(view)) continue;
  await page.drawn();
  for (const title of await titles()) {
    await page.mount(view); await page.drawn();
    // flat or 3D is the host's own switch; the rest of these open a passing menu
    if (/^(Lay it flat|Tilt into 3D|Choose what|Add a body|Put every body back)/.test(title)) continue;
    const before = await says(), actions = await ev("window.__actions.length");
    if (!(await page.press(title))) continue;
    const chosen = await says();
    // only a choice that shows: not one that leaves the view (an action for the host) or one that is still running
    if (chosen === before || (await ev("window.__actions.length")) !== actions || (await ev("window.__opened !== null"))) continue;   // (a note opened: the host holds that)
    await page.drawn(); if ((await says()) !== chosen) continue;
    await ev(`window.__kept = window.__views.keep(); window.__clock = window.__views.play && window.__views.play.state()`);
    await page.mount(view); await ev(`window.__clock && window.__views.play.set(window.__clock); window.__kept && window.__views.turn(window.__kept)`); await page.drawn();
    pressed++;
    const after = await says();
    ok(after === chosen, `${view}: "${title}" is still chosen (${after.split(" ## ")[0].slice(0, 70)} / was ${chosen.split(" ## ")[0].slice(0, 70)})`);
  }
}
ok(pressed > 5, `choices were tried (${pressed})`);
await page.close();
done();
