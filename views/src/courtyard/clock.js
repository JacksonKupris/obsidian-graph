// The courtyard's time: the sky by the hour and the season by the month, from a clock the caller passes in (the scene
// passes the real one; a test passes a fixed one). Pure numbers, no drawing, so the scene, the picture script and the
// tests read the same answers.
//   skyAt(date)     -> { key, hour, top, mid, low, tint: [r, g, b, a], glow, stars, sun: { x, up, side }, moon }
//   seasonAt(date)  -> { season, month, through, holiday }
//   shadowOf(foot, sun)  the floor shadow a thing standing on the floor casts: { dx, len } (none at night)

// Six keyframes through the day, eased between (smoothstep), and round from night back to dawn. hour is local time.
//   top, mid, low  the sky from overhead to the horizon haze
//   tint           laid over everything under the sky (dusk and night darken it, golden hour warms it)
//   glow           how strongly lit windows and lamps shine (0 by day, 1 at night)
//   stars          how many stars show (0 to 1)
export const KEYFRAMES = [
  { name: "dawn", hour: 6, top: "#3b4a7a", mid: "#b98aa6", low: "#f0b48c", tint: [70, 50, 110, 0.3], glow: 0.55, stars: 0.25 },
  { name: "morning", hour: 9, top: "#4a7fc0", mid: "#8fc0e4", low: "#e8e2d0", tint: [0, 0, 0, 0], glow: 0, stars: 0 },
  { name: "noon", hour: 12.5, top: "#3f78c0", mid: "#86b8dc", low: "#ece6da", tint: [0, 0, 0, 0], glow: 0, stars: 0 },
  { name: "golden hour", hour: 17.5, top: "#5869a8", mid: "#e3a06a", low: "#ffd08a", tint: [255, 140, 50, 0.16], glow: 0.25, stars: 0 },
  { name: "dusk", hour: 19.5, top: "#272a5c", mid: "#83497a", low: "#dc7458", tint: [45, 30, 90, 0.42], glow: 0.85, stars: 0.4 },
  { name: "night", hour: 22, top: "#0b0d26", mid: "#181b45", low: "#33305c", tint: [14, 16, 52, 0.58], glow: 1, stars: 1 },
];
const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
const ease = f => f * f * (3 - 2 * f);
const hourOf = d => { const t = d instanceof Date ? d : new Date(d); return t.getHours() + t.getMinutes() / 60 + t.getSeconds() / 3600; };

// the two keyframes either side of an hour, and how far from the first to the second (eased)
export function between(hour) {
  const h = ((hour % 24) + 24) % 24, K = KEYFRAMES, n = K.length;
  for (let i = 0; i < n; i++) {
    const a = K[i], b = K[(i + 1) % n], end = b.hour > a.hour ? b.hour : b.hour + 24, at = h >= a.hour ? h : h + 24;
    if (at >= a.hour && at < end) return { a, b, f: ease((at - a.hour) / (end - a.hour)) };
  }
  return { a: K[0], b: K[0], f: 0 };
}

// The sun climbs from SUNRISE to SUNSET, left to right across the sky (the art is lit from the top left, so the morning sun
// is on the left); the moon crosses at night.
// The keyframes are set for a day from SUNRISE to SUNSET; a real day is longer in summer and shorter in winter, so the
// clock's hour is stretched onto them (daylight onto daylight, night onto night) by the day's own sunrise and sunset.
export const SUNRISE = 6, SUNSET = 20;
export function daylight(date) {
  const d = date instanceof Date ? date : new Date(date), day = (d - new Date(d.getFullYear(), 0, 1)) / 864e5, c = Math.cos(2 * Math.PI * (day - 172) / 365);
  return { rise: 6.75 - 1.25 * c, set: 18.75 + 1.75 * c };
}
export function solarHour(hour, { rise, set }) {
  if (hour >= rise && hour <= set) return SUNRISE + (hour - rise) * (SUNSET - SUNRISE) / (set - rise);
  const night = 24 - set + rise, into = (hour - set + 24) % 24;
  return (SUNSET + into * (24 - SUNSET + SUNRISE) / night) % 24;
}
export function skyAt(date) {
  const clockHour = hourOf(date), hour = solarHour(clockHour, daylight(date)), { a, b, f } = between(hour);
  const col = k => mix(rgb(a[k]), rgb(b[k]), f).map(Math.round);
  const tint = mix(a.tint, b.tint, f), day = (hour - SUNRISE) / (SUNSET - SUNRISE);
  const up = day > 0 && day < 1 ? Math.sin(Math.PI * day) : 0;
  const night = ((hour - SUNSET + 24) % 24) / (24 - SUNSET + SUNRISE);   // 0 at sunset to 1 at sunrise
  return {
    key: `${a.name}|${b.name}|${Math.round(f * 24)}`,   // changes about every few minutes of the clock: when the sky is drawn again
    hour: clockHour, name: f < 0.5 ? a.name : b.name,
    top: col("top"), mid: col("mid"), low: col("low"),
    tint: [...tint.slice(0, 3).map(Math.round), +tint[3].toFixed(3)],
    glow: +(a.glow + (b.glow - a.glow) * f).toFixed(3), stars: +(a.stars + (b.stars - a.stars) * f).toFixed(3),
    sun: { x: day, up, side: (day - 0.5) * 2 },
    moon: up > 0 ? null : { x: night, up: Math.sin(Math.PI * Math.min(1, Math.max(0, night))) },
  };
}

// A floor shadow: long when the sun is low, toward the side away from it; none once the sun is down
export function shadowOf(sun) {
  if (!sun || sun.up <= 0.02) return null;
  const len = Math.round(Math.min(28, 4 + 28 * (1 - sun.up) ** 1.2));
  return { len, dx: -Math.round(sun.side * len * 1.3) };
}

// Seasons follow the month (northern year): spring March to May, summer June to August, autumn September to November,
// winter December to February. through: how far into the season (0 to 1), so leaves pile higher as autumn goes on.
// holiday: a small touch in two months (lights in December, pumpkins in October).
export const SEASONS = { spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11], winter: [12, 1, 2] };
export const HOLIDAYS = { 10: "pumpkins", 12: "lights" };
export function seasonAt(date) {
  const d = date instanceof Date ? date : new Date(date), month = d.getMonth() + 1;
  const season = Object.keys(SEASONS).find(s => SEASONS[s].includes(month));
  const days = new Date(d.getFullYear(), month, 0).getDate();
  const through = (SEASONS[season].indexOf(month) + (d.getDate() - 1) / days) / 3;
  return { season, month, through: +through.toFixed(3), holiday: HOLIDAYS[month] || null };
}

// Is a floor point in a building's shadow? The shadow of a building p ({ x, w, foot }) is a band below its foot, len rows
// deep, leaning dx pixels sideways by its far edge. The scene draws the same bands, and the cat naps outside them.
export function inShadow(x, y, placed, sh) {
  if (!sh) return true;   // night: no sunny spot anywhere
  return placed.some(p => { const d = y - p.foot; if (d < 1 || d > sh.len) return false; const s = Math.round(sh.dx * d / sh.len); return x >= p.x + s && x < p.x + p.w + s; });
}
