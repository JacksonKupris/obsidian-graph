// How a long name is shortened: after a whole word, never past its limit, and longer on a wide pane than on a phone.
//   node tests/test_text.js
import { checks, openDev, skip } from "./kit.js";
import { clip, named } from "../src/text.js";

const NAME = "text", { ok, same, done } = checks(NAME);
same("a name that fits is left alone", clip("Kiosk Server", 12), "Kiosk Server");
same("a long one stops after a whole word", [clip("Dispatch console releases", 20), clip("Server room guide", 12)], ["Dispatch console…", "Server room…"]);
same("not at an \"&\" or a dash", [clip("Infrastructure & AWS Network", 20), clip("Kiosk printers - receipts", 18)], ["Infrastructure…", "Kiosk printers…"]);
same("one long word is cut inside it", [clip("Hydroelectricity", 8), clip("My hydroelectricity", 10)], ["Hydroel…", "My hydroe…"]);
{ const words = ["a", "of", "kiosk", "&", "–", "Infrastructure", "2026-12-23", "é"]; let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n, wrong = [];
  for (let i = 0; i < 3000; i++) { const s = Array.from({ length: 1 + rnd(7) }, () => words[rnd(words.length)]).join(" "), n = 8 + rnd(30), c = clip(s, n);
    if (c.length > n || (s.length <= n ? c !== s : !c.endsWith("…") || !s.startsWith(c.slice(0, -1)))) wrong.push([s, n, c]); }
  same("3000 made-up names: within the limit, and the start of the name", wrong.slice(0, 3), []); }
same("a label has a long and a short name, with the same end", named("Infrastructure & AWS Network", 20, " (39)"), { text: "Infrastructure & AWS Network (39)", short: "Infrastructure… (39)" });

const page = await openDev();
if (!page) { done(); skip(NAME); }
try {
  const size = (width, height) => page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const N = (id, extra) => ({ id, name: id, cluster: 0, folder: "", outlinks: 0, inlinks: 0, mentions: 0, bc: 0, recent: 1, words: 100, age: 2, tasks: 0, isolated: false, ...extra });
  const topic = "Infrastructure & AWS Network", data = { nodes: [N("e1"), N("e2")], links: [], clusters: [{ id: 0, name: topic, label: topic, size: 2 }], wanted: [], quality: { stale_days: 180 } };
  const label = () => page.ev(`[...document.querySelectorAll(".vgv-labels > *")].map(e => e.textContent).find(t => t.startsWith("Infra"))`);
  await size(1200, 800); same("the Reactor mounts", await page.mount("reactor", undefined, data), null); await page.drawn();
  same("a wide pane gives the topic's whole name", await label(), topic + " (2)");
  await size(400, 800); await page.waitFor(`[...document.querySelectorAll(".vgv-labels > *")].some(e => e.textContent === "Infrastructure… (2)")`, 4000);
  same("made narrow, the short one", await label(), "Infrastructure… (2)");
  await size(1200, 800); await page.waitFor(`[...document.querySelectorAll(".vgv-labels > *")].some(e => e.textContent.includes("Network"))`, 4000);
  same("made wide again, the whole one", await label(), topic + " (2)");
  same("no errors in the page", await page.errors(), []);
} catch (e) { ok(false, "the test itself failed: " + e.message); }
finally { await page.close(); }
done();
