// What the scenes ask about a note. These are the plugin's rules (src/view/00-core.js and 20-maps.js there), copied
// until the plugin's own views are gone; change one there and here together.

// a person, a map of content or a note that doesn't exist yet: not a note of the vault's own writing
export const special = n => !!(n.person || n.ghost || n.moc);

// How much a note matters, 0 to 1: links in, mentions, how much runs through it, recent activity.
export function importanceOf(nodes) {
  const own = nodes.filter(n => !special(n)), top = f => Math.max(1e-9, ...own.map(f));
  const max = { i: top(n => Math.log1p(n.inlinks || 0)), m: top(n => Math.log1p(n.mentions || 0)), b: top(n => n.bc || 0), r: top(n => Math.log1p(n.recent || 0)) };
  return n => (0.4 * Math.log1p(n.inlinks || 0)) / max.i + (0.3 * Math.log1p(n.mentions || 0)) / max.m + (0.2 * (n.bc || 0)) / max.b + (0.1 * Math.log1p(n.recent || 0)) / max.r;
}

// the same number for the same text, every run (FNV-1a)
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// How lively a note is, 0 to 1: edited within the last week, or edited often lately. `maxRecent` is the vault's busiest note's `recent`.
export const activityOf = nodes => {
  const maxRecent = Math.max(1, ...nodes.filter(n => !special(n)).map(n => n.recent || 0));
  return n => (special(n) ? 0 : Math.min(1, Math.exp(-(n.age || 0) / 7) + (0.6 * (n.recent || 0)) / maxRecent));
};

// each topic's map of content (the first of its maps)
// a topic's name on screen: its map's name when it has one, else the words found in its notes. The plugin's clusterName is the same rule.
export const topicName = c => (c ? c.label || c.name : undefined);
export const topicMaps = data => {
  const maps = new Map();
  for (const n of data.nodes) if (n.moc && !maps.has(n.cluster)) maps.set(n.cluster, n);
  return maps;
};

// Untouched for longer than the vault's own limit (data.quality.stale_days, 180 when the data doesn't say). A record (finished work,
// a meeting, a log) is meant to stay as written, so it never goes stale. The host says which notes are records (node.record, the
// plugin's VGRules.isRecord); with no word from it, a note named for a day is one.
const isRecord = n => (typeof n.record === "boolean" ? n.record : /\d{4}-\d{2}-\d{2}/.test(n.name || ""));
// what stale means, in the words a key uses
export const staleWords = data => `not edited in ${(data && data.quality && data.quality.stale_days) || 180}+ days`;
export const staleOf = data => {
  const days = (data.quality && data.quality.stale_days) || 180;
  return n => !special(n) && !isRecord(n) && (n.age || 0) > days;
};
