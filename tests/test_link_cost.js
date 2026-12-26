#!/usr/bin/env node
// The links of the 2D graph and of flat Neural are cheap to paint. The graphics card takes far longer over one path with thousands of lines, or
// over thousands of dashed lines, than over the same lines stroked one at a time and solid: 14 frames a second against 142.
//   node tests/test_link_cost.js [--vault [dir]]        exit 0 = pass
const { checks, finish, openPage } = require("./kit");
const env = require("./env");
const D = "window.vaultGraph._debug";
(async () => {
  const { fails, ok } = checks();
  const tab = await openPage({ html: env.page() });
  try {
    if (!await tab.waitFor(`window.vaultGraph && ${D} ? 1 : 0`, 30000)) throw new Error("the graph didn't mount");
    // Neural draws its links as curves (its wire globe is the only thing made of straight segments there), in its flat form
    for (const [view, seg] of [["2d", "lineTo"], ["neural", "quadraticCurveTo"]]) {
      const r = await tab.ev(`(() => { document.querySelectorAll('.vg-tour').forEach(x => x.remove());
        ${D}.st.layers.people = true; ${D}.st.layers.wanted = true; if ("${view}" === "2d") ${D}.gl.noStars(); ${D}.setView("${view}"); if ("${view}" !== "2d") ${D}.setDim("2d");
        const P = CanvasRenderingContext2D.prototype, keep = { beginPath: P.beginPath, ${seg}: P.${seg}, stroke: P.stroke };
        let held = 0; const r = { most: 0, lines: 0, dashed: 0, suggested: ${D}.links().filter(l => ${D}.rules.isSuggestion(l)).length };
        const mine = c => c.canvas.classList.contains("vg-cv");
        P.beginPath = function () { if (mine(this)) held = 0; return keep.beginPath.call(this); };
        P.${seg} = function (...a) { if (mine(this)) held++; return keep.${seg}.apply(this, a); };
        P.stroke = function (...a) { if (mine(this)) { r.most = Math.max(r.most, held); r.lines += held; if (this.getLineDash().length) r.dashed += held; held = 0; } return keep.stroke.apply(this, a); };
        try { ${D}.drawNow(); } finally { Object.assign(P, keep); }
        return r; })()`);
      console.log(`  ${view}: lines stroked ${r.lines}, most in one path ${r.most}, dashed ${r.dashed}, suggested ${r.suggested}`);
      ok(r.lines > 100, `${view}: only ${r.lines} lines were stroked: the links weren't drawn, so their cost can't be checked`);
      ok(r.most <= 8, `${view}: one stroke paints ${r.most} lines at once`);
      ok(r.dashed <= r.suggested, `${view}: ${r.dashed} lines are dashed but only ${r.suggested} are suggestions`);
    }
  } catch (e) { fails.push(e.message); }
  await tab.close();
  finish(fails, "links are stroked one at a time, and only suggestions are dashed", "link cost");
})();
