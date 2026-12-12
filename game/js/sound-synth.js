// sound-synth.js — tiny WebAudio bleeps, synthesized live. No audio files,
// no network: oscillators and filtered noise shaped into card snaps, hits,
// blocks, coins and a soft victory arpeggio. Starts on first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = audio();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  const ac = audio();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06, 880); },
  playCard() { noiseBurst(0.08, 0.07); tone(440, 0.1, 'triangle', 0.08, 660); },
  hit() { noiseBurst(0.12, 0.14); tone(160, 0.14, 'square', 0.08, 70); },
  heavyHit() { noiseBurst(0.2, 0.18); tone(110, 0.25, 'square', 0.12, 45); },
  block() { tone(300, 0.12, 'sine', 0.1, 220); tone(450, 0.1, 'triangle', 0.06, 380, 0.03); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.09, 110); },
  coin() { tone(1180, 0.09, 'square', 0.05); tone(1560, 0.14, 'square', 0.05, null, 0.07); },
  draw() { noiseBurst(0.05, 0.04); },
  endTurn() { tone(392, 0.12, 'triangle', 0.08, 330); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.1, null, i * 0.11)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'sine', 0.1, null, i * 0.16)); },
  upgrade() { tone(784, 0.15, 'triangle', 0.09, 1175); tone(1175, 0.2, 'triangle', 0.07, null, 0.1); },
};
