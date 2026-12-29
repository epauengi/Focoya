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

export function playPunchSwing(enabled: boolean, vfxKey?: string) {
  if (vfxKey === 'AZURE_SWORD' || vfxKey === 'EMERALD_BLADE' || vfxKey === 'MOON_SILVER') {
    playFilteredNoise(enabled, 'highpass', 2400, 1.8, 0.06, 0.07);
    playTone(enabled, 'triangle', 1420, 620, 0.075, 0.055);
    return;
  }
  if (vfxKey === 'LIGHTNING') {
    playTone(enabled, 'sawtooth', 980, 320, 0.055, 0.05);
    playFilteredNoise(enabled, 'bandpass', 3200, 2.5, 0.05, 0.055);
    return;
  }
  if (vfxKey === 'FIRE_RED' || vfxKey === 'SOLAR_PLASMA' || vfxKey === 'ESPRESSO_AMBER') {
    playFilteredNoise(enabled, 'bandpass', 650, 1.1, 0.09, 0.075);
    playTone(enabled, 'triangle', 220, 90, 0.07, 0.055);
    return;
  }
  if (vfxKey === 'ROSE_WAVE' || vfxKey === 'LULLABY_PINK') {
    playTone(enabled, 'sine', 660, 880, 0.08, 0.045);
    playFilteredNoise(enabled, 'bandpass', 1800, 1.6, 0.05, 0.04);
    return;
  }
  if (vfxKey === 'SHADOW_VIOLET' || vfxKey === 'ARCANE_PURPLE' || vfxKey === 'PSYCHIC_GOLD') {
    playTone(enabled, 'sine', 420, 210, 0.085, 0.05);
    playFilteredNoise(enabled, 'bandpass', 1250, 2.0, 0.06, 0.045);
    return;
  }
  if (vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN') {
    playTone(enabled, 'triangle', 784, 1175, 0.065, 0.05);
    playFilteredNoise(enabled, 'bandpass', 2200, 1.8, 0.04, 0.04);
    return;
  }
  playFilteredNoise(enabled, 'bandpass', 900, 1.4, 0.07, 0.065);
  playTone(enabled, 'triangle', 260, 110, 0.065, 0.055);
}

export type HurtVoiceProfile = 'cute' | 'standard' | 'deep';

const SOLO_AUDIO_BASE = '/audio/solo-arena/';
const SOLO_HIT_LIGHT_URLS = [`${SOLO_AUDIO_BASE}hit-light-1.wav`];
const SOLO_HIT_HEAVY_URLS = [`${SOLO_AUDIO_BASE}hit-heavy-1.wav`];
const SOLO_OUCH_LIGHT_URLS = [`${SOLO_AUDIO_BASE}ouch-1.mp3`, `${SOLO_AUDIO_BASE}ouch-2.mp3`];
const SOLO_OUCH_HEAVY_URLS = [`${SOLO_AUDIO_BASE}ouch-heavy.mp3`, `${SOLO_AUDIO_BASE}ouch-2.mp3`];
const SOLO_ALL_AUDIO_URLS = [
  ...SOLO_HIT_LIGHT_URLS,
  ...SOLO_HIT_HEAVY_URLS,
  ...SOLO_OUCH_LIGHT_URLS,
  SOLO_OUCH_HEAVY_URLS[0],
];

const sampleBufferCache = new Map<string, AudioBuffer>();
const sampleLoadPromises = new Map<string, Promise<void>>();
const lastOuchAtByVictim = new Map<string, number>();

function ensureSampleLoaded(url: string) {
  if (sampleBufferCache.has(url) || sampleLoadPromises.has(url)) return;
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const task = fetch(url)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
    .then((decoded) => {
      if (decoded) {
        sampleBufferCache.set(url, decoded);
      }
    })
    .catch(() => {
      // Fall back silently to procedural Web Audio synthesis.
    })
    .finally(() => {
      sampleLoadPromises.delete(url);
    });
  sampleLoadPromises.set(url, task);
}

export function preloadSoloArenaCombatAudio(): void {
  if (typeof window === 'undefined') return;
  for (const url of SOLO_ALL_AUDIO_URLS) {
    ensureSampleLoaded(url);
  }
}

