// What the courtyard model asks of Vault Graph, made from the plugin's own rulebook (VGRules) and note actions (VGActions),
// so the courtyard uses the same stale rule, problems, fixes and To review order as the graph and HQ, not copies of them.
//   vaultGraphHost({ VGRules, VGActions, data, review, today }) -> host for courtyardModel
//   review  HQ's saved review state (skipped, hidden kinds...); today  "YYYY-MM-DD" (default: today)
export function vaultGraphHost({ VGRules, VGActions, data, review, today } = {}) {
  if (!VGRules || !VGActions) throw new Error("vaultGraphHost: VGRules and VGActions are required");
  const c = { data, api: {} }, fixOf = new Map(VGActions.PROBLEMS.map(p => [p.key, p.fix]));
  // HQ's list, as HQ makes it (src/hq/00-core.js): today's work and what is waiting for review, best first
  const toReview = VGRules.todayList(data, { review: review || {}, today, groups: ["today", "needs"] });
  return {
    isStale: n => VGRules.isStale(n, ((data && data.quality) || {}).stale_days),
    onMap: (m, id) => VGRules.onMap(m, id),
    // the problems that flag a note in every view (VGActions.attention), each with the action the inspector offers for it
    problems: n => VGActions.attention(n, c).map(p => ({ key: p.key, fix: fixOf.get(p.key) || null })),
    toReview,
    people: VGRules.hqPeople(data, toReview),
  };
}
