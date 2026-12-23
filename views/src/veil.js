// Notes left out of the picture for now (a host's time-lapse hides the ones not written yet), without the scene knowing.
// A scene says what belongs to which note, once, where it builds the thing:
//   tag(mesh, ids)          one entry for each copy of an InstancedMesh, or each point of a Points
//   tag(mesh, ids, per)     a merged mesh or a set of lines: one entry for every `per` vertices
//   whole(object, entry)    the object stands or falls as one
// A tagged mesh whose size is not in its positions names the attribute to shrink instead: userData.shrink (a strip's width, models/ribbon.js)
// An entry is a note's id, a list of ids (a line between two notes: gone when either is) or null (always there).
// The hidden entries are shrunk to nothing just before the drawing and put back just after it, so what the scene, the framing and
// the picking read is always the whole model.
export const tag = (object, notes, per = 1) => { Object.assign(object.userData, { notes, per }); return object; };
export const whole = (object, entry) => { object.userData.note = entry; return object; };

const GROW = 0.35;        // seconds a note takes to grow once it is there
const AWAY = 1e7;         // a point has no size to shrink: it goes where no camera looks

// rise: things grow up from the ground (y = 0) instead of out from their own middle
export function makeVeil(scene, { rise = false, now = () => performance.now() / 1000 } = {}) {
  let hidden = new Set(), epoch = 0, deep = false;
  const born = new Map();   // id -> when it began to grow
  const state = new WeakMap();   // object -> what its buffer on the graphics card holds: { epoch, version, veiled, copy }
  const one = (id, t) => { if (hidden.has(id)) return 0; const b = born.get(id); if (b === undefined) return 1; const f = Math.min(1, Math.max(0, (t - b) / GROW)); return 1 - (1 - f) * (1 - f); };
  const size = (entry, t) => (entry == null ? 1 : Array.isArray(entry) ? entry.reduce((k, id) => Math.min(k, one(id, t)), 1) : one(entry, t));

  function shrinkCopy(a, i, k) {
    const o = i * 16;
    if (rise && k > 0) { a[o + 1] *= k; a[o + 5] *= k; a[o + 9] *= k; a[o + 13] *= k; return; }
    for (const c of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[o + c] *= k;
  }
  function shrinkPart(a, from, to, k, points, sized) {
    if (sized) { for (let i = from; i < to; i++) a[i] *= k; return; }
    if (points) { if (k === 0) for (let i = from; i < to; i++) a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = AWAY; return; }
    if (rise && k > 0) { for (let i = from; i < to; i++) a[i * 3 + 1] *= k; return; }
    let x = 0, y = 0, z = 0; const n = to - from;
    for (let i = from; i < to; i++) { x += a[i * 3]; y += a[i * 3 + 1]; z += a[i * 3 + 2]; }
    x /= n; y /= n; z /= n;
    for (let i = from; i < to; i++) { a[i * 3] = x + (a[i * 3] - x) * k; a[i * 3 + 1] = y + (a[i * 3 + 1] - y) * k; a[i * 3 + 2] = z + (a[i * 3 + 2] - z) * k; }
  }

  // Shrinks what is hidden and answers how to put it back. An object whose buffer already holds the right picture is left alone.
  function on() {
    if (deep) return () => {};
    const t = now(), growing = born.size > 0, undo = [];
    deep = true;
    scene.traverse(o => {
      const { note, notes, per = 1, shrink } = o.userData;
      if (note !== undefined && note !== null && o.visible && size(note, t) === 0) { o.visible = false; undo.push(() => { o.visible = true; }); }
      if (!notes) return;
      const attr = o.isInstancedMesh ? o.instanceMatrix : o.geometry.attributes[shrink || "position"], had = state.get(o);
      if (!hidden.size && !growing) { if (had && had.veiled) { attr.needsUpdate = true; had.veiled = false; } return; }
      if (had && !growing && had.epoch === epoch && had.version === attr.version && had.attr === attr) return;
      // three.js measures an object once, at its first drawing: measured shrunk, it would be cut off later
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); } else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const a = attr.array, copy = had && had.copy && had.copy.length === a.length ? had.copy : new Float32Array(a.length);
      copy.set(a);
      notes.forEach((entry, i) => {
        const k = size(entry, t); if (k === 1) return;
        if (o.isInstancedMesh) { if (i < o.count) shrinkCopy(a, i, k); } else shrinkPart(a, i * per, Math.min((i + 1) * per, attr.count), k, o.isPoints, !!shrink);
      });
      attr.needsUpdate = true;
      state.set(o, { epoch, version: attr.version, attr, veiled: true, copy });
      undo.push(() => a.set(copy));
    });
    for (const [id, b] of born) if (t - b >= GROW) { born.delete(id); epoch++; }
    return () => { for (const f of undo) f(); deep = false; };
  }

  return {
    on,
    // ids to leave out (null: none). grow: those that come back grow into place, else they are there at once
    set(ids, grow) {
      const next = new Set(ids || []), t = now();
      if (grow && ids) { for (const id of hidden) if (!next.has(id)) born.set(id, t); } else born.clear();
      for (const id of next) born.delete(id);
      hidden = next; epoch++;
    },
    get any() { return hidden.size > 0; },
    get growing() { return born.size > 0; },
    hides: entry => entry != null && hidden.size > 0 && (Array.isArray(entry) ? entry.some(id => hidden.has(id)) : hidden.has(entry)),
  };
}
