// Web Audio API procedural stadium atmosphere & match SFX engine.
// Zero harsh white-noise wind hiss: builds warm crowd murmur formants,
// rhythmic stadium drum + synchronized clap cadence, and dynamic shot/save/goal cheers.

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;

// Warm procedural buffers (generated ONCE on first sound playback)
let crowdBuffer: AudioBuffer | null = null;
let clapBuffer: AudioBuffer | null = null;
let rainBuffer: AudioBuffer | null = null;
let roarBuffer: AudioBuffer | null = null;

// Persistent continuous ambient nodes (warm dual-formant crowd murmur, ZERO wind hiss)
let crowdSource: AudioBufferSourceNode | null = null;
let crowdFilterLow: BiquadFilterNode | null = null;
let crowdFilterMid: BiquadFilterNode | null = null;
let crowdWarmGain: GainNode | null = null;
let crowdMidGain: GainNode | null = null;
let crowdLfo: OscillatorNode | null = null;
let crowdLfoGain: GainNode | null = null;
let crowdNodesReady = false;
let isAmbienceActive = false;

// Rhythmic stadium drum & clap scheduler
let chantIntervalId: number | null = null;
let chantBeatStep = 0;
let currentTempoLevel: 'calm' | 'build' | 'chance' | 'goal' = 'calm';
let isMutedState = false;

// Very soft low-frequency muted rain patter (zero harsh white-noise hiss)
let rainSource: AudioBufferSourceNode | null = null;
let rainFilter: BiquadFilterNode | null = null;
let rainGain: GainNode | null = null;
let rainNodesReady = false;
let isRainActive = false;

// Rate-limiting timestamps
let lastKickAtMs = 0;
let lastWhistleAtMs = 0;
let lastSaveAtMs = 0;
let lastCheerAtMs = 0;

const POST_FREQS = [412, 684, 1138] as const;
const GOAL_CHORD_NOTES = [
  { freq: 392.0, t: 0.04, d: 0.28 },
  { freq: 523.25, t: 0.11, d: 0.45 },
  { freq: 659.25, t: 0.24, d: 0.52 },
  { freq: 783.99, t: 0.4, d: 0.78 },
] as const;

/** Pre-create AudioContext and warm stadium buffers ONCE at match start. */
export function prewarmAudioEngine(muted: boolean): void {
  isMutedState = muted;
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  getMaster(ctx);
  getWarmCrowdBuffer(ctx);
  getClapBuffer(ctx);
  getSoftRainBuffer(ctx);
  getWarmRoarBuffer(ctx);
  ensureCrowdNodes(ctx);
  ensureRainNodes(ctx);
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(audioCtx.destination);
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function resumeIfNeeded(ctx: AudioContext): void {
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

function getMaster(ctx: AudioContext): AudioNode {
  if (!masterGain) {
    masterGain = ctx.createGain();
    masterGain.gain.value = 1;
    masterGain.connect(ctx.destination);
  }
  return masterGain;
}

/**
 * Generates a warm brownian-pink crowd murmur combined with distant stadium vocal chorus harmonics
 * (ZERO harsh white-noise hiss!).
 */
function getWarmCrowdBuffer(ctx: AudioContext): AudioBuffer {
  if (crowdBuffer) return crowdBuffer;
  const seconds = 4.0;
  const bufferSize = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  const fadeSamples = Math.floor(ctx.sampleRate * 0.22);

  for (let i = 0; i < bufferSize; i++) {
    const t = i / ctx.sampleRate;
    const raw = Math.random() * 2 - 1;
    // Deep warm 3-pole brownian/low-pink rolloff (suppresses all high wind hiss!)
    b0 = b0 * 0.96 + raw * 0.04;
    b1 = b1 * 0.88 + b0 * 0.12;
    b2 = b2 * 0.72 + b1 * 0.28;

    // Distant crowd singing harmonic warmth ("Oooooh / Olé" drone frequencies)
    const mod = 0.78 + 0.22 * Math.sin(2 * Math.PI * 0.75 * t);
    const vocalChord =
      (Math.sin(2 * Math.PI * 130.81 * t) * 0.045 +
        Math.sin(2 * Math.PI * 164.81 * t + 0.8) * 0.035 +
        Math.sin(2 * Math.PI * 196.0 * t + 1.9) * 0.028) *
      mod;

    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > bufferSize - fadeSamples) env = (bufferSize - i) / fadeSamples;

    data[i] = Math.max(-1, Math.min(1, (b2 * 3.8 + vocalChord) * env));
  }
  crowdBuffer = buffer;
  return buffer;
}

/** Short warm filtered crowd-clap burst (for rhythmic tribune clapping). */
function getClapBuffer(ctx: AudioContext): AudioBuffer {
  if (clapBuffer) return clapBuffer;
  const duration = 0.095;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let lp = 0;
  for (let i = 0; i < bufferSize; i++) {
    const t = i / bufferSize;
    // Multi-hand slap cluster envelope: 3 tight peaks so it sounds like thousands clapping
    const cluster =
      (t < 0.18 ? 1.0 : t < 0.42 ? 0.68 : 0.42) * Math.exp(-t * 5.2);
    const raw = Math.random() * 2 - 1;
    lp = lp * 0.52 + raw * 0.48;
    data[i] = Math.max(-1, Math.min(1, lp * cluster));
  }
  clapBuffer = buffer;
  return buffer;
}

/** Warm muted rain pattering without bright wind hiss. */
function getSoftRainBuffer(ctx: AudioContext): AudioBuffer {
  if (rainBuffer) return rainBuffer;
  const seconds = 2.6;
  const bufferSize = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const fadeSamples = Math.floor(ctx.sampleRate * 0.18);

  let smooth = 0;
  for (let i = 0; i < bufferSize; i++) {
    const drop = Math.random() < 0.003 ? (Math.random() * 2 - 1) * 0.45 : 0;
    const base = (Math.random() * 2 - 1) * 0.25 + drop;
    smooth = smooth * 0.82 + base * 0.18;
    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > bufferSize - fadeSamples) env = (bufferSize - i) / fadeSamples;
    data[i] = Math.max(-1, Math.min(1, smooth * 2.2 * env));
  }
  rainBuffer = buffer;
  return buffer;
}

