// On a phone a note's header shows its name, not a folder path cut to single letters, and the file list leaves out the
// underscore folders (scripts, templates, system files). The desktop keeps both. The page is Obsidian's own markup with the
// plugin's built stylesheet; the real app is checked on the device.
//   node tests/test_phone_chrome.js        exit 0 = pass
const { checks, finish, openPage } = require("./kit"), env = require("./env"), build = require("../build");
const { fails, ok } = checks();
const folder = p => `<div class="nav-folder"><div class="nav-folder-title" data-path="${p}">${p}</div></div>`;
const html = css => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><body>
  <div class="view-header-title-container"><div class="view-header-title-parent" id="path">Daily / 2026 / 12-December /</div><div class="view-header-title" id="name">2026-12-29</div></div>
  <div class="nav-files-container">${["_scripts", "_System", "_templates", "Daily", "Systems/_drafts"].map(folder).join("")}</div></body>`;
(async () => {
  const css = build.buildPlugin(env.rules)["styles.css"];
  for (const phone of [true, false]) {
    const at = phone ? "phone: " : "desktop: ";
    const tab = await openPage({ html: html(css), mobile: phone });
    await tab.ev(`document.body.classList.toggle("is-phone", ${phone})`);
    const seen = await tab.ev(`({ path: !!document.getElementById("path").offsetHeight, name: !!document.getElementById("name").offsetHeight,
      folders: [...document.querySelectorAll(".nav-folder-title")].filter(e => e.offsetHeight).map(e => e.dataset.path) })`);
    ok(seen.name && seen.path === !phone, at + "the header shows " + (phone ? "the name alone" : "the path and name") + " " + JSON.stringify(seen));
    ok(seen.folders.join() === (phone ? "Daily,Systems/_drafts" : "_scripts,_System,_templates,Daily,Systems/_drafts"), at + "folders listed: " + seen.folders);
    await tab.close();
  }
  finish(fails, "the phone's header and file list are trimmed", "phone chrome");
})();
