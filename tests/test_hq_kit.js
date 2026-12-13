#!/usr/bin/env node
// What keeps Vault HQ one design: the screens are a written list, only the kit (src/hq/10-kit.js) makes rows, dialogs and
// buttons, and colours and sizes are set once at the top of hq.css. Each of these is how the old HQ drifted.
const assert = require("assert"), fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "..", "src", "hq"), read = f => fs.readFileSync(path.join(dir, f), "utf8");
const files = fs.readdirSync(dir).filter(f => f.endsWith(".js"));

// The screens. A new one is added here too, with the date and why it was asked for.
const SCREENS = ["today", "work", "past"];   // 2026-12-07: approved as the whole of HQ
const listed = [...read("00-core.js").match(/const SCREENS = \[(.*?)\];/)[1].matchAll(/\["(\w+)",/g)].map(m => m[1]);
assert.deepStrictEqual(listed, SCREENS, `HQ's screens are ${SCREENS}: a screen is added only when asked for, here and in 00-core.js together`);
const drawn = files.flatMap(f => [...read(f).matchAll(/SCREEN\.(\w+) =/g)].map(m => m[1]));
assert.deepStrictEqual(drawn.sort(), [...SCREENS].sort(), "every screen is drawn, and nothing else is");

// A screen combines the kit's parts: it does not make its own.
for (const f of files.filter(x => /^[345]0-/.test(x))) {
  const src = read(f);
  for (const [bad, why] of [[/<button/, "use button()"], [/<input/, "use field()"], [/<details/, "use fold()"], [/<h[1-6]\b/, "use title() or heading()"], [/role="dialog"|vg-hq-dialog/, "use dialog()"],
    [/createElement/, "use node() through the kit"], [/class="vg-hq-item/, "use row()"], [/<select/, "use picker()"], [/addEventListener|onpointer|draggable/, "drag is movable() and zone() in the kit"], [/\.style\.|style="(?!--h)/, "style it in hq.css"]])
    assert(!bad.test(src), `src/hq/${f}: ${why} (the kit is src/hq/10-kit.js)`);
}

// Today's layouts are a written list too, and every choice a person can make sits under "Customise".
const LAYOUTS = ["todo", "front"];   // 2026-12-07: asked for ("I like the customization options"); front 2026-12-08: the approved preview ("Ship it"); 2026-12-12: Day, Compact and By system merged into List (Jackson: "repetitive or unpolished"); 2026-12-12 Phase B: To do replaces List, Board and One at a time, Front page kept ("maybe front page but im open if something better is made")
assert.deepStrictEqual([...read("30-today.js").match(/const LAYOUTS = \[(.*?)\];/)[1].matchAll(/\["(\w+)",/g)].map(m => m[1]), LAYOUTS, "a layout is added only when asked for, here and in 30-today.js together");
for (const f of files.filter(x => !["10-kit.js", "60-theme.js"].includes(x))) assert(!/\bpicker\(/.test(read(f)), `src/hq/${f}: a setting goes under Customise (customise() in 60-theme.js)`);

// Colours and sizes are named once, at the top of hq.css.
const css = read("hq.css"), rules = css.slice(css.indexOf("}", css.indexOf(".vg-hq {")) + 1);
const colours = rules.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) || [];
assert.deepStrictEqual(colours.filter(c => c !== "#0008"), [], "a colour outside the named ones: add it to the .vg-hq block and use its name");
const fonts = rules.match(/font-size:\s*[\d.]+(px|em|rem)/g) || [];
assert.deepStrictEqual(fonts, [], "a font size outside the design system's scale (--ds-fs-*)");
// The status bar's "Next:" names only screens that exist, and nothing that was removed.
const core = fs.readFileSync(path.join(dir, "..", "core", "rules.js"), "utf8"), next = core.split("\n").filter(l => /return \{ key: "[a-z]+", label: .*screen: "/.test(l));
assert(next.length >= 5, "the next-step rules moved: point this at them");
for (const l of next) { assert(SCREENS.includes(l.match(/screen: "(\w+)"/)[1]), `next step names a screen that is gone: ${l.trim()}`); assert(!/Wrap up|Focus on|Back to:/.test(l), `next step names a removed feature: ${l.trim()}`); }
console.log("ok - HQ keeps one design: three screens, one kit, one set of colours");
