// How much of the middle of a picture is one single colour (0..1), from raw 4-byte pixels. A view that drew nothing is
// close to 1: its labels and buttons are all there is. Self-contained, because look.js also runs it inside Obsidian.
function flatShare(pixels, width, rect) {
  const seen = new Map(); let n = 0;
  for (let y = Math.round(rect.y + rect.h * 0.2); y < rect.y + rect.h * 0.8; y += 3)
    for (let x = Math.round(rect.x + rect.w * 0.15); x < rect.x + rect.w * 0.85; x += 3) {
      const i = (y * width + x) * 4, key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
      seen.set(key, (seen.get(key) || 0) + 1); n++;
    }
  let most = 0; for (const v of seen.values()) if (v > most) most = v;
  return n ? most / n : 1;
}
const BLANK = 0.97;
module.exports = { flatShare, BLANK };
