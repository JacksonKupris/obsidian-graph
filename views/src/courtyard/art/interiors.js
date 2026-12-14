// Window interiors: what a window shows says what kind of note it is (a bookshelf for a guide, a filing cabinet for a
// reference...), and its state says how recently the note was touched (model.js AGES):
//   week   lit, curtains open (figure: someone passing)
//   month  lit, curtains half drawn
//   older  dark, the room's shapes just visible
//   year   dark, dusty glass and a cracked pane
// A room is drawn once with a lamp-lit wall; a dark window is the same room with every colour stepped down to the night
// tones, so a note keeps its interior whatever its age.
import { Sprite, ramp, seeded } from "./sprite.js";

export const WIN_W = 12, WIN_H = 15, ROOM_W = 10, ROOM_H = 11;
export const STATES = ["week", "month", "older", "year"];
const LIT = new Set(["week", "month"]);

// the furniture of each room, on an empty 10 x 11 sprite (the wall is added after)
const ROOMS = {
  bookshelf(s) {
    s.box(1, 0, 8, 11, "wood"); s.rect(2, 1, 6, 9, "woodDark");
    const cols = ["red", "blue", "lamp", "teal", "plum", "chalk", "leaf", "rose", "sky", "amber"];
    [[1, 3], [5, 2], [8, 2]].forEach(([y, h], row) => { for (let x = 2; x < 8; x++) { const t = (x * 3 + row * 5) % cols.length, hh = h - ((x + row) % 3 === 0 && h > 2 ? 1 : 0); s.rect(x, y + h - hh, 1, hh, cols[t]); } });
    for (const y of [4, 7, 10]) s.hline(1, y, 8, "sand");
  },
  "filing-cabinet"(s) {
    s.box(2, 2, 6, 9, "metal");
    for (const y of [5, 8]) s.hline(3, y, 4, "slate");
    for (const y of [3, 6, 9]) { s.set(4, y, "chalk"); s.set(5, y, "chalk"); }
    s.rect(3, 0, 4, 2, "chalk"); s.hline(3, 1, 4, "greyLight");                           // papers on top
  },
  "desk-lamp"(s) {
    s.box(0, 7, 10, 2, "wood"); s.vline(1, 9, 2, "woodDark"); s.vline(8, 9, 2, "woodDark");
    s.hline(6, 6, 3, "slate"); s.line(7, 5, 4, 2, "slate"); s.rect(2, 1, 3, 2, "amber"); s.set(2, 1, "lamp");   // base, arm, shade
    s.set(2, 3, "lampLight"); s.set(3, 3, "lampLight"); s.set(2, 4, "lampLight"); s.set(3, 5, "lampLight");     // its light
    s.rect(1, 6, 3, 1, "chalk");                                                           // a page under it
  },
  "meeting-table"(s) {
    [[2, "blue"], [5, "red"], [8, "teal"]].forEach(([x, c]) => { s.ball(x, 3, 1, 1, "skin"); s.set(x - 1, 2, "woodDark"); s.set(x, 2, "woodDark"); s.rect(x - 1, 5, 3, 3, c); s.set(x - 1, 5, ramp(c)[0]); });
    s.box(0, 8, 10, 2, "wood"); s.vline(1, 10, 1, "woodDark"); s.vline(8, 10, 1, "woodDark");
    s.set(3, 7, "chalk"); s.set(6, 7, "chalk");
  },
  "sticky-notes"(s) {
    const cols = ["rose", "tealLight", "leafLight", "chalk", "sky", "rose", "chalk", "tealLight", "leafLight"];
    let i = 0; for (const y of [0, 3, 6]) for (const x of [1, 4, 7]) { const c = cols[i++]; s.rect(x + (i % 2), y, 2, 2, c); s.set(x + (i % 2) + 1, y + 1, ramp(c === "chalk" ? "paper" : c === "rose" ? "red" : c === "sky" ? "blue" : c === "tealLight" ? "teal" : "green")[1]); }
    s.box(0, 9, 10, 2, "wood");
  },
  "gift-box"(s) {
    s.box(2, 5, 7, 5, "red"); s.rect(5, 5, 1, 5, "lampLight"); s.hline(2, 7, 7, "lamp");    // box and ribbon
    s.set(3, 3, "lamp"); s.set(4, 4, "lamp"); s.set(4, 3, "lampLight"); s.set(6, 4, "lamp"); s.set(7, 3, "lamp"); s.set(6, 3, "amber"); s.set(5, 4, "amber");   // the bow
    s.hline(0, 10, 10, "woodDark");
  },
  pinboard(s) {
    s.box(0, 1, 10, 8, "plaster"); s.rect(1, 2, 8, 6, "sandDark");
    for (const [x, y, w, h] of [[1, 2, 3, 3], [5, 2, 3, 2], [4, 5, 3, 3]]) { s.rect(x, y, w, h, "chalk"); s.hline(x, y + h - 1, w, "greyLight"); }
    s.set(2, 2, "red"); s.set(6, 2, "red"); s.set(5, 5, "red");
    s.line(2, 3, 5, 6, "red");
    s.hline(0, 10, 10, "woodDark");
  },
  desk(s) {
    s.box(3, 1, 6, 5, "darkGlass"); s.rect(4, 2, 4, 3, "blue"); s.hline(4, 2, 3, "sky"); s.vline(6, 6, 1, "slate");   // a monitor
    s.box(0, 7, 10, 2, "wood"); s.vline(9, 9, 2, "woodDark");
    s.box(0, 5, 2, 6, "slate");                                                             // the chair back
  },
};
export const INTERIOR_IDS = Object.keys(ROOMS);

