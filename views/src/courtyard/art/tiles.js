// Tile sets: 16 x 16 tiles with three variants each, so a wall or a yard filled with them doesn't repeat visibly.
// fillTiles() picks a variant per cell from the cell's position and a seed: the same wall every time.
import { Sprite, seeded } from "./sprite.js";

export const TILE = 16;
export const TILE_VARIANTS = 3;

const brick = v => {
  const s = new Sprite(TILE, TILE), r = seeded(11 + v * 97);
  s.rect(0, 0, TILE, TILE, "brickDark");             // mortar, in shadow
  for (let row = 0; row < 4; row++) {
    const y = row * 4, off = row % 2 ? 4 : 0;
    for (let bx = -off; bx < TILE; bx += 8) {
      const tone = r() < 0.18 ? "brickLight" : r() < 0.12 ? "woodDark" : "brick";
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) s.set(bx + i, y + j, tone);
      // the top edge of each brick catches the light, the right end falls into shadow
      for (let i = 0; i < 6; i++) s.set(bx + i, y, tone === "brick" ? "brickLight" : tone);
      s.set(bx + 6, y + 1, "brickDark"); s.set(bx + 6, y + 2, "brickDark");
      if (v === 2 && r() < 0.25) s.set(bx + 2 + Math.floor(r() * 3), y + 1, "brickDark");   // a chip
    }
  }
  return s;
};
const plaster = v => {
  const s = new Sprite(TILE, TILE).rect(0, 0, TILE, TILE, "sand"), r = seeded(23 + v * 31);
  for (let i = 0; i < 10; i++) s.set(Math.floor(r() * TILE), Math.floor(r() * TILE), r() < 0.5 ? "sandLight" : "sandDark");
  if (v === 1) { let x = 4 + Math.floor(r() * 6); for (let y = 3; y < 12; y++) { s.set(x, y, "sandDark"); if (r() < 0.4) x += r() < 0.5 ? -1 : 1; } }   // a hairline crack
  if (v === 2) for (let y = 9; y < 16; y++) for (let x = 2; x < 9; x++) if (r() < 0.25 + (y - 9) * 0.06) s.set(x, y, "sandDark");   // damp at the foot
  return s;
};
const concrete = v => {
  const s = new Sprite(TILE, TILE).rect(0, 0, TILE, TILE, "grey"), r = seeded(41 + v * 13);
  s.hline(0, 0, TILE, "greyLight"); s.hline(0, TILE - 1, TILE, "slate"); s.vline(TILE - 1, 0, TILE, "slate");
  for (let i = 0; i < 8; i++) s.set(1 + Math.floor(r() * 14), 1 + Math.floor(r() * 14), r() < 0.5 ? "greyLight" : "slate");
  if (v !== 1) [[4, 4], [11, 4], [4, 11], [11, 11]].forEach(([x, y]) => { s.set(x, y, "slateDark"); s.set(x - 1, y - 1, "greyLight"); });   // form ties
  if (v === 2) for (let y = 1; y < 15; y++) if (r() < 0.6) s.set(7 + (y % 3 === 0 ? 1 : 0), y, "slate");   // a rain streak
  return s;
};
const timber = v => {
  const s = new Sprite(TILE, TILE), r = seeded(59 + v * 7);
  for (let x = 0; x < TILE; x += 4) {
    s.rect(x, 0, 3, TILE, "wood"); s.vline(x, 0, TILE, "sand"); s.vline(x + 3, 0, TILE, "woodDark");
    const join = Math.floor(r() * TILE); s.set(x + 1, join, "woodDark"); s.set(x + 2, join, "woodDark");
    if (r() < 0.35 + v * 0.15) { const k = Math.floor(r() * 13) + 1; s.set(x + 1, k, "woodDark"); s.set(x + 2, k + 1, "sandDark"); }   // a knot
  }
  return s;
};
const roof = v => {
  const s = new Sprite(TILE, TILE), r = seeded(71 + v * 17);
  for (let row = 0; row < 4; row++) {
    const y = row * 4, off = row % 2 ? 2 : 0;
    for (let x = -off; x < TILE; x += 4) {
      const t = r() < 0.12 ? "brickDark" : "brick";
      s.rect(x, y, 4, 4, t); s.hline(x, y, 3, t === "brick" ? "brickLight" : "brick");
      s.set(x + 3, y + 1, "brickDark"); s.set(x + 3, y + 2, "brickDark"); s.hline(x + 1, y + 3, 3, "brickDark");
      if (v === 2 && r() < 0.1) s.rect(x + 1, y + 1, 2, 2, "leafDark");   // moss
    }
  }
  return s;
};
const paving = v => {
  const s = new Sprite(TILE, TILE), r = seeded(83 + v * 29);
  for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
    const t = r() < 0.25 ? "greyLight" : "grey";
    s.rect(x, y, 8, 8, t); s.hline(x, y, 7, "greyLight"); s.vline(x, y, 7, "greyLight"); s.hline(x, y + 7, 8, "slate"); s.vline(x + 7, y, 8, "slate");
    if (v === 1 && r() < 0.4) s.set(x + 2 + Math.floor(r() * 4), y + 2 + Math.floor(r() * 4), "slate");
    if (v === 2 && r() < 0.5) { s.set(x + 7, y + 3, "leaf"); s.set(x + 7, y + 4, "leafDark"); }   // weeds in the grout
  }
  return s;
};
const grass = v => {
  const s = new Sprite(TILE, TILE).rect(0, 0, TILE, TILE, "leaf"), r = seeded(97 + v * 37);
  for (let i = 0; i < 22; i++) { const x = Math.floor(r() * TILE), y = Math.floor(r() * TILE); s.set(x, y, "leafDark"); s.set(x, y - 1, "leafLight"); }
  if (v === 1) [[4, 6], [11, 12]].forEach(([x, y]) => { s.set(x, y, "chalk"); s.set(x + 1, y, "lamp"); });   // daisies
  if (v === 2) [[9, 4]].forEach(([x, y]) => { s.set(x, y, "rose"); s.set(x - 1, y, "rose"); s.set(x, y + 1, "leafDark"); });
  return s;
};
const path = v => {
  const s = new Sprite(TILE, TILE).rect(0, 0, TILE, TILE, "sand"), r = seeded(113 + v * 41);
  for (let i = 0; i < 14; i++) { const x = Math.floor(r() * TILE), y = Math.floor(r() * TILE); s.set(x, y, "sandDark"); s.set(x - 1, y - 1, "sandLight"); }   // pebbles, lit top left
  // grass holding on at the edges, worn away in the middle
  for (let i = 0; i < 6 + v * 3; i++) { const x = r() < 0.5 ? Math.floor(r() * 3) : TILE - 1 - Math.floor(r() * 3), y = Math.floor(r() * TILE); s.set(x, y, "leaf"); s.set(x, y - 1, "leafLight"); }
  return s;
};

export const TILES = { brick, plaster, concrete, timber, roof, paving, grass, path };

// fills an area of a sprite with a tile set, a variant per cell picked from the cell and a seed
export function fillTiles(sprite, tileOf, kind, x, y, w, h, seed = 0) {
  for (let ty = 0; ty < h; ty += TILE) for (let tx = 0; tx < w; tx += TILE) {
    const v = (((tx / TILE) * 7 + (ty / TILE) * 13 + seed) >>> 0) % 5 < 3 ? 0 : (((tx / TILE) * 5 + (ty / TILE) * 3 + seed) >>> 0) % 2 + 1;
    const t = tileOf(kind, v);
    for (let j = 0; j < TILE && ty + j < h; j++) for (let i = 0; i < TILE && tx + i < w; i++) { const p = t.get(i, j); if (p && p[3]) sprite.set(x + tx + i, y + ty + j, p); }
  }
  return sprite;
}