/** Warm vocal crowd roar buffer (brownian-filtered, zero sibilant static). */
function getWarmRoarBuffer(ctx: AudioContext): AudioBuffer {
  if (roarBuffer) return roarBuffer;
  const duration = 2.4;
  const bufferSize = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const t = i / ctx.sampleRate;
    const raw = Math.random() * 2 - 1;
    lp1 = lp1 * 0.84 + raw * 0.16;
    lp2 = lp2 * 0.65 + lp1 * 0.35;
    const vocalBody =
      Math.sin(2 * Math.PI * 146.8 * t) * 0.07 +
      Math.sin(2 * Math.PI * 220.0 * t + 1.1) * 0.05;
    data[i] = Math.max(-1, Math.min(1, lp2 * 3.1 + vocalBody));
  }
  roarBuffer = buffer;
  return buffer;
}

function ensureCrowdNodes(ctx: AudioContext): boolean {
  if (crowdNodesReady && crowdWarmGain && crowdMidGain && crowdFilterLow && crowdFilterMid) return true;
  try {
    const source = ctx.createBufferSource();
    source.buffer = getWarmCrowdBuffer(ctx);
    source.loop = true;

    // Warm chest/crowd resonance band (~240 Hz)
    const filterLow = ctx.createBiquadFilter();
    filterLow.type = 'lowpass';
    filterLow.frequency.value = 340;
    filterLow.Q.value = 0.7;

    // Vocal chant presence band (~520 Hz, capped cleanly below harsh hiss)
    const filterMid = ctx.createBiquadFilter();
    filterMid.type = 'bandpass';
    filterMid.frequency.value = 520;
    filterMid.Q.value = 1.1;

    const warmGain = ctx.createGain();
    warmGain.gain.value = 0;

    const midGain = ctx.createGain();
    midGain.gain.value = 0;

    // Gentle organic breathing swell (~0.28 Hz)
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.28;
    lfoGain.gain.value = 0.014;
    lfo.connect(lfoGain);
    lfoGain.connect(warmGain.gain);

    source.connect(filterLow);
    filterLow.connect(warmGain);
    warmGain.connect(getMaster(ctx));

    source.connect(filterMid);
    filterMid.connect(midGain);
    midGain.connect(getMaster(ctx));

    source.start();
    lfo.start();

    crowdSource = source;
    crowdFilterLow = filterLow;
    crowdFilterMid = filterMid;
    crowdWarmGain = warmGain;
    crowdMidGain = midGain;
    crowdLfo = lfo;
    crowdLfoGain = lfoGain;
    crowdNodesReady = true;
    return true;
  } catch {
    crowdNodesReady = false;
    return false;
  }
}

