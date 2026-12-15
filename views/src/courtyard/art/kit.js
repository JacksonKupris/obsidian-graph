// The courtyard's art kit: every sprite the scene draws, looked up by what the model calls it (a part id, an interior, a
// litter sprite, a feature, a look), drawn once and cached. An id the kit doesn't know falls back to its kind's default
// (the plain office for parts) and is marked .fallback, so a new rule shows something instead of failing, and the sheet
// test can list what is missing.
//   sprite(kind, id, o)  the cached sprite (don't draw on it; blit it)
//   has(kind, id)        true when the kit draws that id itself
//   building(b)          one whole building from a model building (look, floors, width, careStep, windows, door)
//   catalogue()          every sprite the kit can draw, labelled, for the sheet and its test
//   toCanvas(sprite)     a canvas of it, for the scene (browser only)
import { Sprite, ramp, text, textWidth, FONT_H } from "./sprite.js";
import { rampFor, MATERIAL_RAMP, PALETTE } from "./palette.js";
import { TILES, TILE_VARIANTS, fillTiles } from "./tiles.js";
import { GROUNDS, FRONTS, ROOF_SHAPES, ROOF_PARTS, PROPS, PLACE, CARE, CARE_LOOKS, door, sign, BAY, FLOOR, GROUND, EDGE, BAND, DOOR_W, DOOR_H, facadeWidth } from "./building.js";
import { windowSprite, STATES, INTERIOR_IDS, WIN_W, WIN_H } from "./interiors.js";
import { FEATURE_ART, LITTER_ART, STREET_ART } from "./yard.js";
import { resident, POSES, HAIRS, COATS, ANIMALS, ANIMAL_POSES } from "./life.js";

export { BAY, FLOOR, GROUND, facadeWidth, WIN_W, WIN_H, POSES };
const tables = { tile: TILES, ground: GROUNDS, front: FRONTS, roofShape: ROOF_SHAPES, roof: ROOF_PARTS, prop: PROPS, care: CARE, feature: FEATURE_ART, litter: LITTER_ART, animal: ANIMALS, street: STREET_ART };
// what an unknown id of each kind is drawn as (the parts' defaults are the model's plain office)
export const FALLBACK = { tile: "plaster", ground: "lobby", front: "canopy", roofShape: "flat", roof: "flat-roof", prop: "potted-plant", care: "flower-box", feature: "bench", litter: "litter", animal: "pigeon", interior: "desk", door: "plain", street: "lamp-post" };
const DOOR_STATES = ["lit", "dark", "plain"];
const KNOWN = { ...Object.fromEntries(Object.entries(tables).map(([k, t]) => [k, Object.keys(t)])), interior: INTERIOR_IDS, door: DOOR_STATES };
export const has = (kind, id) => (KNOWN[kind] || []).includes(id);
export const ids = kind => (KNOWN[kind] || []).slice();
// a building part's slot, by which table draws it (model.js PARTS gives each part a slot too)
export const slotOf = id => (GROUNDS[id] ? "ground" : FRONTS[id] ? "front" : ROOF_PARTS[id] ? "roof" : PROPS[id] ? "prop" : null);

const cache = new Map();
export const cacheSize = () => cache.size;
export function sprite(kind, id, o = {}) {
  if (!KNOWN[kind]) throw new Error(`courtyard art: no kind "${kind}"`);
  const known = has(kind, id), use = known ? id : FALLBACK[kind];
  const accent = o.accent ? rampFor(o.accent) : undefined;
  const key = [kind, use, o.w || 0, o.variant || 0, o.state || "", accent || "", o.pose || "", o.figure ? 1 : 0].join("|");
  let s = cache.get(key);
  if (!s) {
    const opts = { ...o, accent };
    if (kind === "interior") s = windowSprite(use, o.state || "week", opts);
    else if (kind === "door") s = door(use);
    else if (kind === "tile") s = TILES[use](Math.abs(o.variant | 0) % TILE_VARIANTS);
    else if (kind === "animal") s = ANIMALS[use](o.pose);
    else s = tables[kind][use](o.w || facadeWidth(3), opts);
    cache.set(key, s);
  }
  if (known) return s;
  const f = Object.create(s); f.fallback = id; return f;   // the default part, marked with the id it stands in for
}
const tileOf = (kind, v) => sprite("tile", kind, { variant: v });
export const residentSprite = (look, pose = "stand", o = {}) => {
  const key = ["resident", look.hair, look.coat, rampFor(look.colour || "blue"), pose, o.skin || "", o.hairTone || ""].join("|");
  if (!cache.has(key)) cache.set(key, resident(look, pose, o));
  return cache.get(key);
};

