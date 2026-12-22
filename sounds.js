'use strict';
/* All sounds are synthesised with WebAudio, so there are no audio files to download. */
window.Sfx = (() => {
let ctx = null, master, noise, engine, drill, enabled = true;

const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
function osc(type, f, to) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; }
function loopNoise(to) { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(); return s; }

function init() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  master = gain(0.8, comp);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // diesel engine: two detuned oscillators + sub, pulsing, through a low-pass
  const out = gain(0, master);
  const chugGain = gain(0.7, out);
  const lp = filter('lowpass', 300, 3, chugGain);
  const o1 = osc('sawtooth', 40, gain(0.5, lp)), o2 = osc('square', 40.7, gain(0.3, lp));
  const sub = osc('sine', 20, gain(0.6, chugGain));
  const depth = ctx.createGain(); depth.gain.value = 0.3; depth.connect(chugGain.gain);
  const chug = osc('sine', 10, depth);
  const rumble = gain(0, out);
  loopNoise(filter('lowpass', 180, 1, rumble));
  engine = { out, lp, o1, o2, sub, chug, rumble };

  // drill: motor whine + grinding noise when it bites rock
  const dOut = gain(0, master);
  const whineF = filter('bandpass', 900, 4, gain(0.5, dOut));
  const whine = osc('sawtooth', 190, whineF);
  const grind = gain(0, dOut);
  const bp = filter('bandpass', 1300, 1.2, grind);
  loopNoise(bp);
  const am = ctx.createGain(); am.gain.value = 500; am.connect(bp.frequency);
  osc('square', 27, am);
  drill = { out: dOut, whine, whineF, grind };
}

/* one-shot building blocks */
function tone(freq, start, len, vol, type = 'sine', slideTo) {
  const t = ctx.currentTime + start, o = ctx.createOscillator(), g = gain(0, master);
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); o.start(t); o.stop(t + len + 0.02);
}
function hit(start, len, vol, type, freq) {
  const t = ctx.currentTime + start, s = ctx.createBufferSource(), g = gain(0, master);
  s.buffer = noise;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(filter(type, freq, 1, g));
  s.start(t, Math.random()); s.stop(t + len + 0.02);
}
const SOUNDS = {
  ore() { hit(0, 0.07, 0.25, 'highpass', 2500); tone(520, 0, 0.12, 0.12, 'triangle', 760); },
  break() { hit(0, 0.6, 0.55, 'lowpass', 700); hit(0.05, 0.25, 0.3, 'bandpass', 1800); hit(0.18, 0.2, 0.2, 'bandpass', 900); tone(110, 0, 0.35, 0.3, 'sine', 40); },
  crystal() { [1318, 1760, 2637].forEach((f, i) => tone(f, i * 0.07, 0.45, 0.11)); },
  sell() { hit(0, 0.05, 0.3, 'highpass', 4000); tone(1568, 0.04, 0.12, 0.12, 'square'); [2093, 2637].forEach((f, i) => tone(f, 0.14 + i * 0.05, 0.6, 0.1)); },
  upgrade() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, i === 3 ? 0.5 : 0.16, 0.14, 'triangle')); },
  door() { hit(0, 0.12, 0.4, 'lowpass', 500); hit(0.09, 0.05, 0.2, 'bandpass', 2200); },
  step() { hit(0, 0.09, 0.14, 'lowpass', 350 + Math.random() * 250); },
  full() { tone(440, 0, 0.14, 0.14, 'square'); tone(330, 0.18, 0.22, 0.14, 'square'); },
};

function update(s) {
  if (!ctx) return;
  enabled = s.enabled;
  const t = ctx.currentTime, set = (p, v, k = 0.08) => p.setTargetAtTime(v, t, k);
  const rev = Math.min(1.6, Math.abs(s.speed) / 11 + (s.throttle ? 0.25 : 0));
  set(engine.out.gain, s.enabled && !s.paused && s.engine ? 0.09 + rev * 0.05 : 0);
  set(engine.o1.frequency, 38 + rev * 55); set(engine.o2.frequency, 38.6 + rev * 56);
  set(engine.sub.frequency, 19 + rev * 27); set(engine.chug.frequency, 9 + rev * 18);
  set(engine.lp.frequency, 240 + rev * 650); set(engine.rumble.gain, Math.min(1, Math.abs(s.speed) / 8) * 0.9);
  set(drill.out.gain, s.enabled && !s.paused && s.drilling ? 0.16 : 0, 0.05);
  const pitch = s.contact ? 130 + Math.random() * 35 : 260;
  set(drill.whine.frequency, pitch, 0.04); set(drill.whineF.frequency, pitch * 5, 0.04);
  set(drill.grind.gain, s.contact ? 0.9 + Math.random() * 0.6 : 0, 0.03);
}

return {
  init, update,
  play(name) { if (ctx && enabled && SOUNDS[name]) SOUNDS[name](); },
  mute(v) { enabled = !v; },
  suspend() { ctx?.suspend(); },
  resume() { ctx?.resume(); },
};
})();
