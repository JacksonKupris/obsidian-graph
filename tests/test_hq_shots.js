#!/usr/bin/env node
// Screenshot comparison: each HQ screen against the approved picture in tests/shots/<system>/. If anything moves,
// changes size or changes colour, this fails and leaves the new picture in tests/shots/actual/ to look at.
//   node tests/test_hq_shots.js            compare
//   node tests/test_hq_shots.js --approve  the change is wanted: make today's pictures the approved ones
// Pictures differ between Windows and Linux (fonts), so each keeps its own set. The data is written here and the
// clock is fixed, so a difference means the screen changed.
const fs = require("fs"), path = require("path");
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");

const approve = process.argv.includes("--approve");
const HOME = path.join(__dirname, "shots"), SET = path.join(HOME, process.platform), ACTUAL = path.join(HOME, "actual");
const SIZES = [[390, 844], [1366, 900]], SCREENS = ["today", "work", "past"];
const ALLOWED = 0.001;   // share of pixels that may differ (edge smoothing)

const journal = (date, lines) => ({ path: `${env.rules.folders.daily}/2026/12-December/Journal/${date}.md`, text: "## Today's Tasks\n" + lines.join("\n") });
const project = (name, status, extra = {}) => ({ path: `Systems/Kiosk/Tasks/${name}.md`, text: `# ${name}\n\nA short description of ${name.toLowerCase()} so the card has a second line to show.`, fm: { type: "project", status, created: "2026-10-01", updated: "2026-11-20", ...extra } });
const FILES = [
  journal("2026-12-08", ["- [ ] Replace the label printer at the front desk", "- [ ] Write the install guide for the new scanner, including every step needed on a machine that has never been set up before", "- [ ] Order spare cables", "- [x] Restart the print server ✅ 2026-12-08"]),
  journal("2026-12-07", ["- [x] Fixed the scanner driver ✅ 2026-12-07", "- [x] Updated the kiosk image ✅ 2026-12-07"]),
  journal("2026-12-01", ["- [x] Moved the backups to the new disk ✅ 2026-12-01"]),
  journal("2026-11-30", ["- [ ] Check the old router"]),
  project("Door Badge Sync", "proposed"), project("Receipt Printer Rollout", "in-progress", { next: "Test it" }),
  project("Inventory Export", "in-progress"), project("Alert Email Cleanup", "testing"),
];

(async () => {
  const tab = await openPage({ html: env.hqPage("") });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  const missing = [];
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await ev(`(() => { const s = document.createElement("style"); s.textContent = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}"; document.head.append(s);
      DATA.hq = VGRules.hqGather(${JSON.stringify(FILES)}, { today: "2026-12-08" }); DATA.hq.recent = [{ title: "Install guide", path: "a.md" }]; })()`);
    for (const [w, h] of SIZES) {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
      for (const screen of SCREENS) {
        const name = `${w}-${screen}.png`;
        await ev(`(() => { window.vaultHQ.destroy(); window.vaultHQ = mountVaultHQ(document.getElementById("hq"), DATA, { api: { openNote: () => {}, openDaily: async () => {}, openStandup: async () => {}, hqFocus: async () => {}, hqMark: async () => {}, capture: async () => {}, setTaskStatus: async () => {}, setProjectNext: async () => {}, setProjectStatus: async () => {}, planLine: async () => {} },
          layout: "front", paper: "night", mobile: ${w < 500}, now: new Date("2026-12-08T11:00") }); window.vaultHQ.setScreen(${JSON.stringify(screen)}); })()`);
        await ev(`document.fonts.ready.then(() => 1)`); await sleep(500);
        check(await ev(`document.querySelectorAll(".vg-hq-main .vg-hq-item").length > 0`), `${name}: the screen has nothing on it`);
        check(await ev(`[...document.querySelectorAll(".vg-hq-front > .vg-hq-column")].every(c => c.childElementCount > 0)`), `${name}: an empty column`);
        check(await ev(`(() => { const a = document.querySelector(".vg-hq-pastside .vg-hq-lastday"), b = document.querySelector(".vg-hq-pastside .vg-hq-then"); return !a || !b || a.getBoundingClientRect().top < b.getBoundingClientRect().top; })()`), `${name}: Earlier is above Yesterday`);
        const shot = await tab.send("Page.captureScreenshot", { format: "png" });
        const got = shot.data || shot.result.data, file = path.join(SET, name);
        if (approve) { fs.mkdirSync(SET, { recursive: true }); fs.writeFileSync(file, Buffer.from(got, "base64")); continue; }
        const keep = () => { fs.mkdirSync(ACTUAL, { recursive: true }); fs.writeFileSync(path.join(ACTUAL, name), Buffer.from(got, "base64")); };
        if (!fs.existsSync(file)) { keep(); missing.push(name); continue; }
        const share = await ev(`(async () => {
          const read = async b64 => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, img.width, img.height); };
          const a = await read(${JSON.stringify(fs.readFileSync(file).toString("base64"))}), b = await read(${JSON.stringify(got)});
          if (a.width !== b.width || a.height !== b.height) return 1;
          let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) > 24 || Math.abs(a.data[i + 1] - b.data[i + 1]) > 24 || Math.abs(a.data[i + 2] - b.data[i + 2]) > 24) n++;
          return n / (a.width * a.height);
        })()`);
        if (share > ALLOWED) { keep(); fails.push(`${name}: ${(share * 100).toFixed(2)}% of the picture changed. Look at tests/shots/actual/${name}; if it is wanted: node tests/test_hq_shots.js --approve`); }
      }
    }
    if (missing.length) {
      const words = `no approved pictures for ${process.platform} (${missing.join(", ")}): node tests/test_hq_shots.js --approve`;
      if (process.env.CI) fails.push(words); else console.log("note: " + words);
    }
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, approve ? `approved pictures written to tests/shots/${process.platform}` : missing.length ? "nothing compared on this system" : "every HQ screen matches its approved picture", "shots");
})();
