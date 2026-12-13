/**
 * Short UI sounds synthesised with Web Audio (no files, works offline).
 * Safari only allows audio after a user gesture, so unlockAudio() runs on the first touch.
 */
let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function unlockAudio(): void {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume();
}

export function installAudioUnlock(): void {
  const once = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', once);
  };
  window.addEventListener('pointerdown', once);
}

export function beep(freq = 880, ms = 150, volume = 0.2): void {
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + ms / 1000);
  osc.connect(gain).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + ms / 1000);
}

export const sounds = {
  warning: () => beep(660, 120),
  done: () => {
    beep(880, 180);
    setTimeout(() => beep(1175, 260), 200);
  },
};
