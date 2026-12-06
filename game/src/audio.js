// audio.js — tiny synthesized console sounds. No audio files, no network:
// every blip is an oscillator the ship's console makes for itself.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  scan() { tone(880, 0.35, 'sine', 0.05, 1560); },
  found() { tone(660, 0.16, 'triangle', 0.07); setTimeout(() => tone(990, 0.24, 'triangle', 0.07), 110); },
  harvest() { tone(220, 0.18, 'square', 0.025, 160); },
  dock() { tone(392, 0.3, 'sine', 0.06); setTimeout(() => tone(587, 0.4, 'sine', 0.06), 140); },
  thud() { tone(90, 0.25, 'sine', 0.12, 45); },
  launch() { tone(180, 0.7, 'sawtooth', 0.035, 720); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.07), i * 150)); },
  toggleMute() { muted = !muted; return muted; },
};
