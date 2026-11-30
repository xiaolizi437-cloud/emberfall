// EMBERFALL sound: every effect is synthesised with Web Audio, no audio
// files. The context is created on the first user gesture, so the page never
// needs autoplay permission, and M mutes everything.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let crackleTimer = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  /** A short oscillator blip: frequency slides from `from` to `to`. */
  function blip(from, to, seconds, type, volume, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  /** A burst of filtered noise: chops, hits, rain patter. */
  function noise(seconds, volume, filterFreq, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  const sounds = {
    /** Unlock audio on a gesture; safe to call on every click. */
    unlock() {
      ensure();
    },

    chop() {
      noise(0.09, 0.5, 900);
      blip(180, 90, 0.08, 'square', 0.18);
    },

    pickup() {
      blip(520, 880, 0.12, 'sine', 0.3);
    },

    craft() {
      blip(330, 330, 0.09, 'triangle', 0.3);
      blip(495, 495, 0.12, 'triangle', 0.3, 0.09);
      blip(660, 660, 0.16, 'triangle', 0.25, 0.18);
    },

    hit() {
      noise(0.08, 0.45, 1400);
      blip(220, 110, 0.1, 'sawtooth', 0.2);
    },

    wolfDown() {
      blip(300, 60, 0.35, 'sawtooth', 0.3);
      noise(0.2, 0.25, 500, 0.05);
    },

    growl() {
      blip(90, 55, 0.5, 'sawtooth', 0.22);
    },

    hurt() {
      blip(320, 90, 0.25, 'sawtooth', 0.35);
    },

    eat() {
      blip(400, 700, 0.08, 'sine', 0.3);
      blip(500, 800, 0.08, 'sine', 0.25, 0.08);
    },

    dusk() {
      blip(392, 392, 0.3, 'triangle', 0.22);
      blip(311, 311, 0.4, 'triangle', 0.22, 0.25);
      blip(233, 233, 0.6, 'triangle', 0.22, 0.5);
    },

    dawn() {
      blip(262, 262, 0.25, 'triangle', 0.22);
      blip(330, 330, 0.25, 'triangle', 0.22, 0.2);
      blip(392, 392, 0.45, 'triangle', 0.25, 0.4);
    },

    denied() {
      blip(160, 120, 0.14, 'square', 0.18);
    },

    gameOver() {
      blip(330, 330, 0.3, 'triangle', 0.25);
      blip(262, 262, 0.3, 'triangle', 0.25, 0.28);
      blip(196, 130, 0.7, 'triangle', 0.25, 0.56);
    },

    /** A soft crackle loop while a campfire burns nearby. */
    startCrackle() {
      if (crackleTimer !== null || !ensure()) return;
      crackleTimer = window.setInterval(() => {
        if (!muted) noise(0.05, 0.12, 2400);
      }, 260);
    },

    stopCrackle() {
      if (crackleTimer !== null) {
        window.clearInterval(crackleTimer);
        crackleTimer = null;
      }
    },
  };

  return {
    ...sounds,
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (muted) sounds.stopCrackle();
      return muted;
    },
  };
}