function ensureRainNodes(ctx: AudioContext): boolean {
  if (rainNodesReady && rainGain && rainFilter) return true;
  try {
    const source = ctx.createBufferSource();
    source.buffer = getSoftRainBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(getMaster(ctx));
    source.start();

    rainSource = source;
    rainFilter = filter;
    rainGain = gain;
    rainNodesReady = true;
    return true;
  } catch {
    rainNodesReady = false;
    return false;
  }
}

function disconnectAfterStop(node: AudioScheduledSourceNode, extra: AudioNode[]): void {
  node.onended = () => {
    try {
      node.disconnect();
      for (let i = 0; i < extra.length; i++) extra[i].disconnect();
    } catch {
      // ignore already disconnected nodes
    }
  };
}

/** Plays a single deep leather stadium drum boom. */
function triggerStadiumDrum(ctx: AudioContext, volume = 0.095): void {
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(102, now);
  osc.frequency.exponentialRampToValueAtTime(44, now + 0.16);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

  osc.connect(gain);
  gain.connect(getMaster(ctx));
  disconnectAfterStop(osc, [gain]);
  osc.start(now);
  osc.stop(now + 0.24);
}

/** Plays a warm synchronized stadium tribune clap. */
function triggerStadiumClap(ctx: AudioContext, volume = 0.05): void {
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getClapBuffer(ctx);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 920;
  bp.Q.value = 1.4;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1650;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

  src.connect(bp);
  bp.connect(lp);
  lp.connect(gain);
  gain.connect(getMaster(ctx));
  disconnectAfterStop(src, [bp, lp, gain]);
  src.start(now);
  src.stop(now + 0.095);
}

function startChantRhythmLoop(): void {
  if (typeof window === 'undefined' || chantIntervalId !== null) return;
  chantBeatStep = 0;
  chantIntervalId = window.setInterval(() => {
    if (!isAmbienceActive || isMutedState || !audioCtx || audioCtx.state !== 'running') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const step = chantBeatStep % 8;
    chantBeatStep += 1;

    // Classic European/Turkish stadium chant rhythm:
    // Step: 0(BOOM) 1(-) 2(BOOM) 3(-) 4(BOOM+CLAP) 5(CLAP) 6(BOOM+CLAP) 7(CLAP)
    const intensityBoost =
      currentTempoLevel === 'goal'
        ? 1.45
        : currentTempoLevel === 'chance'
          ? 1.25
          : currentTempoLevel === 'build'
            ? 1.08
            : 0.85;

    if (step === 0 || step === 2) {
      triggerStadiumDrum(audioCtx, 0.082 * intensityBoost);
    } else if (step === 4) {
      triggerStadiumDrum(audioCtx, 0.09 * intensityBoost);
      triggerStadiumClap(audioCtx, 0.042 * intensityBoost);
    } else if (step === 5 || step === 7) {
      triggerStadiumClap(audioCtx, 0.046 * intensityBoost);
    } else if (step === 6) {
      triggerStadiumDrum(audioCtx, 0.072 * intensityBoost);
      triggerStadiumClap(audioCtx, 0.05 * intensityBoost);
    }
  }, 420);
}

function stopChantRhythmLoop(): void {
  if (chantIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(chantIntervalId);
    chantIntervalId = null;
  }
}

