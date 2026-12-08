// Writes fixtures/sample-subway.json: a map of lines over the sample graph, in the shape the plugin hands the Subway.
//   node scripts/sample_subway.cjs
const fs = require("fs"), path = require("path");
const fix = f => path.join(__dirname, "..", "fixtures", f), data = JSON.parse(fs.readFileSync(fix("sample-graph.json"), "utf8"));
const notes = data.nodes.filter(n => !n.ghost && !n.person && !n.moc);
const lines = [...data.clusters].sort((a, b) => b.size - a.size)
  .map(c => ({ c: c.id, name: c.label || c.name, stops: notes.filter(n => n.cluster === c.id).sort((a, b) => b.inlinks - a.inlinks).slice(0, 7).map(n => n.id) }))
  .filter(l => l.stops.length > 2).slice(0, 6);
// each line also calls at the first stop of the line before it, so there are shafts
const firsts = lines.map(l => l.stops[0]);
lines.forEach((l, i) => { if (i) l.stops.push(firsts[i - 1]); });
const stations = [], seen = new Set();
lines.forEach((l, i) => l.stops.forEach((id, j) => {
  if (seen.has(id)) return;
  seen.add(id);
  const a = (i * Math.PI) / lines.length, t = (j - 3) * 90;
  stations.push({ id, x: Math.round(Math.cos(a) * t + (i - 2) * 40), y: Math.round(Math.sin(a) * t + (j % 2) * 30) });
}));
fs.writeFileSync(fix("sample-subway.json"), JSON.stringify({ lines, stations }) + "\n");
console.log(`${lines.length} lines, ${stations.length} stations`);