function playBufferedSample(
  enabled: boolean,
  urls: readonly string[],
  opts: { gain: number; baseRate?: number; rateSpread?: number },
): boolean {
  if (!enabled) return false;
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const ready: AudioBuffer[] = [];
    for (const url of urls) {
      const cached = sampleBufferCache.get(url);
      if (cached) {
        ready.push(cached);
      } else {
        ensureSampleLoaded(url);
      }
    }
    if (ready.length === 0) return false;

    const buffer = ready[Math.floor(Math.random() * ready.length)];
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const baseRate = opts.baseRate ?? 1;
    const spread = opts.rateSpread ?? 0.06;
    source.playbackRate.value = Math.max(0.5, baseRate * (1 + (Math.random() * 2 - 1) * spread));

    const gain = ctx.createGain();
    gain.gain.value = opts.gain;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(ctx.currentTime);
    return true;
  } catch {
    return false;
  }
}

function playProceduralOuchSynth(
  enabled: boolean,
  kind: 'light' | 'heavy' | 'crit',
  voice: HurtVoiceProfile,
) {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const pitchMul = voice === 'cute' ? 1.38 : voice === 'deep' ? 0.72 : 1.0;
    const dur = kind === 'crit' ? 0.24 : kind === 'heavy' ? 0.19 : 0.14;
    const startFreq = (kind === 'crit' ? 235 : 210) * pitchMul * (0.94 + Math.random() * 0.12);
    const endFreq = startFreq * 0.56;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, endFreq), t0 + dur);

    // Two gliding vocal formant bandpass filters creating a crisp "ouch / oof" contour
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 3.2;
    f1.frequency.setValueAtTime(720 * pitchMul, t0);
    f1.frequency.exponentialRampToValueAtTime(400 * pitchMul, t0 + dur);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 4.0;
    f2.frequency.setValueAtTime(1180 * pitchMul, t0);
    f2.frequency.exponentialRampToValueAtTime(780 * pitchMul, t0 + dur);

    const peak = kind === 'crit' ? 0.16 : kind === 'heavy' ? 0.13 : 0.1;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  } catch {
    // Ignore browser audio restrictions.
  }
}

export function playHurtOuch(
  enabled: boolean,
  kind: 'light' | 'heavy' | 'crit' = 'light',
  voice: HurtVoiceProfile = 'standard',
  victimKey = 'default',
) {
  if (!enabled) return;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = lastOuchAtByVictim.get(victimKey) ?? 0;
  if (now - prev < 170) return;
  lastOuchAtByVictim.set(victimKey, now);

  const baseRate = voice === 'cute' ? 1.28 : voice === 'deep' ? 0.78 : 1.0;
  const urls = kind === 'light' ? SOLO_OUCH_LIGHT_URLS : SOLO_OUCH_HEAVY_URLS;
  const gain = kind === 'crit' ? 0.42 : kind === 'heavy' ? 0.34 : 0.26;
  const played = playBufferedSample(enabled, urls, {
    gain,
    baseRate,
    rateSpread: 0.06,
  });
  if (!played) {
    playProceduralOuchSynth(enabled, kind, voice);
  }
}

export function playCombatImpact(enabled: boolean, kind: 'light' | 'heavy' | 'crit' = 'light') {
  if (kind === 'crit') {
    const played = playBufferedSample(enabled, SOLO_HIT_HEAVY_URLS, {
      gain: 0.46,
      baseRate: 0.94,
      rateSpread: 0.05,
    });
    if (played) {
      playTone(enabled, 'sine', 120, 42, 0.18, 0.12);
      return;
    }
    playTone(enabled, 'sawtooth', 190, 44, 0.24, 0.14);
    playFilteredNoise(enabled, 'lowpass', 1400, 1.1, 0.22, 0.16);
    playTone(enabled, 'square', 520, 130, 0.14, 0.06, 0.02);
    return;
  }
  if (kind === 'heavy') {
    if (playBufferedSample(enabled, SOLO_HIT_HEAVY_URLS, { gain: 0.36, baseRate: 1.0, rateSpread: 0.06 })) {
      return;
    }
    playTone(enabled, 'sawtooth', 220, 62, 0.15, 0.11);
    playFilteredNoise(enabled, 'lowpass', 1100, 1.2, 0.13, 0.12);
    return;
  }
  if (playBufferedSample(enabled, SOLO_HIT_LIGHT_URLS, { gain: 0.3, baseRate: 1.02, rateSpread: 0.07 })) {
    return;
  }
  playTone(enabled, 'triangle', 290, 95, 0.075, 0.09);
  playFilteredNoise(enabled, 'bandpass', 1350, 1.5, 0.055, 0.08);
}

export function playGuardClang(enabled: boolean) {
  playTone(enabled, 'square', 680, 420, 0.065, 0.045);
  playTone(enabled, 'triangle', 1240, 880, 0.09, 0.055, 0.01);
}

export function playDashWhoosh(enabled: boolean) {
  playFilteredNoise(enabled, 'bandpass', 1650, 0.9, 0.12, 0.08);
  playTone(enabled, 'sine', 380, 140, 0.1, 0.04);
}

