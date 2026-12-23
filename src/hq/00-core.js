// hq - Vault HQ, the vault's home screen, as three screens: Today (what to do), Work (where each project stands) and
// Past (what got done). Every list is the one Today list (VGRules.todayList) or the vault's own project notes and
// journals, and every change is a shared action (VGActions), so HQ, the graph and the sidebar agree. Plain DOM: the
// plugin's HQ view and the standalone test page mount the same thing. The build joins src/hq/*.js into one closure.
//   mountVaultHQ(root, data, opts) -> { update(data, state), setScreen(name), screen(), next(), palette(), showRows(path),
//                                       pickNote(placeholder, filter), items(), destroy() }
// opts: state { review, hidden } · api (the plugin's viewActions) · ask / input (else HQ's own dialogs) ·
// screen / onScreen(name) · onDone(message) · now (a Date: tests)
// The screens are this list and no other. test_hq_kit.js holds the same list: a screen is added to both, on purpose.
function mountVaultHQ(root, data, opts) {
  opts = opts || {};
  // the screens are named by what you do there: do tasks, look at projects, see what is finished
  const NAME = { today: "To do", work: "Projects", past: "Finished" };
  const SCREENS = [["today", NAME.today, "tasks"], ["work", NAME.work, "folder"], ["past", NAME.past, "past"]];
  // names saved by earlier versions
  const OLD = { home: "today", needs: "today", calendar: "past", people: "work", projects: "work" };
  const known = s => SCREENS.some(x => x[0] === s);
  const screenName = s => (known(s) ? s : OLD[s] || "today");
  const api = opts.api || {};
  let DATA = data || { nodes: [], links: [] }, STATE = opts.state || {}, cur = screenName(opts.screen);
  let sel = null, systemOnly = "", workOnly = "", period = 7, dayOnly = "", routine = false;
  const folds = new Set();
  // acted-on rows leave at once: the host's next data can still be the old one for a moment
  const GONE_HOLD = 5000, goneAt = new Map(), clock = opts.clock || (() => Date.now());
  const takeOff = key => goneAt.set(key, clock());
  const isGone = key => goneAt.has(key) && clock() - goneAt.get(key) < GONE_HOLD;
  const now = () => opts.now || new Date(), day = () => VGRules.localDay(now());
  const esc = VGShared.escapeHtml;
  const plural = VGShared.plural;
  const daysAgo = d => (d ? Math.max(0, Math.round((Date.parse(day()) - Date.parse(String(d).slice(0, 10))) / VGShared.DAY_MS)) : null);
  const agoWords = n => (n === null ? "no date" : n === 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`);

  // ---- the data
  const SOMEDAY = "until:2999-01-01";
  let LIST = [], stale = true;
  // worked out once a draw, however many cards ask for it: render() starts each draw with a clean slate
  let drawn = new Map();
  const perDraw = make => () => { if (!drawn.has(make)) drawn.set(make, make()); return drawn.get(make); };
  const newDraw = () => { drawn = new Map(); };
  const relist = () => { stale = true; newDraw(); };
  function compute() {
    if (!stale) return; stale = false;
    LIST = VGRules.todayList(DATA, { review: STATE.review, hidden: STATE.hidden, today: day(), now: now(), groups: ["today", "needs"] }).filter(it => !isGone(it.key));
  }
  const marks = () => ((STATE.review || {}).hq || {});
  const chosen = () => VGRules.hqFocusItems(LIST, STATE.review, day());
  // documents that collect stories or scopes are not projects of their own (rules: hq.project_documents)
  const projects = perDraw(() => VGRules.hqProjects(DATA).filter(p => !p.document && !isGone(p.path)));
  const systemOfPath = path => { const parts = String(path || "").split("/"); return parts[0] === (VGRules.folders.systems || "Systems") && parts.length > 2 ? parts[1] : ""; };
  const systemNames = perDraw(() => [...new Set(projects().map(p => systemOfPath(p.path)).filter(Boolean))]);
  // a task line has no folder of its own: it belongs to a system it names
  const systemOfText = text => systemNames().find(s => String(text).toLowerCase().includes(s.split(/[ &]/)[0].toLowerCase())) || "";
  const areaOf = it => (it.area !== undefined ? it.area : (it.area = systemOfPath(it.path) || systemOfText(it.title)));
  // Work, Personal or All, kept with the other things you chose. Work is the default, so personal lines stay out of the way and are one press off.
  const SCOPES = [["work", "Work"], ["personal", "Personal"], ["all", "All"]];
  const scopeNow = () => (SCOPES.some(s => s[0] === world.scope) ? world.scope : "work");
  const inScope = it => scopeNow() === "all" || VGRules.isPersonalItem(it) === (scopeNow() === "personal");
  const bySystem = it => !systemOnly || areaOf(it) === systemOnly;
  const inSystem = it => inScope(it) && bySystem(it);
  // finished tasks: the journals' ticked lines, newest first
  function doneRows() {
    const out = [], seen = new Set();
    ((DATA.hq || {}).journals || []).forEach(j => (j.tasks || []).forEach(t => {
      if (String(t.mark).toLowerCase() !== "x") return;
      const on = (String(t.text).match(/✅ ?(\d{4}-\d{2}-\d{2})/) || [])[1]; if (!on) return;
      const title = VGRules.plainTask(t.text), key = `done|${on}|${title.toLowerCase()}`;
      if (!title || seen.has(key)) return; seen.add(key);
      out.push({ key, kind: "done", title, path: j.path, line: t.line, text: t.text, day: on });
    }));
    return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
  }
  const workNews = x => VGRules.workNews(x.title);
  const tidy = x => !VGRules.isRoutine(x.title);   // not a machine's alert
  // what counts as finished work, everywhere a number of finished things is shown
  const counted = rows => rows.filter(x => tidy(x) && inSystem(x));

  // ---- the frame's element and the message with Undo
  const el = document.createElement("div");
  const toastEl = document.createElement("div"); toastEl.className = "vg-hq-toast"; toastEl.hidden = true; toastEl.setAttribute("role", "status");
  let toastTimer = null;
  function toast(msg, undo, bad) {
    clearTimeout(toastTimer);
    toastEl.classList.toggle("is-bad", !!bad); toastEl.setAttribute("role", bad ? "alert" : "status");
    toastEl.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button" class="vg-hq-link" data-undo>Undo</button>' : ""}`; toastEl.hidden = false;
    const b = toastEl.querySelector("[data-undo]"); if (b) b.onclick = () => { toastEl.hidden = true; undo(); };
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, undo ? 8000 : 3500);
  }
