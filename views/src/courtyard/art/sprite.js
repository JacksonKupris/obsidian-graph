// A sprite: a small RGBA pixel grid drawn in code, plus the few painting moves every part uses. Colours are palette keys
// (palette.js) or ramps; one move, box(), carries the shading rule (light top and left, shadow bottom and right) and
// outline() adds the dark edge on the shadow side only, so every sprite is lit the same way without repeating the rule.
import { RGBA, RAMPS } from "./palette.js";

const colour = c => (Array.isArray(c) ? c : RGBA[c] || (() => { throw new Error(`courtyard art: "${c}" is not a palette colour`); })());
// a ramp by name, or one palette colour as a flat ramp (all three tones the same)
export const ramp = r => (Array.isArray(r) ? r : RAMPS[r] || (RGBA[r] ? [r, r, r] : (() => { throw new Error(`courtyard art: no ramp "${r}"`); })()));

export class Sprite {
  constructor(w, h) { this.w = Math.max(1, w | 0); this.h = Math.max(1, h | 0); this.data = new Uint8ClampedArray(this.w * this.h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  set(x, y, c) { x |= 0; y |= 0; if (!this.in(x, y) || c == null) return this; const v = colour(c), i = (y * this.w + x) * 4; this.data[i] = v[0]; this.data[i + 1] = v[1]; this.data[i + 2] = v[2]; this.data[i + 3] = v[3] == null ? 255 : v[3]; return this; }
  get(x, y) { if (!this.in(x, y)) return null; const i = (y * this.w + x) * 4; return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]]; }
  on(x, y) { return this.in(x, y) && this.data[(y * this.w + x) * 4 + 3] > 0; }
  clear(x, y) { if (this.in(x, y)) this.data.fill(0, (y * this.w + x) * 4, (y * this.w + x) * 4 + 4); return this; }
  // the colour at (x, y) as a palette key ("" when empty), for recolouring
  is(x, y, key) { const p = this.get(x, y); return !!p && p[3] > 0 && p[0] === RGBA[key][0] && p[1] === RGBA[key][1] && p[2] === RGBA[key][2]; }

  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  hline(x, y, w, c) { return this.rect(x, y, w, 1, c); }
  vline(x, y, h, c) { return this.rect(x, y, 1, h, c); }
  line(x0, y0, x1, y1, c) {
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, e = dx + dy;
    for (;;) { this.set(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    return this;
  }
  // a block shaded by the rule: base fill, light top row and left column, shadow bottom row and right column
  box(x, y, w, h, r, o = {}) {
    const [L, B, S] = ramp(r);
    this.rect(x, y, w, h, B);
    if (w > 1 && h > 1) { this.hline(x, y, w, o.noTop ? B : L); this.vline(x, y, h, o.noTop ? B : L); this.hline(x, y + h - 1, w, S); this.vline(x + w - 1, y, h, S); }
    return this;
  }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / ((rx + 0.5) ** 2) + (y * y) / ((ry + 0.5) ** 2) <= 1) this.set(cx + x, cy + y, c);
    return this;
  }
  // a round thing lit from the top left: light cap up and left, shadow crescent down and right
  ball(cx, cy, rx, ry, r) {
    const [L, B, S] = ramp(r);
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / ((rx + 0.5) ** 2) + (y * y) / ((ry + 0.5) ** 2);
      if (d > 1) continue;
      const lx = (x + rx * 0.45) / (rx + 0.5), ly = (y + ry * 0.45) / (ry + 0.5), sx = (x - rx * 0.35) / (rx + 0.5), sy = (y - ry * 0.35) / (ry + 0.5);
      this.set(cx + x, cy + y, lx * lx + ly * ly < 0.22 ? L : sx * sx + sy * sy > 0.75 && (x > 0 || y > 0) ? S : B);
    }
    return this;
  }
  // every pixel of one palette colour changed to another (a ramp swap: recolour({ red: "blue" }))
  recolour(map) {
    const from = Object.entries(map).map(([k, v]) => [RGBA[k], colour(v)]);
    for (let i = 0; i < this.data.length; i += 4) {
      if (!this.data[i + 3]) continue;
      for (const [a, b] of from) if (this.data[i] === a[0] && this.data[i + 1] === a[1] && this.data[i + 2] === a[2]) { this.data.set(b.slice(0, 3), i); break; }
    }
    return this;
  }
  // another sprite drawn on this one (its empty pixels leave this one's showing); flip mirrors it left to right
  blit(src, dx, dy, o = {}) {
    if (!src) return this;
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const sx = o.flip ? src.w - 1 - x : x, i = (y * src.w + sx) * 4;
      if (src.data[i + 3]) this.set(dx + x, dy + y, [src.data[i], src.data[i + 1], src.data[i + 2], 255]);
    }
    return this;
  }
  // the dark edge, on the shadow side only: an empty pixel just right of or just below a filled one becomes INK
  outline(c = "ink") {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.on(x, y) && (this.on(x - 1, y) || this.on(x, y - 1))) add.push([x, y]);
    for (const [x, y] of add) this.set(x, y, c);
    return this;
  }
  // which pixels are filled: the sprite's silhouette, cropped to what is drawn
  silhouette() {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.on(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x1 < 0) return { w: 0, h: 0, bits: [] };
    const w = x1 - x0 + 1, h = y1 - y0 + 1, bits = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bits.push(this.on(x0 + x, y0 + y) ? 1 : 0);
    return { w, h, bits };
  }
  filled() { let n = 0; for (let i = 3; i < this.data.length; i += 4) if (this.data[i]) n++; return n; }
}

// ---- a 3x5 pixel font, for labels and name plates ------------------------------------------------------------------------
// each glyph: 5 rows of 3 bits (1 = ink)
const GLYPHS = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101",
  Y: "101101010010010", Z: "111001010100111", 0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110",
  4: "101101111001001", 5: "111100110001110", 6: "011100111101111", 7: "111001010010010", 8: "111101111101111", 9: "111101111001110",
  "-": "000000111000000", ".": "000000000000010", ":": "000010000010000", "/": "001001010100100", "&": "010101010101011", "%": "101001010100101",
  "(": "010100100100010", ")": "010001001001010", "+": "000010111010000", "·": "000000010000000", "'": "010010000000000", ",": "000000000010100",
  " ": "000000000000000", "?": "110001010000010", "|": "010010010010010", "=": "000111000111000", "_": "000000000000111",
};
export const FONT_H = 5;
export const textWidth = s => Math.max(0, [...String(s)].length * 4 - 1);
// writes text (upper-cased; an unknown letter becomes ?) with its top left at (x, y)
export function text(sprite, s, x, y, c = "ink") {
  let cx = x;
  for (const ch of String(s).toUpperCase()) {
    const g = GLYPHS[ch] || GLYPHS["?"];
    for (let i = 0; i < 15; i++) if (g[i] === "1") sprite.set(cx + (i % 3), y + Math.floor(i / 3), c);
    cx += 4;
  }
  return sprite;
}

// a seeded random source, so a "random" brick pattern is the same every time
export function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
