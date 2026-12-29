// kit.js - what the tests share, so each one holds only what it checks.
//   const { sleep, checks, finish, openPage, tools } = require("./kit")
//   sleep(ms)
//   steady(tab, expr)      wait until a page value stops changing
//   const { fails, check, ok, that } = checks()   check(name, got, want) compares as JSON; ok(pass, what) and that(what, pass, detail) want pass true
//   finish(fails, "what passed", "what failed")   prints the result and exits: 1 when anything failed
//   const tab = await openPage({ html, mobile })   a page on a free port (tests/cdp.js). Without Chrome the test says it was skipped and ends
//   const { click, screen, shot } = tools(tab, { wait, shots })   click a selector, go to an HQ screen and wait, screenshot into a folder when shots is set
const fs = require("fs"), path = require("path");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function checks() {
  const fails = [];
  return { fails,
    ok: (pass, what) => { if (!pass) fails.push(what); },
    check: (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); },
    that: (what, pass, detail) => { if (!pass) fails.push(what + (detail ? `\n      ${detail}` : "")); } };
}
function finish(fails, passed, failed) {
  console.log(fails.length ? `FAIL - ${failed ? failed + ":" : ""}\n  ${fails.join("\n  ")}` : `ok - ${passed}`);
  process.exit(fails.length ? 1 : 0);
}
async function openPage(o) {
  const tab = await require("./cdp").open(o);   // here, not at the top: cdp.js uses sleep from this file
  if (!tab) { console.log("  (skipped: no Chrome found)"); process.exit(0); }
  return tab;
}
function tools(tab, o = {}) {
  return {
    click: sel => tab.ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`),
    screen: async s => { await tab.ev(`window.vaultHQ.setScreen(${JSON.stringify(s)})`); await sleep(o.wait === undefined ? 100 : o.wait); },
    shot: async name => { if (!o.shots) return; fs.mkdirSync(o.shots, { recursive: true }); const r = await tab.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(o.shots, `${name}.png`), Buffer.from(r.result.data, "base64")); },
  };
}
const lumOf = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const [x, y] = [lumOf(a), lumOf(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// in the page: everything showing that a person reads or presses, with what it's named and how it reads
const a11yAudit = (rootSel, srSel) => `(() => {
  const col = s => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = "#000"; c.fillStyle = s; c.fillRect; const d = document.createElement("canvas"); d.width = d.height = 1; const x = d.getContext("2d"); x.fillStyle = s; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const over = (top, under) => { const a = top[3] / 255; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)); };
  const behind = e => { const stack = []; for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n); if (c.backgroundImage !== "none") return null; const b = col(c.backgroundColor); if (b[3]) { stack.push(b); if (b[3] === 255) break; } } let out = [255, 255, 255]; stack.reverse().forEach(b => { out = over(b, out); }); return out; };
  const seen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && r.height > 0 && c.visibility !== "hidden" && +c.opacity > 0.05; };
  const root = document.querySelector(${JSON.stringify(rootSel)}), noName = [], low = [], ids = {}, small = [];
  root.querySelectorAll("button, input, select, a[href], [role=button]").forEach(e => { if (!seen(e) || e.disabled) return; const named = (e.getAttribute("aria-label") || e.textContent || e.title || "").trim() || (e.labels && e.labels.length) || (e.getAttribute("aria-labelledby")); if (!named) noName.push(e.outerHTML.slice(0, 90)); const r = e.getBoundingClientRect(); const inSentence = [...e.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (Math.min(r.width, r.height) < 24 && e.type !== "checkbox" && !inSentence) small.push(e.parentElement.className + " > " + ((e.getAttribute("aria-label") || e.textContent || e.className) + "").trim().slice(0, 24) + " " + Math.round(r.width) + "x" + Math.round(r.height)); });
  root.querySelectorAll("[id]").forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
  root.querySelectorAll("*").forEach(e => { if (!seen(e) || e.closest("svg") || e.closest(${JSON.stringify(srSel)}) || e.disabled) return; const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own) return; const c = getComputedStyle(e), bg = behind(e); if (!bg) return; let o = 1; for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; const fg = over([...col(c.color).slice(0, 3), col(c.color)[3] * o], bg); low.push([e.parentElement.className.split(" ")[0] + " > " + e.tagName + "." + String(e.className).split(" ")[0], e.textContent.trim().slice(0, 28), fg, bg, parseFloat(c.fontSize), +c.fontWeight]); });
  return { noName, small, dup: Object.entries(ids).filter(([, n]) => n > 1).map(([k]) => k), text: low, h1: root.querySelectorAll("h1").length };
})()`;
// the values vault-design.css gives Obsidian: contrast is judged on these, since a button's ink on its accent belongs to the theme
const FLEXOKI = { light: { "--background-primary": "#FFFCF0", "--background-secondary": "#F2F0E5", "--background-modifier-border": "#E6E4D9", "--text-normal": "#100F0F", "--text-muted": "#6F6E69", "--text-faint": "#878580", "--interactive-accent": "#BC5215", "--text-on-accent": "#FFFCF0", "--text-accent": "#BC5215" }, dark: { "--background-primary": "#100F0F", "--background-secondary": "#1C1B1A", "--background-modifier-border": "#282726", "--text-normal": "#CECDC3", "--text-muted": "#878580", "--text-faint": "#6F6E69", "--interactive-accent": "#DA702C", "--text-on-accent": "#100F0F", "--text-accent": "#F9AE77" } };

// A note of a library view that is on screen to click (`h`: the page expression for its scene's api; `ids`: only these):
// found, hovered (the plugin's hover can move the stage), then found again where it now stands.
async function noteOn(tab, h, ids = null) {
  const find = () => tab.ev(`(() => { const h = ${h}.handle(), only = ${JSON.stringify(ids)}; for (let y = 100; y < innerHeight - 60; y += 6) for (let x = 60; x < innerWidth - 60; x += 6) { const k = h.keyAt(x, y); if (k && k.kind === "note" && (!only || only.includes(k.id)) && (document.elementFromPoint(x, y) || {}).tagName === "CANVAS") return { id: k.id, x, y }; } return null; })()`);
  const first = await find(); if (!first) return null;
  await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: first.x, y: first.y, button: "none" }); await sleep(400);
  return (await find()) || first;
}

// Wait until `expr` on the page answers the same, non-empty value for `still` ms: what a test waits for in place of
// a fixed pause. A value still changing after `limit` ms is a failure.
async function steady(tab, expr, { still = 250, step = 50, limit = 30000 } = {}) {
  const began = Date.now();
  let last, since = 0;
  while (Date.now() - began < limit) {
    await sleep(step);
    let v = null;
    try { v = await tab.ev(expr); } catch (e) {}   // not there yet
    if (v === null || v === undefined || v !== last) since = Date.now();
    else if (Date.now() - since >= still) return v;
    last = v;
  }
  throw new Error(`still changing after ${limit} ms: ${expr} (last: ${last})`);
}
// Stop the graph's first-run tour the way a person does: a key press so it never starts, Escape if it already has.
// Deleting its box from the page (as many older tests do) leaves the tour running, and it then takes the next Escape.
const noTour = tab => tab.ev(`(() => { const r = document.querySelector(".vg-root"), key = k => r.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  key("Shift"); if (document.querySelector(".vg-tour, .vg-tour-card")) key("Escape"); })()`);

// A screenshot against its approved picture in tests/shots/<system>/<name> (pictures differ between Windows and Linux:
// fonts). With approve it becomes the approved one. Otherwise -> "match", "missing" or "changed" (with the share of pixels
// that differ); a missing or changed picture is left in tests/shots/actual/ to look at (CI uploads that folder).
const SHOTS = path.join(__dirname, "shots");
async function shotMatches(tab, name, b64, { approve = false, allowed = 0.001 } = {}) {
  const file = path.join(SHOTS, process.platform, name);
  if (approve) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(b64, "base64")); return { status: "approved" }; }
  const keep = () => { fs.mkdirSync(path.join(SHOTS, "actual"), { recursive: true }); fs.writeFileSync(path.join(SHOTS, "actual", name), Buffer.from(b64, "base64")); };
  if (!fs.existsSync(file)) { keep(); return { status: "missing" }; }
  const share = await tab.ev(`(async () => {
    const read = async b64 => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height); };
    const a = await read(${JSON.stringify(fs.readFileSync(file).toString("base64"))}), b = await read(${JSON.stringify(b64)});
    if (a.width !== b.width || a.height !== b.height) return 1;
    let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) > 24 || Math.abs(a.data[i + 1] - b.data[i + 1]) > 24 || Math.abs(a.data[i + 2] - b.data[i + 2]) > 24) n++;
    return n / (a.width * a.height);
  })()`);
  if (share > allowed) { keep(); return { status: "changed", share }; }
  return { status: "match", share };
}

// the colour key and the attention rings wait behind the Key button: a test that needs either presses it
const openKey = async tab => { await tab.ev(`(() => { const r = document.querySelector(".vg-root"); if (!r.classList.contains("legend-open")) r.querySelector(".vg-legend-key").click(); })()`); await sleep(400); };

// Neural's own drawing, not the library's brain: what shows in 2D.
const ownBrain = async (tab, D = "window.vaultGraph._debug") => {
  await tab.ev(`(${D}.openView("neural"), 1)`); await sleep(600);
  await tab.ev(`(document.querySelector("[data-dim='2d']").click(), ${D}.drawNow(), 1)`);
};

// Waits for the graph's layout to stop moving. A slow machine settles slowly (frames drive it), so it gives up only when
// the movement stops dying down, not after a fixed time. Returns false when it is stuck.
async function settled(tab, { every = 200, patience = 150, most = 1500 } = {}) {
  for (let i = 0, still = 0, least = Infinity; i < most && still < patience; i++) {
    await sleep(every);
    const a = await tab.ev("window.vaultGraph._debug.alpha()");
    if (a <= 0.005) return true;
    if (a < least) { least = a; still = 0; } else still++;
  }
  return false;
}

// One screenshot test's bookkeeping, shared by every picture test: take the picture, compare or approve it, and say at
// the end what moved. file is the test to run with --approve.
function shotSet(file, { approve = false, allowed = 0.001, fails }) {
  const missing = [];
  return {
    async take(tab, name) {
      const shot = await tab.send("Page.captureScreenshot", { format: "png" });
      const r = await shotMatches(tab, name, shot.data || shot.result.data, { approve, allowed });
      if (r.status === "missing") missing.push(name);
      if (r.status === "changed") fails.push(`${name}: ${(r.share * 100).toFixed(2)}% of the picture changed. Look at tests/shots/actual/${name}; if it is wanted: node tests/${file} --approve`);
    },
    // the line to finish on; on the build server a missing picture is a failure
    end(every) {
      if (missing.length) {
        const words = `no approved pictures for ${process.platform} (${missing.join(", ")}): node tests/${file} --approve`;
        if (process.env.CI) fails.push(words); else console.log("note: " + words);
      }
      return approve ? `approved pictures written to tests/shots/${process.platform}` : missing.length ? "nothing compared on this system" : every;
    },
  };
}

module.exports = { shotSet, settled, ownBrain, openKey, noTour, steady, noteOn, sleep, checks, finish, openPage, tools, a11yAudit, contrast, FLEXOKI, shotMatches };
