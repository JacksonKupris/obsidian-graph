// The yard: features (a note that joins several buildings, model.js FEATURES, smallest to biggest) and litter (one sprite
// per problem, model.js LITTER). Every litter sprite has its own outline shape as well as its own colours, so litter can
// be told apart without colour (the sheet test compares their silhouettes).
import { Sprite, ramp } from "./sprite.js";

// ---- features ---------------------------------------------------------------------------------------------------------------
function bench() {
  const s = new Sprite(20, 11);
  s.box(0, 0, 19, 3, "wood"); s.hline(0, 1, 19, "woodDark");                               // back rest
  s.vline(2, 3, 3, "slateDark"); s.vline(16, 3, 3, "slateDark");
  s.box(0, 5, 19, 3, "wood"); s.hline(1, 5, 17, "sand");                                    // seat
  s.vline(2, 8, 3, "slateDark"); s.vline(16, 8, 3, "slateDark"); s.vline(3, 8, 3, "slate");
  return s.outline();
}
function tree() {
  const s = new Sprite(26, 36);
  s.rect(11, 22, 4, 13, "wood"); s.vline(11, 22, 13, "sand"); s.vline(14, 22, 13, "woodDark");   // trunk, lit on the left
  s.line(13, 25, 18, 20, "woodDark"); s.line(12, 26, 8, 21, "wood");                        // two branches
  s.ball(12, 14, 11, 9, "leaf"); s.ball(7, 11, 6, 6, "leaf"); s.ball(17, 9, 6, 6, "leaf"); s.ball(12, 6, 6, 5, "leaf");
  for (const [x, y] of [[5, 7], [9, 4], [11, 3], [6, 12], [14, 6]]) s.set(x, y, "leafLight");
  for (const [x, y] of [[19, 15], [17, 19], [13, 21], [21, 12]]) s.set(x, y, "leafDark");
  s.rect(9, 34, 8, 1, "woodDark");                                                          // roots
  return s.outline();
}
function fountain() {
  const s = new Sprite(32, 22);
  s.ellipse(15, 16, 15, 5, "grey"); s.ellipse(15, 15, 14, 4, "greyLight");              // basin rim
  s.ellipse(15, 15, 12, 3, "blue"); s.hline(7, 14, 8, "sky");                               // water
  s.box(13, 7, 5, 9, "concrete"); s.ellipse(15, 7, 4, 1, "greyLight");                      // column and bowl
  for (const [x, y] of [[15, 1], [14, 2], [16, 2], [12, 3], [18, 3], [11, 5], [19, 5], [10, 8], [20, 8], [9, 11], [21, 11]]) s.set(x, y, y < 4 ? "chalk" : "sky");   // the spray
  s.set(15, 0, "chalk");
  return s.outline();
}
function stall(_w, o) {
  const s = new Sprite(28, 30), A = ramp(o.accent || "red");
  for (let y = 0; y < 7; y++) for (let x = 0; x < 28; x++) s.set(x, y + 2, Math.floor(x / 4) % 2 ? (y < 3 ? "chalk" : "greyLight") : A[y < 3 ? 0 : 1]);   // striped roof
  for (let x = 0; x < 28; x++) if (x % 4 !== 3) s.set(x, 9, Math.floor(x / 4) % 2 ? "grey" : A[2]);
  s.hline(1, 1, 26, A[2]); s.hline(3, 0, 22, A[1]);
  s.vline(1, 10, 10, "wood"); s.vline(26, 10, 10, "woodDark");                              // posts
  s.box(0, 19, 27, 10, "wood"); s.hline(1, 22, 25, "woodDark"); s.hline(1, 25, 25, "woodDark");   // counter
  [[4, "red"], [8, "lamp"], [12, "leafLight"], [17, "amber"], [21, "red"]].forEach(([x, c]) => { s.ball(x, 17, 2, 1, c); });   // goods on the counter
  return s.outline();
}
function noticeBoard() {
  const s = new Sprite(22, 26);
  s.vline(3, 14, 12, "wood"); s.vline(17, 14, 12, "woodDark");
  s.line(0, 3, 10, 0, "brickLight"); s.line(10, 0, 20, 3, "brickDark"); s.hline(1, 3, 19, "brick");   // a little roof
  s.box(1, 4, 19, 13, "wood"); s.rect(2, 5, 17, 11, "sand");
  for (const [x, y, w, h] of [[3, 6, 4, 5], [8, 7, 5, 4], [14, 6, 4, 6], [4, 12, 5, 3], [11, 12, 3, 3]]) { s.rect(x, y, w, h, "chalk"); s.hline(x, y + h - 1, w, "greyLight"); s.set(x + 1, y, "red"); }
  return s.outline();
}
function bandstand(_w, o) {
  const s = new Sprite(42, 38), A = ramp(o.accent || "teal");
  // the roof: a shallow cone with a finial
  for (let y = 0; y < 12; y++) { const half = 2 + Math.round(y * 1.6); for (let x = 20 - half; x <= 20 + half; x++) s.set(x, y + 3, x < 20 - half + 2 ? A[0] : x > 20 + half - 2 ? A[2] : (x + y) % 6 === 0 ? A[2] : A[1]); }
  s.vline(20, 0, 3, "lamp"); s.set(20, 0, "lampLight");
  s.hline(1, 15, 39, "chalk"); s.hline(1, 16, 39, "greyLight");                             // the eave
  for (const x of [3, 12, 20, 28, 37]) { s.vline(x, 17, 13, "chalk"); s.vline(x + 1, 17, 13, "greyLight"); }   // columns
  for (let x = 3; x < 38; x += 2) s.set(x, 26, "greyLight"); s.hline(3, 25, 35, "chalk");   // the rail
  s.box(0, 30, 41, 5, "concrete"); s.hline(1, 31, 39, "greyLight"); s.box(6, 35, 29, 3, "concrete");   // the platform and step
  return s.outline();
}
export const FEATURE_ART = { bench, tree, fountain, stall, "notice-board": noticeBoard, bandstand };

