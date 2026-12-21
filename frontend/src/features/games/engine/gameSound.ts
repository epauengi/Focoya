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
  delay = 0,
) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, t0);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  } catch {
    // Ignore browser audio restrictions.
  }
}

function playFilteredNoise(
  enabled: boolean,
  filterType: BiquadFilterType,
  frequency: number,
  q: number,
  duration: number,
  peakGain: number,
  delay = 0,
) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = (Math.random() * 2 - 1) * Math.exp((-i / sampleCount) * 4.5);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;

    const t0 = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(t0);
  } catch {
    // Ignore browser audio restrictions.
  }
}

export function playTap(enabled: boolean, pitch: 'high' | 'low' = 'high') {
  playTone(enabled, 'triangle', pitch === 'high' ? 420 : 320, pitch === 'high' ? 165 : 120, 0.065, 0.11);
}

export function playWoodClack(enabled: boolean, pitch: 'high' | 'low' = 'high') {
  const base = pitch === 'high' ? 520 : 410;
  playTone(enabled, 'triangle', base, base * 0.34, 0.055, 0.13);
  playFilteredNoise(enabled, 'bandpass', pitch === 'high' ? 1650 : 1250, 2.2, 0.028, 0.08);
}

export function playDiscDrop(enabled: boolean) {
  playTone(enabled, 'sine', 340, 150, 0.07, 0.12);
  playTone(enabled, 'triangle', 520, 290, 0.045, 0.065, 0.075);
}

export function playEdgeSnap(enabled: boolean, scored = false) {
  playTone(enabled, 'triangle', 640, 240, 0.042, 0.09);
  if (scored) {
    playTone(enabled, 'sine', 587.33, 587.33, 0.12, 0.065, 0.035);
    playTone(enabled, 'sine', 880, 880, 0.16, 0.075, 0.09);
  }
}

export function playKeyClick(enabled: boolean) {
  playTone(enabled, 'triangle', 760, 260, 0.032, 0.085);
  playFilteredNoise(enabled, 'highpass', 1800, 1.4, 0.018, 0.045);
}

export function playGoSignal(enabled: boolean) {
  playTone(enabled, 'sine', 880, 880, 0.13, 0.095);
  playTone(enabled, 'triangle', 1318.5, 1318.5, 0.18, 0.06, 0.02);
}

export function playFlip(enabled: boolean) {
  playTone(enabled, 'sine', 380, 620, 0.065, 0.065);
  playFilteredNoise(enabled, 'bandpass', 1900, 1.6, 0.035, 0.045);
}

export function playHit(enabled: boolean) {
  playTone(enabled, 'sawtooth', 220, 68, 0.18, 0.1);
  playFilteredNoise(enabled, 'lowpass', 950, 1.2, 0.16, 0.12);
}

export function playSplash(enabled: boolean) {
  playTone(enabled, 'sine', 340, 145, 0.11, 0.055);
  playFilteredNoise(enabled, 'bandpass', 1100, 3.0, 0.11, 0.075, 0.02);
}

export function playSuccess(enabled: boolean) {
  playTone(enabled, 'sine', 523.25, 523.25, 0.12, 0.075);
  playTone(enabled, 'sine', 783.99, 783.99, 0.18, 0.08, 0.075);
}

export function playErrorCue(enabled: boolean) {
  playTone(enabled, 'triangle', 210, 135, 0.13, 0.08);
  playTone(enabled, 'triangle', 165, 110, 0.14, 0.065, 0.07);
}

export function playAlertTick(enabled: boolean) {
  playTone(enabled, 'sine', 700, 660, 0.075, 0.038);
}

export function playLoseCue(enabled: boolean) {
  playTone(enabled, 'sine', 440, 392, 0.2, 0.06);
  playTone(enabled, 'sine', 349.23, 293.66, 0.28, 0.065, 0.14);
}

export function playWinFanfare(enabled: boolean) {
  if (!enabled) return;
  const notes = [
    { freq: 523.25, start: 0, duration: 0.24 },
    { freq: 659.25, start: 0.08, duration: 0.26 },
    { freq: 783.99, start: 0.16, duration: 0.3 },
    { freq: 1046.5, start: 0.25, duration: 0.44 },
  ];
  for (const note of notes) {
    playTone(enabled, 'sine', note.freq, note.freq, note.duration, 0.075, note.start);
  }
}

export function playDiceRoll(enabled: boolean) {
  playFilteredNoise(enabled, 'bandpass', 1400, 1.8, 0.055, 0.09, 0);
  playTone(enabled, 'triangle', 480, 260, 0.045, 0.06, 0.02);
  playFilteredNoise(enabled, 'bandpass', 1750, 2.0, 0.05, 0.085, 0.1);
  playTone(enabled, 'triangle', 560, 280, 0.042, 0.06, 0.12);
  playFilteredNoise(enabled, 'bandpass', 1200, 1.9, 0.06, 0.095, 0.22);
  playTone(enabled, 'triangle', 420, 200, 0.05, 0.07, 0.23);
}

export function playCoinChime(enabled: boolean) {
  playTone(enabled, 'sine', 987.77, 987.77, 0.09, 0.07, 0);
  playTone(enabled, 'sine', 1318.51, 1318.51, 0.24, 0.08, 0.065);
}

export function playBuildThump(enabled: boolean) {
  playTone(enabled, 'triangle', 260, 95, 0.09, 0.13, 0);
  playTone(enabled, 'sine', 520, 660, 0.11, 0.06, 0.055);
}

export function playCardFlip(enabled: boolean) {
  playFilteredNoise(enabled, 'bandpass', 2100, 1.5, 0.05, 0.07, 0);
  playTone(enabled, 'sine', 420, 680, 0.09, 0.055, 0.03);
}

export function playPawnHop(enabled: boolean, stepIdx = 0) {
  const pentatonic = [329.63, 392.0, 440.0, 523.25, 587.33];
  const base = pentatonic[Math.abs(stepIdx) % pentatonic.length];
  playTone(enabled, 'triangle', base, base * 0.62, 0.052, 0.068);
  playFilteredNoise(enabled, 'bandpass', 1500, 2.4, 0.022, 0.032);
}

export function playRentPaid(enabled: boolean) {
  playTone(enabled, 'sine', 740, 698, 0.09, 0.062, 0);
  playTone(enabled, 'sine', 523.25, 493.88, 0.14, 0.065, 0.08);
}

export function playPassGoChime(enabled: boolean) {
  playTone(enabled, 'sine', 523.25, 523.25, 0.11, 0.068, 0);
  playTone(enabled, 'sine', 659.25, 659.25, 0.12, 0.07, 0.07);
  playTone(enabled, 'sine', 783.99, 783.99, 0.22, 0.078, 0.14);
}

export function playMonopolySetFanfare(enabled: boolean) {
  playTone(enabled, 'triangle', 523.25, 523.25, 0.14, 0.065, 0);
  playTone(enabled, 'triangle', 659.25, 659.25, 0.14, 0.07, 0.08);
  playTone(enabled, 'sine', 783.99, 783.99, 0.16, 0.075, 0.16);
  playTone(enabled, 'sine', 1046.5, 1046.5, 0.34, 0.085, 0.24);
}

export function playJailClank(enabled: boolean) {
  playFilteredNoise(enabled, 'bandpass', 980, 3.8, 0.065, 0.085, 0);
  playTone(enabled, 'square', 220, 140, 0.09, 0.04, 0);
  playFilteredNoise(enabled, 'bandpass', 760, 4.2, 0.055, 0.065, 0.07);
}
