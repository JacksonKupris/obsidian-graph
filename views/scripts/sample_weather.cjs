// Writes fixtures/sample-weather.json: weather over the sample graph, worked out by the plugin's own maths (VGScience).
// The journals are made up so that every state shows: a storm, topics heating up, topics gone quiet and steady ones.
//   node scripts/sample_weather.cjs
const fs = require("fs"), path = require("path"), S = require("./plugin_science.cjs")("topicWeather", "pressureMap", "weatherFronts", "weatherForViews");
const fix = f => path.join(__dirname, "..", "fixtures", f), data = JSON.parse(fs.readFileSync(fix("sample-graph.json"), "utf8"));
const WEEKS = [[1, 2, 1, 2, 1, 2, 3, 14], [1, 1, 2, 1, 1, 3, 4, 3], [6, 5, 7, 6, 5, 1, 0, 1], [2, 2, 2, 2, 2, 2, 2, 2], [1, 0, 1, 1, 1, 2, 2, 3], [3, 3, 4, 3, 3, 1, 1, 0]];
const big = [...data.clusters].sort((a, b) => b.size - a.size).slice(0, WEEKS.length), notes = [];
const topics = big.map((c, i) => {
  const angle = i * 2.4, far = i ? 190 + 95 * Math.sqrt(i) : 0, x = Math.cos(angle) * far * 1.25, y = Math.sin(angle) * far * 0.9;
  data.nodes.filter(n => n.cluster === c.id && !n.ghost && !n.person && !n.moc).forEach((n, k) => { const r = 26 * Math.sqrt(k), a = k * 2.4; notes.push({ id: n.id, c: c.id, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r }); });
  return { c: c.id, x, y, n: c.size, ...S.topicWeather(WEEKS[i], WEEKS[i].length) };
});
const xs = notes.map(n => n.x), ys = notes.map(n => n.y), map = S.pressureMap(topics, [Math.min(...xs) - 220, Math.min(...ys) - 220, Math.max(...xs) + 220, Math.max(...ys) + 220]);
const fronts = S.weatherFronts(topics, [[big[0].id, big[1].id, 3, 5], [big[0].id, big[2].id, 2, 4], [big[2].id, big[3].id, 2, 3]]);
fs.writeFileSync(fix("sample-weather.json"), JSON.stringify(S.weatherForViews(map, topics, fronts, notes, c => { const k = big.find(b => b.id === c); return k.label || k.name; })) + "\n");
console.log(`${topics.length} topics, ${notes.length} notes, ${map.iso.length} contour lines, ${topics.filter(t => t.storm).length} storm`);
