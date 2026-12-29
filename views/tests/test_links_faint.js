// With hundreds or thousands of links asked for, each is drawn fainter, so they read as a haze and not a solid sheet; a few stay as strong
// as ever.   node tests/test_links_faint.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "faint links", { ok, done } = checks(NAME);
const page = await openDev();
if (!page) skip(NAME, "no browser");
const { ev } = page;
// notes in a ring, each linked to the next `reach` of them
const vault = (n, reach) => ({ clusters: [], wanted: [], nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}.md`, name: `n${i}`, cluster: i % 4, folder: "", inlinks: reach, outlinks: reach, words: 100 })),
  links: Array.from({ length: n }, (_, i) => Array.from({ length: reach }, (_, k) => ({ source: `n${i}.md`, target: `n${(i + k + 1) % n}.md`, kind: "link" }))).flat() });
async function shade(n, reach) {
  const err = await page.mount("modes", undefined, vault(n, reach)); if (err) throw new Error(err); await page.drawn();
  ok(await page.press("Show the links that shape the plate"), "the Links button is there"); await page.drawn();
  return ev(`[window.__views.api.links(), window.__views.api.linkShade()]`);
}
const few = await shade(30, 2), many = await shade(120, 12);
ok(few[0] > 0 && few[0] <= 150 && Math.abs(few[1] - 0.4) < 1e-6, `a few links keep their strength (${few[0]} links at ${few[1]})`);
ok(many[0] > 500 && many[1] < 0.2 && many[1] >= 0.04, `hundreds are fainter and still there (${many[0]} links at ${many[1]})`);
await page.close();
done();
