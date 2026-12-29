// A short eased move from one number to another, driven by a scene's tick. A picture that isn't moving never ticks,
// so value() stays null and the scene keeps showing where the move ends. One nobody is looking at gets no more frames, so it
// ends at once (step's unseen).
export function glide(seconds) {
  let go = null;
  return {
    run(from, to) { go = { from, to, since: null }; },
    stop() { go = null; },
    // the value at time t (seconds): null when there is no move; the last call gives `to` and ends it
    step(t, unseen = false) {
      if (!go) return null;
      if (go.since === null) go.since = t;
      const u = unseen ? 1 : Math.min(1, (t - go.since) / seconds), value = go.from + (go.to - go.from) * u * u * (3 - 2 * u), done = u === 1;
      if (done) go = null;
      return { value, done };
    },
  };
}
