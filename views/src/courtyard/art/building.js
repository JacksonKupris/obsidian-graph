// Building parts: one draw function per part id the model can name (model.js PARTS and OFFICE), plus roof shapes, the front
// door, the name plate and the care details. Each is drawn on a transparent sprite and laid over the building's wall by
// the kit's building(), so a part never knows which material it sits on. Sizes are in scene pixels.
import { Sprite, ramp, text, textWidth, seeded } from "./sprite.js";

export const BAY = 18, FLOOR = 20, GROUND = 28, EDGE = 3, BAND = 5;
export const facadeWidth = bays => bays * BAY + 2 * EDGE;

// ---- small shared shapes ---------------------------------------------------------------------------------------------------
// a window pane frame with a sill, drawn around an empty inside
function frame(s, x, y, w, h, r = "paper") {
  const [L, B, S] = ramp(r);
  s.hline(x, y, w, L); s.vline(x, y, h, L); s.hline(x, y + h - 1, w, S); s.vline(x + w - 1, y, h, S);
  return s;
}
const glass = (s, x, y, w, h, lit) => {
  const [L, B, S] = ramp(lit ? "lit" : "glass");
  s.rect(x, y, w, h, B);
  for (let i = 0; i < Math.min(w, h) - 1; i++) s.set(x + 1 + i, y + h - 2 - i, L);   // one diagonal glint, lower left to upper right
  s.hline(x, y, w, S);                                                              // the lintel's shadow on the glass
  return s;
};
// a small lamp on a bracket
const wallLamp = (s, x, y, lit) => { s.set(x, y, "slateDark"); s.set(x + 1, y, "slateDark"); s.rect(x + 1, y + 1, 2, 2, lit ? "lampLight" : "slate"); s.set(x + 2, y + 2, lit ? "lamp" : "slateDark"); return s; };

