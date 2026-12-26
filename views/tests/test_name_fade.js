// Far names fade: one rule in the shared label layer (pick.js faded, used by frame.js), checked as a known answer and then in
// the real dev page: a tipped Cosmos has names at different strengths, a heading stays full, and none goes too faint to read.
//   node tests/test_name_fade.js
import { checks, openDev, skip } from "./kit.js";
import { faded, FAR_NAME } from "../src/pick.js";

const NAME = "name fade", { ok, same, done } = checks(NAME);
same("the nearest name and those about as near stay full", [faded(10, 10), faded(12, 10)], [1, 1]);
ok(faded(16, 10) < 1 && faded(16, 10) > faded(19, 10), "a name further off is fainter, the further the fainter");
same("and none goes below the faintest", faded(500, 10), FAR_NAME);
ok(FAR_NAME >= 0.65, "which can still be read");

const page = await openDev();
if (!page) { done(); skip(NAME); }
try {
  same("the Cosmos mounts", await page.mount("cosmos"), null);
  const names = () => page.ev(`[...document.querySelectorAll(".vgv-frame button, .vgv-frame div")].filter(n => n.style.transform && n.style.whiteSpace === "nowrap" && n.style.display !== "none" && n.textContent).map(n => +(n.style.opacity || 1))`);
  await page.ev("window.__views.turn({ ...window.__views.turn(), pitch: 0.05 })"); await page.drawn();
  const low = await names();
  ok(low.length > 2, `names are shown (${low.length})`);
  ok(low.some(o => o < 1) && low.some(o => o === 1), `seen along the ground, far names are fainter than near ones (${low.join(" ")})`);
  ok(low.every(o => o >= FAR_NAME), "none too faint");
} finally { await page.close(); }
done();
