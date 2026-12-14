// Residents and animals. A resident is put together from the parts model.js LOOKS picks by name (hair, coat, colour),
// so the same person looks the same on every device; the colour from data is snapped to the nearest palette ramp.
// Each has a few idle poses; the scene (phase 4) chooses which one to show when.
import { Sprite, ramp } from "./sprite.js";
import { rampFor } from "./palette.js";

export const POSES = ["stand", "walk-a", "walk-b", "sit", "wave", "sweep"];
export const HAIRS = ["short", "long", "curly", "bun", "cap", "bald"];
export const COATS = ["jacket", "hoodie", "coat", "vest", "overalls", "sweater"];
export const PERSON_W = 12, PERSON_H = 21;

// look: { hair, coat, colour }, colour any hex (or a ramp name); o.skin "skin" | "skinDark"; o.hairTone a palette key
export function resident(look = {}, pose = "stand", o = {}) {
  const s = new Sprite(PERSON_W, PERSON_H), C = ramp(rampFor(look.colour || "blue")), skin = o.skin === "skinDark" ? ["skinDark", "skinDark", "woodDark"] : ramp("skin");
  const hairTone = o.hairTone || "woodDark", coat = look.coat || "jacket", sit = pose === "sit", dy = sit ? 3 : 0;
  const shirt = "chalk", trousers = coat === "overalls" ? C : ramp("blue").map((c, i) => ["slate", "slateDark", "night"][i]);
  // legs and shoes
  if (sit) { s.rect(3, 15, 5, 2, trousers[1]); s.hline(3, 15, 5, trousers[0]); s.rect(7, 17, 2, 3, trousers[1]); s.rect(7, 20, 3, 1, "ink"); s.rect(4, 17, 2, 3, trousers[2]); s.rect(4, 20, 3, 1, "ink"); }
  else {
    const step = pose === "walk-a" ? 1 : pose === "walk-b" ? -1 : 0;
    s.rect(4 - Math.max(0, step), 15, 2, 5, trousers[1]); s.vline(4 - Math.max(0, step), 15, 5, trousers[0]);
    s.rect(6 + Math.max(0, -step), 15, 2, 5, trousers[2]);
    s.rect(3 - Math.max(0, step), 20, 3, 1, "ink"); s.rect(6 + Math.max(0, -step), 20, 3, 1, "ink");
  }
  // body: the coat over a shirt
  const torso = (top, bottom, c) => { for (let y = top; y <= bottom; y++) { s.hline(3, y + dy, 6, c[1]); s.set(3, y + dy, c[0]); s.set(8, y + dy, c[2]); } };
  const sleeves = coat === "vest" || coat === "overalls" ? [shirt, shirt, "greyLight"] : C;
  torso(8, 14, coat === "overalls" ? [shirt, shirt, "greyLight"] : C);
  if (coat === "coat") { torso(8, 16, C); for (const y of [9, 11, 13]) s.set(5, y + dy, "ink"); }
  if (coat === "jacket") { s.vline(5, 8 + dy, 5, shirt); s.vline(6, 8 + dy, 4, "greyLight"); s.set(4, 8 + dy, C[0]); s.set(7, 8 + dy, C[2]); }
  if (coat === "hoodie") { s.hline(4, 12 + dy, 4, C[2]); s.set(5, 9 + dy, shirt); s.set(6, 9 + dy, shirt); s.vline(2, 4 + dy, 4, C[1]); s.vline(9, 4 + dy, 4, C[2]); }
  if (coat === "vest") { torso(9, 14, C); s.vline(5, 9 + dy, 6, shirt); }
  if (coat === "overalls") { s.rect(4, 11 + dy, 4, 4, C[1]); s.vline(4, 8 + dy, 3, C[2]); s.vline(7, 8 + dy, 3, C[2]); s.set(5, 12 + dy, "lamp"); }
  if (coat === "sweater") { s.hline(3, 10 + dy, 6, shirt); s.hline(3, 14 + dy, 6, C[2]); }
  // arms: down at the sides, or one raised (wave), or both on a broom (sweep)
  const arm = (x, top, len, c) => { s.vline(x, top + dy, len, c); s.set(x, top + dy + len, skin[0]); };
  if (pose === "wave") { arm(2, 8, 5, sleeves[0]); s.vline(9, 4 + dy, 5, sleeves[2]); s.set(9, 3 + dy, skin[0]); s.set(10, 3 + dy, skin[0]); }
  else if (pose === "sweep") { s.line(10, 6, 3, 19, "wood"); s.rect(1, 18, 4, 3, "sand"); s.vline(1, 18, 3, "sandDark"); arm(2, 8, 4, sleeves[0]); s.set(8, 12, skin[0]); s.set(9, 11, sleeves[2]); }
  else { arm(2, 8, 5, sleeves[0]); arm(9, 8, 5, sleeves[2]); }
  // head, then hair
  const hy = 2 + dy;
  s.rect(4, hy, 4, 5, skin[1]); s.vline(7, hy + 1, 4, skin[2]); s.hline(4, hy + 5, 4, skin[2]); s.rect(5, hy + 5, 2, 1, skin[1]);
  s.set(5, hy + 2, "ink"); s.set(7, hy + 2, "ink");                                           // eyes
  const H = hairTone;
  ({
    short: () => { s.hline(4, hy - 1, 4, H); s.hline(4, hy, 4, H); s.set(4, hy + 1, H); s.set(8, hy + 1, H); },
    long: () => { s.hline(4, hy - 1, 4, H); s.hline(3, hy, 6, H); s.vline(3, hy, 7, H); s.vline(8, hy, 7, H); s.set(4, hy + 1, H); },
    curly: () => { for (let x = 3; x < 9; x++) { s.set(x, hy - 1 - (x % 2), H); s.set(x, hy, H); } s.set(3, hy + 1, H); s.set(8, hy + 1, H); s.set(3, hy + 2, H); s.set(8, hy + 2, H); },
    bun: () => { s.hline(4, hy - 1, 4, H); s.hline(4, hy, 4, H); s.rect(5, hy - 3, 2, 2, H); s.set(8, hy + 1, H); },
    cap: () => { s.hline(4, hy - 1, 4, C[1]); s.hline(4, hy, 5, C[1]); s.hline(8, hy + 1, 2, C[2]); s.set(4, hy - 1, C[0]); },
    bald: () => { s.set(4, hy + 1, "grey"); s.set(8, hy + 2, "grey"); s.hline(4, hy, 2, skin[0]); },
  }[look.hair] || (() => {}))();
  return s.outline();
}