export function startCrowdAmbience(muted: boolean): void {
  isMutedState = muted;
  if (muted) {
    stopCrowdAmbience();
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  if (!ensureCrowdNodes(ctx) || !crowdWarmGain || !crowdMidGain || !crowdFilterMid) return;

  const now = ctx.currentTime;
  crowdWarmGain.gain.cancelScheduledValues(now);
  crowdWarmGain.gain.setTargetAtTime(0.085, now, 0.25);

  crowdMidGain.gain.cancelScheduledValues(now);
  crowdMidGain.gain.setTargetAtTime(0.036, now, 0.25);

  crowdFilterMid.frequency.cancelScheduledValues(now);
  crowdFilterMid.frequency.setTargetAtTime(520, now, 0.25);

  currentTempoLevel = 'calm';
  isAmbienceActive = true;
  startChantRhythmLoop();
}

export function startRainAmbience(muted: boolean): void {
  isMutedState = muted;
  if (muted) {
    stopRainAmbience();
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  if (!ensureRainNodes(ctx) || !rainGain) return;

  const now = ctx.currentTime;
  rainGain.gain.cancelScheduledValues(now);
  rainGain.gain.setTargetAtTime(0.014, now, 0.35);
  isRainActive = true;
}

export function stopRainAmbience(): void {
  isRainActive = false;
  if (!audioCtx || !rainGain) return;
  const now = audioCtx.currentTime;
  rainGain.gain.cancelScheduledValues(now);
  rainGain.gain.setTargetAtTime(0, now, 0.08);
  maybeSuspendContext();
}

export function setCrowdIntensity(level: 'calm' | 'build' | 'chance' | 'goal', muted: boolean): void {
  isMutedState = muted;
  currentTempoLevel = level;
  if (muted || !isAmbienceActive || !audioCtx || !crowdWarmGain || !crowdMidGain || !crowdFilterMid) return;
  const now = audioCtx.currentTime;

  const warmTarget =
    level === 'goal' ? 0.19 : level === 'chance' ? 0.145 : level === 'build' ? 0.11 : 0.085;
  const midTarget =
    level === 'goal' ? 0.14 : level === 'chance' ? 0.095 : level === 'build' ? 0.056 : 0.036;
  const freqTarget =
    level === 'goal' ? 840 : level === 'chance' ? 710 : level === 'build' ? 580 : 510;

  const tc = level === 'goal' ? 0.09 : 0.28;
  crowdWarmGain.gain.cancelScheduledValues(now);
  crowdWarmGain.gain.setTargetAtTime(warmTarget, now, tc);

  crowdMidGain.gain.cancelScheduledValues(now);
  crowdMidGain.gain.setTargetAtTime(midTarget, now, tc);

  crowdFilterMid.frequency.cancelScheduledValues(now);
  crowdFilterMid.frequency.setTargetAtTime(freqTarget, now, tc);
}

export function stopCrowdAmbience(): void {
  isAmbienceActive = false;
  stopChantRhythmLoop();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  if (crowdWarmGain) {
    crowdWarmGain.gain.cancelScheduledValues(now);
    crowdWarmGain.gain.setTargetAtTime(0, now, 0.08);
  }
  if (crowdMidGain) {
    crowdMidGain.gain.cancelScheduledValues(now);
    crowdMidGain.gain.setTargetAtTime(0, now, 0.08);
  }
  maybeSuspendContext();
}

function maybeSuspendContext(): void {
  if (!audioCtx || isAmbienceActive || isRainActive) return;
  if (audioCtx.state === 'running') {
    audioCtx.suspend().catch(() => {});
  }
}

const pendingAudioTimeouts = new Set<number>();

function clearPendingAudioTimeouts(): void {
  pendingAudioTimeouts.forEach((id) => window.clearTimeout(id));
  pendingAudioTimeouts.clear();
}

export function stopAllAmbience(): void {
  isAmbienceActive = false;
  isRainActive = false;
  stopChantRhythmLoop();
  clearPendingAudioTimeouts();
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  if (crowdWarmGain) {
    crowdWarmGain.gain.cancelScheduledValues(now);
    crowdWarmGain.gain.setValueAtTime(0, now);
  }
  if (crowdMidGain) {
    crowdMidGain.gain.cancelScheduledValues(now);
    crowdMidGain.gain.setValueAtTime(0, now);
  }
  if (rainGain) {
    rainGain.gain.cancelScheduledValues(now);
    rainGain.gain.setValueAtTime(0, now);
  }
  maybeSuspendContext();
}

export function playWhistle(muted: boolean, double = false): void {
  if (muted) return;
  const nowMs = performance.now();
  if (!double && nowMs - lastWhistleAtMs < 350) return;
  lastWhistleAtMs = nowMs;

  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const dest = getMaster(ctx);

  const blast = (startOffset: number, duration: number, freq: number) => {
    const startAt = ctx.currentTime + startOffset;
    const endAt = startAt + duration + 0.02;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startAt);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.04, startAt + duration * 0.6);

    lfo.frequency.value = 35;
    lfoGain.gain.value = 92;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.11, startAt + 0.02);
    gain.gain.setValueAtTime(0.085, startAt + duration - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    osc.connect(gain);
    gain.connect(dest);

    disconnectAfterStop(osc, [lfo, lfoGain, gain]);
    osc.start(startAt);
    lfo.start(startAt);
    osc.stop(endAt);
    lfo.stop(endAt);
  };

  if (double) {
    blast(0, 0.2, 2650);
    blast(0.25, 0.44, 2720);
  } else {
    blast(0, 0.24, 2680);
  }
}

