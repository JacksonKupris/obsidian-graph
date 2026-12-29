// What perf.js says once it has measured. rows: one per view measured; keys: the views asked for; budget: busy % allowed.
// A run that measured nothing (it stopped because the computer was in use) is a failure, never "within budget".
// Of several readings of the same view, the calmest: whatever else the computer is doing can only add to one.
const SPREAD = 10;   // points between the calmest and the busiest worth showing
exports.best = samples => ({ ...samples.reduce((a, b) => (b.busy < a.busy ? b : a)), worst: Math.max(...samples.map(s => s.busy)) });
exports.busy = s => (s.worst - s.busy > SPREAD ? `${s.busy}% (up to ${s.worst}%)` : `${s.busy}%`);
exports.verdict = (rows, keys, budget) => {
  if (!rows.length) return { failed: true, over: false, text: "Nothing was measured. Run it again while the computer is not in use." };
  const over = rows.flatMap(r => Object.keys(budget).filter(k => r[k].busy > budget[k]).map(k => `${r.key}: ${k} ${r[k].busy}% (budget ${budget[k]}%)`));
  const within = rows.length < keys.length ? `${rows.length} of ${keys.length} views were measured, and they are within budget.` : "Every view is within budget.";
  return { failed: false, over: over.length > 0, text: over.length ? ["Over budget:", ...over].join("\n  ") : within };
};