// ---- ground floors: (w) -> sprite w x GROUND with .doorX, the left edge of the doorway (DOOR_W wide) -----------------------
export const DOOR_W = 10, DOOR_H = 17;
function lobby(w) {
  const s = new Sprite(w, GROUND), dx = Math.floor((w - DOOR_W) / 2);
  s.box(dx - 3, GROUND - 2, DOOR_W + 6, 2, "concrete");                              // the step
  if (w >= 46) for (const x of [5, w - 15]) { glass(s, x + 1, 8, 8, 10, false); frame(s, x, 7, 10, 12); s.hline(x - 1, 19, 12, "greyLight"); s.hline(x - 1, 20, 12, "slate"); }
  s.doorX = dx; return s;
}
function glassFront(w) {
  const s = new Sprite(w, GROUND), gx = 2, gw = w - 4 - DOOR_W - 3, gy = 4, gh = GROUND - 6;
  glass(s, gx + 1, gy + 1, gw - 2, gh - 2, false);
  frame(s, gx, gy, gw, gh, "metal");
  for (let x = gx + 12; x < gx + gw - 6; x += 12) s.vline(x, gy + 1, gh - 2, "slate");     // mullions
  // a kiosk screen standing inside, its display lit
  const kx = gx + 4; s.box(kx, gy + 6, 7, gh - 7, "darkGlass"); s.rect(kx + 1, gy + 7, 5, 6, "tealLight"); s.hline(kx + 1, gy + 9, 5, "teal"); s.set(kx + 2, gy + 11, "chalk"); s.set(kx + 3, gy + 11, "chalk");
  s.hline(gx, gy + gh, gw, "slateDark");
  s.box(w - DOOR_W - 5, GROUND - 2, DOOR_W + 4, 2, "concrete");
  s.doorX = w - DOOR_W - 3; return s;
}
function loadingBay(w) {
  const s = new Sprite(w, GROUND), bw = Math.min(30, w - DOOR_W - 12), bx = 3, by = 6, bh = GROUND - 9;
  // hazard posts either side, then the roller shutter
  for (const x of [bx, bx + bw + 3]) for (let y = by; y < by + bh + 3; y++) s.rect(x, y, 3, 1, ((y + x) >> 1) % 2 ? "ink" : "lamp");
  for (let y = 0; y < bh; y++) s.hline(bx + 3, by + y, bw, y % 3 === 0 ? "greyLight" : y % 3 === 1 ? "grey" : "slate");
  s.hline(bx + 3, by, bw, "slateDark"); s.rect(bx + 3 + Math.floor(bw / 2) - 2, by + bh - 3, 4, 1, "slateDark");   // the handle
  s.box(bx - 1, GROUND - 3, bw + 8, 3, "concrete");                                     // the dock
  s.rect(bx + 4, GROUND - 3, 2, 2, "ink"); s.rect(bx + bw, GROUND - 3, 2, 2, "ink");     // bumpers
  s.doorX = w - DOOR_W - 3; return s;
}
function gateKeypad(w) {
  const s = new Sprite(w, GROUND), gx = 3, gw = Math.min(22, w - DOOR_W - 14), gy = 7, gh = GROUND - 7;
  s.rect(gx, gy, gw, gh, "night");                                                      // the dark drive behind the gate
  for (let x = gx; x < gx + gw; x += 3) { s.vline(x, gy - 1, gh + 1, "grey"); s.set(x, gy - 2, "greyLight"); }
  s.hline(gx, gy + 1, gw, "slate"); s.hline(gx, gy + gh - 4, gw, "slate");
  const dx = w - DOOR_W - 4;
  s.box(dx - 5, 10, 4, 6, "metal"); s.set(dx - 4, 11, "leafLight"); s.set(dx - 3, 13, "slateDark"); s.set(dx - 4, 13, "slateDark"); s.set(dx - 3, 11, "red");   // the keypad
  s.doorX = dx; return s;
}
function mailboxWall(w, o) {
  const s = new Sprite(w, GROUND), A = ramp(o.accent || "blue"), cols = Math.max(2, Math.min(4, Math.floor((w - DOOR_W - 10) / 6))), x0 = 4, y0 = 7;
  for (let j = 0; j < 3; j++) for (let i = 0; i < cols; i++) {
    const x = x0 + i * 6, y = y0 + j * 5;
    s.box(x, y, 6, 5, "metal"); s.hline(x + 1, y + 2, 3, "slateDark");
    if ((i + j) % 3 === 0) s.set(x + 4, y + 1, A[1]);                                    // a flag up: post waiting
  }
  s.doorX = w - DOOR_W - 4; return s;
}
function gardenDoor(w, o) {
  const s = new Sprite(w, GROUND), dx = Math.floor((w - DOOR_W) / 2);
  // climbing plant up the left of the door, over the top
  const r = seeded(5);
  for (let y = 4; y < GROUND - 2; y++) { s.set(dx - 2, y, y % 3 ? "leaf" : "leafDark"); if (r() < 0.5) s.set(dx - 3, y, "leafLight"); }
  for (let x = dx - 2; x < dx + DOOR_W + 2; x++) { s.set(x, GROUND - DOOR_H - 3, x % 3 ? "leaf" : "leafLight"); if (x % 4 === 0) s.set(x, GROUND - DOOR_H - 2, "rose"); }
  for (const px of [dx - 9, dx + DOOR_W + 3]) pot(s, px, GROUND - 7, o.accent);
  s.box(dx - 2, GROUND - 2, DOOR_W + 4, 2, "plaster");
  s.doorX = dx; return s;
}
function pot(s, x, y, acc) {
  s.ball(x + 3, y + 1, 3, 2, "leaf"); s.set(x + 2, y, ramp(acc || "red")[0]); s.set(x + 4, y + 1, "lampLight");
  s.box(x + 1, y + 3, 5, 4, "roof");
  s.hline(x, y + 3, 7, "brickLight");
}
export const GROUNDS = { lobby, "glass-front": glassFront, "loading-bay": loadingBay, "gate-keypad": gateKeypad, "mailbox-wall": mailboxWall, "garden-door": gardenDoor };

