// Keeps the screen awake while playing (Screen Wake Lock API; iOS 16.4+, most Android). Silently does nothing elsewhere.
let lock = null;
async function grab() {
  try { if ('wakeLock' in navigator && !lock && document.visibilityState === 'visible') {
    lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; });
  } } catch { lock = null; }
}
export function initWake() {
  const go = () => grab();
  addEventListener('pointerdown', go, { passive: true });   // needs a user gesture on some browsers
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') grab(); });
  grab();
}
