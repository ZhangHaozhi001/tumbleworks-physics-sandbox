// TumbleWorks — synthesized sound effects (WebAudio, no audio files).
// Everything is an oscillator or filtered noise burst, created lazily on
// the first user gesture so browsers allow it. Mute is a single flag.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
  };
  return audio;
}

function ensure(audio) {
  if (audio.muted) return null;
  try {
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.25;
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    return audio.ctx;
  } catch {
    return null;
  }
}

function tone(audio, freq, dur, type, vol, slideTo) {
  const ctx = ensure(audio);
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start();
  osc.stop(ctx.currentTime + dur + 0.02);
}

function noise(audio, dur, vol, cutoff) {
  const ctx = ensure(audio);
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff || 900;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start();
}

/** Play one named effect. `power` (0..1) scales thuds and booms. */
export function playSfx(audio, name, power) {
  if (!audio || audio.muted) return;
  const p = power === undefined ? 0.6 : power;
  if (name === 'place') tone(audio, 520, 0.07, 'triangle', 0.25, 760);
  else if (name === 'thud') noise(audio, 0.12, 0.2 + p * 0.5, 500);
  else if (name === 'creak') tone(audio, 180, 0.16, 'sawtooth', 0.1, 90);
  else if (name === 'boom') {
    noise(audio, 0.7, 0.9, 700);
    tone(audio, 90, 0.5, 'sine', 0.6, 32);
  } else if (name === 'win') {
    tone(audio, 523, 0.12, 'triangle', 0.3);
    setTimeout(() => tone(audio, 659, 0.12, 'triangle', 0.3), 110);
    setTimeout(() => tone(audio, 784, 0.22, 'triangle', 0.35), 220);
  } else if (name === 'click') tone(audio, 700, 0.05, 'square', 0.12);
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master) audio.master.gain.value = muted ? 0 : 0.25;
}
