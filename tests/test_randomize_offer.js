#!/usr/bin/env node
// Randomize layout is offered exactly where it moves something. In every view, flat and lifted: where the button shows, the
// Tools menu has it too and using it changes what is drawn; where a view sets its own places (a game, a view the library
// draws whole, the food web's layers) neither shows it. (layout_random.js, by hand, also checks how far notes move and Reset.)
//   node tests/test_randomize_offer.js        exit 0 = pass
const { checks, openPage, finish } = require("./kit"), env = require("./env"), { fails, check } = checks();

(async () => {
  const tab = await openPage({ html: env.pageWith("", env.data()) });
  try {
    await tab.waitFor("window.vaultGraph && window.vaultGraph._debug ? 1 : 0", 30000);
    const rows = JSON.parse(await tab.ev(`(async () => {
      const D = window.vaultGraph._debug, sleep = ms => new Promise(r => setTimeout(r, ms)), out = [];
      const until = async f => { for (let i = 0; i < 80; i++) { if (f()) return true; await sleep(50); } return false; };
      const button = () => document.querySelector(".vg-randlayout"), menu = () => document.querySelector(".vg-toolsel option[value=randomize]");
      // what is drawn: the library's own inputs where it draws the picture, else where the plugin put the notes
      const drawn = (v, dim) => { const s = D.scenes()[v];
        if (s && s.deep && dim === "3d") return JSON.stringify(s.deep.inputs());
        if (v === "cosmos") return JSON.stringify(D.saved.bodies().map(b => [b.x, b.y]));
        if (v === "neural") return JSON.stringify(D.nodes.map(n => [n.bx, n.by]));
        if (v === "2d" || v === "3d") return JSON.stringify(D.nodes.map(n => [n.x, n.y]));
        return JSON.stringify([...D.maps()[v].pos]); };
      for (const v of D.views()) for (const dim of ["2d", "3d", "cosmos", "cosmos3d"].includes(v) ? [v] : ["2d", "3d"]) {
        D.setView(v); await until(() => D.st.view === v); await sleep(250);
        if (dim === "2d" && v !== "2d" || dim === "3d" && v !== "3d") { D.setDim(dim); await sleep(250); }
        const s = D.scenes()[v], own = !!(s && (s.game || s.lib)), row = { v, dim, own, button: !button().hidden, menu: !!menu() };
        if (row.button) { const a = drawn(v, dim); button().click(); row.moved = await until(() => drawn(v, dim) !== a); row.reset = !document.querySelector(".vg-resetlayout").hidden; document.querySelector(".vg-resetlayout").click(); await sleep(50); }
        out.push(row);
      }
      return JSON.stringify(out);
    })()`));
    const say = r => `${r.v} (${r.dim})`;
    check("the views were all looked at", rows.length > 30 && ["2d", "3d", "neural", "cosmos", "weather", "foodweb", "city", "slime"].every(v => rows.some(r => r.v === v)), true);
    check("the button and the Tools menu agree", rows.filter(r => r.button !== r.menu).map(say), []);
    check("offered, and nothing moved", rows.filter(r => r.button && !r.moved).map(say), []);
    check("offered, with no way back", rows.filter(r => r.button && !r.reset).map(say), []);
    check("offered in a view that sets its own places", rows.filter(r => r.button && r.own).map(say), []);
    check("not offered where the plugin places the notes", ["2d", "3d", "neural", "cosmos", "weather"].filter(v => rows.some(r => r.v === v && !r.button)), []);
    check("the food web: flat only", rows.filter(r => r.v === "foodweb").map(r => [r.dim, r.button]), [["2d", true], ["3d", false]]);
  } finally { await tab.close(); }
  finish(fails, "Randomize is offered where it moves something, and nowhere else");
})().catch(e => { console.error("FAIL -", e); process.exit(1); });
