import { store } from './store.js';
// Sound for the web game, all made live in the browser: no audio files to download or license.
let ctx = null;
let muted = store.get('rmw-muted') === '1';

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    reverb = ctx.createConvolver();
    reverb.buffer = impulse(2.8);
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    reverb.connect(wet).connect(master);
    startMusic();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

let master = null, reverb = null;
// a soft room echo, made from decaying noise
function impulse(sec) {
  const len = Math.floor(ctx.sampleRate * sec);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return b;
}
const out = () => master || ctx.destination;

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  store.set('rmw-muted', muted ? '1' : '0');
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.1);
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
  o.connect(g).connect(out());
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
  src.connect(f).connect(g).connect(out());
  src.start(t);
}

export const sfx = {
  // wooden dice tumbling in a cup: clacks that come faster then slow down
  roll() {
    let t = 0;
    for (let i = 0; i < 11; i++) {
      t += 0.05 + i * i * 0.0025 + Math.random() * 0.03;
      clack(t, 0.22 - i * 0.012);
    }
  },
  // the die lands with a wooden knock and a little magic twinkle
  land(face) {
    clack(0, 0.3); thump(0, 0.35, 120);
    [0, 4, 7, 12].slice(0, 1 + Math.min(3, Math.floor(face / 2))).forEach((n, i) => bell(midi(72 + n), 0.5, { at: 0.08 + i * 0.07, vol: 0.06 }));
  },
  // soft footsteps on a festival path, with a tiny sparkle every other hop
  step(i) {
    thump(0, 0.22, 95 + (i % 2) * 15);
    noise(0.07, { vol: 0.05, freq: 900 + (i % 2) * 300 });
    if (i % 2 === 0) bell(midi([84, 86, 88, 91, 93][i % 5]), 0.25, { at: 0.03, vol: 0.025 });
  },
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

// ---------- building blocks ----------
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function clack(at, vol) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  for (const [f, q, v] of [[1900 + Math.random() * 500, 9, 1], [3400 + Math.random() * 700, 12, 0.6], [820, 6, 0.5]]) {
    const len = Math.ceil(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.12));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.value = vol * v * 2.2;
    src.connect(bp).connect(g).connect(out());
    src.start(t);
  }
}

function thump(at, vol, freq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq * 1.6, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.12);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  o.connect(g).connect(out());
  o.start(t); o.stop(t + 0.2);
}

// a music-box bell: a sine with a soft overtone, into the room echo
function bell(freq, dur, { at = 0, vol = 0.05, when = null } = {}) {
  if (!ctx) return;
  const t = when ?? ctx.currentTime + at;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const [m, v] of [[1, 1], [2.01, 0.25], [3.98, 0.08]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.value = freq * m; og.gain.value = v;
    o.connect(og).connect(g);
    o.start(t); o.stop(t + dur + 0.05);
  }
  g.connect(out());
  if (reverb) g.connect(reverb);
}

// ---------- mellow background music (made live, so no music files) ----------
// Slow chords on a warm pad, a soft bass, and a music box that plays a gentle tune over them.
const BPM = 68, BEAT = 60 / BPM;
const CHORDS = [
  [48, [60, 64, 67, 71]], // C maj7
  [45, [57, 60, 64, 67]], // A min7
  [41, [57, 60, 65, 69]], // F maj7
  [43, [59, 62, 67, 69]], // G 6
  [40, [59, 64, 67, 71]], // E min7
  [45, [57, 60, 64, 69]], // A min
  [41, [57, 60, 65, 69]], // F maj7
  [43, [55, 59, 62, 67]], // G
];
const SCALE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81]; // pentatonic: every note sounds friendly
let musicBus = null, nextBar = 0, bar = 0, melodyNote = 4, musicTimer = null;

function startMusic() {
  if (musicTimer || !ctx) return;
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.5;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
  musicBus.connect(lp).connect(out());
  if (reverb) musicBus.connect(reverb);
  nextBar = ctx.currentTime + 0.5;
  musicTimer = setInterval(scheduleMusic, 250);
}

function pad(notes, t, len) {
  for (const n of notes) {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'triangle'; o.frequency.value = midi(n); o.detune.value = det;
      f.type = 'lowpass'; f.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + len * 0.35);
      g.gain.linearRampToValueAtTime(0.0001, t + len * 1.05);
      o.connect(f).connect(g).connect(musicBus);
      o.start(t); o.stop(t + len * 1.1);
    }
  }
}

function bass(n, t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = midi(n);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09, t + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, t + BEAT * 1.8);
  o.connect(g).connect(musicBus);
  o.start(t); o.stop(t + BEAT * 2);
}

function scheduleMusic() {
  if (!ctx || ctx.state !== 'running') return;
  while (nextBar < ctx.currentTime + 1.5) {
    const t = nextBar, len = BEAT * 4;
    const [root, notes] = CHORDS[bar % CHORDS.length];
    pad(notes, t, len);
    bass(root, t);
    bass(root + 7, t + BEAT * 2);
    // music box: a wandering tune that steps gently up and down the friendly scale
    for (let i = 0; i < 8; i++) {
      if (Math.random() < (i % 2 ? 0.3 : 0.7)) {
        melodyNote = Math.max(0, Math.min(SCALE.length - 1, melodyNote + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
        const when = t + i * BEAT / 2 + (Math.random() - 0.5) * 0.015;
        bell(midi(SCALE[melodyNote] + 12), 1.4, { when, vol: 0.035 });
        if (i === 0 && bar % 2 === 0) bell(midi(notes[3] + 12), 2, { when, vol: 0.02 });
      }
    }
    nextBar += len;
    bar++;
  }
}
