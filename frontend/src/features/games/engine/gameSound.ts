let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  enabled: boolean,
  type: OscillatorType,
  startFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number,
) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch {
    // Ignore browser audio restrictions.
  }
}

export function playTap(enabled: boolean, pitch: 'high' | 'low' = 'high') {
  playTone(enabled, 'triangle', pitch === 'high' ? 410 : 320, pitch === 'high' ? 160 : 120, 0.065, 0.12);
}

export function playFlip(enabled: boolean) {
  playTone(enabled, 'sine', 420, 560, 0.075, 0.065);
}

export function playHit(enabled: boolean) {
  playTone(enabled, 'sawtooth', 260, 95, 0.16, 0.11);
}

export function playSplash(enabled: boolean) {
  playTone(enabled, 'sine', 280, 140, 0.11, 0.06);
}

export function playSuccess(enabled: boolean) {
  playTone(enabled, 'sine', 520, 780, 0.13, 0.08);
}

export function playErrorCue(enabled: boolean) {
  playTone(enabled, 'triangle', 190, 130, 0.12, 0.075);
}

export function playAlertTick(enabled: boolean) {
  playTone(enabled, 'sine', 660, 660, 0.085, 0.035);
}

export function playWinFanfare(enabled: boolean) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, duration: 0.24 },
      { freq: 659.25, start: 0.09, duration: 0.26 },
      { freq: 783.99, start: 0.18, duration: 0.42 },
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.075, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  } catch {
    // Ignore browser audio restrictions.
  }
}
