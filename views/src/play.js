// The clock of a view that moves: one for every scene, so Pause and Speed are the same two buttons everywhere and a scene keeps no
// time of its own. run.js gives each scene the time from here (tick(t, dt)); paused, the time stands still.
//   on       the view may move at all (motion.js); off, it is never running and offers no buttons
//   running  it moves now: on, and not paused
export const SPEEDS = [0.25, 0.5, 1, 2, 4];
const LONGEST = 0.1;   // seconds one drawn frame can show: a slow computer sees it move slowly, not jump

export function makePlay({ on, onChange = () => {}, clock = () => performance.now() / 1000 }) {
  let paused = false, speed = 1, t = clock(), last = t;
  const set = next => {
    if ("speed" in next && SPEEDS.includes(next.speed)) speed = next.speed;
    if ("paused" in next) paused = !!next.paused;
    onChange();
  };
  return {
    on,
    get running() { return on && !paused; },
    get time() { return t; },
    // one frame on: dt is how far the scene moves (seconds, by the speed; 0 paused), real is what the clock on the wall did
    step() {
      const now = clock(), real = Math.min(LONGEST, Math.max(0, now - last)), dt = on && !paused ? real * speed : 0;
      last = now; t += dt;
      return { t, dt, real };
    },
    hold(yes = true) { set({ paused: yes }); },
    // what a host that mounts the view again gives back to set(), so it carries on as it was
    state: () => ({ paused, speed }),
    set,
    buttons: () => (!on ? [] : [
      { label: paused ? "Play" : "Pause", title: paused ? "Let it move again" : "Hold the picture still", run: () => set({ paused: !paused }) },
      { label: `Speed ${speed}×`, short: `${speed}×`, title: "Change how fast it moves", run: () => set({ speed: SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] }) },
    ]),
  };
}