// ---- the front door, by the map: lit (the map is up to date), dark (out of date), plain (no map) ---------------------------
export function door(state = "plain") {
  const s = new Sprite(DOOR_W, DOOR_H), lit = state === "lit";
  s.rect(0, 0, DOOR_W, DOOR_H, "woodDark");
  s.box(1, 1, 4, DOOR_H - 1, "wood"); s.box(5, 1, 4, DOOR_H - 1, "wood");
  if (state !== "plain") for (const x of [2, 6]) { s.rect(x, 3, 2, 6, lit ? "lamp" : "night"); s.set(x, 3, lit ? "lampLight" : "slateDark"); }
  else for (const x of [2, 6]) { s.rect(x, 3, 2, 5, "woodDark"); s.rect(x, 10, 2, 4, "woodDark"); }
  s.set(4, 10, "lamp"); s.set(5, 10, "lamp");                                            // handles
  s.vline(DOOR_W - 1, 0, DOOR_H, "ink");
  return s;
}
// the name plate over the door: the building's name on a plate in its accent; lit plates get two lamps
export function sign(name, o = {}) {
  const label = String(name || "").toUpperCase(), max = o.max || 60, fits = s => textWidth(s) <= max - 6;
  // too long: the name before an "&" ("ODOO & INVENTORY" reads ODOO); else the first word and the others' initials
  // ("KIOSK S.", so it is never mistaken for KIOSK); else the first word cut, with a full stop
  let t = label;
  if (!fits(t)) {
    const words = label.split(/\s+/), before = label.split(" & ")[0].trim(), initials = words.length > 1 ? `${words[0]} ${words.slice(1).filter(w => /^[A-Z0-9]/.test(w)).map(w => w[0]).join("")}.` : "";
    t = [label.includes(" & ") ? before : "", initials].find(s => s && fits(s)) || "";
    if (!t) { t = words[0]; while (t.length > 1 && !fits(t + ".")) t = t.slice(0, -1); t += "."; }
  }
  const w = textWidth(t) + 6, s = new Sprite(w + 1, 10), A = ramp(o.accent || "blue");
  s.box(0, 1, w, 8, A);
  s.hline(1, 2, w - 2, A[0]);
  text(s, t, 3, 3, A[1] === "lamp" || A[1] === "amber" ? "ink" : "chalk");
  s.vline(w, 2, 7, "ink"); s.hline(1, 9, w, "ink");
  if (o.lit) { s.set(1, 0, "lampLight"); s.set(w - 2, 0, "lampLight"); }
  return s;
}

// ---- the front: a canopy over the ground floor -------------------------------------------------------------------------------
function canopy(w, o) {
  const cw = w - 4, s = new Sprite(cw, 10), A = ramp(o.accent || "red");
  s.hline(0, 0, cw, "slateDark");
  for (let y = 1; y < 7; y++) for (let x = 0; x < cw; x++) { const stripe = Math.floor(x / 3) % 2; s.set(x, y, stripe ? (y < 3 ? "chalk" : "greyLight") : y < 3 ? A[0] : A[1]); }
  for (let x = 0; x < cw; x++) { const k = x % 6; if (k > 0 && k < 5) s.set(x, 7, Math.floor(x / 3) % 2 ? "greyLight" : A[1]); if (k > 1 && k < 4) s.set(x, 8, Math.floor(x / 3) % 2 ? "grey" : A[2]); }   // scallops
  s.vline(cw - 1, 1, 7, A[2]);
  return s;
}
export const FRONTS = { canopy };

