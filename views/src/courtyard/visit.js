// "Since your last visit": a small summary of the courtyard (per building: windows, lit windows, litter) kept in this
// device's local storage, never in a synced file, so the replay shows what changed since this device last looked.
//   summary(model, at)            -> { v, at, b: { [building id]: [windows, lit, litter] } }
//   readVisit(store, key)         -> the last summary, or null (none, unreadable, or another version)
//   saveVisit(store, key, model)  writes today's
//   changes(prev, model)          -> [{ building, built: [note ids], lit: [note ids], swept }] what grew, lit up or was swept
// store is anything with getItem and setItem (the scene passes localStorage); nothing else is read.
export const VISIT_KEY = "vault-graph-courtyard-visit", VISIT_VERSION = 1;
const isLit = w => w.state === "week" || w.state === "month";

export function summary(model, at = Date.now()) {
  const b = {};
  for (const x of model.buildings || []) b[x.id] = [x.windows.length, x.windows.filter(isLit).length, (model.litter || []).filter(l => l.building === x.id).length];
  return { v: VISIT_VERSION, at, b };
}
export function readVisit(store, key = VISIT_KEY) {
  try { const t = store && store.getItem(key), s = t ? JSON.parse(t) : null; return s && s.v === VISIT_VERSION && s.b && typeof s.b === "object" ? s : null; }
  catch (e) { return null; }   // a store that refuses (private mode) or a damaged entry: no replay, nothing else changes
}
export function saveVisit(store, key = VISIT_KEY, model, at) {
  try { if (store) store.setItem(key, JSON.stringify(summary(model, at))); return true; } catch (e) { return false; }
}
// The newest notes are the ones that were built (a note's age is days since it was edited), so they get the scaffolding
export function changes(prev, model) {
  if (!prev || !prev.b) return [];
  const out = [];
  for (const x of model.buildings || []) {
    const was = prev.b[x.id]; if (!Array.isArray(was)) continue;
    const newest = x.windows.slice().sort((a, b) => (a.age || 0) - (b.age || 0) || a.id.localeCompare(b.id));
    const built = newest.slice(0, Math.max(0, x.windows.length - was[0])).map(w => w.id);
    const lit = newest.filter(w => isLit(w) && !built.includes(w.id)).slice(0, Math.max(0, x.windows.filter(isLit).length - was[1] - built.length)).map(w => w.id);
    const swept = Math.max(0, was[2] - (model.litter || []).filter(l => l.building === x.id).length);
    if (built.length || lit.length || swept) out.push({ building: x.id, built, lit, swept });
  }
  return out;
}
