// What the courtyard model asks of Vault Graph, made from the plugin's own rulebook (VGRules) and note actions (VGActions),
// so the courtyard uses the same stale rule, problems, fixes and To review order as the graph and HQ, not copies of them.
//   vaultGraphHost({ VGRules, VGActions, data, review, today }) -> host for courtyardModel
//   review  HQ's saved review state (skipped, hidden kinds...); today  "YYYY-MM-DD" (default: today)
// How the week is going (the weather), from the same list HQ shows:
//   overdue  open tasks past their day: a due date that has passed, or still open from a journal of the last WEEK_DAYS days
//   blocked  scopes waiting on approval for more than BLOCKED_DAYS days
export const WEEK_DAYS = 7, BLOCKED_DAYS = 14;
const TASK_KINDS = new Set(["task", "plan", "carried"]);
export function weekOf(toReview, VGRules, today) {
  const day = today || new Date().toISOString().slice(0, 10);
  let overdue = 0, blocked = 0;
  for (const it of toReview || []) {
    if (TASK_KINDS.has(it.kind)) { const due = VGRules.dueOf(it.text || it.title || ""); if ((due && due < day) || (!due && it.kind === "carried" && it.age >= 1 && it.age <= WEEK_DAYS)) overdue++; }
    else if (it.kind === "approval" && (it.waited || 0) > BLOCKED_DAYS) blocked++;
  }
  return { overdue, blocked };
}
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
    week: weekOf(toReview, VGRules, today || (data && data.hq && data.hq.date)),
  };
}