// ---- roof shapes: (w) -> sprite w wide, its bottom row resting on the top of the wall ------------------------------------------
function flat(w) { const s = new Sprite(w, 4); s.box(0, 0, w, 3, "concrete"); s.hline(0, 3, w, "ink"); return s; }
function gable(w) {
  const h = Math.min(14, Math.max(8, Math.round(w / 6))), s = new Sprite(w + 4, h + 1);
  for (let y = 0; y < h; y++) {
    const inset = h - 1 - y, x0 = inset, x1 = w + 3 - inset;
    for (let x = x0; x <= x1; x++) { const row = Math.floor(y / 3), off = row % 2 ? 2 : 0, t = (x + off) % 4;
      s.set(x, y, y % 3 === 2 ? "brickDark" : t === 3 ? "brickDark" : y % 3 === 0 && t < 3 ? "brickLight" : "brick"); }
    s.set(x0, y, "brickLight"); s.set(x1, y, "brickDark");
  }
  s.hline(h - 1, 0, w + 6 - 2 * h, "slate");                                             // the ridge cap
  s.hline(0, h, w + 4, "ink");
  return s;
}
function sawtooth(w) {
  const h = 10, s = new Sprite(w, h + 1), tooth = 14;
  for (let x0 = 0; x0 < w; x0 += tooth) for (let i = 0; i < tooth && x0 + i < w; i++) {
    const top = Math.round(i * (h - 1) / (tooth - 1));
    for (let y = top; y < h; y++) s.set(x0 + i, y, i < 3 ? (y < h - 1 ? "sky" : "blue") : y === top ? "greyLight" : y > h - 3 ? "slate" : "grey");
    if (i === 3) for (let y = 0; y < h; y++) s.set(x0 + i, y, "slateDark");
  }
  for (let x0 = 0; x0 < w; x0 += tooth) for (let y = 0; y < h; y++) { s.set(x0, y, y < 2 ? "chalk" : "sky"); s.set(x0 + 1, y, "blue"); s.set(x0 + 2, y, "blueDark"); }
  s.hline(0, h, w, "ink");
  return s;
}
function mansard(w) {
  const h = 13, s = new Sprite(w + 2, h + 2);
  for (let y = 0; y < h; y++) { const inset = Math.max(0, 4 - Math.floor(y / 3)); for (let x = inset; x < w + 2 - inset; x++) s.set(x, y, y === 0 ? "greyLight" : (x + (y >> 1)) % 5 === 0 ? "slateDark" : x === inset ? "grey" : "slate"); }
  s.box(0, h, w + 2, 2, "metal");                                                          // the cornice
  for (let x = 8; x + 9 < w; x += BAY) {                                                    // dormers, one every bay or so
    s.box(x, 3, 8, 9, "paper"); s.rect(x + 2, 5, 4, 6, "night"); s.set(x + 2, 5, "slate");
    s.line(x - 1, 3, x + 3, 0, "brickDark"); s.line(x + 4, 0, x + 8, 3, "brickDark"); s.hline(x + 1, 2, 6, "brick"); s.hline(x + 2, 1, 4, "brickLight");
  }
  return s;
}
export const ROOF_SHAPES = { flat, gable, sawtooth, mansard };