export function playKick(muted: boolean): void {
  if (muted) return;
  const nowMs = performance.now();
  if (nowMs - lastKickAtMs < 110) return;
  lastKickAtMs = nowMs;

  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(155, now);
  osc.frequency.exponentialRampToValueAtTime(46, now + 0.085);

  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

  osc.connect(gain);
  gain.connect(getMaster(ctx));
  disconnectAfterStop(osc, [gain]);
  osc.start(now);
  osc.stop(now + 0.095);
}

/** Metallic hollow goalpost clang + dramatic warm crowd gasp */
export function playPostHit(muted: boolean): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;
  const dest = getMaster(ctx);

  const thud = ctx.createOscillator();
  const thudG = ctx.createGain();
  thud.type = 'triangle';
  thud.frequency.setValueAtTime(195, now);
  thud.frequency.exponentialRampToValueAtTime(58, now + 0.16);
  thudG.gain.setValueAtTime(0.22, now);
  thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  thud.connect(thudG);
  thudG.connect(dest);
  disconnectAfterStop(thud, [thudG]);
  thud.start(now);
  thud.stop(now + 0.19);

  for (let idx = 0; idx < POST_FREQS.length; idx++) {
    const f = POST_FREQS[idx];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lpf = ctx.createBiquadFilter();
    osc.type = idx % 2 === 0 ? 'square' : 'sine';
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + 0.65);
    g.gain.setValueAtTime(idx === 0 ? 0.09 : 0.045 / (idx + 0.5), now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + (0.68 - idx * 0.1));
    lpf.type = 'lowpass';
    lpf.frequency.value = 2600;

    osc.connect(lpf);
    lpf.connect(g);
    g.connect(dest);
    disconnectAfterStop(osc, [lpf, g]);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  playCrowdGasp(muted);
}

/** Warm rising-then-falling crowd "OOOOOOH!" vocal gasp on close misses/fouls. */
export function playCrowdGasp(muted: boolean): void {
  if (muted) return;
  const nowMs = performance.now();
  if (nowMs - lastCheerAtMs < 420) return;
  lastCheerAtMs = nowMs;

  setCrowdIntensity('chance', muted);
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;
  const dest = getMaster(ctx);

  const src = ctx.createBufferSource();
  src.buffer = getWarmRoarBuffer(ctx);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(340, now);
  bp.frequency.exponentialRampToValueAtTime(640, now + 0.22);
  bp.frequency.exponentialRampToValueAtTime(290, now + 1.05);
  bp.Q.value = 1.4;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.18, now + 0.1);
  gain.gain.setValueAtTime(0.14, now + 0.45);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  disconnectAfterStop(src, [bp, gain]);
  src.start(now);
  src.stop(now + 1.2);

  triggerStadiumDrum(ctx, 0.085);
}

/** Excited stadium roar swell on dangerous shots, corners, and saves. */
export function playCrowdSwell(muted: boolean): void {
  if (muted) return;
  const nowMs = performance.now();
  if (nowMs - lastCheerAtMs < 450) return;
  lastCheerAtMs = nowMs;

  setCrowdIntensity('chance', muted);
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;
  const dest = getMaster(ctx);

  const src = ctx.createBufferSource();
  src.buffer = getWarmRoarBuffer(ctx);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(420, now);
  bp.frequency.exponentialRampToValueAtTime(790, now + 0.32);
  bp.frequency.exponentialRampToValueAtTime(440, now + 0.92);
  bp.Q.value = 1.1;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.14);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  disconnectAfterStop(src, [bp, gain]);
  src.start(now);
  src.stop(now + 1.0);

  triggerStadiumClap(ctx, 0.075);
}

