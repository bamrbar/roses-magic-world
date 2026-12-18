import { store } from './store.js';
// Tiny synthesized sound effects (no audio files needed). Replace with real sounds from audio/ later.
let ctx = null;
let muted = store.get('rmw-muted') === '1';

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  store.set('rmw-muted', muted ? '1' : '0');
  return muted;
}

function tone(freq, dur, { type = 'sine', vol = 0.15, at = 0, slide = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, { vol = 0.12, at = 0, freq = 1200 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  roll() { for (let i = 0; i < 7; i++) noise(0.05, { at: i * 0.11, vol: 0.18, freq: 1800 + Math.random() * 1500 }); },
  land(face) { tone(330 + face * 60, 0.18, { type: 'triangle', vol: 0.2 }); },
  step(i) { tone(520 + (i % 6) * 40, 0.08, { type: 'square', vol: 0.05 }); },
  chest() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.18, { type: 'triangle', at: i * 0.07, vol: 0.12 })); },
  hazard() { tone(140, 0.45, { type: 'sawtooth', vol: 0.12, slide: 0.6 }); noise(0.3, { vol: 0.1, freq: 300 }); },
  win() { tone(523, 0.12, { type: 'square', vol: 0.08 }); tone(784, 0.2, { type: 'square', vol: 0.08, at: 0.1 }); },
  bad() { tone(300, 0.3, { type: 'triangle', vol: 0.14, slide: 0.5 }); },
  duel() { noise(0.15, { vol: 0.2, freq: 3000 }); noise(0.15, { vol: 0.2, freq: 2500, at: 0.18 }); tone(220, 0.4, { type: 'sawtooth', vol: 0.08, at: 0.1 }); },
  portal() { tone(200, 0.7, { type: 'sine', vol: 0.15, slide: 4 }); },
  fly() { tone(400, 0.6, { type: 'sine', vol: 0.12, slide: 2.5 }); noise(0.5, { vol: 0.06, freq: 900 }); },
  potion() { [900, 700, 1100].forEach((f, i) => tone(f, 0.12, { type: 'sine', at: i * 0.06, vol: 0.1 })); },
  shield() { tone(880, 0.4, { type: 'triangle', vol: 0.12 }); tone(1320, 0.4, { type: 'triangle', vol: 0.08, at: 0.05 }); },
  click() { tone(700, 0.05, { type: 'square', vol: 0.04 }); },
  fanfare() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.25, { type: 'square', vol: 0.08, at: i * 0.14 })); },
};