// ---- roof parts: fixed-size sprites standing on the roof ----------------------------------------------------------------------
function radioMast() {
  const s = new Sprite(11, 32);
  for (let y = 4; y < 29; y++) { const half = 1 + Math.floor((y - 4) / 9); s.set(5 - half, y, "slate"); s.set(5 + half, y, "slateDark"); }
  for (let y = 6; y < 28; y += 4) { const half = 1 + Math.floor((y - 4) / 9); s.line(5 - half, y, 5 + half, y + 3, "grey"); s.line(5 + half, y, 5 - half, y + 3, "slate"); }
  s.vline(5, 1, 4, "grey"); s.rect(4, 0, 3, 2, "red"); s.set(4, 0, "rose");               // the warning light
  s.box(1, 29, 9, 3, "concrete");
  return s.outline();
}
function rooftopUnits() {
  const s = new Sprite(28, 13);
  for (const [x, w] of [[0, 14], [16, 10]]) {
    s.box(x, 3, w, 9, "metal");
    const cx = x + Math.floor(w / 2), r = Math.min(3, Math.floor((w - 4) / 2));
    s.ellipse(cx, 7, r, r - 1, "slateDark"); s.set(cx - 1, 6, "grey"); s.set(cx + 1, 8, "grey"); s.set(cx, 7, "greyLight");
    s.hline(x + 1, 2, w - 2, "greyLight");
  }
  s.rect(14, 8, 2, 2, "slate");                                                              // a duct between them
  s.vline(4, 0, 3, "slate"); s.set(4, 0, "greyLight");
  return s.outline();
}
function satelliteDish() {
  const s = new Sprite(15, 15);
  for (let y = 0; y < 10; y++) { const half = Math.round(Math.sqrt(Math.max(0, 25 - (y - 4.5) ** 2))); for (let x = 7 - half; x <= 7 - half + Math.max(1, Math.round(half * 0.7)); x++) s.set(x, y, x === 7 - half ? "greyLight" : y > 6 ? "grey" : "chalk"); }
  s.line(5, 5, 10, 2, "slate"); s.set(11, 2, "slateDark");                                   // the feed arm
  s.vline(6, 9, 4, "slate"); s.box(3, 13, 7, 2, "concrete");
  return s.outline();
}
function antenna() {
  const s = new Sprite(15, 22);
  s.vline(7, 2, 18, "slate");
  for (let i = 0; i < 4; i++) { const y = 3 + i * 4, half = 6 - i; s.hline(7 - half, y, half * 2 + 1, i % 2 ? "grey" : "greyLight"); s.set(7 - half, y + 1, "slateDark"); }
  s.box(4, 20, 7, 2, "concrete");
  return s.outline();
}
function roofGarden() {
  const s = new Sprite(30, 12);
  for (const [x, w] of [[0, 13], [16, 13]]) { s.box(x, 7, w, 5, "wood"); s.hline(x, 7, w, "sand"); }
  s.ball(4, 5, 4, 3, "leaf"); s.ball(10, 4, 3, 3, "leaf"); s.ball(20, 5, 4, 3, "leaf"); s.ball(26, 5, 3, 2, "green");
  for (const [x, y, c] of [[3, 3, "rose"], [9, 2, "lampLight"], [21, 3, "rose"], [26, 4, "chalk"]]) s.set(x, y, c);
  return s.outline();
}
function chimney() {
  const s = new Sprite(10, 14);
  s.box(1, 3, 7, 11, "brick"); s.hline(1, 6, 7, "brickDark"); s.hline(1, 10, 7, "brickDark");
  s.box(0, 1, 9, 3, "concrete"); s.rect(2, 0, 2, 1, "slateDark"); s.rect(5, 0, 2, 1, "slateDark");   // the cap and two pots
  return s.outline();
}
export const ROOF_PARTS = { "radio-mast": radioMast, "rooftop-units": rooftopUnits, "satellite-dish": satelliteDish, antenna, "roof-garden": roofGarden, "flat-roof": chimney };

