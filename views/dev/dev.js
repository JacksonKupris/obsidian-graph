// The dev page: what a host does, in the least code. /dev.html?view=city|cas9|genome|cones|loadpaths|modes|slime&guide=text
// window.__DATA is the sample graph and window.__FOLD the sample fold, window.__WEB the sample Food web, window.__SUBWAY the sample Subway map, window.__WEATHER the sample Weather (build.js puts them in the page).
// For the tests: window.__views (the mounted view), __opened, __actions, __tilts, __error, and __mount(view, inputs, data) to mount again.
(() => {
  const V = VaultGraphViews, host = document.getElementById("host"), q = new URLSearchParams(location.search);
  const bar = document.createElement("div");
  bar.style.cssText = "position:absolute;right:8px;top:8px;z-index:2;display:flex;flex-direction:column;gap:6px;align-items:flex-end;font:13px system-ui";
  document.body.appendChild(bar);
  const said = document.createElement("span");
  said.id = "said";
  window.__actions = [];
  window.__tilts = [];
  // a stand-in for the plugin's Guide scan: the notes whose name has the guide (exact), or its first word (a look-alike)
  const scanFor = guide => {
    if (!guide) return undefined;
    const g = guide.toLowerCase(), first = g.split(/\s+/)[0], notes = [];
    for (const n of window.__DATA.nodes) { const name = n.name.toLowerCase(); if (name.includes(g)) notes.push({ path: n.id, hits: 1 }); else if (first.length > 2 && name.includes(first.slice(0, 3))) notes.push({ path: n.id, hits: 0 }); }
    return { guide, where: "in note names", notes };
  };
  window.__scanFor = scanFor;
  // the views whose extra input is made for the sample graph: another graph can't be drawn with it (scripts/look3d.js skips them)
  const NEEDS = { genome: { input: "fold", global: "__FOLD" }, foodweb: { input: "web", global: "__WEB" }, neural: { input: "brain", global: "__BRAIN" }, subway: { input: "subway", global: "__SUBWAY" }, weather: { input: "weather", global: "__WEATHER" } };
  window.__needs = NEEDS;
  window.__mount = (view, inputs, data) => {
    if (window.__views) window.__views.dispose();
    pick.value = view; window.__views = null; window.__opened = null; window.__error = null; window.__actions.length = 0; said.textContent = "";
    try {
      window.__views = V.mountViews(host, {
        view, data: data || window.__DATA, theme: window.__theme, motion: !!window.__motion,   // __motion: a test of a view that moves · __theme: a test draws in a host's colours
        inputs: { ...(inputs || (NEEDS[view] ? { [NEEDS[view].input]: window[NEEDS[view].global] } : view === "cas9" ? { scan: scanFor(q.get("guide")) } : {})), ...(window.__quality ? { quality: window.__quality } : {}) },   // __quality: a test draws as another device would
        onOpen(id) { window.__opened = id; said.textContent = "Open: " + id; },
        onTilt(on) { window.__tilts.push(on); },
        onAction(name, detail) {
          window.__actions.push(name); window.__actionDetail = detail || null; said.textContent = "Action: " + name;
          // Day / Night is the host's choice to keep: mount the view again with it, turned as it was
          if (name === "look") setTimeout(() => { const asked = [...window.__actions], turn = window.__views.turn(); window.__mount(view, { ...inputs, ...detail }, data); window.__views.turn(turn); window.__actions.push(...asked); window.__actionDetail = detail; });
        },
      });
    } catch (e) {
      window.__error = e.message;
      said.textContent = "Failed: " + e.message;
    }
    return window.__views;
  };
  // one picker, not a button per view: a column of buttons grew over the view's own buttons as views were added
  const pick = document.createElement("select"), first = q.get("view") || "city";
  pick.title = "The view shown";
  pick.style.cssText = "background:#0b0e16;color:#e8ecf4;border:1px solid #5b6478;border-radius:8px;padding:6px 8px;font:13px system-ui";
  for (const v of V.VIEWS) { const o = document.createElement("option"); o.value = v.id; o.textContent = v.name; o.title = v.hint; pick.appendChild(o); }
  pick.value = first;
  pick.onchange = () => { history.replaceState(null, "", "?view=" + pick.value + (q.get("guide") ? "&guide=" + encodeURIComponent(q.get("guide")) : "")); window.__mount(pick.value); };
  if (innerWidth < 460) { bar.style.top = "4px"; pick.style.cssText += ";max-width:130px;padding:3px 4px;font-size:12px"; }
  if (innerWidth < 460) { bar.style.top = "4px"; pick.style.cssText += ";max-width:130px;padding:3px 4px;font-size:12px"; }
  bar.appendChild(said); bar.appendChild(pick);
  addEventListener("resize", () => window.__views && window.__views.resize());
  window.__mount(first);
})();
