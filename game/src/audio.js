// Synthesised sound, no audio files: a WebAudio engine hum that rises with speed, a
// skid hiss when the tyres slide, countdown beeps and a finish fanfare. Everything is
// guarded, so a browser without audio (or a screenshot run) simply stays silent.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let started = false;

  function ensure() {
    if (started) return context !== null;
    started = true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = context.createOscillator();
      engineOsc2.type = 'square';
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      engineOsc2.start();
      // Looping noise buffer for the skid hiss.
      const size = context.sampleRate;
      const buffer = context.createBuffer(1, size, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1400;
      skidGain = context.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(context.destination);
      noise.start();
      return true;
    } catch {
      context = null;
      return false;
    }
  }

  /** Call on the first key or pointer press: browsers only allow audio after a gesture. */
  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  /** Continuous engine and skid levels, called once a frame with the player's state. */
  function update(speedRatio, throttle, sliding) {
    if (!context) return;
    const t = context.currentTime;
    const rpm = 55 + speedRatio * 175 + throttle * 12;
    engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    engineOsc2.frequency.setTargetAtTime(rpm * 1.494, t, 0.05);
    engineGain.gain.setTargetAtTime(0.028 + throttle * 0.03 + speedRatio * 0.02, t, 0.08);
    skidGain.gain.setTargetAtTime(sliding ? 0.05 : 0, t, 0.05);
  }

  function beep(frequency, seconds, when = 0) {
    if (!ensure()) return;
    try {
      const t = context.currentTime + when;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.02);
    } catch {
      // Silence is fine.
    }
  }

  function countdownBeep(final) {
    beep(final ? 880 : 440, final ? 0.5 : 0.18);
  }

  function fanfare() {
    if (!ensure()) return;
    [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.32, i * 0.14));
  }

  function scrape() {
    beep(180, 0.08);
  }

  return { unlock, update, countdownBeep, fanfare, scrape };
}