/** Full stadium celebration: goal whistle + massive warm crowd roar + drum/clap cascade + fanfare chord. */
export function playGoalCheer(muted: boolean): void {
  if (muted) return;
  setCrowdIntensity('goal', muted);
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;
  const dest = getMaster(ctx);

  // Referee goal confirmation whistle blast
  playWhistle(muted, false);

  // Warm multi-layered crowd roar ("GOOOOL!" eruption)
  const src = ctx.createBufferSource();
  src.buffer = getWarmRoarBuffer(ctx);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(450, now);
  bp.frequency.exponentialRampToValueAtTime(920, now + 0.32);
  bp.frequency.exponentialRampToValueAtTime(560, now + 1.8);
  bp.frequency.exponentialRampToValueAtTime(380, now + 2.35);
  bp.Q.value = 0.85;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.28, now + 0.14);
  gain.gain.setValueAtTime(0.25, now + 1.15);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 2.38);

  src.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  disconnectAfterStop(src, [bp, gain]);
  src.start(now);
  src.stop(now + 2.4);

  // Celebratory drum + synchronized tribune clap cascade
  triggerStadiumDrum(ctx, 0.14);
  triggerStadiumClap(ctx, 0.09);
  if (typeof window !== 'undefined') {
    const t1 = window.setTimeout(() => {
      pendingAudioTimeouts.delete(t1);
      if (!isMutedState && audioCtx && audioCtx.state === 'running') {
        triggerStadiumDrum(audioCtx, 0.12);
        triggerStadiumClap(audioCtx, 0.08);
      }
    }, 240);
    const t2 = window.setTimeout(() => {
      pendingAudioTimeouts.delete(t2);
      if (!isMutedState && audioCtx && audioCtx.state === 'running') {
        triggerStadiumDrum(audioCtx, 0.11);
        triggerStadiumClap(audioCtx, 0.085);
      }
    }, 480);
    pendingAudioTimeouts.add(t1);
    pendingAudioTimeouts.add(t2);
  }

  // Stadium horn / brass celebration chord
  for (let i = 0; i < GOAL_CHORD_NOTES.length; i++) {
    const { freq, t, d } = GOAL_CHORD_NOTES[i];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lpf = ctx.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    lpf.type = 'lowpass';
    lpf.frequency.value = 1280;

    g.gain.setValueAtTime(0.001, now + t);
    g.gain.linearRampToValueAtTime(0.044, now + t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + t + d);

    osc.connect(lpf);
    lpf.connect(g);
    g.connect(dest);
    disconnectAfterStop(osc, [lpf, g]);
    osc.start(now + t);
    osc.stop(now + t + d + 0.04);
  }
}

export function playSaveSound(muted: boolean): void {
  if (muted) return;
  const nowMs = performance.now();
  if (nowMs - lastSaveAtMs < 200) return;
  lastSaveAtMs = nowMs;

  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(105, now + 0.14);
  gain.gain.setValueAtTime(0.095, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
  osc.connect(gain);
  gain.connect(getMaster(ctx));
  disconnectAfterStop(osc, [gain]);
  osc.start(now);
  osc.stop(now + 0.16);
  playCrowdSwell(muted);
}

/** Gentle two-note chime played 5 minutes before official match kickoff. */
export function playMatchAlertSound(muted: boolean): void {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;
  resumeIfNeeded(ctx);
  const now = ctx.currentTime;
  const notes = [
    { freq: 523.25, start: 0, dur: 0.22 },
    { freq: 659.25, start: 0.16, dur: 0.36 },
  ];
  notes.forEach(({ freq, start, dur }) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.0001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
      osc.connect(gain);
      gain.connect(getMaster(ctx));
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    } catch {
      // ignore autoplay block errors
    }
  });
}

export function disposeAudioEngine(): void {
  stopAllAmbience();
  try {
    crowdSource?.stop();
    crowdLfo?.stop();
    rainSource?.stop();
  } catch {
    // ignore already stopped
  }
  crowdSource?.disconnect();
  crowdFilterLow?.disconnect();
  crowdFilterMid?.disconnect();
  crowdWarmGain?.disconnect();
  crowdMidGain?.disconnect();
  crowdLfo?.disconnect();
  crowdLfoGain?.disconnect();
  rainSource?.disconnect();
  rainFilter?.disconnect();
  rainGain?.disconnect();
  masterGain?.disconnect();
  crowdNodesReady = false;
  rainNodesReady = false;
  crowdSource = null;
  crowdFilterLow = null;
  crowdFilterMid = null;
  crowdWarmGain = null;
  crowdMidGain = null;
  crowdLfo = null;
  crowdLfoGain = null;
  rainSource = null;
  rainFilter = null;
  rainGain = null;
  masterGain = null;
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  crowdBuffer = null;
  clapBuffer = null;
  rainBuffer = null;
  roarBuffer = null;
}
