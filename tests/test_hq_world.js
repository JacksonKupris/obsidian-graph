#!/usr/bin/env node
// News and weather on the front page, with a stand-in for the other sites: what is shown, what is asked for, what a
// failing or hostile feed does. The real addresses are checked by hand (they change without asking us).
const { openPage, sleep, checks, finish } = require("./kit");
const env = require("./env");
const OPTS = `api: (window.__asked = [], window.__tasks = [], window.__world = null, {
  openNote: () => {}, hqFocus: async () => {}, hqMark: async () => {}, setTaskStatus: async () => {},
  capture: async text => { window.__tasks.push(text); },
  fetchText: async url => {
    window.__asked.push(url);
    if (url.includes("geocoding-api")) return JSON.stringify({ results: [{ name: "Springfield", admin1: "IL", country_code: "US", latitude: 39.8, longitude: -89.6 }] });
    if (url.includes("api.open-meteo")) return JSON.stringify({ current: { temperature_2m: 41.4, weather_code: 61 }, daily: { time: ["2026-12-08"], weather_code: [61], temperature_2m_max: [45], temperature_2m_min: [33], precipitation_probability_max: [70] } });
    if (url.includes("ubuntu.com")) throw new Error("down");
    if (url.includes("planet.mysql")) return "<html>not a feed";
    if (url.includes("hnrss")) return '<rss><channel>' + [1,2,3,4,5,6,7,8].map(n => '<item><title>Busy week number ' + n + ': part two</title><link>https://example.com/h' + n + '</link><pubDate>Tue, 08 Dec 2026 1' + (n % 10) + ':00:00 GMT</pubDate></item>').join("") + '</channel></rss>';
    if (url.includes("simonwillison")) return '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Quiet one &lt;img src=x onerror=window.__pwned=1&gt;</title><link rel="alternate" href="https://example.com/s1"/><updated>2026-12-01T00:00:00Z</updated><summary type="html">&lt;p&gt;The &lt;b&gt;summary&lt;/b&gt;&lt;/p&gt;</summary></entry><entry><title>Not secure</title><link href="javascript:alert(1)"/></entry></feed>';
    return "<rss><channel></channel></rss>";
  } }), layout: "front", onWorld: w => { window.__world = JSON.parse(JSON.stringify(w)); },`;
