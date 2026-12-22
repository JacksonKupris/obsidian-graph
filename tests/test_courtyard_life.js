#!/usr/bin/env node
// The courtyard's life and time (views/src/courtyard/clock.js, living.js, visit.js, and the weather in model.js), in Node:
//   - the sky changes by the hour, from a clock passed in (never the real time);
//   - the season changes by the month, with December's and October's touches;
//   - the weather follows how the week is going (overdue and blocked counts), and says so in one plain line;
//   - the "since your last visit" replay reads only the store it is given (the scene gives it localStorage);
//   - no resident walks off a worn path or through a building, over ten minutes of yard time, in every yard; pigeons
//     scatter when one passes; two residents named in the same notes this week stop and chat.
//   node tests/test_courtyard_life.js [--vault [dir]]
const assert = require("assert");

(async () => {
  const C = await import("../views/src/courtyard/clock.js"), M = await import("../views/src/courtyard/model.js");
  const V = await import("../views/src/courtyard/visit.js"), L = await import("../views/src/courtyard/living.js");
  const { picture } = await import("../views/src/courtyard/picture.js"), { vaultModel } = await import("../views/scripts/courtyard_vault.js");
  const { weekOf } = await import("../views/src/courtyard/host.js");
  const at = (h, m = 0, month = 6, day = 15) => new Date(2026, month - 1, day, h, m);

  // ---- the sky by the hour ----------------------------------------------------------------------------------------------------
  const byHour = Array.from({ length: 24 }, (_, h) => C.skyAt(at(h)));
  const noon = C.skyAt(at(12, 30)), night = C.skyAt(at(23)), golden = C.skyAt(at(17, 30)), dawn = C.skyAt(at(6));
  assert.strictEqual(noon.name, "noon"); assert.strictEqual(night.name, "night"); assert.strictEqual(golden.name, "golden hour"); assert.strictEqual(dawn.name, "dawn");
  assert.ok(noon.tint[3] === 0 && night.tint[3] > 0.5 && golden.tint[3] > 0 && golden.tint[0] > golden.tint[2], `noon untinted, night dark, golden hour warm (${noon.tint} / ${night.tint} / ${golden.tint})`);
  assert.ok(night.glow > 0.9 && noon.glow === 0 && night.stars > 0.9 && noon.stars === 0, "windows glow and stars show at night only");
  assert.ok(noon.sun.up > 0.9 && !noon.moon && night.sun.up === 0 && night.moon, "the sun is high at noon; the moon is out at night");
  assert.ok(C.skyAt(at(8)).sun.side < 0 && C.skyAt(at(18)).sun.side > 0, "the sun crosses from left to right");
  const keys = new Set(byHour.map(s => s.key)); assert.ok(keys.size >= 20, `every hour has its own sky (${keys.size} of 24)`);
  for (let h = 0; h < 24; h++) { const a = byHour[h], b = byHour[(h + 1) % 24]; assert.ok(a.top.some((v, i) => v !== b.top[i]) || a.low.some((v, i) => v !== b.low[i]), `the sky moves on from ${h}:00 to ${h + 1}:00`); }
  // eased between keyframes: no jump bigger than a step of the ramp within an hour
  for (let m = 0; m < 24 * 60; m += 10) { const a = C.skyAt(at(0, m)), b = C.skyAt(at(0, m + 10)); assert.ok(Math.max(...a.mid.map((v, i) => Math.abs(v - b.mid[i]))) < 40, `no jump in the sky at minute ${m}`); }
  // shadows: long and leaning at golden hour, short at noon, none at night
  const sN = C.shadowOf(noon.sun), sG = C.shadowOf(golden.sun), sM = C.shadowOf(C.skyAt(at(8)).sun);
  assert.ok(sN && sG && sG.len > sN.len * 2 && sG.dx < 0 && sM.dx > 0 && !C.shadowOf(night.sun), `shadows follow the sun (noon ${JSON.stringify(sN)}, golden ${JSON.stringify(sG)}, morning ${JSON.stringify(sM)})`);
  console.log("ok - courtyard sky: six keyframes eased through the day, shadows follow the sun, glow and stars at night");

  // ---- the season by the month ------------------------------------------------------------------------------------------------
  const season = m => C.seasonAt(at(12, 0, m, 10));
  assert.deepStrictEqual([1, 4, 7, 10, 12].map(m => season(m).season), ["winter", "spring", "summer", "autumn", "winter"]);
  assert.strictEqual(season(12).holiday, "lights"); assert.strictEqual(season(10).holiday, "pumpkins"); assert.strictEqual(season(7).holiday, null);
  assert.ok(season(9).through < season(11).through, "autumn goes on through the months (leaves pile higher)");
  console.log("ok - courtyard seasons: winter, spring, summer, autumn by the month; lights in December, pumpkins in October");

  // ---- the weather by the week ------------------------------------------------------------------------------------------------
  assert.deepStrictEqual(M.weatherOf({ overdue: 0, blocked: 0 }), { state: "clear", line: "Clear: nothing overdue", overdue: 0, blocked: 0 });
  assert.strictEqual(M.weatherOf({ overdue: 3 }).state, "clouds");
  assert.strictEqual(M.weatherOf({ overdue: 9 }).line, "Clouds: 9 tasks overdue");
  assert.strictEqual(M.weatherOf({ overdue: 12 }).line, "Rain: 12 tasks overdue");
  assert.strictEqual(M.weatherOf({ overdue: 1, blocked: 2 }).state, "storm");
  assert.strictEqual(M.weatherOf({ overdue: 4 }, { courtyard: { weather: { rain_from: 4 } } }).state, "rain", "the rules file sets where rain starts");
  assert.strictEqual(M.weatherOf(null).state, "clear", "no week (a host without HQ): clear");
  // the counts come from HQ's list: a past due date, a task left open this week, an approval waiting over two weeks
  const R = { dueOf: t => (String(t).match(/📅 (\d{4}-\d{2}-\d{2})/) || [])[1] || "" };
  const week = weekOf([{ kind: "task", text: "a 📅 2026-06-01" }, { kind: "task", text: "b 📅 2026-07-01" }, { kind: "carried", text: "c", age: 3 }, { kind: "carried", text: "d", age: 30 }, { kind: "approval", waited: 20 }, { kind: "approval", waited: 5 }, { kind: "inbox" }], R, "2026-06-15");
  assert.deepStrictEqual(week, { overdue: 2, blocked: 1 }, `the week's counts (${JSON.stringify(week)})`);
  const real = await vaultModel();
  assert.ok(real.weather && M.WEATHER.some(w => w.state === real.weather.state) && real.weather.line.length > 8, `the model carries the weather (${JSON.stringify(real.weather)})`);
  console.log(`ok - courtyard weather follows the week's counts (this vault: ${real.weather.line})`);

  // ---- the replay reads only the store it is given -----------------------------------------------------------------------------
  const reads = [], store = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => { reads.push(k); return m.has(k) ? m.get(k) : null; }, setItem: (k, v) => m.set(k, String(v)), m }; };
  const b0 = real.buildings.find(b => b.windows.length > 2);
  const before = V.summary(real, 1); before.b[b0.id] = [b0.windows.length - 2, 0, (real.litter.filter(l => l.building === b0.id).length) + 3];
  const s1 = store({ [V.VISIT_KEY]: JSON.stringify(before) });
  const seen = V.changes(V.readVisit(s1), real), mine = seen.find(c => c.building === b0.id);
  assert.ok(mine && mine.built.length === 2 && mine.swept === 3, `two new windows and three pieces of litter swept since the stored visit (${JSON.stringify(mine)})`);
  assert.deepStrictEqual(reads, [V.VISIT_KEY], "only the visit entry was read");
  assert.deepStrictEqual(V.changes(V.readVisit(store()), real), [], "a first visit replays nothing");
  assert.deepStrictEqual(V.changes(V.readVisit(store({ [V.VISIT_KEY]: "{broken" })), real), [], "a damaged entry replays nothing");
  assert.deepStrictEqual(V.changes(V.readVisit({ getItem() { throw new Error("denied"); } }), real), [], "a store that refuses replays nothing");
  const s2 = store(); V.saveVisit(s2, V.VISIT_KEY, real, 5);
  assert.deepStrictEqual(V.changes(V.readVisit(s2), real), [], "right after a visit is saved, nothing has changed");
  console.log("ok - courtyard replay: reads only its store's one entry; new windows, lights and sweeping from the difference");

  // ---- residents keep to the paths ------------------------------------------------------------------------------------------
  const model = { ...real, chats: real.chats.length ? real.chats : (real.residents.length > 1 ? [{ a: real.residents[0].id, b: real.residents[1].id, notes: 1 }] : []) };
  let walked = 0, chats = 0, scattered = 0, checked = 0;
  for (let yi = 0; yi < model.yards.length; yi++) {
    const pic = picture(model, yi, {}), life = L.makeLife({ pic, model, seed: yi + 1, hour: 8 });
    const near = (x, y) => pic.walks.some(w => w.pts.some(([px, py]) => Math.abs(px - x) <= 1.5 && Math.abs(py - y) <= 1.5));
    const onStep = (x, y) => Object.values(pic.doors).some(d => Math.abs(d.x - x) <= 14 && y >= d.y - 1 && y <= d.y + 8);
    const inside = (x, y) => pic.placed.find(p => x > p.x && x < p.x + p.w && y > p.y && y < p.foot - 0.5);
    const where = x => { if (inside(x.x, x.y)) return `inside ${inside(x.x, x.y).name}`; if (!near(x.x, x.y) && !onStep(x.x, x.y)) return "off the paths"; return null; };
    // the check can fail: a resident put in a building's middle, or out on the lawn, is caught
    const p0 = pic.placed[0];
    assert.ok(/^inside/.test(where({ x: p0.x + p0.w / 2, y: p0.y + p0.h / 2 }) || ""), "the check catches a resident inside a building");
    assert.strictEqual(where({ x: 2, y: 250 }), "off the paths", "the check catches a resident off the paths");
    for (let i = 0; i < 6000; i++) {
      life.step(0.1);
      for (const res of life.residents) { const bad = where(res); checked++; assert.ok(!bad, `yard ${yi + 1}, ${(i / 10).toFixed(1)} s: ${res.name} is ${bad} at ${res.x.toFixed(1)}, ${res.y.toFixed(1)} (${res.state})`); if (res.state === "walk") walked++; if (res.state === "chat") chats++; }
      for (const p of life.pigeons) if (p.state === "fly") scattered++;
    }
  }
  assert.ok(walked > 1000, `residents walk (${walked} walking steps)`);
  assert.ok(chats > 0 || !model.chats.length, `two residents named in the same notes this week stop and chat (${chats} chatting steps)`);
  assert.ok(scattered > 0, `pigeons scatter when a resident passes (${scattered} flying steps)`);
  console.log(`ok - courtyard residents: ${checked} positions over ten minutes in ${model.yards.length} yard(s), every one on a path or a door step and none in a building; they chat and the pigeons scatter`);
})().catch(e => { console.error("FAIL - courtyard life: " + e.message); process.exit(1); });