// ---- the street: what belongs to the yard itself, not to a note ------------------------------------------------------------------
// a lamp post: its head is LAMP_HEAD from the sprite's top left, where the light pool is centred at night
export const LAMP_HEAD = { x: 4, y: 3 };
function lampPost() {
  const s = new Sprite(9, 34);
  s.hline(1, 1, 7, "slateDark"); s.hline(2, 0, 5, "slate");                                  // the cap
  s.rect(2, 2, 5, 4, "lamp"); s.set(3, 3, "lampLight"); s.set(4, 3, "lampLight"); s.vline(6, 2, 4, "amber");   // the glass
  s.hline(1, 6, 7, "slateDark");
  s.vline(4, 7, 24, "slate"); s.vline(3, 7, 24, "grey");                                     // the post, lit on the left
  s.rect(2, 31, 5, 2, "slateDark"); s.hline(2, 31, 4, "slate");                               // the foot
  return s.outline();
}
function pumpkin() {
  const s = new Sprite(9, 8);
  s.ball(4, 4, 4, 3, "orange"); s.vline(2, 2, 4, "sandDark"); s.vline(6, 2, 4, "sandDark");
  s.rect(4, 0, 1, 2, "leafDark"); s.set(5, 0, "leaf");
  return s.outline();
}
function leafPile() {
  const s = new Sprite(14, 5);
  for (let x = 0; x < 14; x++) { const h = Math.round(4 - Math.abs(x - 6.5) * 0.55); for (let y = 5 - h; y < 5; y++) s.set(x, y, (x * 7 + y * 3) % 5 === 0 ? "brickLight" : (x + y) % 3 ? "amber" : "sandDark"); }
  return s;
}
export const STREET_ART = { "lamp-post": lampPost, pumpkin, "leaf-pile": leafPile };

