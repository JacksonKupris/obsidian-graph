// The still picture of one yard, put together from the model (model.js) and the art kit (art/kit.js): what stands where,
// in which depth layer, and what can be pressed. Pure pixels (Sprites), no browser, so the scene (scene.js), the sheet
// script and the tests all draw the same picture.
//
//   picture(model, yard, ext) -> { layers: [{ id, rate, sprite }], anchors, core: { x, y }, span: { top, bottom }, yard }
//   model  courtyardModel()'s answer; yard  which yard (0 first)
//   ext    { left, right, top, bottom }: how far past the 480 x 270 core each layer reaches (a wider or taller pane, and room
//          to slide for parallax); the core's top left is at (ext.left, ext.top) in every layer
//   layers back to front: sky, skyline (far, dim), yard (walls, floor, paths, buildings, features, litter), front (fence,
//          hedge, a bike). rate is how far a layer moves for a pixel of drag: under 1 behind the yard, over 1 in front.
//   anchors what a press can land on, in core pixels: { kind, id, ids, x, y, w, h, tip, building }
//          kind "window" (ids: the notes behind it), "door" (the map), "building", "feature", "litter", "board", "arch"
import { building as buildingSprite, sprite, countPlate } from "./art/kit.js";
import { Sprite, seeded, text, textWidth } from "./art/sprite.js";
import { fillTiles } from "./art/tiles.js";

export const CORE_W = 480, CORE_H = 270;
// where things stand, in core pixels: the back row's foot, how much nearer each wing building stands, the front fence line
export const BACK = 190, WING_STEP = 9, FRONT = 252, HORIZON = 150;
export const ARCH_W = 30, MARGIN = 4, GAP_MAX = 8;
export const LITTER_SHOWN = 4, FEATURES_SHOWN = 5, PATHS_SHOWN = 6;
export const RATES = { sky: 0.08, skyline: 0.3, yard: 1, front: 1.25 };

const tileOf = (kind, v) => sprite("tile", kind, { variant: v });
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const pct = v => Math.round(v * 100) + "%";

// ---- where each building of a yard stands ---------------------------------------------------------------------------------
// Left to right: the left wing (nearest first), the back row, the right wing (nearest last), with an archway at an end that
// leads to another yard. Wing buildings stand nearer, so their feet are lower. Nothing overlaps: what doesn't fit is the
// model's to narrow (fitYard), and the scene's test checks it.
export function placeYard(model, yi) {
  const yard = model.yards[yi], list = model.buildings.filter(b => b.yard === yard.id);
  const sprites = new Map(list.map(b => [b.id, buildingSprite(b)]));
  const by = side => list.filter(b => b.side === side);
  const left = by("left").sort((a, b) => b.rect.y - a.rect.y), back = by("back").sort((a, b) => a.rect.x - b.rect.x), right = by("right").sort((a, b) => a.rect.y - b.rect.y);
  const order = [...left, ...back, ...right];
  const archL = yi > 0, archR = yi < model.yards.length - 1;
  const room = CORE_W - 2 * MARGIN - (archL ? ARCH_W : 0) - (archR ? ARCH_W : 0), used = order.reduce((s, b) => s + sprites.get(b.id).w, 0);
  const gap = Math.max(1, Math.min(GAP_MAX, Math.floor((room - used) / Math.max(1, order.length + 1))));
  let x = MARGIN + (archL ? ARCH_W : 0) + Math.max(0, Math.floor((room - used - gap * (order.length - 1)) / 2));
  const placed = order.map(b => {
    const s = sprites.get(b.id), depth = b.side === "left" ? left.length - left.indexOf(b) : b.side === "right" ? right.indexOf(b) + 1 : 0;
    const foot = BACK + depth * WING_STEP, at = { b, s, x, y: foot - s.h + 1, foot };
    x += s.w + gap;
    return at;
  });
  return { placed, archL, archR, fits: used + gap * Math.max(0, order.length - 1) <= room };
}