// ---- animals ------------------------------------------------------------------------------------------------------------------
function pigeon(pose = "stand") {
  const s = new Sprite(10, 8);
  if (pose === "fly") { s.line(1, 0, 4, 3, "greyLight"); s.line(8, 0, 5, 3, "grey"); s.ball(4, 4, 2, 1, "concrete"); s.set(2, 3, "slate"); return s.outline(); }
  s.ball(5, 4, 3, 2, "concrete"); s.hline(6, 5, 3, "slate"); s.set(8, 4, "slate");          // body and tail
  const hx = pose === "peck" ? 2 : 2, hy = pose === "peck" ? 5 : 1;
  s.rect(hx, hy, 2, 2, "slate"); s.set(hx, hy + 2, "tealLight"); s.set(hx - 1, hy + 1, "amber"); s.set(hx + 1, hy, "ink");
  s.set(4, 7, "rose"); s.set(6, 7, "rose");
  return s.outline();
}
function cat(pose = "sit") {
  const s = new Sprite(14, 10);
  if (pose === "nap") { s.ball(7, 6, 6, 3, "orange"); s.line(1, 8, 4, 9, "amber"); s.rect(2, 4, 3, 3, "amber"); s.set(2, 3, "amber"); s.set(4, 3, "amber"); s.hline(2, 5, 2, "ink");
    for (const x of [6, 9, 11]) s.set(x, 4, "sandDark"); return s.outline(); }
  s.ball(7, 6, 3, 3, "orange"); s.rect(5, 1, 5, 4, "amber"); s.set(5, 0, "amber"); s.set(9, 0, "sandDark");   // body, head, ears
  s.set(6, 2, "ink"); s.set(8, 2, "ink"); s.set(7, 3, "rose");
  for (const y of [5, 7]) s.hline(6, y, 3, "sandDark");                                      // stripes
  s.line(10, 9, 13, 6, "amber"); s.set(13, 5, "amber");                                     // tail
  s.hline(5, 9, 5, "lamp");
  return s.outline();
}
function dog(pose = "stand") {
  const s = new Sprite(16, 12);
  if (pose === "sit") { s.ball(7, 7, 3, 3, "brown"); s.rect(4, 2, 4, 4, "wood"); s.set(3, 3, "woodDark"); s.rect(3, 4, 2, 2, "chalk"); s.set(3, 4, "ink"); s.set(6, 3, "ink"); s.vline(5, 9, 3, "wood"); s.line(10, 9, 12, 7, "woodDark"); return s.outline(); }
  s.box(4, 4, 9, 4, "brown"); s.hline(5, 4, 7, "sand");                                     // body
  for (const x of [4, 6, 10, 12]) s.vline(x, 8, 3, x % 4 ? "woodDark" : "wood");             // legs
  s.box(1, 1, 4, 4, "brown"); s.rect(0, 3, 2, 2, "chalk"); s.set(0, 3, "ink"); s.set(3, 2, "ink"); s.vline(4, 0, 3, "woodDark");   // head, muzzle, ear
  s.line(13, 4, 15, 1, "wood");                                                              // tail up
  s.set(5, 5, "red");                                                                          // collar
  return s.outline();
}
export const ANIMALS = { pigeon, cat, dog };
export const ANIMAL_POSES = { pigeon: ["stand", "peck", "fly"], cat: ["sit", "nap"], dog: ["stand", "sit"] };