// ---- props: small parts on the wall or in front of it. PLACE says where the kit puts each ------------------------------------
function serverLights() {
  const s = new Sprite(16, 9);
  s.rect(0, 0, 16, 9, "slate"); s.rect(1, 1, 14, 7, "night");
  for (let x = 2; x < 14; x += 4) { s.rect(x, 2, 3, 5, "slateDark"); for (let y = 2; y < 7; y += 2) s.set(x + ((x + y) % 3), y, ["leafLight", "tealLight", "red", "leafLight"][(x + y) % 4]); }
  s.hline(0, 0, 16, "greyLight"); s.vline(15, 0, 9, "ink");
  return s;
}
function chartPosters() {
  const s = new Sprite(20, 13);
  s.box(0, 0, 9, 12, "paper"); [[2, 7], [4, 4], [6, 2]].forEach(([x, top]) => s.rect(x, top + 1, 2, 10 - top - 1, x === 6 ? "teal" : "blue"));
  s.box(11, 1, 9, 11, "paper"); s.line(12, 9, 14, 6, "red"); s.line(14, 6, 16, 7, "red"); s.line(16, 7, 18, 3, "red");
  s.set(4, 0, "red"); s.set(15, 1, "blue");                                                  // pins
  return s.outline();
}
function camera() {
  const s = new Sprite(10, 7);
  s.vline(0, 0, 4, "slate"); s.hline(0, 3, 3, "slate");
  s.box(2, 1, 7, 4, "paper"); s.rect(8, 2, 1, 2, "slateDark"); s.set(3, 2, "red");
  return s.outline();
}
function crates() {
  const s = new Sprite(18, 14), crate = (x, y, w, h) => { s.box(x, y, w, h, "wood"); s.line(x + 1, y + 1, x + w - 2, y + h - 2, "woodDark"); s.hline(x, y + Math.floor(h / 2), w, "sand"); };
  crate(0, 6, 9, 8); crate(9, 6, 8, 8); crate(4, 0, 8, 6);
  return s.outline();
}
function wallMap() {
  const s = new Sprite(17, 12);
  s.box(0, 0, 16, 11, "wood"); s.rect(1, 1, 14, 9, "sky");
  for (const [x, y, w, h] of [[2, 2, 5, 4], [8, 4, 6, 5], [3, 7, 3, 2]]) s.rect(x, y, w, h, "leafLight");
  s.line(4, 4, 10, 6, "red"); s.line(10, 6, 12, 8, "red"); s.set(4, 3, "ink"); s.set(12, 8, "ink");
  return s.outline();
}
function clock(_w, o) {
  const s = new Sprite(12, 12), A = ramp(o.accent || "blue");
  s.ellipse(5, 5, 5, 5, A[1]); s.ellipse(5, 5, 4, 4, "chalk"); s.set(2, 3, A[0]); s.set(3, 2, A[0]);
  s.vline(5, 2, 4, "ink"); s.hline(5, 5, 3, "ink");
  for (const [x, y] of [[5, 1], [9, 5], [5, 9], [1, 5]]) s.set(x, y, "grey");
  return s.outline();
}
function cables() {
  const s = new Sprite(26, 11);
  for (const [dy, c] of [[0, "ink"], [2, "slateDark"], [3, "red"]]) for (let x = 0; x < 26; x++) { const sag = Math.round(5 * Math.sin(Math.PI * x / 25)); s.set(x, dy + sag, c); }
  s.box(0, 0, 2, 5, "metal"); s.box(24, 0, 2, 5, "metal");
  return s;
}
function flowerPots(_w, o) {
  const s = new Sprite(20, 10), A = ramp(o.accent || "red");
  [[0, "rose"], [7, "lampLight"], [14, A[0]]].forEach(([x, f]) => { s.ball(x + 3, 2, 3, 2, "leaf"); s.set(x + 2, 1, f); s.set(x + 4, 2, f); s.box(x + 1, 4, 5, 6, "roof"); s.hline(x, 4, 7, "brickLight"); });
  return s.outline();
}
function bookstand() {
  const s = new Sprite(14, 13);
  s.box(0, 4, 13, 7, "wood"); s.rect(1, 5, 11, 5, "woodDark");
  [["red", 4], ["blue", 5], ["lamp", 4], ["teal", 5], ["plum", 4], ["chalk", 5], ["leaf", 4], ["red", 5], ["blue", 4]].forEach(([c, h], i) => { s.rect(2 + i, 10 - h, 1, h, c); });
  s.vline(1, 11, 2, "woodDark"); s.vline(11, 11, 2, "woodDark");
  s.hline(0, 3, 13, "sand");
  return s.outline();
}
function pottedPlant() {
  const s = new Sprite(10, 15);
  s.ball(4, 4, 4, 4, "leaf"); s.ball(3, 7, 3, 2, "leaf"); s.set(2, 2, "leafLight"); s.set(3, 1, "leafLight");
  s.vline(4, 8, 2, "woodDark"); s.box(1, 10, 7, 5, "concrete");
  return s.outline();
}
function screens() {
  const s = new Sprite(13, 10);
  s.box(0, 0, 12, 8, "darkGlass"); s.rect(1, 1, 10, 6, "blue");
  s.hline(2, 2, 4, "sky"); s.rect(2, 4, 2, 2, "tealLight"); s.rect(5, 3, 2, 3, "tealLight"); s.rect(8, 2, 2, 4, "lamp");
  s.vline(5, 8, 2, "slate"); s.vline(6, 8, 2, "slateDark");
  return s.outline();
}
function forklift() {
  const s = new Sprite(20, 15);
  s.vline(16, 0, 13, "slate"); s.vline(17, 0, 13, "slateDark"); s.hline(16, 12, 4, "slateDark"); s.hline(16, 13, 4, "ink");   // mast and forks
  s.box(2, 6, 13, 6, "yellow"); s.hline(3, 7, 4, "lampLight");
  s.vline(4, 1, 6, "slateDark"); s.vline(12, 1, 6, "slateDark"); s.hline(4, 1, 9, "slateDark");     // the cage
  s.box(7, 3, 3, 3, "skin"); s.set(7, 3, "woodDark"); s.set(8, 3, "woodDark");             // a driver
  for (const x of [4, 12]) { s.ellipse(x, 12, 2, 2, "ink"); s.set(x, 12, "grey"); }
  return s.outline();
}
export const PROPS = { "server-lights": serverLights, "chart-posters": chartPosters, camera, crates, "wall-map": wallMap, clock, cables, "flower-pots": flowerPots, bookstand, "potted-plant": pottedPlant, screens, forklift };
// where a prop goes: wall (between first-floor windows), ground (standing in front), basement (at the foot of the wall), eaves (under the roof)
export const PLACE = { "server-lights": "basement", crates: "ground", "flower-pots": "ground", bookstand: "ground", "potted-plant": "ground", forklift: "ground", cables: "eaves", camera: "eaves" };