// ---- the layers -----------------------------------------------------------------------------------------------------------
// Bayer 4 x 4: the order in which a dithered band's pixels switch colour, so a gradient is a fine even pattern
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function sky(w, h, oy) {
  const s = new Sprite(w, h);
  // a fixed day for now: deep blue overhead, paler to the haze at the horizon (phase 4 brings the clock)
  const stops = [["blue", -40], ["sky", 70], ["greyLight", HORIZON + 4], ["chalk", HORIZON + 30]];
  for (let y = 0; y < h; y++) {
    const cy = y - oy;
    let i = 0; while (i < stops.length - 2 && cy > stops[i + 1][1]) i++;
    const [a, ya] = stops[i], [b, yb] = stops[i + 1], f = Math.max(0, Math.min(1, (cy - ya) / (yb - ya)));
    for (let x = 0; x < w; x++) s.set(x, y, f * 16 > BAYER[(y & 3) * 4 + (x & 3)] ? b : a);
  }
  // a few clouds: lit tops, a flat grey underside
  const r = seeded(7);
  for (let i = 0; i < Math.ceil(w / 120); i++) {
    const cx = Math.floor(r() * w), cy = oy + 18 + Math.floor(r() * 50), n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) { const px = cx + k * 9 - n * 4, rr = 5 + Math.floor(r() * 5); s.ellipse(px, cy - (k % 2) * 3, rr + 3, rr, "chalk"); }
    s.hline(cx - n * 4 - 6, cy + 4, n * 9 + 10, "greyLight"); s.hline(cx - n * 4 - 3, cy + 5, n * 9 + 4, "greyLight");
  }
  return s;
}
// the far skyline: dim blocks of other buildings, their windows a shade off the haze, a tank or a mast on some
function skyline(w, h, oy) {
  const s = new Sprite(w, h), r = seeded(31), base = oy + BACK - 6;
  for (let x = -4; x < w;) {
    const bw = 14 + Math.floor(r() * 30), bh = 26 + Math.floor(r() * 52), top = base - bh;
    s.rect(x, top, bw, bh + 6, "greyLight"); s.vline(x, top, bh + 6, "chalk");
    for (let wy = top + 4; wy < base - 4; wy += 6) for (let wx = x + 3; wx < x + bw - 2; wx += 5) if (r() < 0.55) s.set(wx, wy, "grey");
    if (r() < 0.25) { s.rect(x + 4, top - 7, 6, 5, "grey"); s.vline(x + 5, top - 2, 2, "grey"); s.vline(x + 8, top - 2, 2, "grey"); }   // a water tank
    else if (r() < 0.25) s.vline(x + Math.floor(bw / 2), top - 9, 9, "grey");                                                      // a mast
    x += bw + (r() < 0.3 ? 4 + Math.floor(r() * 10) : 0);
  }
  return s;
}

// a stamped stroke of path tile along a curve, width by how worn the path is
function stamp(s, path, cx, cy, r) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r) { const px = cx + x, py = cy + y, p = path.get(((px % 16) + 16) % 16, ((py % 16) + 16) % 16); if (p) s.set(px, py, p); }
}
function curve(s, path, a, b, bend, r) {
  const mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + bend, n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2) + 4;
  for (let i = 0; i <= n; i++) { const t = i / n, x = (1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * b.x, y = (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * b.y; stamp(s, path, Math.round(x), Math.round(y), r); }
}

// an archway through the yard wall to the next yard: brick piers, a dark passage, an arrow plate
function archway(dir) {
  const s = new Sprite(ARCH_W, 56), w = ARCH_W - 2;
  fillTiles(s, tileOf, "brick", 0, 0, w, 56, 3);
  s.hline(0, 0, w, "brickLight"); s.box(0, 0, w, 3, "concrete");
  // the opening: a round top, dark inside, the far yard's light at its foot
  for (let y = 14; y < 56; y++) for (let x = 6; x < w - 6; x++) { const dx = x - (w - 1) / 2, top = 14 + 7 - Math.sqrt(Math.max(0, 49 - dx * dx)) * 0.9; if (y >= top) s.set(x, y, y > 48 ? "slate" : "night"); }
  for (let y = 50; y < 56; y++) for (let x = 7; x < w - 7; x++) if ((x + y) % 3 === 0) s.set(x, y, "greyLight");
  s.vline(5, 18, 38, "brickDark"); s.vline(w - 6, 18, 38, "brickLight");
  // the plate: an arrow toward the other yard
  // (drawn, not lettered: the pixel font has no arrows) a shaft and a head, pointing the way through
  const cx = Math.floor(w / 2);
  s.box(cx - 7, 4, 14, 8, "teal"); s.hline(cx - 4, 7, 8, "chalk"); s.hline(cx - 4, 8, 8, "chalk");
  for (let i = 0; i < 3; i++) { const x = dir < 0 ? cx - 4 + i : cx + 3 - i; s.vline(x, 7 - i, 2 + 2 * i, "chalk"); }
  s.vline(w, 0, 56, "ink");
  return s;
}
// a parked bicycle
function bike() {
  const s = new Sprite(22, 13);
  for (const cx of [4, 17]) { s.ellipse(cx, 8, 4, 4, "ink"); s.ellipse(cx, 8, 3, 3, null); for (let a = 0; a < 4; a++) s.set(cx + [-2, 2, 0, 0][a], 8 + [0, 0, -2, 2][a], "grey"); s.set(cx, 8, "greyLight"); }
  // clear the wheels' insides (ellipse with null leaves them), then the frame
  for (const cx of [4, 17]) for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 8 && !(x === 0 && y === 0) && Math.abs(x) + Math.abs(y) !== 2) s.clear(cx + x, 8 + y);
  s.line(4, 8, 9, 3, "red"); s.line(9, 3, 16, 3, "red"); s.line(16, 3, 17, 8, "red"); s.line(9, 3, 11, 8, "red"); s.line(11, 8, 4, 8, "rose");
  s.hline(7, 1, 4, "ink"); s.line(16, 3, 15, 0, "slateDark"); s.hline(14, 0, 3, "slateDark");
  return s;
}