// a lit room's colour stepped down to the night tones by its brightness: dark rooms keep their shapes, lose their colour
const lum = p => 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2];
function dim(s) {
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const p = s.get(x, y); if (p[3]) s.set(x, y, lum(p) > 150 ? "slate" : lum(p) > 80 ? "slateDark" : "night"); }
  return s;
}

// one window: frame, room, curtains and the state's marks. accent colours the curtains.
export function windowSprite(interior, state = "week", o = {}) {
  const draw = ROOMS[interior] || ROOMS.desk, lit = LIT.has(state), A = ramp(o.accent || "red");
  const s = new Sprite(WIN_W, WIN_H), room = new Sprite(ROOM_W, ROOM_H);
  // the wall behind: lamp light, brightest toward the top left where the lamp is
  if (lit) { room.rect(0, 0, ROOM_W, ROOM_H, "lamp"); for (let y = 0; y < 5; y++) for (let x = 0; x < 6 - y; x++) room.set(x, y, "lampLight"); room.hline(0, ROOM_H - 1, ROOM_W, "amber"); }
  else room.rect(0, 0, ROOM_W, ROOM_H, "night");
  const things = new Sprite(ROOM_W, ROOM_H); draw(things);
  // someone passing: head and shoulders against the light, to one side so the room still shows
  if (o.figure && lit) { things.rect(6, 3, 2, 2, "woodDark"); things.hline(5, 5, 4, "woodDark"); things.rect(5, 6, 4, 5, "woodDark"); things.set(8, 6, "wood"); }
  room.blit(lit ? things : dim(things), 0, 0);
  s.blit(room, 1, 1);
  // curtains tied back at the sides (week), a blind pulled half down (month), curtains in the dark (older); a year-old
  // window has none left
  const curtain = (x, h) => { for (let y = 0; y < h; y++) s.set(1 + x, 1 + y, lit ? (y % 2 ? A[1] : A[0]) : y % 2 ? "slateDark" : "slate"); };
  if (state === "week") { curtain(0, 9); curtain(ROOM_W - 1, 9); s.set(2, 7, A[2]); s.set(ROOM_W - 1, 7, A[2]); }
  if (state === "month") { s.rect(1, 1, ROOM_W, 5, A[1]); s.hline(1, 1, ROOM_W, A[0]); s.hline(1, 4, ROOM_W, A[0]); s.hline(1, 6, ROOM_W, A[2]); s.set(Math.floor(WIN_W / 2), 7, A[2]); }
  if (state === "older") { curtain(0, ROOM_H); curtain(ROOM_W - 1, ROOM_H); }
  if (state === "year") {
    const r = seeded(hashOf(interior));
    for (let i = 0; i < 14; i++) s.set(1 + Math.floor(r() * ROOM_W), 1 + Math.floor(r() * ROOM_H), r() < 0.6 ? "grey" : "slate");   // dust
    let x = 3 + Math.floor(r() * 4); for (let y = 1; y <= ROOM_H; y++) { s.set(x, y, "greyLight"); if (y % 3 === 0) { x += r() < 0.5 ? 1 : -1; s.set(x, y, "greyLight"); } }   // a crack
    s.set(x + 1, 5, "chalk"); s.set(x - 1, 8, "greyLight");
  }
  // the frame (light top and left) and the sill below it
  const [L, B, S] = ramp("paper");
  s.hline(0, 0, WIN_W, L); s.vline(0, 0, WIN_H - 3, L); s.vline(WIN_W - 1, 0, WIN_H - 3, S); s.hline(0, WIN_H - 3, WIN_W, B);
  s.hline(0, WIN_H - 2, WIN_W, "greyLight"); s.hline(0, WIN_H - 1, WIN_W, "ink");
  return s;
}
const hashOf = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