// ---- care details: what a well kept or neglected building shows ---------------------------------------------------------------
function balcony() {
  const s = new Sprite(18, 9);
  s.box(0, 7, 18, 2, "concrete");
  s.hline(0, 0, 18, "greyLight"); for (let x = 0; x < 18; x += 2) s.vline(x, 1, 6, x % 4 ? "grey" : "slate");
  s.ball(14, 4, 2, 2, "leaf"); s.set(13, 3, "rose");
  return s.outline();
}
function flowerBox(_w, o) {
  const s = new Sprite(14, 6), A = ramp(o.accent || "red");
  for (let x = 1; x < 13; x += 2) { s.set(x, 1, x % 4 === 1 ? "rose" : "lampLight"); s.set(x, 2, "leaf"); s.set(x + 1, 2, "leafDark"); s.set(x + 1, 1, "leafLight"); }
  s.box(0, 3, 14, 3, A);
  return s.outline();
}
// a washing line strung between two windows, low enough to hang in the gap under a row of sills
function laundryLine() {
  const s = new Sprite(30, 7);
  for (let x = 0; x < 30; x++) s.set(x, Math.round(Math.sin(Math.PI * x / 29)), "slate");
  const hang = (x, w, h, r) => { const top = 1 + Math.round(Math.sin(Math.PI * (x + w / 2) / 29)); s.box(x, top, w, h, r); };
  hang(3, 5, 4, "blue"); s.set(3, 5, "blueDark"); s.set(7, 5, "blueDark");                    // a shirt, its sleeves
  hang(10, 3, 5, "red"); hang(15, 5, 3, "paper"); hang(22, 3, 4, "green"); s.set(23, 4, "leafLight");
  return s.outline();
}
function birdNest() {
  const s = new Sprite(9, 6);
  s.ellipse(4, 4, 4, 1, "wood"); s.hline(0, 3, 9, "woodDark"); s.set(1, 2, "wood"); s.set(7, 2, "woodDark");
  s.rect(3, 1, 2, 2, "slate"); s.set(3, 1, "grey"); s.set(5, 1, "amber");                  // a bird's head and beak
  return s.outline();
}
// a long strip of render come away down the wall, showing the grey under-layer: it fits the gap between two windows
function peelingPlaster() {
  const s = new Sprite(6, 16), r = seeded(3);
  for (let y = 0; y < 15; y++) { const w = 2 + Math.round(2 * Math.sin(Math.PI * y / 14) + r()), x0 = Math.max(0, Math.floor((5 - w) / 2 + (r() - 0.5))); for (let x = x0; x < Math.min(5, x0 + w); x++) s.set(x, y, (x + y) % 5 === 0 ? "slate" : "grey"); }
  s.outline("chalk");                                                                        // the curled, lit edge of the render
  for (const [x, y] of [[1, 4], [2, 9], [1, 12]]) s.set(x, y, "slateDark");                   // holes in the under-layer
  return s;
}
function boardedWindow() {
  const s = new Sprite(14, 15);
  s.rect(1, 1, 12, 13, "night");
  for (const [y0, y1] of [[2, 5], [7, 8], [12, 10]]) { s.line(0, y0, 13, y1, "wood"); s.line(0, y0 + 1, 13, y1 + 1, "woodDark"); s.set(1, y0, "sand"); s.set(12, y1, "ink"); }
  return s;
}
function drippingGutter() {
  const s = new Sprite(7, 24);
  s.box(0, 0, 7, 3, "metal"); s.vline(5, 3, 4, "grey"); s.vline(6, 3, 4, "slateDark");       // the gutter and a broken stub of pipe
  for (let y = 7; y < 22; y++) { s.set(5, y, y % 3 ? "slate" : "slateDark"); if (y > 12) s.set(4, y, "slate"); }   // the stain it leaves
  s.set(5, 9, "sky"); s.set(5, 14, "sky"); s.set(5, 15, "blue"); s.set(5, 21, "sky");          // drips
  return s;
}
function graffiti() {
  const s = new Sprite(24, 11);
  const stroke = (pts, c) => { for (let i = 1; i < pts.length; i++) s.line(...pts[i - 1], ...pts[i], c); };
  stroke([[1, 8], [3, 2], [5, 8], [7, 3], [9, 8]], "red");
  stroke([[11, 2], [11, 8], [15, 8], [15, 5], [12, 5]], "plum");
  stroke([[17, 8], [19, 2], [22, 6], [18, 6]], "teal");
  s.outline();
  s.set(23, 9, "red"); s.set(22, 10, "red");                                                  // a drip of paint
  return s;
}
export const CARE = { balcony, "flower-box": flowerBox, "laundry-line": laundryLine, "bird-nest": birdNest, "peeling-plaster": peelingPlaster, "boarded-window": boardedWindow, "dripping-gutter": drippingGutter, graffiti };
// one look per care step, low to high: what each step adds to the building (the model's careStep is 0..CARE_STEPS-1)
export const CARE_LOOKS = [
  ["boarded-window", "graffiti", "peeling-plaster", "dripping-gutter"],
  ["peeling-plaster", "dripping-gutter"],
  [],
  ["flower-box", "balcony"],
  ["flower-box", "balcony", "laundry-line", "bird-nest"],
];