export function picture(model, yi = 0, ext = {}) {
  const E = { left: 0, right: 0, top: 0, bottom: 0, ...ext };
  const W = CORE_W + E.left + E.right, H = CORE_H + E.top + E.bottom, ox = E.left, oy = E.top;
  const yard = model.yards[yi];
  if (!yard) throw new Error(`courtyard picture: no yard ${yi} (there are ${model.yards.length})`);
  const { placed, archL, archR } = placeYard(model, yi);
  const anchors = [], add = a => anchors.push(a);
  const r = seeded(97 + yi);

  // ---- the yard layer: the wall at the back, the floor, the paths, the buildings, then what stands on the floor --------
  const Y = new Sprite(W, H);
  fillTiles(Y, tileOf, "brick", 0, oy + BACK - 20, W, 22, 11);                                          // the back wall between buildings
  Y.box(0, oy + BACK - 22, W, 3, "concrete");
  fillTiles(Y, tileOf, "paving", 0, oy + BACK + 1, W, H - oy - BACK - 1, 5);                           // the floor
  // a lawn in the middle of the floor, its edge broken so it reads as grass, not a carpet
  const lawn = { x: ox + 120, y: oy + BACK + 22, w: CORE_W - 240, h: FRONT - BACK - 34 };
  fillTiles(Y, tileOf, "grass", lawn.x, lawn.y, lawn.w, lawn.h, 2);
  for (let x = lawn.x; x < lawn.x + lawn.w; x++) { if (r() < 0.5) Y.set(x, lawn.y - 1, "leaf"); if (r() < 0.4) Y.set(x, lawn.y + lawn.h, "leafDark"); }
  // worn paths: each pair of buildings here that link, door to door, bowed into the yard; wider and paler the more links
  const at = new Map(placed.map(p => [p.b.id, p]));
  const doorOf = p => { const d = p.s.anchors.find(a => a.kind === "door"); return { x: ox + p.x + d.x + Math.floor(d.w / 2), y: oy + p.foot + 2 }; };
  const pathTile = tileOf("path", 0);
  const here = model.paths.filter(pa => at.has(pa.a) && at.has(pa.b)).slice(0, PATHS_SHOWN);   // the best-worn: more would pave the yard
  here.forEach((pa, i) => curve(Y, pathTile, doorOf(at.get(pa.a)), doorOf(at.get(pa.b)), 16 + (i % 4) * 7, pa.worn > 0.6 ? 3 : pa.worn > 0.25 ? 2 : 1));
  for (const p of placed) { const d = doorOf(p); stamp(Y, pathTile, d.x, d.y + 1, 3); }                 // a worn patch at every door
  // the archways, at the ends of the back wall
  if (archL) { const a = archway(-1); Y.blit(a, ox + MARGIN, oy + BACK - a.h + 1); add({ kind: "arch", id: String(yi - 1), x: MARGIN, y: BACK - a.h + 1, w: a.w, h: a.h, tip: `Through the arch: yard ${yi} (${plural(model.yards[yi - 1].buildings.length, "building")})` }); }
  if (archR) { const a = archway(1); Y.blit(a, ox + CORE_W - MARGIN - a.w, oy + BACK - a.h + 1); add({ kind: "arch", id: String(yi + 1), x: CORE_W - MARGIN - a.w, y: BACK - a.h + 1, w: a.w, h: a.h, tip: `Through the arch: yard ${yi + 2} (${plural(model.yards[yi + 1].buildings.length, "building")})` }); }
  // the buildings, farthest first, each with a soft shadow on the floor to its lower right (light from the top left)
  for (const p of placed.slice().sort((a, b) => a.foot - b.foot)) {
    for (let y = 1; y <= 3; y++) for (let x = 2; x < p.s.w + 2; x++) if ((x + y) % 2 === 0) Y.set(ox + p.x + x, oy + p.foot + y, "sandDark");
    Y.blit(p.s, ox + p.x, oy + p.y);
    const b = p.b, notes = b.windows.length;
    add({ kind: "building", id: b.id, building: b.id, x: p.x, y: p.y, w: p.s.w, h: p.s.h, tip: `${b.name}: ${plural(notes, "note")}, care ${pct(b.care)}` });
    for (const a of p.s.anchors) {
      if (a.kind === "window") add({ kind: "window", id: a.id, ids: a.ids, building: b.id, x: p.x + a.x, y: p.y + a.y, w: a.w, h: a.h });
      else if (a.kind === "door") add({ kind: "door", id: a.id, building: b.id, x: p.x + a.x, y: p.y + a.y, w: a.w, h: a.h, tip: a.id ? `${b.name}: its map` : `${b.name} has no map` });
    }
  }
  // what stands on the floor, placed where it hides no building and nothing else: features near the middle, litter at the
  // foot of its building, the notice board (the Inbox) by the first archway or the left end
  const taken = placed.map(p => ({ x: p.x - 1, y: p.y, w: p.s.w + 2, h: p.foot - p.y + 3 }));
  const clash = (x, y, w, h) => taken.some(t => x < t.x + t.w && t.x < x + w && y < t.y + t.h && t.y < y + h);
  const spot = (sp, tx, ty, o = {}) => {
    // the free place nearest (tx, ty) for a sprite whose foot is at y, within the floor
    let best = null;
    for (let dy = -24; dy <= 24; dy += 2) for (let dx = -(o.reach || 90); dx <= (o.reach || 90); dx += 2) {
      const x = Math.round(tx + dx - sp.w / 2), y = Math.round(ty + dy - sp.h);
      if (x < MARGIN || x + sp.w > CORE_W - MARGIN || y + sp.h > FRONT - 3 || y + sp.h < BACK + 4 || clash(x, y, sp.w, sp.h)) continue;
      const cost = dx * dx + dy * dy * 3;
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    if (best) taken.push({ x: best.x - 1, y: best.y - 1, w: sp.w + 2, h: sp.h + 2 });
    return best;
  };
  const floorItems = [];   // drawn after, nearest last
  // features: the notes that join most buildings of this yard, the biggest in the middle
  const ids = new Set(placed.map(p => p.b.id));
  // the yard's best feature in the middle, then the best of each other size, so the yard shows the range (not five bandstands)
  const mine = model.features.filter(f => f.buildings.filter(id => ids.has(id)).length * 2 > f.buildings.length);
  const feats = mine.slice(0, 1).concat(mine.slice(1).filter((f, i, all) => f.kind !== mine[0].kind && all.findIndex(g => g.kind === f.kind) === i)).slice(0, FEATURES_SHOWN);
  const slots = [[CORE_W / 2, BACK + 40], [CORE_W / 2 - 80, BACK + 30], [CORE_W / 2 + 80, BACK + 30], [CORE_W / 2 - 130, FRONT - 8], [CORE_W / 2 + 130, FRONT - 8]];
  feats.forEach((f, i) => { const sp = sprite("feature", f.kind, { accent: "red" }), [tx, ty] = slots[i % slots.length], s = spot(sp, tx, ty, { reach: 120 });
    if (s) floorItems.push({ sp, ...s, a: { kind: "feature", id: f.id, tip: `${f.name}: links ${f.joins} buildings` } }); });
  // the notice board: one paper per Inbox note, in the first yard
  if (yi === 0 && model.board.length) {
    const sp = sprite("feature", "notice-board"), s = spot(sp, archL ? MARGIN + ARCH_W + 30 : 40, FRONT - 6, { reach: 140 });
    if (s) floorItems.push({ sp, ...s, plate: model.board.length, a: { kind: "board", id: "inbox", ids: model.board.map(n => n.id), tip: `The Inbox: ${plural(model.board.length, "note")} to file` } });
  }
  // litter: a few pieces at the foot of each building, and a heap with a count for the rest
  for (const p of placed) {
    const mine = model.litter.filter(l => l.building === p.b.id);
    if (!mine.length) continue;
    const show = mine.slice(0, mine.length > LITTER_SHOWN ? LITTER_SHOWN - 1 : LITTER_SHOWN), cx = p.x + p.s.w / 2;
    show.forEach((l, i) => { const sp = sprite("litter", l.sprite), s = spot(sp, cx + (i - (show.length - 1) / 2) * 16 + Math.round((r() - 0.5) * 6), p.foot + 12 + (i % 2) * 8, { reach: 40 });
      if (s) floorItems.push({ sp, ...s, a: { kind: "litter", id: l.note, building: p.b.id, tip: `${l.key.replace(/-/g, " ")}: ${l.note.split("/").pop().replace(/\.md$/, "")}` } }); });
    const rest = mine.slice(show.length);
    if (rest.length) { const sp = sprite("litter", "litter"), s = spot(sp, cx + 30, p.foot + 26, { reach: 50 });
      if (s) floorItems.push({ sp, ...s, plate: rest.length, a: { kind: "litter", id: rest[0].note, ids: rest.map(l => l.note), building: p.b.id, tip: `${p.b.name}: ${plural(rest.length, "more note")} with a problem` } }); }
  }
  for (const it of floorItems.sort((a, b) => a.y + a.sp.h - (b.y + b.sp.h))) {
    Y.blit(it.sp, ox + it.x, oy + it.y);
    if (it.plate) { const pl = countPlate(it.plate); Y.blit(pl, ox + it.x + it.sp.w - pl.w + 2, oy + it.y - 2); }
    add({ ...it.a, x: it.x, y: it.y, w: it.sp.w, h: it.sp.h });
  }

  // ---- the front strip: a low fence, hedges, a bike, the pavement beyond -----------------------------------------------------
  const F = new Sprite(W, H), fy = oy + FRONT;
  fillTiles(F, tileOf, "concrete", 0, fy + 8, W, H - fy - 8, 17);
  F.hline(0, fy + 8, W, "greyLight");
  for (let x = 0; x < W; x += 4) { F.box(x, fy - 6, 3, 15, "wood"); F.set(x + 1, fy - 7, "sand"); }                    // pickets
  F.box(0, fy - 3, W, 2, "wood"); F.box(0, fy + 4, W, 2, "wood");                                                      // rails
  const hr = seeded(53);
  for (let x = -10 + Math.floor(hr() * 20); x < W; x += 46 + Math.floor(hr() * 40)) { const hw = 14 + Math.floor(hr() * 14); F.ball(x + hw / 2, fy + 6, Math.floor(hw / 2), 6, "leaf"); }
  const bk = bike(); F.blit(bk, ox + CORE_W - 120, fy + 1);
  F.outline("ink");

  const layers = [
    { id: "sky", rate: RATES.sky, sprite: sky(W, H, oy) },
    { id: "skyline", rate: RATES.skyline, sprite: skyline(W, H, oy) },
    { id: "yard", rate: RATES.yard, sprite: Y },
    { id: "front", rate: RATES.front, sprite: F },
  ];
  const top = Math.min(...placed.map(p => p.y), BACK - 60);
  // the span a view must show: the tallest roof to just past the fence, the first building (or archway) to the last
  const xs = placed.map(p => [p.x, p.x + p.s.w]).concat(archL ? [[MARGIN, MARGIN + ARCH_W]] : [], archR ? [[CORE_W - MARGIN - ARCH_W, CORE_W - MARGIN]] : []);
  const span = { top: Math.max(0, top - 3), bottom: FRONT + 6, left: Math.min(...xs.map(x => x[0]), CORE_W / 2 - 60), right: Math.max(...xs.map(x => x[1]), CORE_W / 2 + 60) };
  return { layers, anchors, core: { x: ox, y: oy }, span, yard, placed: placed.map(p => ({ id: p.b.id, name: p.b.name, x: p.x, y: p.y, w: p.s.w, h: p.s.h, foot: p.foot })) };
}