// ---- litter: one per problem, each its own shape ------------------------------------------------------------------------------
// Shapes, so they are told apart without colour: a ball, a long strip, a diagonal, a leaning sheet, a post, a fan of
// threads, a pair, a box with open flaps, a tall sheet, a low wide heap.
// crumpled paper (nothing links to the note): a round ball of paper with creases
function crumpledPaper() {
  const s = new Sprite(10, 10);
  s.ball(4, 4, 4, 4, "paper"); s.set(2, 1, "chalk"); s.set(3, 2, "chalk");
  s.line(2, 4, 4, 6, "grey"); s.line(5, 2, 6, 5, "grey"); s.set(4, 3, "slate");               // creases
  return s.outline();
}
// a torn ticket (the note links nowhere): a long thin strip, its right end torn in a zigzag
function tornTicket() {
  const s = new Sprite(15, 4);
  s.rect(0, 0, 13, 3, "amber"); s.hline(0, 0, 13, "lamp"); s.hline(0, 2, 13, "sandDark");
  s.vline(3, 0, 3, "chalk");                                                                  // the perforation
  for (let y = 0; y < 3; y++) s.set(13, y, y === 1 ? "amber" : "lamp");
  s.clear(12, 1); s.set(14, 1, "sandDark");
  return s.outline();
}
// a broken bottle (a broken link): a bottle lying on a slant, its neck snapped off, shards beside it
function brokenBottle() {
  const s = new Sprite(14, 11);
  for (let i = 0; i < 8; i++) { const x = 1 + i, y = 8 - i; s.rect(x, y - 1, 2, 3, "teal"); s.set(x, y - 1, "tealLight"); s.set(x + 1, y + 1, "tealDark"); }
  s.set(10, 0, "tealLight"); s.set(11, 1, "teal");                                             // the jagged neck
  s.set(12, 5, "tealLight"); s.set(13, 7, "teal"); s.set(10, 8, "tealLight");                  // shards
  return s.outline();
}
// a loose flyer (mentioned, not linked): a sheet caught by the wind, leaning hard over, one corner folded back
function looseFlyer() {
  const s = new Sprite(14, 9);
  for (let y = 0; y < 8; y++) s.hline(7 - y, y, 6, y < 2 ? "chalk" : "lampLight");
  s.hline(6, 3, 3, "amber"); s.hline(4, 5, 3, "amber");                                        // print
  s.set(12, 0, "amber"); s.set(12, 1, "sandDark"); s.clear(11, 0);                             // the folded corner
  return s.outline();
}
// a lost sign (not on its map): a signpost, its arrow pointing off the map
function lostSign() {
  const s = new Sprite(10, 14);
  s.vline(3, 4, 10, "wood"); s.vline(4, 4, 10, "woodDark");
  s.box(0, 1, 7, 4, "sky"); s.set(7, 2, "blue"); s.set(7, 3, "blue"); s.set(8, 2, "blueDark");
  s.hline(1, 3, 4, "blueDark"); s.set(5, 1, "blueDark");
  return s.outline();
}
// a cobweb (not touched in a long time): fine threads fanning from a corner
function cobweb() {
  const s = new Sprite(11, 11);
  for (const [x, y] of [[10, 0], [10, 5], [10, 10], [5, 10], [0, 10]]) s.line(0, 0, x, y, "greyLight");
  for (const r of [3, 6, 9]) for (let a = 0; a <= 10; a++) { const t = (a / 10) * Math.PI / 2; s.set(Math.round(r * Math.cos(t)), Math.round(r * Math.sin(t)), "chalk"); }
  s.set(5, 4, "ink"); s.set(6, 5, "ink");                                                       // the spider
  return s;
}
// two identical bins (a duplicate): twins side by side
function twinBins() {
  const s = new Sprite(17, 12);
  for (const x of [0, 9]) { s.box(x, 3, 6, 9, "green"); s.vline(x + 2, 5, 5, "leafDark"); s.box(x, 1, 7, 2, "leaf"); s.hline(x + 2, 0, 3, "leafDark"); }
  return s.outline();
}
// an unlabelled box (no tags): a cardboard box, flaps open in a V, no label on it
function unlabelledBox() {
  const s = new Sprite(14, 12);
  s.box(2, 5, 9, 7, "plaster"); s.hline(3, 7, 7, "sandDark");
  s.line(0, 1, 2, 5, "sandLight"); s.line(1, 1, 3, 5, "sand"); s.line(12, 1, 10, 5, "sand"); s.line(11, 1, 9, 5, "sandDark");   // flaps
  return s.outline();
}
// a pinned paper (an Inbox note on the board): a tall narrow sheet with a pin at its top
function pinnedPaper() {
  const s = new Sprite(7, 13);
  s.box(0, 2, 5, 10, "paper"); for (const y of [4, 6, 8, 10]) s.hline(1, y, 3, "grey");
  s.rect(2, 0, 2, 2, "red"); s.set(2, 0, "rose");
  return s.outline();
}
// anything else the analysis reports: a low, wide heap of mixed rubbish
function heap() {
  const s = new Sprite(18, 6);
  for (let y = 0; y < 5; y++) { const half = 2 + y * 2; for (let x = 8 - half; x <= 8 + half; x++) s.set(x, y, (x * 3 + y) % 5 === 0 ? "grey" : (x + y) % 4 === 0 ? "amber" : "woodDark"); }
  s.set(8, 0, "chalk"); s.set(5, 3, "red"); s.set(11, 2, "sand");
  return s.outline();
}
export const LITTER_ART = { "crumpled-paper": crumpledPaper, "torn-ticket": tornTicket, "broken-bottle": brokenBottle, "loose-flyer": looseFlyer, "lost-sign": lostSign, cobweb, "twin-bins": twinBins, "unlabelled-box": unlabelledBox, "pinned-paper": pinnedPaper, litter: heap };
