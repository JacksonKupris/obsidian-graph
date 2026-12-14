// The courtyard's life: residents, pigeons, the cat and the morning dog walker, moved a step at a time. Pure numbers in the
// picture's core pixels, no drawing (the scene draws what this says), so a test can run it for minutes in a moment.
//   makeLife({ pic, model, seed, hour, shade }) -> { step(dt), residents, pigeons, cat, walker, prints, routes }
//   pic    picture(): doors (where a building's walks start), walks (the worn paths), placed (the buildings), lamps
//   model  courtyardModel(): residents (and the buildings they spend time in), chats (pairs named in the same notes this
//          week), requests (at most three, each a resident with a speech bubble)
//   hour   the clock's hour (the dog walker comes in the morning); shade(x, y) true where a building's shadow falls
// Residents only ever stand at a door step or walk a worn path between two doors; the test checks every step.
import { seeded } from "./art/sprite.js";
import { FRONT } from "./picture.js";

export const SPEED = 11, PIGEON_SPEED = 40, CAT_SPEED = 6;      // core pixels a second
export const RESIDENTS_MAX = 8, PIGEONS = 5, SCARE = 22, STEP_R = 9, PRINT_EVERY = 5, PRINT_LIFE = 30, PRINTS_MAX = 300;
export const MORNING = [6, 10], WALKER_EVERY = 50, CHAT_TIME = 7;
// idle poses and how long each lasts (seconds): standing, sitting on the step, sweeping, a wave
export const IDLE = [["stand", 4], ["sit", 7], ["sweep", 6], ["wave", 2]];

