#!/usr/bin/env node
// 2026-12-28: the suggestions sidebar had no padding, gaps or rounded corners in Obsidian. The spacing tokens were only
// defined inside .vg-root and .vg-hq, and the sidebar is neither, so every var(--ds-*) in its rules resolved to nothing.
const fs = require("fs"), path = require("path");
const { openPage, checks, finish } = require("./kit");

const css = f => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
// Obsidian on a phone draws every button as a tall pill
const OBSIDIAN = "button { border-radius: 999px; min-height: 44px; border: 0; }";
const HTML = `<!doctype html><meta name="viewport" content="width=device-width"><style>${OBSIDIAN}${css("core/tokens.css")}${css("core/parts.css")}${css("graph/view.css")}</style>
<body><div class="vg-suggest" style="width:355px"><div class="vg-s-head">Note</div>
<div class="vg-s-card"><div class="vg-s-t">Write it</div><div class="vg-s-acts"><button class="mod-cta">Create note</button><button>Open</button></div></div>
<div class="vg-s-card">Second</div></div></body>`;

(async () => {
  const { fails, check } = checks();
  const tab = await openPage({ html: HTML, mobile: true });
  try {
    const r = await tab.ev(`(() => {
      const s = e => getComputedStyle(document.querySelector(e)), px = v => parseFloat(v) || 0;
      const cards = document.querySelectorAll(".vg-s-card");
      return { side: px(s(".vg-suggest").paddingLeft), card: px(s(".vg-s-card").paddingLeft), corner: px(s(".vg-s-card").borderTopLeftRadius),
        between: Math.round(cards[1].getBoundingClientRect().top - cards[0].getBoundingClientRect().bottom),
        buttons: px(s(".vg-s-acts button").columnGap), pill: px(s(".vg-s-acts button").borderTopLeftRadius), tall: document.querySelector(".vg-s-acts button").offsetHeight };
    })()`);
    check("the sidebar keeps off the screen edge", r.side >= 8, true);
    check("a card's words keep off its border", r.card >= 8, true);
    check("cards have rounded corners", r.corner >= 6, true);
    check("cards stand apart", r.between >= 6, true);
    check("a card's buttons are not Obsidian's pills", r.pill <= 12, true);
    check("a button is still easy to press", r.tall >= 40, true);
  } finally { await tab.close(); }
  finish(fails);
})();
