// WebAudio synthesizer for Plaza Tycoon (no external audio files).

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          ctx = new AudioCtx();
        } catch {
          ctx = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playCoin() {
    tone(880, 0.09, 'triangle', 0.07, 0);
    tone(1318.5, 0.14, 'triangle', 0.07, 0.06);
  }

  function playBuild() {
    tone(220, 0.1, 'square', 0.05, 0);
    tone(330, 0.12, 'triangle', 0.07, 0.05);
    tone(440, 0.15, 'triangle', 0.07, 0.11);
  }

  function playUpgrade() {
    tone(523.25, 0.1, 'triangle', 0.07, 0);
    tone(659.25, 0.1, 'triangle', 0.07, 0.07);
    tone(783.99, 0.16, 'triangle', 0.08, 0.14);
  }

  function playHire() {
    tone(587.33, 0.09, 'sine', 0.07, 0);
    tone(880, 0.14, 'sine', 0.07, 0.08);
  }

  function playDayEnd(positive) {
    if (positive) {
      tone(440, 0.11, 'triangle', 0.06, 0);
      tone(554.37, 0.11, 'triangle', 0.06, 0.07);
      tone(659.25, 0.18, 'triangle', 0.07, 0.14);
    } else {
      tone(311.13, 0.14, 'sawtooth', 0.04, 0);
      tone(261.63, 0.2, 'sawtooth', 0.04, 0.1);
    }
  }

  function playError() {
    tone(180, 0.12, 'sawtooth', 0.04, 0);
  }

  function toggleMute() {
    muted = !muted;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    playCoin,
    playBuild,
    playUpgrade,
    playHire,
    playDayEnd,
    playError,
    toggleMute,
    isMuted,
  };
}
