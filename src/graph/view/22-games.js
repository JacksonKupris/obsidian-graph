  // ---------------------------------------------------------------- the flat games' shared pieces
  // Triage Run, Vault Survivors and Wikirace draw their words and buttons on the canvas. These are the ones they share: text that wraps
  // instead of being cut, one button, and the screen a game opens and ends on. (The Dungeon has its own, in its own look.)
  const GAME = { back: "#14110f", ink: "#f4efe9", soft: "#c9c1b8", dim: "#a79f97", warm: "#f1b88a", card: "#2a2522", bad: "#e0796f", good: "#79c7a0" };
  // text as lines that fit a width in ctx.font; past `max` lines the last one ends in …
  function wrapText(text, width, max = 9) {
    const lines = []; let line = "";
    for (const w of String(text).split(/\s+/)) {
      const more = line ? `${line} ${w}` : w;
      if (ctx.measureText(more).width <= width) { line = more; continue; }
      if (line) lines.push(line); line = w;
      if (lines.length === max) { lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, "") + "…"; return lines; }
    }
    if (line && lines.length < max) lines.push(line);
    return lines;
  }
  // The same, for a sentence set in the middle: the narrowest width with no more lines, so the last line isn't one word on its own
  function evenLines(text, width) {
    const lines = wrapText(text, width); let lo = width / 2, hi = width;
    if (lines.length < 2) return lines;
    while (hi - lo > 6) { const mid = (lo + hi) / 2, l = wrapText(text, mid); if (l.length > lines.length || l.some(t => ctx.measureText(t).width > mid)) lo = mid; else hi = mid; }
    return wrapText(text, hi);
  }
  // buttons: the game's own list of [x, y, w, h, run], which its pointer looks a press up in
  function gameButton(buttons, [x, y, w, h], label, run, font, { primary, sub } = {}) {
    ctx.fillStyle = primary ? GAME.warm : GAME.card; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = primary ? "#2b1a0e" : GAME.ink; ctx.font = `600 14px ${font}`; ctx.fillText(label, x + w / 2, y + (sub ? h / 2 - 9 : h / 2 + 1));
    if (sub) { ctx.font = `12px ${font}`; ctx.fillStyle = GAME.dim; ctx.fillText(sub, x + w / 2, y + h / 2 + 11); }
    ctx.textBaseline = "alphabetic"; buttons.push([x, y, w, h, run]);
  }
  const pressed = (buttons, x, y) => buttons.find(([bx, by, w, h]) => x >= bx && x <= bx + w && y >= by && y <= by + h);
  // The screen a game opens and ends on: a picture of what you'll do, its name, what to do in a sentence or two, then the buttons.
  // lines: text, or [text, { strong }]; row: [[text, colour], ...] side by side; choices: [[label, run, primary], ...], two to a row.
  // picture(cx, cy, w, h) draws in the room that is left, and is left out where there's none (a phone on its side).
  const TOOLBAR_H = 64;   // the graph's own buttons lie over the top of the canvas
  function gameScreen(buttons, font, { title, lines, row, choices, picture }) {
    const cx = W / 2, narrow = W < 520, wide = Math.min(560, W - 40), big = narrow || H < 480 ? 30 : 40, step = 22;
    const words = lines.filter(Boolean).flatMap(l => { const [t, o = {}] = Array.isArray(l) ? l : [l], f = `${o.strong ? "600 " : ""}15px ${font}`; ctx.font = f; return evenLines(t, wide).map(text => ({ text, f, ink: o.strong ? GAME.ink : GAME.soft })); });
    const rows = Math.ceil(choices.length / 2), under = big + 14 + words.length * step + (row ? 30 : 0) + 14 + rows * 54;
    const room = H - TOOLBAR_H - under - 40, art = picture && room >= 90 ? Math.min(170, room) : 0;
    ctx.fillStyle = GAME.back; ctx.fillRect(0, 0, W, H);
    let y = Math.max(TOOLBAR_H, (H - under - (art ? art + 20 : 0)) * 0.45);
    if (art) { ctx.save(); picture(cx, y + art / 2, wide, art); ctx.restore(); y += art + 20; }
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = GAME.ink; ctx.font = `700 ${big}px ${font}`; y += big * 0.8; ctx.fillText(title, cx, y); y += big * 0.2 + 28;
    words.forEach(l => { ctx.font = l.f; ctx.fillStyle = l.ink; ctx.fillText(l.text, cx, y); y += step; });
    if (row) { const each = Math.min(100, (W - 24) / row.length); y += 8; ctx.font = `600 13px ${font}`; row.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.fillText(t, cx + (i - (row.length - 1) / 2) * each, y); }); y += step; }
    const bw = Math.min(170, (W - 44) / 2);
    choices.forEach(([label, run, primary], i) => { const last = i === choices.length - 1 && !(i % 2), x = last ? cx - bw / 2 : i % 2 ? cx + 6 : cx - bw - 6; gameButton(buttons, [x, y + Math.floor(i / 2) * 54, bw, 44], label, run, font, { primary }); });
  }
  // Nothing moves on a game that isn't being played, unless the scene says so (moves()): it is drawn when something is pressed, when
  // it goes from one screen to another, and once a second for what a write in the background still changes.
  const STILL_MS = 1000;
  const gameStill = sc => !!(sc && sc.game && sc.state && sc.state.state !== "play" && !(sc.moves && sc.moves()));