export function playSkillRelease(enabled: boolean, vfxKey?: string) {
  if (vfxKey === 'LIGHTNING') {
    playTone(enabled, 'sawtooth', 1280, 420, 0.09, 0.075);
    playTone(enabled, 'sawtooth', 1760, 660, 0.08, 0.06, 0.04);
    playFilteredNoise(enabled, 'highpass', 2800, 2.2, 0.11, 0.075);
    return;
  }
  if (vfxKey === 'AZURE_SWORD' || vfxKey === 'EMERALD_BLADE' || vfxKey === 'MOON_SILVER') {
    playTone(enabled, 'triangle', 1680, 840, 0.14, 0.075);
    playFilteredNoise(enabled, 'highpass', 2600, 2.0, 0.11, 0.07);
    return;
  }
  if (vfxKey === 'FIRE_RED' || vfxKey === 'SOLAR_PLASMA' || vfxKey === 'ESPRESSO_AMBER') {
    playFilteredNoise(enabled, 'bandpass', 580, 0.9, 0.2, 0.11);
    playTone(enabled, 'sawtooth', 180, 320, 0.16, 0.075);
    return;
  }
  if (vfxKey === 'WATER_OCEAN' || vfxKey === 'FROST_CRIMSON') {
    playFilteredNoise(enabled, 'bandpass', 1500, 2.4, 0.18, 0.09);
    playTone(enabled, 'sine', 920, 1480, 0.14, 0.065, 0.02);
    return;
  }
  if (vfxKey === 'ROSE_WAVE' || vfxKey === 'LULLABY_PINK') {
    playTone(enabled, 'sine', 523.25, 523.25, 0.16, 0.065);
    playTone(enabled, 'sine', 659.25, 659.25, 0.18, 0.06, 0.04);
    playTone(enabled, 'sine', 783.99, 783.99, 0.22, 0.06, 0.08);
    return;
  }
  if (vfxKey === 'SONIC_AMBER') {
    playTone(enabled, 'sawtooth', 140, 260, 0.22, 0.1);
    playFilteredNoise(enabled, 'lowpass', 950, 1.4, 0.2, 0.1);
    return;
  }
  if (vfxKey === 'SHADOW_VIOLET' || vfxKey === 'ARCANE_PURPLE' || vfxKey === 'PSYCHIC_GOLD') {
    playTone(enabled, 'triangle', 260, 520, 0.2, 0.075);
    playTone(enabled, 'sine', 390, 195, 0.22, 0.065, 0.03);
    return;
  }
  if (vfxKey === 'STAR_PINK' || vfxKey === 'GOLDEN_SPIN' || vfxKey === 'SLINGSHOT_GOLD') {
    playTone(enabled, 'sine', 784, 784, 0.09, 0.06);
    playTone(enabled, 'sine', 1046.5, 1318.5, 0.14, 0.065, 0.04);
    return;
  }
  playTone(enabled, 'triangle', 320, 740, 0.12, 0.08);
  playFilteredNoise(enabled, 'highpass', 1400, 1.2, 0.1, 0.065, 0.02);
}

export function playUltimateRoar(enabled: boolean, vfxKey?: string) {
  const baseStart = vfxKey === 'SHADOW_VIOLET' || vfxKey === 'ARCANE_PURPLE' ? 95 : vfxKey === 'LIGHTNING' ? 180 : 120;
  const chimeHigh = vfxKey === 'ROSE_WAVE' || vfxKey === 'STAR_PINK' ? 1318.5 : 1046.5;
  playTone(enabled, 'sawtooth', baseStart, 380, 0.24, 0.095);
  playTone(enabled, 'sine', 523.25, chimeHigh, 0.36, 0.095, 0.05);
  playFilteredNoise(enabled, 'bandpass', 1200, 0.8, 0.38, 0.125, 0.04);
}

export function playKoBell(enabled: boolean) {
  playTone(enabled, 'sawtooth', 140, 38, 0.56, 0.14, 0);
  playTone(enabled, 'triangle', 880, 620, 0.58, 0.11, 0.01);
  playTone(enabled, 'triangle', 1318.5, 920, 0.44, 0.075, 0.02);
  playTone(enabled, 'sine', 440, 96, 0.54, 0.1, 0.08);
}

export function playEnergyStockReady(enabled: boolean, stock: number) {
  const root = stock >= 2 ? 659.25 : 523.25;
  playTone(enabled, 'sine', root, root, 0.11, 0.065, 0);
  playTone(enabled, 'triangle', root * 1.5, root * 1.5, 0.18, 0.065, 0.055);
}
