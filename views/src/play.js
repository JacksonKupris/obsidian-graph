// The clock of a view that moves: one for every scene, so Pause and Speed are the same two buttons everywhere and a scene keeps no
// time of its own. run.js gives each scene the time from here (tick(t, dt)); paused, the time stands still.
//   on       the view may move at all (motion.js; a function where that can change while it is open); off, it is never running and offers no buttons
//   running  it moves now: on, and not paused
export const SPEEDS = [0.25, 0.5, 1, 2, 4];
// the words on the two buttons, for a view with a clock of its own (the plugin's Cosmos) as well
export const PLAY = {
  SPEEDS, next: speed => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length],
  pause: { label: "Pause", title: "Hold the picture still" }, play: { label: "Play", title: "Let it move again" }, speed: { label: "Speed", title: "Change how fast it moves" },
};
const LONGEST = 0.1;   // seconds one drawn frame can show: a slow computer sees it move slowly, not jump

export function makePlay({ on: may, onChange = () => {}, clock = () => performance.now() / 1000 }) {
  const on = typeof may === "function" ? may : () => may;
  let paused = false, speed = 1, t = clock(), last = t;
  const set = next => {
    if ("speed" in next && SPEEDS.includes(next.speed)) speed = next.speed;
    if ("paused" in next) paused = !!next.paused;
    onChange();
  };
  return {
    get on() { return on(); },
    get running() { return on() && !paused; },
    get time() { return t; },
    // one frame on: dt is how far the scene moves (seconds, by the speed; 0 paused), real is what the clock on the wall did
    step() {
      const now = clock(), real = Math.min(LONGEST, Math.max(0, now - last)), dt = on() && !paused ? real * speed : 0;
      last = now; t += dt;
      return { t, dt, real };
    },
    hold(yes = true) { set({ paused: yes }); },
    // what a host that mounts the view again gives back to set(), so it carries on as it was
    state: () => ({ paused, speed }),
    set,
    buttons: () => (!on() ? [] : [
      { ...(paused ? PLAY.play : PLAY.pause), run: () => set({ paused: !paused }) },
      { label: `${PLAY.speed.label} ${speed}×`, short: `${speed}×`, title: PLAY.speed.title, run: () => set({ speed: PLAY.next(speed) }) },
    ]),
  };
}