// ---- a whole building ----------------------------------------------------------------------------------------------------------
// b: { name, look: { accent, material, roofShape, ground, front, roof, roofs, props }, floors, width, careStep, windows: [{ floor, bay, interior, state }], door: { lit } | null }
// The sprite's anchors list where each window, door and part was drawn, for the scene to pick by later.
export function building(b) {
  const look = b.look || {}, A = rampFor(look.accent || "#4170a8"), floors = Math.max(1, b.floors || 1), bays = Math.max(1, b.width || 2), W = facadeWidth(bays);
  const shape = sprite("roofShape", look.roofShape || "flat", { w: W }), top = sprite("roof", look.roof || "flat-roof"), ground = sprite("ground", look.ground || "lobby", { w: W, accent: A });
  const more = (look.roofs || []).slice(1).map(id => sprite("roof", id)), roofH = Math.max(top.h, ...more.map(p => p.h));   // the tallest roof part sets the room above
  const bodyH = floors * FLOOR + BAND, x0 = Math.ceil((shape.w - W) / 2) + 1, yShape = roofH - 1, yBody = yShape + shape.h - 1, yGround = yBody + bodyH;
  const s = new Sprite(Math.max(W, shape.w) + 3, yGround + GROUND + 1), anchors = [];
  const mat = MATERIAL_RAMP[look.material] || "plaster", M = ramp(mat);
  // the walls: tiles of its material, a plinth, the edges lit on the left and in shadow on the right
  fillTiles(s, tileOf, look.material && TILES[look.material] ? look.material : "plaster", x0, yBody, W, bodyH + GROUND, (b.name || "").length);
  s.vline(x0, yBody, bodyH + GROUND, M[0]); s.vline(x0 + W - 1, yBody, bodyH + GROUND, M[2]);
  s.box(x0, yGround + GROUND - 3, W, 3, "concrete");
  // the cornice under the roof and the band over the ground floor, in its accent
  s.hline(x0, yBody, W, ramp(A)[0]); s.hline(x0, yBody + 1, W, ramp(A)[1]); s.hline(x0, yBody + 2, W, "ink");
  s.box(x0, yGround - BAND + 1, W, BAND - 1, A); s.hline(x0, yGround, W, "ink");
  // windows: one per occupied bay, the most recently touched note's state when a bay holds several (then a small plate
  // on its sill says how many, and its anchor lists them all)
  const rank = st => STATES.indexOf(st), cell = new Map(), held = new Map();
  for (const w of b.windows || []) { const k = `${w.floor}|${w.bay}`, have = cell.get(k); if (!have || rank(w.state) < rank(have.state)) cell.set(k, w); if (!held.has(k)) held.set(k, []); held.get(k).push(w.id); }
  const winAt = (f, i) => ({ x: x0 + EDGE + i * BAY + Math.floor((BAY - WIN_W) / 2), y: yBody + 3 + (floors - 1 - f) * FLOOR + 1 });
  const care = CARE_LOOKS[Math.max(0, Math.min(CARE_LOOKS.length - 1, b.careStep == null ? 2 : b.careStep))];
  const occupied = [...cell.values()].sort((p, q) => p.floor - q.floor || p.bay - q.bay);
  const boarded = care.includes("boarded-window") ? occupied.slice().sort((p, q) => rank(q.state) - rank(p.state))[0] : null;
  for (const w of occupied) {
    const { x, y } = winAt(w.floor, w.bay);
    s.blit(w === boarded ? sprite("care", "boarded-window") : sprite("interior", w.interior, { state: w.state, accent: A }), x - (w === boarded ? 1 : 0), y);
    const ids = held.get(`${w.floor}|${w.bay}`);
    if (ids.length > 1) s.blit(countPlate(ids.length), x + WIN_W - countPlate(ids.length).w + 1, y + WIN_H - FONT_H - 2);
    anchors.push({ kind: "window", id: w.id, ids, x, y, w: WIN_W, h: WIN_H });
  }
  // care details, placed by rule so the same building always looks the same
  const sp = name => sprite("care", name, { accent: A });
  const lowFloor = occupied.filter(w => w.floor === 0), topFloor = occupied.filter(w => w.floor === floors - 1);
  if (care.includes("flower-box")) lowFloor.concat(floors > 2 ? occupied.filter(w => w.floor === 1) : []).filter((w, i) => i % 2 === 0).forEach(w => { const p = winAt(w.floor, w.bay); s.blit(sp("flower-box"), p.x - 1, p.y + WIN_H - 4); });
  if (care.includes("balcony") && floors >= 2) { const w = occupied.find(v => v.floor === Math.min(floors - 1, 1) && v.bay === bays - 1) || occupied.find(v => v.floor >= 1); if (w) { const p = winAt(w.floor, w.bay); s.blit(sp("balcony"), p.x - 3, p.y + WIN_H - 6); } }
  if (care.includes("laundry-line") && bays >= 2 && floors >= 2) { const p = winAt(floors - 1, 0); s.blit(sp("laundry-line"), p.x + 2, p.y + WIN_H - 1); }
  if (care.includes("peeling-plaster")) for (const [f, i] of [[Math.min(floors - 1, 1), 0], [floors - 1, bays - 2]]) { if (i < 0) continue; const p = winAt(f, i); s.blit(sp("peeling-plaster"), p.x + WIN_W, p.y - 1); }
  if (care.includes("dripping-gutter")) s.blit(sp("dripping-gutter"), x0 + W - 8, yBody + 3);
  // the ground floor, the front door and its name plate, then the front (a canopy)
  s.blit(ground, x0, yGround + 1);
  const dx = x0 + ground.doorX, doorState = b.door ? (b.door.lit ? "lit" : "dark") : "plain";
  s.rect(dx - 1, yGround + GROUND - DOOR_H - 2, DOOR_W + 2, DOOR_H + 1, "ink");
  s.blit(sprite("door", doorState), dx, yGround + GROUND - DOOR_H - 1);
  anchors.push({ kind: "door", id: b.door ? b.door.id : null, x: dx, y: yGround + GROUND - DOOR_H - 1, w: DOOR_W, h: DOOR_H });
  if (look.front) { const f = sprite("front", look.front, { w: W, accent: A }); s.blit(f, x0 + 2, yGround + 2); }
  const plate = sign(b.name, { accent: A, lit: doorState === "lit", max: W - 4 });
  s.blit(plate, Math.max(x0 + 1, Math.min(x0 + W - plate.w - 1, dx + Math.floor(DOOR_W / 2) - Math.floor(plate.w / 2))), yGround - BAND - 2);
  if (care.includes("graffiti")) s.blit(sp("graffiti"), x0 + 3, yGround + GROUND - 14);
  // props: wall props beside the door, standing ones in front at the foot, eaves under the cornice, basement at the plinth
  // A ground-floor prop takes the free stretch of wall that hides least: never the doorway or another prop, and as little
  // of the ground floor's own shopfront, shutter or gate as it can.
  const taken = [[dx - 2, dx + DOOR_W + 2]];
  const hidden = (x, y, p) => { let n = 0; for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (p.on(i, j) && ground.on(x - x0 + i, y - yGround - 1 + j)) n++; return n; };
  (look.props || []).forEach((id, i) => {
    const p = sprite("prop", id, { accent: A }), place = PLACE[slotOf(id) === "prop" ? id : "potted-plant"] || "wall";
    const y = place === "ground" ? yGround + GROUND - p.h : place === "basement" ? yGround + GROUND - p.h - 1 : place === "eaves" ? yBody + 3 : yGround + 4;
    let x;
    if (place === "eaves") x = i % 2 === 0 ? x0 + 4 : x0 + W - p.w - 4;
    else {
      let best = null;
      for (let c = x0 + 2; c + p.w <= x0 + W - 2; c++) {
        if (taken.some(([a, b]) => c < b && a < c + p.w)) continue;
        const cost = hidden(c, y, p) * 10 + Math.min(c - x0, x0 + W - c - p.w);   // hide little, and keep to an edge
        if (!best || cost < best.cost) best = { c, cost };
      }
      x = best ? best.c : i % 2 === 0 ? x0 + 2 : x0 + W - p.w - 2;
      taken.push([x - 1, x + p.w + 1]);
    }
    s.blit(p, x, y);
    anchors.push({ kind: "prop", id, x, y, w: p.w, h: p.h });
  });
  // the roof and what stands on it
  s.blit(shape, Math.floor((s.w - 3 - shape.w) / 2) + 1, yShape);
  const topX = x0 + W - top.w - Math.max(2, Math.floor(W / 6));
  s.blit(top, topX, roofH - top.h);
  // a second roof part at the other end, when the roof has room for both (a dish beside the units)
  for (const p of more) { const px = x0 + Math.max(2, Math.floor(W / 6)) + p.w + 2 <= topX ? x0 + Math.max(2, Math.floor(W / 6)) : x0 + 2; if (px + p.w + 1 <= topX) { s.blit(p, px, roofH - p.h); anchors.push({ kind: "roof", x: px, y: roofH - p.h, w: p.w, h: p.h }); } }
  if (care.includes("bird-nest")) s.blit(sp("bird-nest"), x0 + 3, yBody - 4);              // on the cornice, after the roof so it shows
  // the outline on the shadow side: the right edge and the foot of the building
  s.vline(x0 + W, yBody, bodyH + GROUND, "ink"); s.hline(x0, yGround + GROUND, W + 1, "ink");
  s.anchors = anchors;
  return s;
}

