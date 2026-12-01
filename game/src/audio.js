// Tiny self-made sounds: a few oscillator blips through WebAudio, no audio files.
// The context starts on the first user gesture, so a quiet page never complains.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = false;
      }
    }
    if (context && context.state === 'suspended') context.resume();
    return context || null;
  }

  function tone(freq, at, dur, type, gain) {
    const audio = ensure();
    if (!audio) return;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0.0001, audio.currentTime + at);
    amp.gain.exponentialRampToValueAtTime(gain, audio.currentTime + at + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(audio.currentTime + at);
    osc.stop(audio.currentTime + at + dur + 0.05);
  }

  return {
    /** Call from any gesture so later sounds are allowed. */
    unlock() {
      ensure();
    },
    plant() {
      tone(220, 0, 0.12, 'sine', 0.12);
      tone(330, 0.07, 0.12, 'sine', 0.1);
    },
    water() {
      tone(880, 0, 0.08, 'sine', 0.05);
      tone(660, 0.09, 0.08, 'sine', 0.05);
      tone(520, 0.18, 0.12, 'sine', 0.05);
    },
    harvest() {
      tone(523, 0, 0.1, 'triangle', 0.12);
      tone(659, 0.08, 0.1, 'triangle', 0.12);
      tone(784, 0.16, 0.16, 'triangle', 0.12);
    },
    coin() {
      tone(1047, 0, 0.12, 'sine', 0.1);
      tone(1319, 0.08, 0.18, 'sine', 0.1);
    },
    error() {
      tone(160, 0, 0.15, 'square', 0.05);
    },
    day() {
      tone(392, 0, 0.12, 'triangle', 0.1);
      tone(523, 0.1, 0.18, 'triangle', 0.1);
    },
  };
}
