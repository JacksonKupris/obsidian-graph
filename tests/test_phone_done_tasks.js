// On a phone a finished task in a note is one line, so a day's journal is not screens of crossed-out text; a tap (or the
// cursor) unfolds it. Open tasks, tasks with sub-items and the desktop are left alone. The page is Obsidian's own task
// markup with the plugin's built stylesheet; the real app is checked on the device.
//   node tests/test_phone_done_tasks.js        exit 0 = pass
const { checks, finish, openPage } = require("./kit"), env = require("./env"), build = require("../build");
const { fails, ok } = checks();
const long = "Fixed the screenshot tests and released the change to every device after checking each picture by eye. ".repeat(3);
const box = `<input type="checkbox" class="task-list-item-checkbox">`;
const li = (id, mark, more = "") => `<li class="task-list-item" data-task="${mark}" id="${id}">${box}${long}${more}</li>`;
const html = css => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>
  body { margin: 0; font: 16px/24px sans-serif; } ul { padding-left: 36px; } .task-list-item { list-style: none; }
  .task-list-item-checkbox { margin-inline-start: -24px; width: 16px; height: 16px; } ${css}</style>
  <body><div class="markdown-rendered"><ul>${li("done", "x")}${li("open", " ")}${li("parent", "x", "<ul><li>a sub item</li></ul>")}</ul></div>
  <div class="cm-content"><div class="HyperMD-task-line cm-line" data-task="x" id="edit">${box}${long}</div>
  <div class="HyperMD-task-line cm-line cm-active" data-task="x" id="typing">${box}${long}</div></div></body>`;
(async () => {
  const css = build.buildPlugin(env.rules)["styles.css"];
  for (const phone of [true, false]) {
    const at = phone ? "phone: " : "desktop: ";
    const tab = await openPage({ html: html(css), mobile: phone });
    await tab.send("Emulation.setDeviceMetricsOverride", { width: phone ? 390 : 1280, height: 844, deviceScaleFactor: 1, mobile: phone });
    await tab.ev(`document.body.classList.toggle("is-phone", ${phone})`);
    const h = await tab.ev(`Object.fromEntries(["done", "open", "parent", "edit", "typing"].map(i => [i, document.getElementById(i).offsetHeight]))`);
    const oneLine = 30;
    ok(phone ? h.done <= oneLine && h.edit <= oneLine : h.done > oneLine && h.edit > oneLine, at + "finished tasks " + (phone ? "are one line" : "keep their text") + " " + JSON.stringify(h));
    ok(h.open > oneLine && h.typing > oneLine, at + "an open task and the line being edited show in full " + JSON.stringify(h));
    ok(h.parent > 2 * oneLine, at + "a finished task with sub-items hides nothing " + JSON.stringify(h));
    ok(await tab.ev(`(() => { const c = document.querySelector("#done input").getBoundingClientRect(); return document.elementFromPoint(c.left + 4, c.top + c.height / 2) === document.querySelector("#done input"); })()`), at + "its checkbox is still there to press");
    await tab.close();
  }
  finish(fails, "finished tasks take one line on a phone", "phone done tasks");
})();
