// The courtyard's one palette: every pixel of every sprite is one of these colours, so the whole scene reads as one
// picture. Each material is a ramp of three tones (light, base, shadow); light comes from the top left, so a shape's top
// and left edges take the light tone, its bottom and right edges the shadow tone, and only the shadow side gets the dark
// outline (INK). A colour that comes from data (a building's accent, a resident's coat) is snapped to the nearest ramp.

export const PALETTE = {
  ink: "#1b1626",        // the outline, on the shadow side only
  night: "#2a2540",      // dark glass, deep shadow
  slateDark: "#3e3b56",
  slate: "#5e5c78",
  grey: "#8b889c",
  greyLight: "#bab6c6",
  chalk: "#ece6da",      // the lightest light: paper, highlights, curtains
  brickDark: "#6a2e2b",
  brick: "#9b4a3b",
  brickLight: "#c8714f",
  woodDark: "#5c4033",
  wood: "#8e6446",
  sandDark: "#a07a52",
  sand: "#c9a273",
  sandLight: "#ead1a2",
  leafDark: "#2d4b39",
  leaf: "#4d7a42",
  leafLight: "#8cae52",
  blueDark: "#2b3d68",
  blue: "#4170a8",
  sky: "#86b8dc",
  tealDark: "#1f5458",
  teal: "#3a8c80",
  tealLight: "#7cc3a8",
  lampLight: "#fff1b0",  // a lit window's brightest pixel, lamp light
  lamp: "#ffd067",
  amber: "#e0913a",
  red: "#c8413b",
  rose: "#e48f96",
  plumDark: "#4a2d5c",
  plum: "#7d4f93",
  skin: "#eab48e",
  skinDark: "#a76c4b",
};

// Ramps: [light, base, shadow], by material or accent. A part asks for a ramp by name and shades with it.
export const RAMPS = {
  brick: ["brickLight", "brick", "brickDark"],
  plaster: ["sandLight", "sand", "sandDark"],
  concrete: ["greyLight", "grey", "slate"],
  timber: ["sand", "wood", "woodDark"],
  roof: ["brickLight", "brick", "brickDark"],
  slateRoof: ["grey", "slate", "slateDark"],
  metal: ["greyLight", "grey", "slateDark"],
  glass: ["sky", "blue", "blueDark"],
  darkGlass: ["slate", "slateDark", "night"],
  lit: ["lampLight", "lamp", "amber"],
  leaf: ["leafLight", "leaf", "leafDark"],
  paper: ["chalk", "greyLight", "grey"],
  wood: ["sand", "wood", "woodDark"],
  skin: ["skin", "skin", "skinDark"],
  // accents: a building's trim and a resident's coat are snapped to one of these
  red: ["rose", "red", "brickDark"],
  orange: ["lamp", "amber", "sandDark"],
  yellow: ["lampLight", "lamp", "amber"],
  green: ["leafLight", "leaf", "leafDark"],
  teal: ["tealLight", "teal", "tealDark"],
  blue: ["sky", "blue", "blueDark"],
  purple: ["rose", "plum", "plumDark"],
  brown: ["sand", "wood", "woodDark"],
  grey: ["greyLight", "grey", "slate"],
};
export const ACCENTS = ["red", "orange", "yellow", "green", "teal", "blue", "purple", "brown", "grey"];
export const MATERIAL_RAMP = { brick: "brick", plaster: "plaster", concrete: "concrete", timber: "timber" };

export const rgbOf = hex => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const KEYS = Object.keys(PALETTE), RGB = KEYS.map(k => rgbOf(PALETTE[k]));
export const RGBA = Object.fromEntries(KEYS.map((k, i) => [k, [...RGB[i], 255]]));
// the palette as a set of 0xRRGGBB numbers, for the "only palette colours" check
export const PALETTE_SET = new Set(RGB.map(([r, g, b]) => (r << 16) | (g << 8) | b));

// Perceived distance (weighted RGB, close enough for picking among 9 accents)
const dist = (a, b) => { const r = (a[0] + b[0]) / 2, d = a.map((v, i) => v - b[i]); return (2 + r / 256) * d[0] ** 2 + 4 * d[1] ** 2 + (2 + (255 - r) / 256) * d[2] ** 2; };
// A colour from data (any hex) to the accent ramp whose base is nearest, so data never puts a colour outside the palette
export function rampFor(hex) {
  if (RAMPS[hex]) return hex;
  const c = rgbOf(hex);
  let best = ACCENTS[0], bd = Infinity;
  for (const a of ACCENTS) { const d = dist(c, RGBA[RAMPS[a][1]]); if (d < bd) { bd = d; best = a; } }
  return best;
}
