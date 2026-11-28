// Tumbleworks — synthesized sound, no audio files.
//
// Every effect is built from oscillators and filtered noise at run time, so
// the game ships no sound assets and makes no network request. The context
// starts on the first user gesture (browsers block audio before that) and
// stays silent in screenshot mode.
export function createAudio() {
  const audio = {
    context: null,
    enabled: true,
    lastThud: 0,
    lastCrack: 0,
  };

  audio.unlock = function unlock() {
    if (audio.context) {
      if (audio.context.state === 'suspended') audio.context.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return;
      audio.context = new Ctor();
    } catch {
      audio.context = null;
    }
  };

  function tone(freq, dur, type, gain, slideTo) {
    if (!audio.context || !audio.enabled) return;
    const t0 = audio.context.currentTime;
    const osc = audio.context.createOscillator();
    const amp = audio.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(audio.context.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, gain, lowFreq) {
    if (!audio.context || !audio.enabled) return;
    const t0 = audio.context.currentTime;
    const len = Math.max(1, Math.floor(audio.context.sampleRate * dur));
    const buffer = audio.context.createBuffer(1, len, audio.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = audio.context.createBufferSource();
    source.buffer = buffer;
    const filter = audio.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const amp = audio.context.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter).connect(amp).connect(audio.context.destination);
    source.start(t0);
  }

  /** A soft click when a part is placed. */
  audio.click = function click() {
    tone(720, 0.06, 'triangle', 0.12, 520);
  };

  /** A dull thud, scaled by impact speed; throttled so a tumble is not a roar. */
  audio.thud = function thud(strength) {
    const now = performance.now();
    if (now - audio.lastThud < 90) return;
    audio.lastThud = now;
    const gain = Math.min(0.5, 0.08 + strength / 2400);
    tone(90, 0.14, 'sine', gain, 45);
    noise(0.08, gain * 0.5, 500);
  };

  /** The crack of a snapping stick. */
  audio.crack = function crack() {
    const now = performance.now();
    if (now - audio.lastCrack < 120) return;
    audio.lastCrack = now;
    noise(0.09, 0.3, 2400);
    tone(190, 0.07, 'square', 0.08, 90);
  };

  /** A balloon popping. */
  audio.pop = function pop() {
    noise(0.12, 0.4, 3200);
    tone(420, 0.1, 'sine', 0.2, 60);
  };

  /** Rocket ignition: a rising whoosh. */
  audio.whoosh = function whoosh() {
    noise(0.7, 0.35, 900);
    tone(120, 0.7, 'sawtooth', 0.06, 480);
  };

  /** A happy two-note chime when a challenge is completed. */
  audio.chime = function chime() {
    tone(660, 0.16, 'triangle', 0.16);
    setTimeout(() => tone(880, 0.24, 'triangle', 0.16), 130);
  };

  return audio;
}
