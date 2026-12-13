  // ---- the world outside the vault, on the front page: headlines and the weather. Both are fetched by the host
  // (api.fetchText), because a page may not read other sites itself. Nothing about the vault or the person is sent:
  // a feed is a plain GET, and the weather service gets only the town that was typed here.
  // What you chose is `world`, saved by the host; what was fetched is kept for half an hour and never saved.
  const FEEDS = [
    ["Ubuntu security", "Ubuntu", "https://ubuntu.com/security/notices/rss.xml", true],
    ["AWS security", "AWS", "https://aws.amazon.com/security/security-bulletins/rss/feed/", true],
    ["Krebs on Security", "Security news", "https://krebsonsecurity.com/feed/", false],
    ["AWS databases", "AWS", "https://aws.amazon.com/blogs/database/feed/", true],
    ["Planet MySQL", "MySQL", "https://planet.mysql.com/rss20.xml", true],
    ["Cloudflare changes", "Cloudflare", "https://developers.cloudflare.com/changelog/rss/index.xml", true],
    ["Percona", "MySQL", "https://www.percona.com/blog/feed/", false],
    ["Obsidian", "Obsidian", "https://obsidian.md/changelog.xml", false],
    ["Hacker News", "General tech", "https://hnrss.org/frontpage?points=150", true],
    ["Simon Willison", "AI and tools", "https://simonwillison.net/atom/everything/", true],
    ["Claude Code", "AI and tools", "https://github.com/anthropics/claude-code/releases.atom", false],
  ];
  // a topic is a technology: what the headlines are about. The words say how many open tasks mention it.
  const MENTION = { Ubuntu: /ubuntu|usn-/i, AWS: /\baws\b|amazon/i, MySQL: /mysql|percona/i, Cloudflare: /cloudflare/i, Obsidian: /obsidian/i, "Security news": /security|vulnerab/i, "AI and tools": /\bclaude\b|\bAI\b|\bllm\b/i };
  const topicsOf = list => [...new Set(list.map(f => f[1]))];
  const mentions = topic => (MENTION[topic] ? LIST.filter(it => MENTION[topic].test(it.title)).length : 0);
  const FRESH_MS = 30 * 60000, WAIT_MS = 10000, HEADLINES = 6;
  const world = Object.assign({ feeds: {}, custom: [], saved: [], town: null, news: true, weather: true }, opts.world);
  const saveWorld = () => { if (opts.onWorld) opts.onWorld(world); };
  const fetched = new Map();   // url -> { at, items | data, failed, busy }
  const allFeeds = () => [...FEEDS, ...world.custom.map(f => [f.name, "Your feeds", f.url, true])];
  const feedOn = f => (f[2] in world.feeds ? world.feeds[f[2]] : f[3]);
  const secure = url => /^https:\/\//i.test(String(url || ""));
  let newsKind = "All", closed = false;
  // one fetch per address at a time, at most every half hour, and a slow site counts as failed
  function load(url, read) {
    const had = fetched.get(url);
    if (had && (had.busy || clock() - had.at < FRESH_MS)) return had;
    const entry = Object.assign({}, had, { busy: true, at: clock() });
    fetched.set(url, entry);
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("no answer")), WAIT_MS); });
    Promise.race([api.fetchText(url), late]).then(read).then(value => { Object.assign(entry, { value, failed: false }); }, () => { entry.failed = true; })
      .then(() => { clearTimeout(timer); entry.busy = false; if (!closed && !el.querySelector(".vg-hq-dialog")) render(); });
    return entry;
  }
  // RSS and Atom alike. Everything is read as text: a feed's markup never reaches the page
  function readFeed(text) {
    const doc = new DOMParser().parseFromString(text, "text/xml");
    if (doc.querySelector("parsererror")) throw new Error("not a feed");
    const of = (item, ...names) => { for (const n of names) { const x = item.getElementsByTagName(n)[0]; if (x && x.textContent.trim()) return x.textContent.trim(); } return ""; };
    const plain = html => new DOMParser().parseFromString(html, "text/html").body.textContent.replace(/\s+/g, " ").trim();
    // newest first by their own dates (not every feed lists them that way); only those kept are read in full
    const dated = [...doc.querySelectorAll("item, entry")].map(item => ({ item, when: Date.parse(of(item, "pubDate", "updated", "published", "dc:date")) || 0 }));
    return dated.sort((a, b) => b.when - a.when).slice(0, 15).map(({ item, when }) => {
      const links = [...item.getElementsByTagName("link")], atom = links.find(l => l.getAttribute("href") && (l.getAttribute("rel") || "alternate") === "alternate");
      return { title: plain(of(item, "title")), url: atom ? atom.getAttribute("href") : of(item, "link"), when, summary: plain(of(item, "description", "summary", "content")).slice(0, 400) };
    }).filter(x => x.title && secure(x.url));
  }
  // the newest of each feed, then the second newest of each, so a busy feed cannot push the others out
  function headlines(feeds) {
    const lists = feeds.map(f => ((fetched.get(f[2]) || {}).value || []).map(x => ({ ...x, source: f[0] }))), out = [];
    for (let i = 0; out.length < HEADLINES && lists.some(l => l[i]); i++) out.push(...lists.map(l => l[i]).filter(Boolean).sort((a, b) => b.when - a.when));
    return out.slice(0, HEADLINES);
  }
  const ageWords = when => { if (!when) return ""; const h = Math.floor((now().getTime() - when) / 3600000); return h < 1 ? "just now" : h < 24 ? `${h}h ago` : agoWords(Math.floor(h / 24)); };
  const newsItem = x => ({ key: `news|${x.url}`, kind: "news", title: x.title, url: x.url, summary: x.summary, state: x.source, area: "" });
  const readIt = it => window.open(it.url, "_blank", "noopener");
  async function readLater(it) {
    if (world.saved.includes(it.url)) return toast("Already added");
    try { await api.capture(`Read: ${it.title} (${it.state})`, "task"); world.saved = [...world.saved, it.url].slice(-100); saveWorld(); toast("Added to today"); render(); }
    catch (e) { toast(`Couldn't add it: ${(e && e.message) || e}`, null, true); }
  }
  function newsSheet() {
    if (!world.news || !api.fetchText) return null;
    const on = allFeeds().filter(feedOn), shownFeeds = on.filter(f => newsKind === "All" || f[1] === newsKind);
    on.forEach(f => load(f[2], readFeed));
    const list = headlines(shownFeeds), busy = on.some(f => (fetched.get(f[2]) || {}).busy);
    const lines = list.map(x => {
      const saved = world.saved.includes(x.url), r = row(newsItem(x), { sub: [x.source, ageWords(x.when)].filter(Boolean).join(" · "), action: api.capture ? [saved ? "Saved" : "Add as task", () => readLater(newsItem(x))] : undefined });
      const b = r.querySelector(".vg-hq-btn"); if (b) b.setAttribute("aria-label", `${saved ? "Saved" : "Add as task"}: ${x.title}`);
      r.classList.toggle("is-saved", saved);
      return r;
    });
    const none = busy ? node('<p class="vg-hq-rest">Loading headlines…</p>') : empty(shownFeeds.length ? "Couldn't load these headlines. " : "No topics chosen. ", shownFeeds.length ? ["Try again", () => { shownFeeds.forEach(f => fetched.delete(f[2])); render(); }] : ["Choose topics", chooseFeeds]);
    const names = topicsOf(on), about = names.length ? `Headlines about ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` and ${names.length - 3} more` : ""}` : "";
    const box = sheet([kick("News", button("Choose topics", chooseFeeds, { link: true, key: "choosefeeds" })), ...(about ? [node(`<p class="vg-hq-rest">${esc(about)}</p>`)] : []), filters(["All", ...names].map(k => [k, newsKind === k, () => { newsKind = k; render(); }])), ...(lines.length ? lines : [none])], "vg-hq-news");
    return box;
  }
  function chooseFeeds() {
    const list = node('<div class="vg-hq-choices"></div>');
    const draw = () => list.replaceChildren(...topicsOf(allFeeds()).flatMap(topic => {
      const mine = allFeeds().filter(f => f[1] === topic), anyOn = mine.some(feedOn), n = mentions(topic);
      const all = button(anyOn ? "Turn this topic off" : "Turn this topic on", () => { mine.forEach(f => { world.feeds[f[2]] = !anyOn; }); saveWorld(); draw(); list.querySelector(`[data-key="topic|${CSS.escape(topic)}"]`).focus(); }, { key: `topic|${topic}` });
      return [heading(topic, n ? plural(n, "open task") + " mention it" : undefined), all, ...mine.flatMap(feedButton)];
    }));
    const feedButton = f => {
      const state = fetched.get(f[2]), b = button(`${f[0]}${feedOn(f) && state && state.failed ? " · didn't answer" : ""}`, () => { world.feeds[f[2]] = !feedOn(f); saveWorld(); draw(); list.querySelector(`[data-key="feed|${CSS.escape(f[2])}"]`).focus(); }, { link: true, key: `feed|${f[2]}` });
      b.setAttribute("aria-pressed", String(feedOn(f)));
      if (!world.custom.some(c => c.url === f[2])) return [b];
      // one you added can go again
      return [b, button(`Remove ${f[0]}`, () => { world.custom = world.custom.filter(c => c.url !== f[2]); saveWorld(); draw(); address.focus(); }, { link: true })];
    };
    draw();
    const address = field("Add a feed: https://…"), add = button("Add", () => {
      const url = address.value.trim();
      if (!secure(url)) return toast("A feed address starts with https://", null, true);
      if (!allFeeds().some(f => f[2] === url)) world.custom.push({ name: new URL(url).hostname.replace(/^www\./, ""), url });
      address.value = ""; saveWorld(); draw();
    });
    address.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); add.click(); } };
    const d = openDialog("Choose topics", [list, address, footer(add, button("Close", () => d.close(), { primary: true }))], list.querySelector("button"));
    d.box.onclosed = () => render();
  }
  // ---- weather (Open-Meteo, no key)
  const SKY = [[0, "Clear"], [1, "Mostly clear"], [2, "Partly cloudy"], [3, "Cloudy"], [45, "Fog"], [51, "Drizzle"], [61, "Rain"], [71, "Snow"], [80, "Showers"], [95, "Storms"]];
  const sky = code => [...SKY].reverse().find(s => code >= s[0])[1];
  const fahrenheit = () => /^en-US/i.test(navigator.language || "");
  const forecastUrl = t => `https://api.open-meteo.com/v1/forecast?latitude=${t.lat}&longitude=${t.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto${fahrenheit() ? "&temperature_unit=fahrenheit" : ""}`;
  const readForecast = text => { const d = JSON.parse(text); if (!d.current || !d.daily) throw new Error("no forecast"); return d; };
  const deg = n => `${Math.round(n)}°`;
  const wetWords = p => (p >= 50 ? `Rain likely (${p}%)` : p >= 20 ? `Rain possible (${p}%)` : "No rain expected");
  function weatherCard() {
    if (!world.weather || !api.fetchText) return null;
    const town = world.town, got = town && load(forecastUrl(town), readForecast), w = got && got.value;
    const b = button("", weatherDialog, { link: true, key: "weather" });
    b.classList.add("vg-hq-weather");
    b.innerHTML = !town ? "Add weather"
      : !w ? `${esc(town.name)}: ${got.busy ? "loading" : "weather didn't load"}`
        : `${sky(w.current.weather_code)} ${deg(w.current.temperature_2m)} · ${esc(town.name)} · ${wetWords(w.daily.precipitation_probability_max[0])}`;
    b.title = town && w ? `${town.name}: ${deg(w.daily.temperature_2m_max[0])} high, ${deg(w.daily.temperature_2m_min[0])} low` : "";
    return b;
  }
  function weatherDialog() {
    const town = world.town, w = town && (fetched.get(forecastUrl(town)) || {}).value;
    const days = w ? w.daily.time.map((d, i) => `<p><b>${new Date(`${d}T12:00`).toLocaleDateString("en-US", { weekday: "short" })}</b> ${sky(w.daily.weather_code[i])} · ${deg(w.daily.temperature_2m_max[i])} / ${deg(w.daily.temperature_2m_min[i])} · ${wetWords(w.daily.precipitation_probability_max[i])}</p>`).join("") : "";
    const info = node(`<div>${days}<p class="vg-hq-rest">The town you type is sent to Open-Meteo to find its forecast.</p></div>`);
    const name = field("Town", town ? town.name : ""), found = node('<div class="vg-hq-choices" aria-live="polite"></div>');
    const pick = r => { world.town = { name: r.name, lat: r.latitude, lon: r.longitude }; saveWorld(); d.close(); render(); };
    async function find() {
      const q = name.value.trim(); if (!q) return;
      found.replaceChildren(node('<p class="vg-hq-rest">Searching…</p>'));
      try {
        const got = JSON.parse(await api.fetchText(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`)).results || [];
        found.replaceChildren(...(got.length ? got.map(r => button([r.name, r.admin1, r.country_code].filter(Boolean).join(", "), () => pick(r), { link: true })) : [node('<p class="vg-hq-rest">No town by that name.</p>')]));
        const first = found.querySelector("button"); if (first) first.focus();
      } catch (e) { found.replaceChildren(node('<p class="vg-hq-rest">Couldn\'t reach the weather service.</p>')); }
    }
    name.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); find(); } };
    const remove = town && button("Remove the town", () => { world.town = null; saveWorld(); d.close(); render(); });
    const d = openDialog("Weather", [info, name, found, footer(...[remove, button("Find", find, { primary: true }), button("Close", () => d.close())].filter(Boolean))], name);
  }
  // under Customise: either can be switched off, and then nothing is fetched for it
  const worldSwitches = () => (api.fetchText ? [["news", "News"], ["weather", "Weather"]].map(([k, label]) => button(label, () => { world[k] = !world[k]; saveWorld(); render(); }, { on: world[k], key: `world|${k}` })) : []);
