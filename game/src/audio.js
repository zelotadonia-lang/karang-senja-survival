// Procedural sound, all of it synthesized in the browser: no audio files, no network.
// A soft wave wash under everything, a knock for wood, a two-note chime for a pickup, a low
// thud for a hit, and fire crackle that only plays near a lit campfire. Silent until the
// first gesture, and M mutes it.
export function createAudio() {
  let context = null;
  let master = null;
  let waveGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return false;
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      startWaves();
      return true;
    } catch {
      return false;
    }
  }

  function startWaves() {
    // Two detuned low oscillators through a slow filter: the sea, breathing.
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.sin(i / length * Math.PI * 2 * 3) * 0.5;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    waveGain = context.createGain();
    waveGain.gain.value = 0.05;
    source.connect(filter);
    filter.connect(waveGain);
    waveGain.connect(master);
    source.start();
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.08;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 0.03;
    lfo.connect(lfoGain);
    lfoGain.connect(waveGain.gain);
    lfo.start();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    const gain = context.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.value = vol;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = value ? 0 : 0.5;
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.16);
      setTimeout(() => tone(880, 0.12, 'sine', 0.14), 60);
    },
    craft() {
      noiseBurst(0.08, 0.25, 900);
      setTimeout(() => noiseBurst(0.07, 0.2, 700), 90);
    },
    hit() {
      tone(140, 0.18, 'triangle', 0.3, 70);
      noiseBurst(0.12, 0.2, 500);
    },
    banish() {
      tone(520, 0.4, 'sine', 0.16, 1040);
    },
    fire() {
      noiseBurst(0.05, 0.08, 2400);
    },
    dawn() {
      tone(392, 0.3, 'sine', 0.12);
      setTimeout(() => tone(523, 0.4, 'sine', 0.12), 180);
    },
    over() {
      tone(220, 0.5, 'triangle', 0.22, 110);
    },
  };
}
