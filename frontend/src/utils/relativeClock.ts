const minute = 60_000;
const listeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;

function update() {
  now = Date.now();
  for (const listener of listeners) listener();
}

function syncVisibility() {
  clearInterval(timer);
  timer = undefined;
  if (document.hidden) return;

  update();
  timer = setInterval(update, minute);
}

export function subscribeToRelativeClock(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", syncVisibility);
    clearInterval(timer);
    timer = undefined;
  };
}

export function relativeClockNow() {
  return now;
}