export function makeLife({ pic, model, seed = 1, hour = 12, shade = () => false } = {}) {
  const r = seeded(seed * 7919 + 13), doors = pic.doors || {}, ids = Object.keys(doors);
  // the walk graph: each worn path both ways, as a list of points
  const edges = new Map(ids.map(id => [id, []]));
  for (const w of pic.walks || []) { if (!edges.has(w.a) || !edges.has(w.b)) continue; edges.get(w.a).push({ to: w.b, pts: w.pts }); edges.get(w.b).push({ to: w.a, pts: w.pts.slice().reverse() }); }
  const route = (from, to) => {   // the fewest paths from one door to another, or null
    if (from === to) return [];
    const prev = new Map([[from, null]]), q = [from];
    while (q.length) { const at = q.shift(); for (const e of edges.get(at) || []) if (!prev.has(e.to)) { prev.set(e.to, { at, e }); if (e.to === to) { const out = []; let k = to; while (prev.get(k)) { out.unshift(prev.get(k).e); k = prev.get(k).at; } return out; } q.push(e.to); } }
    return null;
  };
  const asks = new Map((model.requests || []).map(q => [q.resident, q]));
  const partners = new Map();
  for (const c of model.chats || []) for (const [a, b] of [[c.a, c.b], [c.b, c.a]]) { if (!partners.has(a)) partners.set(a, new Set()); partners.get(a).add(b); }
  // who lives in this yard: the residents with the most of their time here (and anyone with a request whose home is here)
  const here = (model.residents || []).map(p => ({ p, share: (p.haunts || []).filter(h => doors[h.building]).reduce((s, h) => s + h.share, 0) }))
    .filter(x => x.share > 0 || (asks.has(x.p.id) && (!x.p.home || doors[x.p.home] || !model.buildings.some(b => b.id === x.p.home))))
    .sort((a, b) => Number(asks.has(b.p.id)) - Number(asks.has(a.p.id)) || b.share - a.share || a.p.name.localeCompare(b.p.name)).slice(0, RESIDENTS_MAX);
  // a place at a door step: several residents at one door stand side by side, never on another building's floor space
  const inside = (x, y) => (pic.placed || []).some(p => x >= p.x - 1 && x < p.x + p.w + 1 && y >= p.y && y <= p.foot);
  const SLOTS = [[0, 2], [-7, 2], [7, 2], [0, 6], [-7, 6], [7, 6], [-13, 4], [13, 4]];
  const slot = (door, k) => { const ok = SLOTS.map(([dx, dy]) => ({ x: doors[door].x + dx, y: doors[door].y + dy })).filter(p => !inside(p.x, p.y)); return ok[k % ok.length]; };
  const crowd = new Map();
  const settle = (res, door, place = true) => { const k = crowd.get(door) || 0; crowd.set(door, k + 1); res.slotK = k; res.at = door; const p = slot(door, k); if (place) Object.assign(res, p); return p; };
  const leave = res => { if (res.at) crowd.set(res.at, Math.max(0, (crowd.get(res.at) || 1) - 1)); };
  const pickIdle = () => { const [pose, t] = IDLE[Math.floor(r() * IDLE.length)]; return { pose, t: t * (0.6 + r() * 0.8) }; };

  const residents = here.map(({ p }, i) => {
    const mine = (p.haunts || []).filter(h => doors[h.building]);
    const home = mine[0] ? mine[0].building : ids[i % ids.length];
    const res = { id: p.id, name: p.name, look: p.look, haunts: mine, request: asks.get(p.id) || null, state: "idle", pose: "stand", t: 0, dir: i % 2 ? -1 : 1, x: 0, y: 0, at: null, walk: null };
    settle(res, home);
    const idle = res.request ? { pose: "stand", t: 6 } : pickIdle(); res.pose = idle.pose; res.t = idle.t * (0.3 + r());
    return res;
  });
  const byId = new Map(residents.map(x => [x.id, x]));

  // where to next: a chat partner waiting at a door (half the time), else a building weighted by the time spent there
  function next(res) {
    const near = [...(partners.get(res.id) || [])].map(id => byId.get(id)).filter(o => o && o.state === "idle" && o.at !== res.at && route(res.at, o.at));
    if (near.length && r() < 0.5) return near[0].at;
    const options = res.haunts.filter(h => h.building !== res.at && route(res.at, h.building));
    if (options.length) { let pick = r() * options.reduce((s, h) => s + h.share, 0); for (const h of options) { pick -= h.share; if (pick <= 0) return h.building; } return options[0].building; }
    const step = edges.get(res.at) || [];
    return step.length ? step[Math.floor(r() * step.length)].to : null;
  }
  // two residents named in the same notes this week, idle at the same door, stop and chat (facing each other)
  function tryChat(res) {
    const mate = residents.find(o => o !== res && o.at === res.at && o.state === "idle" && (partners.get(res.id) || new Set()).has(o.id));
    if (!mate) return false;
    for (const [a, b] of [[res, mate], [mate, res]]) { a.state = "chat"; a.with = b.id; a.pose = "stand"; a.t = CHAT_TIME * (0.8 + r() * 0.4); a.dir = Math.sign(b.x - a.x) || (a === res ? 1 : -1); }
    return true;
  }
  function arrive(res) {
    res.walk = null; res.state = "idle";
    if (tryChat(res)) return;
    const other = residents.find(o => o !== res && o.at === res.at);
    res.state = "idle"; const idle = other ? { pose: "wave", t: 2 } : pickIdle(); res.pose = idle.pose; res.t = idle.t;
  }

  // pigeons: a flock on the best-worn path, pecking; a resident walking near sends them up, and they come back later
  const flockAt = (() => { const w = (pic.walks || [])[0]; if (w) return w.pts[Math.floor(w.pts.length / 2)]; const d = doors[ids[0]]; return d ? [d.x + 30, d.y + 20] : [240, 220]; })();
  const pigeons = Array.from({ length: PIGEONS }, (_, i) => ({ home: [flockAt[0] + Math.round((r() - 0.5) * 26), flockAt[1] + Math.round((r() - 0.5) * 8)], state: "ground", pose: "stand", t: r() * 2, vx: 0, vy: 0, dir: r() < 0.5 ? -1 : 1, x: 0, y: 0, i }));
  pigeons.forEach(p => { p.x = p.home[0]; p.y = p.home[1]; });
  // the cat: naps where the sun falls (a spot no building shades), and moves when the shadow reaches it
  const spots = [...ids.map(id => [doors[id].x + 14, doors[id].y + 8]), ...(pic.walks || []).flatMap(w => [w.pts[Math.floor(w.pts.length / 3)]])];
  const sunny = () => spots.find(([x, y]) => !shade(x, y)) || spots[0] || [200, 220];
  const cat = { x: 0, y: 0, pose: "nap", to: null, dir: 1, t: 0 };
  [cat.x, cat.y] = sunny();
  // the dog walker: crosses the pavement in front of the fence, in the morning only
  const walker = { on: false, x: -30, y: FRONT + 14, dir: 1, t: 4, pose: "walk-a", look: { hair: "cap", coat: "coat", colour: "#4bacc6" } };
  const prints = [];
  let clock = 0, hourNow = hour, travelled = 0;

  function step(dt) {
    clock += dt;
    for (const res of residents) {
      if (res.state === "walk") {
        const w = res.walk;
        w.i += (SPEED * dt);
        while (w.legs.length && w.i >= w.legs[0].pts.length - 1) { w.i -= w.legs[0].pts.length - 1; w.legs.shift(); }
        if (!w.legs.length && !w.home) { const p = settle(res, w.to, false); w.home = true; w.i = 0; w.legs.push({ pts: [[res.x, res.y], [p.x, p.y]] }); }   // the last few steps: from the path's end to a place on the step
        if (!w.legs.length) { arrive(res); continue; }
        const pts = w.legs[0].pts, k = Math.floor(w.i), f = w.i - k, a = pts[k], b = pts[Math.min(k + 1, pts.length - 1)];
        const nx = a[0] + (b[0] - a[0]) * f, ny = a[1] + (b[1] - a[1]) * f;
        if (Math.abs(nx - res.x) > 0.01) res.dir = Math.sign(nx - res.x);
        travelled += Math.hypot(nx - res.x, ny - res.y);
        res.x = nx; res.y = ny; res.pose = Math.floor(clock * 4 + res.slotK) % 2 ? "walk-a" : "walk-b";
        if (travelled >= PRINT_EVERY) { travelled = 0; prints.push({ x: Math.round(res.x), y: Math.round(res.y), born: clock }); if (prints.length > PRINTS_MAX) prints.shift(); }
        continue;
      }
      res.t -= dt;
      if (res.t > 0) continue;
      if (res.state === "chat") { const mate = byId.get(res.with); res.state = "idle"; res.with = null; res.t = 1 + r() * 2; res.pose = "wave"; if (mate && mate.state === "chat") { mate.state = "idle"; mate.with = null; mate.t = 2 + r() * 3; mate.pose = "stand"; } continue; }
      if (r() < 0.5 && tryChat(res)) continue;
      if (res.request) { res.t = 6 + r() * 6; res.pose = "stand"; continue; }   // stays by the door with its bubble, to be pressed
      const to = next(res), legs = to ? route(res.at, to) : null;
      if (!legs || !legs.length) { const idle = pickIdle(); res.pose = idle.pose; res.t = idle.t; continue; }
      // step from the door slot onto the path's start, then along it
      leave(res); const start = legs[0].pts[0];
      res.state = "walk"; res.walk = { to, legs: [{ pts: [[res.x, res.y], start] }, ...legs], i: 0 }; res.at = null;
    }
    // pigeons: scatter from anyone walking near, circle away, come back
    const walking = residents.filter(x => x.state === "walk");
    for (const p of pigeons) {
      if (p.state === "ground") {
        if (walking.some(x => Math.hypot(x.x - p.x, x.y - p.y) < SCARE)) { p.state = "fly"; p.pose = "fly"; p.vx = (p.x < flockAt[0] ? -1 : 1) * PIGEON_SPEED * (0.6 + r() * 0.5); p.vy = -PIGEON_SPEED * (0.7 + r() * 0.4); p.t = 12 + r() * 8; continue; }
        p.t -= dt; if (p.t <= 0) { p.pose = p.pose === "peck" ? "stand" : "peck"; p.t = 0.4 + r() * 1.6; if (r() < 0.2) p.dir = -p.dir; }
      } else if (p.state === "fly") {
        p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt;
        if (p.t <= 0) { p.state = "land"; p.x = p.home[0] + (p.vx > 0 ? 160 : -160); p.y = p.home[1] - 120; }
      } else {   // landing: glide back to its spot
        const dx = p.home[0] - p.x, dy = p.home[1] - p.y, d = Math.hypot(dx, dy);
        if (d < 2 || walking.some(x => Math.hypot(x.x - p.home[0], x.y - p.home[1]) < SCARE)) { if (d < 2) { p.x = p.home[0]; p.y = p.home[1]; p.state = "ground"; p.pose = "stand"; p.t = 1; } else p.t = 0; }
        else { p.x += dx / d * PIGEON_SPEED * dt; p.y += dy / d * PIGEON_SPEED * dt; p.dir = Math.sign(dx) || 1; }
      }
    }
    // the cat: every so often, if the shadow has reached its spot, it walks to a sunny one
    cat.t -= dt;
    if (cat.to) { const dx = cat.to[0] - cat.x, dy = cat.to[1] - cat.y, d = Math.hypot(dx, dy); if (d < 1) { cat.to = null; cat.pose = "nap"; } else { cat.x += dx / d * CAT_SPEED * dt; cat.y += dy / d * CAT_SPEED * dt; cat.dir = Math.sign(dx) || 1; } }
    else if (cat.t <= 0) { cat.t = 20; if (shade(cat.x, cat.y)) { const s = sunny(); if (s[0] !== Math.round(cat.x) || s[1] !== Math.round(cat.y)) { cat.to = s; cat.pose = "sit"; } } }
    // the dog walker, mornings only
    const morning = hourNow >= MORNING[0] && hourNow < MORNING[1];
    if (walker.on) { walker.x += walker.dir * 9 * dt; walker.pose = Math.floor(clock * 4) % 2 ? "walk-a" : "walk-b"; if (walker.x > 500 || walker.x < -40) { walker.on = false; walker.t = WALKER_EVERY; } }
    else if (morning) { walker.t -= dt; if (walker.t <= 0) { walker.on = true; walker.dir = r() < 0.5 ? 1 : -1; walker.x = walker.dir > 0 ? -30 : 500; } }
    // footprints fade
    while (prints.length && clock - prints[0].born > PRINT_LIFE) prints.shift();
  }

  return {
    residents, pigeons, cat, walker, prints, edges, route, step,
    time: () => clock, setHour(h) { hourNow = h; },
    // how faded a footprint is (0 new to 1 gone)
    age: p => Math.min(1, (clock - p.born) / PRINT_LIFE),
  };
}
