// A host's theme colours can be any CSS colour (an Obsidian theme hands over color-mix()). The 3D drawing reads only
// simple ones: every view must get a colour it can read, and the same colour the CSS would show.
//   node tests/test_theme_colours.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "theme colours", { ok, same, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME);
const { ev } = page;
try {
  await ev(`(() => { window.__warned = []; const w = console.warn; console.warn = (...a) => { const t = a.join(" "); if (/THREE\\.Color/.test(t)) window.__warned.push(t); w(...a); }; })()`);
  const theme = { bg: "color-mix(in srgb, #101010 50%, #303030)", muted: "color-mix(in srgb, #afb2b7 84%, #e2e5e9)", fg: "oklch(0.9 0 0)", accent: "#6aa9ff" };
  const views = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
  ok(views.length >= 8, "views to check: " + views.length);
  await ev(`window.__theme = ${JSON.stringify(theme)}`);
  for (const v of views) {
    await ev("window.__warned.length = 0");
    same(v + " mounts", await page.mount(v), null);
    await page.drawn();
    same(v + ": no colour it can't read", await ev("window.__warned.slice(0, 1)"), []);
  }
  same("a colour-mix arrives as the colour CSS shows", await ev(`VaultGraphViews.hostTheme(${JSON.stringify(theme)}).bg`), "#202020");
  same("a colour already simple is left as it was", await ev(`VaultGraphViews.hostTheme(${JSON.stringify(theme)}).accent`), "#6aa9ff");
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, `the test itself failed: ${e.message}`); }
finally { await page.close(); }
done();