(async () => {
  const tab = await openPage({ html: env.hqPage(OPTS) });
  const { fails, ok: check } = checks();
  const ev = js => tab.ev(js);
  try {
    if (!await tab.waitFor("window.vaultHQ ? 1 : 0", 30000)) throw new Error("HQ didn't mount");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
    await ev(`window.vaultHQ.setScreen("today")`); await sleep(500);
    check(await ev(`!window.__asked.some(u => u.includes("open-meteo"))`), "the weather service was asked before any town was typed");
    check(await ev(`window.__asked.every(u => u.startsWith("https://"))`), "a feed was fetched without https");
    check(await ev(`!window.__asked.some(u => u.includes("krebs"))`), "a feed that is switched off was fetched");
    const titles = await ev(`[...document.querySelectorAll(".vg-hq-news .vg-hq-item .vg-hq-a")].map(x => x.textContent)`);
    check(titles.length === 6, "expected six headlines, got " + titles.length);
    check(titles.some(t => t.startsWith("Quiet one")), "a busy feed pushed the quiet one out");
    check(!titles.includes("Not secure"), "a link that is not https was offered");
    check(await ev(`!window.__pwned && !document.querySelector(".vg-hq-news img")`), "markup from a feed reached the page");
    check(titles.some(t => /^Busy week number \d: part two$/.test(t)), "a headline was cut at its colon");
    check(await ev(`[...document.querySelectorAll(".vg-hq-news .vg-hq-item button")].every(b => b.getAttribute("aria-label")?.startsWith("Add as task: "))`), "every Add as task has the same name");
    await ev(`document.querySelector(".vg-hq-news .vg-hq-item button").click()`); await sleep(200);
    check(await ev(`(() => { const b = document.querySelector(".vg-hq-news .vg-hq-item button"); const label = b.textContent; b.click(); return label === "Saved" && window.__tasks.length === 1; })()`), "Add as task could add the same task twice");
    await ev(`window.__tasks.length = 0; window.vaultHQ.update(null)`); await sleep(100);
    check(await ev(`window.__asked.filter(u => u.includes("hnrss")).length === 1`), "a redraw fetched the feed again");
    await ev(`[...document.querySelectorAll(".vg-hq-news .vg-hq-item")].find(x => x.textContent.includes("Quiet one")).click()`); await sleep(200);
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-panel").textContent; return t.includes("The summary") && t.includes("Read it on the site") && t.includes("Add as task"); })()`), "pressing a headline did not open its summary and actions");
    await ev(`[...document.querySelectorAll(".vg-hq-panel button")].find(b => b.textContent === "Add as task").click()`); await sleep(100);
    check(await ev(`window.__tasks.length === 1 && window.__tasks[0].startsWith("Read: Quiet one") && !window.__tasks[0].includes("http")`), "reading was not added as a task without a raw address");
    await ev(`window.vaultHQ.setScreen("work"); window.vaultHQ.setScreen("today")`);
    await ev(`[...document.querySelectorAll(".vg-hq-news .vg-hq-filters button")].find(b => b.textContent === "Ubuntu").click()`); await sleep(200);
    check(await ev(`!!document.querySelector(".vg-hq-news .vg-hq-empty button")`), "feeds that failed leave a dead end");
    // topics are technologies: the card names them, and one switch turns a whole topic on or off
    check(await ev(`/^Headlines about /.test((document.querySelector(".vg-hq-news .vg-hq-rest") || {}).textContent || "")`), "the News card does not say what its headlines are about");
    check(await ev(`(() => { const chips = [...document.querySelectorAll(".vg-hq-news .vg-hq-filters button")].map(b => b.textContent); return chips[0] === "All" && chips.includes("Ubuntu") && chips.includes("AWS") && !chips.some(c => /Your stack|Security$|^Reading$/.test(c)); })()`), "the filters are not named after technologies");
    await ev(`document.querySelector('[data-key="choosefeeds"]').click()`); await sleep(150);
    check(await ev(`[...document.querySelectorAll(".vg-hq-dialog h2")].some(h => h.textContent.startsWith("Ubuntu")) && !!document.querySelector('.vg-hq-dialog [data-key="topic|Ubuntu"]')`), "Choose topics has no Ubuntu topic with its own switch");
    await ev(`document.querySelector('.vg-hq-dialog [data-key="topic|AWS"]').click()`); await sleep(150);
    check(await ev(`Object.entries(window.__world.feeds).filter(([u, on]) => /aws[.]amazon[.]com/.test(u)).every(([, on]) => on === false) && Object.keys(window.__world.feeds).filter(u => /aws[.]amazon[.]com/.test(u)).length === 2`), "turning the AWS topic off did not turn off both of its sources");
    await ev(`document.querySelector('.vg-hq-dialog [data-key="topic|AWS"]').click()`); await sleep(150);
    check(await ev(`Object.entries(window.__world.feeds).filter(([u]) => /aws[.]amazon[.]com/.test(u)).every(([, on]) => on === true)`), "turning the AWS topic back on did not turn its sources on");
    await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent === "Close").click()`); await sleep(150);
    await ev(`document.querySelector('[data-key="choosefeeds"]').click()`);
    await ev(`(() => { const i = document.querySelector(".vg-hq-dialog input"); i.value = "https://mistyped.example/feed"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`); await sleep(150);
    check(await ev(`window.__world.custom.length === 1`), "Enter did not add a feed");
    check(await ev(`(() => { const b = [...document.querySelectorAll(".vg-hq-dialog button")].find(x => x.textContent === "Remove mistyped.example"); if (b) b.click(); return !!b && window.__world.custom.length === 0; })()`), "a mistyped feed could not be removed");
    await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent === "Close").click()`); await sleep(150);
    await ev(`document.querySelector(".vg-hq-weather").click()`);
    await ev(`(() => { const i = document.querySelector(".vg-hq-dialog input"); i.value = "Springfield"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`); await sleep(300);
    await ev(`[...document.querySelectorAll(".vg-hq-dialog button")].find(b => b.textContent.startsWith("Springfield")).click()`); await sleep(400);
    check(await ev(`window.__world && window.__world.town && window.__world.town.name === "Springfield"`), "the town was not saved");
    check(await ev(`(() => { const t = document.querySelector(".vg-hq-weather").textContent; return t.includes("41°") && t.includes("Rain") && t.includes("Springfield"); })()`), "the weather did not show");
    await ev(`(() => { document.querySelectorAll(".vg-hq-nav details").forEach(d => { d.open = true; }); [...document.querySelectorAll(".vg-hq-nav button")].find(b => b.textContent === "News").click(); })()`); await sleep(200);
    check(await ev(`!document.querySelector(".vg-hq-news") && window.__world.news === false`), "News could not be switched off");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await sleep(300);
    check(await ev(`(() => { const m = document.querySelector(".vg-hq-main"); return m.scrollWidth - m.clientWidth <= 1; })()`), "the weather card scrolls the phone sideways");
  } catch (e) { fails.push("crashed: " + e.message); }
  await tab.close();
  finish(fails, "News and weather: only what was chosen is asked for, safe headlines, one fetch, a way out of failures", "world");
})();
