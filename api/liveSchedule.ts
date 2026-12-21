const idleAfter = 60_000;
const sleepAfter = 300_000;

// Only one pending request and one one-shot timer per authenticated session.
export function liveSchedule(
  request: (signal: AbortSignal) => Promise<void>,
  available: () => boolean,
) {
  let lastInput = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: AbortController | undefined;
  let stopped = false;
  let paused = false;
  let resumePending = false;
  let lastWake = -Infinity;

  function clear() {
    clearTimeout(timer);
    timer = undefined;
  }

  function schedule(delay: number) {
    clear();
    if (!stopped && !paused && available() && Date.now() - lastInput < sleepAfter)
      timer = setTimeout(poll, delay);
  }

  async function poll() {
    clear();
    if (stopped || paused || !available() || running || Date.now() - lastInput >= sleepAfter)
      return;
    running = new AbortController();
    try {
      await request(running.signal);
    } finally {
      running = undefined;
      if (resumePending) {
        resumePending = false;
        schedule(0);
      } else {
        schedule(Date.now() - lastInput >= idleAfter ? 30_000 : 5_000);
      }
    }
  }

  function pause() {
    paused = true;
    clear();
    lastWake = -Infinity;
    resumePending = false;
    running?.abort();
  }
  function resume() {
    if (stopped || !available()) return;
    const now = Date.now();
    paused = false;
    lastInput = now;
    // A single window restoration may fire focus, pageshow and visibilitychange.
    if (now >= lastWake && now - lastWake < 250) return;
    lastWake = now;
    if (running) resumePending = running.signal.aborted;
    else schedule(0);
  }
  function input() {
    if (stopped || !available()) return;
    const now = Date.now();
    if (now - lastInput >= idleAfter || (!running && timer === undefined)) resume();
    lastInput = now;
  }
  function stop() {
    stopped = true;
    pause();
  }
  schedule(0);
  return { pause, resume, input, stop };
}
