// Every view's words (top line, legend, labels) are readable in a light theme as in a dark one: each word's colour against what is behind it, at least 3:1.
//   node tests/test_night_ink.js
import { checks, openDev, skip } from "./kit.js";

const NAME = "night_ink", { ok, done } = checks(NAME);
const page = await openDev();
if (!page) { done(); skip(NAME); }
const { ev } = page;
const ids = await ev("VaultGraphViews.VIEWS.map(v => v.id)");
ok(ids.length > 10, "the views are listed");
for (const [theme, colours] of [["light", { bg: "#fffcf0", fg: "#100f0f", muted: "#6f6e69" }], ["dark", { bg: "#100f0f", fg: "#cecdc3", muted: "#878580" }]]) {
  await ev(`window.__theme = ${JSON.stringify(colours)}`);
  const faint = [];
  for (const id of ids) {
    await page.mount(id); await page.drawn();
    // each word against what is right behind it: its own backing if it has one, else its halo, else the drawing
    const r = await ev(`(async () => { const v = window.__views, cv = document.querySelector("#host canvas"); if (!cv || !v.snapshot()) return [];
      const img = new Image(); img.src = v.snapshot(); await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const one = document.createElement("canvas"); one.width = one.height = 1; const p = one.getContext("2d", { willReadFrequently: true });
      const at = cv.getBoundingClientRect(), under = box => [...x.getImageData(Math.max(0, Math.round((box.left - at.left) / at.width * (img.width - 1))), Math.max(0, Math.round((box.top - at.top) / at.height * (img.height - 1))), 1, 1).data];
      // one colour over another, as the page would show it
      const over = (top, base) => { p.clearRect(0, 0, 1, 1); p.fillStyle = "rgb(" + base.slice(0, 3).join(",") + ")"; p.fillRect(0, 0, 1, 1); p.fillStyle = top; p.fillRect(0, 0, 1, 1); return [...p.getImageData(0, 0, 1, 1).data]; };
      const lum = d => { const l = [0, 1, 2].map(i => d[i] / 255).map(n => n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
      return [...document.querySelectorAll(".vgv-stat, .vgv-labels > *, .vgv-legend > .vgv-mark")].filter(el => el.offsetParent && el.textContent.trim() && getComputedStyle(el).display !== "none").map(el => {
        const s = getComputedStyle(el), box = el.getBoundingClientRect(), halo = (s.textShadow.match(/(rgba?|color)\\([^)]*\\)/) || [])[0];
        let ground = under(box);
        if (s.backgroundColor !== "rgba(0, 0, 0, 0)") ground = over(s.backgroundColor, ground); else if (halo) ground = over(halo, ground);
        const a = lum(over(s.color, ground)), b = lum(ground);
        return { what: el.textContent.trim().slice(0, 24), ratio: +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) }; }); })()`);
    for (const w of r) if (w.ratio < 3) { faint.push(id + " \"" + w.what + "\" " + w.ratio); break; }
  }
  ok(!faint.length, `${theme} theme: every view's words are at least 3:1 (${faint.join(", ")})`);
}
done();