// a bay's note count: chalk digits on an ink plate, one pixel of air round them (up to 99; more reads 99)
export function countPlate(n) {
  const t = String(Math.min(99, n)), key = "count|" + t;
  if (!cache.has(key)) { const p = new Sprite(textWidth(t) + 2, FONT_H + 2).rect(0, 0, textWidth(t) + 2, FONT_H + 2, "ink"); text(p, t, 1, 1, "chalk"); cache.set(key, p); }
  return cache.get(key);
}

// ---- the catalogue: everything the kit draws, for the sheet and its test ----------------------------------------------------------
export function catalogue() {
  // row: a row title (the windows are a grid: a row per interior, a column per state)
  const out = [], add = (group, label, s, tag, row) => out.push({ group, label, sprite: s, tag, row });
  for (const id of ids("tile")) for (let v = 0; v < TILE_VARIANTS; v++) add("Tiles", `${id} ${v + 1}`, sprite("tile", id, { variant: v }), { kind: "tile", id });
  for (const id of ids("ground")) add("Ground floors", id, sprite("ground", id, { w: facadeWidth(3), accent: "blue" }), { kind: "ground", id });
  for (const id of ids("front")) add("Fronts", id, sprite("front", id, { w: facadeWidth(3), accent: "red" }), { kind: "front", id });
  for (const id of ids("roofShape")) add("Roof shapes", id, sprite("roofShape", id, { w: facadeWidth(3) }), { kind: "roofShape", id });
  for (const id of ids("roof")) add("Roof parts", id, sprite("roof", id), { kind: "roof", id });
  for (const id of ids("prop")) add("Props", id, sprite("prop", id, { accent: "teal" }), { kind: "prop", id });
  for (const id of DOOR_STATES) add("Doors and plates", `door ${id}`, sprite("door", id), { kind: "door", id });
  for (const lit of [true, false]) add("Doors and plates", `plate${lit ? " lit" : ""}`, sign(lit ? "Kiosk" : "Odoo & Inventory", { accent: lit ? "teal" : "orange", lit }), { kind: "sign", id: lit ? "lit" : "plain" });
  for (const id of INTERIOR_IDS) { for (const st of STATES) add("Windows", st, sprite("interior", id, { state: st, accent: "red" }), { kind: "interior", id, state: st }, id); add("Windows", "figure", sprite("interior", id, { state: "week", accent: "red", figure: true }), { kind: "interior", id, state: "week" }, id); }
  for (const id of ids("care")) add("Care details", id, sprite("care", id, { accent: "blue" }), { kind: "care", id });
  for (const id of ids("feature")) add("Yard features", id, sprite("feature", id, { accent: "red" }), { kind: "feature", id });
  for (const id of ids("litter")) add("Litter", id, sprite("litter", id), { kind: "litter", id });
  for (const id of ids("street")) add("The street", id, sprite("street", id), { kind: "street", id });
  HAIRS.forEach((hair, i) => add("Residents", `${hair} ${COATS[i]}`, residentSprite({ hair, coat: COATS[i], colour: ["#c0504d", "#4f81bd", "#9bbb59", "#8064a2", "#4bacc6", "#f79646"][i] }, "stand", { skin: i % 3 === 2 ? "skinDark" : "skin" }), { kind: "resident", hair, coat: COATS[i] }));
  for (const pose of POSES) add("Resident poses", pose, residentSprite({ hair: "short", coat: "jacket", colour: "#2c4d75" }, pose), { kind: "pose", id: pose });
  for (const [id, poses] of Object.entries(ANIMAL_POSES)) for (const pose of poses) add("Animals", `${id} ${pose}`, sprite("animal", id, { pose }), { kind: "animal", id, pose });
  return out;
}

// a canvas of a sprite, made once per sprite (the scene blits these; image smoothing off keeps the pixels crisp)
const canvases = new WeakMap();
export function toCanvas(s, doc = globalThis.document) {
  let c = canvases.get(s);
  if (!c) { c = doc.createElement("canvas"); c.width = s.w; c.height = s.h; c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(s.data), s.w, s.h), 0, 0); canvases.set(s, c); }
  return c;
}
export { PALETTE, text, textWidth };
