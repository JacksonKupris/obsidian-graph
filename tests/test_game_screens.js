#!/usr/bin/env node
// The screens a game opens and ends on (Triage Run, Vault Survivors, Wikirace): every sentence is there in full on a phone and
// a desktop, the buttons fit and don't cover each other, the key explains only what a game draws, the words need no game knowledge,
// and a screen where nothing moves is not drawn over and over.
//   node tests/test_game_screens.js [--vault <dir>] [--shots <dir>]        exit 0 = pass
const { openPage, sleep, checks, finish } = require("./kit"), env = require("./env"), fs = require("fs"), path = require("path");
const { fails, that } = checks(), at = process.argv.indexOf("--shots"), SHOTS = at > 0 ? process.argv[at + 1] : null;
const D = "window.vaultGraph._debug";
// open tasks for Triage Run to deal: the sample notes have none
const day = n => { const d = new Date(Date.now() - n * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const withTasks = () => {
  const R = new Function(`${require("../build").rulesSource(env.rules)}; return VGRules;`)(), d = env.data(), date = day(3);
  const text = "## Today's Tasks\n- [ ] Order more receipt paper\n- [ ] Call the depot about the Tuesday delivery\n- [ ] Check the printer that jams";
  d.hq = R.hqGather([{ path: `${env.rules.folders.daily}/Journal/${date}.md`, text }], { today: day(0) });
  if (!d.hq.journals.length) throw new Error("the made-up journal isn't read as one");
  return d;
};
// what one drawing writes on the canvas, piece by piece, with where it lands on the screen (a card is drawn shifted and tilted)
const WATCH = `(() => { const cv = document.querySelector(".vg-cv").getContext("2d"), P = CanvasRenderingContext2D.prototype, was = P.fillText; window.__said = null;
  P.fillText = function (t, x, y) { if (this === cv && window.__said) { const w = this.measureText(t).width, l = this.textAlign === "center" ? x - w / 2 : this.textAlign === "right" ? x - w : x; const m = this.getTransform(), k = this.canvas.width / this.canvas.clientWidth, X = x => (m.a * x + m.c * y + m.e) / k, Y = x => (m.b * x + m.d * y + m.f) / k; window.__said.push({ t: String(t), l: Math.min(X(l), X(l + w)), r: Math.max(X(l), X(l + w)), y: Math.max(Y(l), Y(l + w)) }); } return was.apply(this, arguments); };
  window.__read = () => { window.__said = []; ${D}.drawNow(); const s = window.__said; window.__said = null; return s; };
  document.querySelectorAll(".vg-tour, .vg-tour-card").forEach(x => x.remove()); })()`;
const MUST = {
  triage: [/open tasks?, oldest first/, /changes the real task/],
  survivors: [/aims and fires by itself/, /longest notes are bosses/],
  wikirace: [/following links/, /cost points/],
};
(async () => {
  const tab = await openPage({ html: env.pageWith("openNote: async () => true,", withTasks()) });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} && ${D}.scenes ? 1 : 0`, 60000)) throw new Error("the page did not mount");
    await tab.ev(WATCH);
    const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SHOTS, name + ".png"), Buffer.from(r.result.data, "base64")); };
    for (const [w, h] of [[1280, 800], [390, 780], [780, 360]]) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 800 }); await sleep(300);
      for (const v of Object.keys(MUST)) {
        await tab.ev(`${D}.setView("${v}")`); await sleep(1200);
        const said = await tab.ev("window.__read()"), all = said.map(s => s.t).join(" "), box = await tab.ev(`(() => { const r = document.querySelector(".vg-cv").getBoundingClientRect(); return [r.width, r.height]; })()`), size = `${v} at ${w}x${h}`;
        for (const re of MUST[v]) that(`${size}: the opening screen says all of ${re}`, re.test(all), all);
        that(`${size}: nothing pops up over it`, !(await tab.ev(`!!document.querySelector(".vg-toast")`)));
        const lone = said.filter((s, i) => i && !/ /.test(s.t) && said[i - 1].t.includes(" ") && /\.$/.test(s.t));
        that(`${size}: no line is one left-over word`, !lone.length, JSON.stringify(lone));
        that(`${size}: no word of it is cut off`, said.length > 2 && said.every(s => s.l >= -1 && s.r <= box[0] + 1 && s.y <= box[1]), JSON.stringify(said.filter(s => s.l < -1 || s.r > box[0] + 1 || s.y > box[1])));
        that(`${size}: no game words a newcomer has to look up`, !/\bpar\b|\bhops?\b|\bhubs?\b|\btraps?\b/i.test(all), all);
        const b = await tab.ev(`${D}.scenes().${v}.state.buttons.map(b => b.slice(0, 4))`);
        that(`${size}: a button to press, in reach of a thumb`, b.length > 0 && b.every(([x, y, bw, bh]) => bh >= 44 && x >= 0 && y >= 0 && x + bw <= box[0] && y + bh <= box[1]), JSON.stringify(b));
        that(`${size}: no words under the button`, !said.some(s => b.some(([x, y, bw, bh]) => s.y > y + 2 && s.y < y + bh - 2 && s.r > x && s.l < x + bw && Math.abs((s.l + s.r) / 2 - (x + bw / 2)) > 2)), JSON.stringify([said, b]));
        const key = await tab.ev(`document.querySelector(".vg-legend").textContent`);
        that(`${size}: the key explains no rings, since a game draws none`, !(await tab.ev(`!!document.querySelector(".vg-legend .vg-lg-attn-set")`)) && !/\bring\b/i.test(key), key);
        await shot(`${v}-${w}`);
        // and the screen it ends on
        await tab.ev(`(() => { const s = ${D}.scenes().${v}; s.api.start(); if (s.api.end) s.api.end(); else s.state.state = "over"; if ("killer" in s.state) s.state.killer = "Deposits Go Through the Card Reader 2026-10-24"; })()`); await sleep(100);
        const end = await tab.ev("window.__read()"), last = await tab.ev(`${D}.scenes().${v}.state.buttons.map(b => b.slice(0, 4))`), text = end.map(s => s.t).join(" ");
        that(`${size}: the end says the points, and what to do next`, /\d+ points/.test(text) && last.length >= 2, text);
        that(`${size}: the end fits`, end.every(s => s.l >= -1 && s.r <= box[0] + 1 && s.y <= box[1]) && last.every(([x, y, bw, bh]) => bh >= 44 && x >= 0 && x + bw <= box[0] && y + bh <= box[1]), JSON.stringify([end, last, box]));
        that(`${size}: the end uses plain words too`, !/\bpar\b|\bhops?\b|\bhubs?\b|\btraps?\b/i.test(text), text);
        await shot(`${v}-end-${w}`); await tab.ev(`${D}.scenes().${v}.state.state = "title"`);
      }
    }
    that("the key still explains the rings in the graph", await tab.ev(`(${D}.setView("2d"), !!document.querySelector(".vg-legend .vg-lg-attn-set"))`));
  } catch (e) { fails.push(e.message); } finally { await tab.close(); }
  finish(fails, "A game's screens say what to do, in full, and fit", "a game's opening screen is cut off or unclear");
})();
