// Words the scenes share: counts, clipped names, dates.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
// at most n characters: cut after a whole word where one ends in the last two fifths, so no name stops at half a word or at an "&"
export const clip = (s, n) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1), end = s[n - 1] === " " ? n - 1 : cut.lastIndexOf(" ");
  return (end >= n * 0.6 ? cut.slice(0, end) : cut).replace(/[ &·,(+–-]+$/, "") + "…";
};
// a label's name: long where there is room, and at most n characters on a narrow pane (see labels in frame.js)
export const named = (s, n, end = "") => ({ text: clip(s, 34) + end, short: clip(s, n) + end });
// "2026-10-03" -> "Oct 3"
export const dayLabel = d => { const [, m, day] = d.split("-"); return `${MONTHS[+m - 1]} ${+day}`; };
export const daysApart = (a, b) => Math.round(Math.abs(Date.parse(b) - Date.parse(a)) / 86400000);
