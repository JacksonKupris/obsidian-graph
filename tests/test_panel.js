// The stage starts clean: the side panel and a view's explanation wait until asked. node tests/test_panel.js
const env = require("./env");
const { sleep, checks, finish, openPage } = require("./kit");

(async () => {
  const { check, fails } = checks();
  const side = `getComputedStyle(document.querySelector(".vg-side")).visibility`;
  const tab = await openPage({ html: env.pageSaved("2d", "panelOpen: false,"), width: 1200, height: 800 });
  await sleep(600);
  check("the side panel starts closed", await tab.ev(side), "hidden");
  await tab.ev(`window.vaultGraph.setView("3d")`); await sleep(600);
  check("opening a view pops nothing up", await tab.ev(`[...document.querySelectorAll(".vg-toast:not([class*=is-])")].map(t => t.textContent)`), []);
  await tab.ev(`document.querySelector(".vg-toggle").click()`); await sleep(900);
  check("the panel button opens it", await tab.ev(side), "visible");
  await tab.waitFor("window.__saved && window.__saved.view.panel ? 1 : 0", 15000);   // written after a pause: waited for, not timed
  check("and that choice is saved", await tab.ev(`window.__saved && window.__saved.view.panel`), "open");
  await tab.close();
  finish(fails, "the stage starts clean and the panel opens when asked");
})();
