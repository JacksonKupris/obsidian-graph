#!/usr/bin/env node
// The courtyard art kit (views/src/courtyard/art/): the sheet test.
//   - every tag the model can produce (parts, roof shapes, materials, interiors and ages, litter, features, looks, care
//     steps, doors) has a sprite of its own, and an unknown tag falls back to a default instead of failing;
//   - every sprite uses only palette colours (checked on the pixels, with a planted off-palette sprite to prove the check bites);
//   - no two litter kinds share a shape (silhouettes compared, so litter is told apart without colour);
//   - the vault under test's buildings put together without error, and the sheet script writes a PNG.
//   node tests/test_courtyard_art.js [--vault [dir]]
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const env = require("./env"), build = require("../build");

(async () => {
  const M = await import("../views/src/courtyard/model.js"), kit = await import("../views/src/courtyard/art/kit.js");
  const { PALETTE_SET, RAMPS } = await import("../views/src/courtyard/art/palette.js"), { Sprite } = await import("../views/src/courtyard/art/sprite.js");
  const { CARE_LOOKS } = await import("../views/src/courtyard/art/building.js"), { POSES } = await import("../views/src/courtyard/art/life.js");

  // ---- every tag the model can produce has a sprite --------------------------------------------------------------------------
  const kindOfSlot = { ground: "ground", front: "front", roof: "roof", props: "prop" };
  const want = [
    ...M.PARTS.map(p => [kindOfSlot[p.slot], p.id]),
    ["ground", M.OFFICE.ground], ["roof", M.OFFICE.roof], ...M.OFFICE.props.map(id => ["prop", id]),
    ...M.ROOF_SHAPES.map(id => ["roofShape", id]), ...M.MATERIALS.map(id => ["tile", id]),
    ...Object.values(M.INTERIORS).map(id => ["interior", id]), ["interior", M.INTERIOR_DEFAULT],
    ...Object.values(M.LITTER).map(l => ["litter", l.sprite]), ["litter", M.LITTER_DEFAULT],
    ...M.FEATURES.map(id => ["feature", id]), ["door", "lit"], ["door", "dark"], ["door", "plain"],
    ...["paving", "grass", "path", "roof", "brick", "plaster", "concrete"].map(id => ["tile", id]),
  ];
  const lacking = want.filter(([k, id]) => !kit.has(k, id)).map(([k, id]) => `${k}:${id}`);
  assert.deepStrictEqual(lacking, [], `tags the model can produce with no sprite of their own: ${lacking.join(", ")}`);
  for (const [k, id] of want) { const s = kit.sprite(k, id, { state: "week" }); assert.ok(s.filled() > 6 && !s.fallback, `${k}:${id} draws something of its own`); }
  for (const p of M.PARTS) assert.strictEqual(kit.slotOf(p.id), kindOfSlot[p.slot], `${p.id} is drawn for the slot the model puts it in`);
  for (const st of M.AGES.map(a => a.state)) for (const id of Object.values(M.INTERIORS)) assert.ok(kit.sprite("interior", id, { state: st }).filled() > 0, `${id} ${st}`);
  // each age looks different from the others, for every interior
  for (const id of new Set([...Object.values(M.INTERIORS), M.INTERIOR_DEFAULT])) {
    const looks = M.AGES.map(a => Buffer.from(kit.sprite("interior", id, { state: a.state }).data).toString("base64"));
    assert.strictEqual(new Set(looks).size, looks.length, `${id}: every age has its own look`);
  }
  // looks: every hair, coat and pose, and every colour the model picks snapped to a ramp
  for (const hair of M.LOOKS.hair) for (const coat of M.LOOKS.coat) for (const pose of POSES) assert.ok(kit.residentSprite({ hair, coat, colour: M.LOOKS.colour[0] }, pose).filled() > 40, `${hair} ${coat} ${pose}`);
  const hairs = M.LOOKS.hair.map(hair => Buffer.from(kit.residentSprite({ hair, coat: "jacket", colour: "#4f81bd" }).data).toString("base64"));
  assert.strictEqual(new Set(hairs).size, hairs.length, "every hair style looks different");
  const coats = M.LOOKS.coat.map(coat => Buffer.from(kit.residentSprite({ hair: "short", coat, colour: "#4f81bd" }).data).toString("base64"));
  assert.strictEqual(new Set(coats).size, coats.length, "every coat looks different");
  // care: one look per step, and each step looks different on the same building
  assert.strictEqual(CARE_LOOKS.length, M.CARE_STEPS, "a care look for every care step");
  for (const look of CARE_LOOKS) for (const id of look) assert.ok(kit.has("care", id), `care detail ${id}`);
  const plain = { name: "Test", look: { accent: "#3a8c80", material: "brick", roofShape: "gable", ground: "lobby", props: [] }, floors: 3, width: 3, door: null,
    windows: Array.from({ length: 9 }, (_, i) => ({ id: "n" + i, floor: Math.floor(i / 3), bay: i % 3, interior: "desk", state: "older" })) };
  const steps = CARE_LOOKS.map((_, careStep) => Buffer.from(kit.building({ ...plain, careStep }).data).toString("base64"));
  assert.strictEqual(new Set(steps).size, steps.length, "every care step changes how the building looks");
  // the rules' part lists name only parts the kit draws (config/rules.json courtyard.parts)
  for (const [name, list] of Object.entries((env.rules.courtyard || {}).parts || {})) if (!name.startsWith("_")) for (const id of list) assert.ok(M.PARTS.some(p => p.id === id) && kit.slotOf(id), `${name}: part ${id} is in the model's table and the kit`);
  console.log(`ok - courtyard art: all ${want.length} tags the model can produce have sprites, every age, care step, hair and coat its own look`);

  // ---- an unknown tag falls back to a default part, marked, and a building with unknown parts still draws -------------------
  for (const kind of ["ground", "front", "roof", "prop", "roofShape", "tile", "interior", "litter", "feature", "care", "animal", "door"]) {
    const s = kit.sprite(kind, "no-such-thing", { state: "week" });
    assert.strictEqual(s.fallback, "no-such-thing", `${kind}: an unknown id is marked as a stand-in`);
    assert.ok(s.filled() > 0, `${kind}: the stand-in draws`);
  }
  const odd = kit.building({ name: "Brand New", look: { accent: "#123456", material: "glass", roofShape: "dome", ground: "moat", front: "porch", roof: "helipad", props: ["statue", "crates"] }, floors: 2, width: 2, careStep: 9, windows: [{ id: "x", floor: 0, bay: 0, interior: "aquarium", state: "decade" }] });
  assert.ok(odd.filled() > 500, "a building of unknown parts still draws");
  assert.strictEqual(kit.sprite("prop", "crates"), kit.sprite("prop", "crates"), "a sprite is drawn once and cached");
  assert.throws(() => kit.sprite("no-such-kind", "x"), /no kind/, "an unknown kind is a mistake in the code, so it fails loudly");
  console.log("ok - courtyard art: unknown tags fall back to a default part");

  // ---- every sprite uses only palette colours ------------------------------------------------------------------------------
  const offPalette = s => { const bad = new Set(); for (let i = 0; i < s.data.length; i += 4) { if (!s.data[i + 3]) continue; if (s.data[i + 3] !== 255) bad.add(`alpha ${s.data[i + 3]}`); const c = (s.data[i] << 16) | (s.data[i + 1] << 8) | s.data[i + 2]; if (!PALETTE_SET.has(c)) bad.add("#" + c.toString(16).padStart(6, "0")); } return [...bad]; };
  const planted = new Sprite(3, 3).set(0, 0, "ink").set(1, 1, [18, 52, 86, 255]);
  assert.deepStrictEqual(offPalette(planted), ["#123456"], "the palette check catches a colour from outside the palette");
  const cat = kit.catalogue();
  assert.ok(cat.length > 100, `the catalogue lists ${cat.length} sprites`);
  const all = cat.map(c => [`${c.group}: ${c.row ? c.row + " " : ""}${c.label}`, c.sprite]);
  for (const colour of M.LOOKS.colour) for (const pose of POSES) all.push([`resident ${colour} ${pose}`, kit.residentSprite({ hair: "cap", coat: "overalls", colour }, pose)]);
  for (const ramp of Object.keys(RAMPS)) all.push([`plate ${ramp}`, kit.sprite("ground", "mailbox-wall", { accent: ramp })]);
  // the vault under test's buildings, from the model, put together by the kit
  const load = rules => new Function(`${build.rulesSource(rules)}\n${fs.readFileSync(path.join(build.ROOT, "src", "core", "actions.js"), "utf8")}; return { VGRules, VGActions };`)();
  const { courtyardModel } = M, { vaultGraphHost } = await import("../views/src/courtyard/host.js");
  const data = env.data(), model = courtyardModel({ data, rules: env.rules, host: vaultGraphHost({ ...load(env.rules), data }) });
  for (const b of model.buildings) {
    const s = kit.building(b);
    all.push([`building ${b.name}`, s]);
    const drawn = new Set(s.anchors.filter(a => a.kind === "window").map(a => a.id)), cells = new Set(b.windows.map(w => `${w.floor}|${w.bay}`));
    assert.strictEqual(drawn.size, cells.size, `${b.name}: a window drawn for every occupied bay (${drawn.size} of ${cells.size})`);
    assert.ok(s.anchors.some(a => a.kind === "door"), `${b.name} has a door`);
  }
  for (const care of CARE_LOOKS.keys()) all.push([`care step ${care}`, kit.building({ ...plain, careStep: care })]);
  const bad = all.map(([label, s]) => [label, offPalette(s)]).filter(([, b]) => b.length);
  assert.deepStrictEqual(bad, [], `sprites with colours outside the palette: ${bad.map(([l, b]) => `${l} (${b.slice(0, 3).join(" ")})`).join(", ")}`);
  console.log(`ok - courtyard art: ${all.length} sprites, including ${model.buildings.length} buildings of ${env.VAULT ? "the vault" : "the sample vault"}, use only palette colours`);

  // ---- no two litter kinds share a shape -----------------------------------------------------------------------------------------
  // silhouettes centred on one grid; overlap = shared filled pixels / pixels filled in either (1 means the same shape)
  function overlap(a, b) {
    const w = Math.max(a.w, b.w), h = Math.max(a.h, b.h), at = (s, x, y) => { const ox = Math.floor((w - s.w) / 2), oy = Math.floor((h - s.h) / 2), sx = x - ox, sy = y - oy; return sx >= 0 && sy >= 0 && sx < s.w && sy < s.h && s.bits[sy * s.w + sx] === 1; };
    let both = 0, either = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = at(a, x, y), q = at(b, x, y); if (p && q) both++; if (p || q) either++; }
    return either ? both / either : 1;
  }
  const SAME = 0.6, litter = [...new Set([...Object.values(M.LITTER).map(l => l.sprite), M.LITTER_DEFAULT])].map(id => [id, kit.sprite("litter", id).silhouette()]);
  // the comparison catches a copy in another colour
  const copy = new Sprite(20, 20).blit(kit.sprite("litter", "crumpled-paper"), 3, 4).recolour({ greyLight: "rose", chalk: "red", grey: "brickDark" });
  assert.ok(overlap(copy.silhouette(), litter[0][1]) > 0.99, "a recoloured copy of a litter sprite counts as the same shape");
  const close = [];
  for (let i = 0; i < litter.length; i++) for (let j = i + 1; j < litter.length; j++) { const o = overlap(litter[i][1], litter[j][1]); if (o >= SAME) close.push(`${litter[i][0]} and ${litter[j][0]} ${Math.round(o * 100)}%`); }
  assert.deepStrictEqual(close, [], `litter kinds that share a shape (overlap of ${SAME * 100}% or more): ${close.join(", ")}`);
  console.log(`ok - courtyard art: ${litter.length} litter kinds, no two the same shape`);

  // ---- the sheet script writes a PNG ----------------------------------------------------------------------------------------------
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vg-sheet-")), "sheet.png");
  const r = spawnSync(process.execPath, [path.join(build.ROOT, "views", "scripts", "courtyard_sheet.js"), "--out", out, "--scale", "1", ...env.args], { encoding: "utf8" });
  assert.strictEqual(r.status, 0, `the sheet script ran: ${r.stderr}`);
  const head = fs.readFileSync(out).subarray(0, 8);
  assert.deepStrictEqual([...head], [137, 80, 78, 71, 13, 10, 26, 10], "the sheet is a PNG");
  fs.rmSync(path.dirname(out), { recursive: true, force: true });
  console.log("ok - courtyard art: the sheet script writes the sheet");
})().catch(e => { console.error("FAIL", e && e.stack || e); process.exit(1); });
