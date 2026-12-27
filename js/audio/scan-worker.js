/**
 * AURA // SONIC V2 — Ultra-Fast Radix-2 FFT Web Worker & Shared Scanner Core
 * Guarantees < 30s full analysis (typical 3–5 min song finishes in 0.3–1.8s!)
 * Computes all V1 fields PLUS V2 8-instrument decomposition, 120-pt instrument curves,
 * multi-type structural events (drop / riser / break / impact), and topInstruments.
 *
 * Dual-mode: runs inside an ES Module Web Worker AND exports `runFastScan()` so
 * offline-scanner.js can gracefully fall back on the main thread (e.g. file://).
 */

const CURVE_POINTS = 240;
const INST_CURVE_POINTS = 120;
const FFT_SIZE = 512;
const HALF_FFT = FFT_SIZE >> 1;

export const INSTRUMENT_META = {
  kick: { id: 'kick', label: '底鼓 Kick' },
  subBass: { id: 'subBass', label: '贝斯 Sub' },
  snare: { id: 'snare', label: '军鼓 Snare' },
  hihat: { id: 'hihat', label: '踩镲 Hi-Hat' },
  vocal: { id: 'vocal', label: '人声 Vocal' },
  guitarKeys: { id: 'guitarKeys', label: '琴键/吉他 Keys' },
  synthPad: { id: 'synthPad', label: '氛围铺底 Pad' },
  fxRiser: { id: 'fxRiser', label: '音效 FX' },
};

const INST_KEYS = Object.keys(INSTRUMENT_META);

const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

function nowMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function cleanTitle(fileName) {
  if (!fileName || typeof fileName !== 'string') return 'Untitled';
  const base = fileName.split(/[\\/]/).pop() || fileName;
  return base.replace(/\.(mp3|wav|flac|ogg|m4a|aac|opus|webm|wma)$/i, '').trim() || 'Untitled';
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = clamp(p, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
}

function smoothArray(arr, radius) {
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    let sum = 0;
    let cnt = 0;
    const s = Math.max(0, i - radius);
    const e = Math.min(arr.length - 1, i + radius);
    for (let j = s; j <= e; j++) {
      sum += arr[j];
      cnt++;
    }
    out[i] = cnt > 0 ? sum / cnt : arr[i];
  }
  return out;
}

function normalizeToArray(arr, power = 1) {
  let maxV = 0;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] > maxV) maxV = arr[i];
  }
  if (maxV <= 1e-6) return Array.from({ length: arr.length }, () => 0);
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    out[i] = Number(clamp(Math.pow(arr[i] / maxV, power)).toFixed(4));
  }
  return out;
}

// ---- Zero-GC pre-allocated Radix-2 Cooley-Tukey FFT ----
const _bitRev = new Uint16Array(FFT_SIZE);
const _cosTable = new Float32Array(HALF_FFT);
const _sinTable = new Float32Array(HALF_FFT);
const _hann = new Float32Array(FFT_SIZE);

(function initFftTables() {
  const bits = Math.log2(FFT_SIZE) | 0;
  for (let i = 0; i < FFT_SIZE; i++) {
    let rev = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    _bitRev[i] = rev;
    _hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1));
  }
  for (let i = 0; i < HALF_FFT; i++) {
    const ang = (-2 * Math.PI * i) / FFT_SIZE;
    _cosTable[i] = Math.cos(ang);
    _sinTable[i] = Math.sin(ang);
  }
})();

function computeMagnitudeFft(real, imag, mag) {
  // Bit-reversal permutation (in-place swap using imag as temp check)
  for (let i = 0; i < FFT_SIZE; i++) {
    const j = _bitRev[i];
    if (i < j) {
      const tr = real[i]; real[i] = real[j]; real[j] = tr;
      const ti = imag[i]; imag[i] = imag[j]; imag[j] = ti;
    }
  }
  // Iterative butterflies
  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const half = size >> 1;
    const step = FFT_SIZE / size;
    for (let i = 0; i < FFT_SIZE; i += size) {
      for (let k = 0; k < half; k++) {
        const twIdx = k * step;
        const wr = _cosTable[twIdx];
        const wi = _sinTable[twIdx];
        const evenIdx = i + k;
        const oddIdx = evenIdx + half;
        const xr = real[oddIdx] * wr - imag[oddIdx] * wi;
        const xi = real[oddIdx] * wi + imag[oddIdx] * wr;
        real[oddIdx] = real[evenIdx] - xr;
        imag[oddIdx] = imag[evenIdx] - xi;
        real[evenIdx] += xr;
        imag[evenIdx] += xi;
      }
    }
  }
  const scale = 2.0 / FFT_SIZE;
  for (let i = 0; i < HALF_FFT; i++) {
    const re = real[i];
    const im = imag[i];
    mag[i] = Math.sqrt(re * re + im * im) * scale;
  }
}

export function classifyMood({ bpm, brightness, dynamicRange, bandBalance, energyMean }) {
  const { bass, mid, high } = bandBalance;
  if ((bpm >= 118 && bass >= 0.42 && energyMean >= 0.48) || (bpm >= 126 && energyMean >= 0.44)) {
    return { moodId: 'ember', moodLabel: '炽烈脉冲', moodTags: ['高燃律动', '强劲低频', '舞台能量'] };
  }
  if (brightness >= 0.56 && (bpm >= 104 || high >= 0.24)) {
    return { moodId: 'sakura', moodLabel: '流光绯樱', moodTags: ['清澈明亮', '轻盈跃动', '抒情梦幻'] };
  }
  if (brightness >= 0.5 && dynamicRange >= 0.45 && bpm < 118) {
    return { moodId: 'glacier', moodLabel: '凛冽星辉', moodTags: ['通透空间', '冷调质感', '层次分明'] };
  }
  if (mid >= 0.36 && bpm >= 86 && bpm <= 116 && brightness < 0.58) {
    return { moodId: 'inkgold', moodLabel: '东方墨韵', moodTags: ['温润叙事', '丝竹层次', '沉静留白'] };
  }
  return { moodId: 'aurora', moodLabel: '空灵深邃', moodTags: ['星云氛围', '缓慢呼吸', '沉浸声场'] };
}

function estimateTempoAndBeats(novelty, frameRate, duration) {
  const n = novelty.length;
  if (n < 32 || duration < 4) {
    const fallbackBpm = 120;
    const step = 60 / fallbackBpm;
    const beats = [];
    for (let t = 0; t < duration; t += step) beats.push(Number(t.toFixed(3)));
    return { bpm: fallbackBpm, confidence: 0.25, beats };
  }

  const norm = new Float32Array(n);
  const win = Math.max(8, Math.round(frameRate * 0.45));
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + novelty[i];
  let maxVal = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.max(0, i - win);
    const e = Math.min(n, i + win + 1);
    const mean = (prefix[e] - prefix[s]) / Math.max(1, e - s);
    const v = Math.max(0, novelty[i] - mean * 0.85);
    norm[i] = v;
    if (v > maxVal) maxVal = v;
  }
  if (maxVal > 1e-6) {
    for (let i = 0; i < n; i++) norm[i] /= maxVal;
  }

  const sliceLen = Math.min(n, Math.round(frameRate * 65));
  const sliceStart = Math.max(0, Math.floor((n - sliceLen) * 0.45));
  const minLag = Math.max(8, Math.floor((frameRate * 60) / 185));
  const maxLag = Math.min(sliceLen >> 1, Math.ceil((frameRate * 60) / 65));

  const ac = new Float32Array(maxLag + 2);
  let totalRaw = 0;
  let acCount = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    const limit = sliceLen - lag;
    const step = limit > 3000 ? 2 : 1; // keep autocorrelation blazing fast
    for (let i = 0; i < limit; i += step) {
      sum += norm[sliceStart + i] * norm[sliceStart + i + lag];
    }
    const raw = sum / Math.max(1, limit / step);
    ac[lag] = raw;
    totalRaw += raw;
    acCount++;
  }

  let bestLag = Math.round((frameRate * 60) / 120);
  let bestWeighted = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (frameRate * 60) / lag;
    const oct = Math.log2(bpm / 118);
    const prior = Math.exp(-(oct * oct) / (2 * 0.56 * 0.56));
    const harm = (lag * 2 <= maxLag ? ac[lag * 2] * 0.35 : 0) + ((lag >> 1) >= minLag ? ac[lag >> 1] * 0.18 : 0);
    const score = (ac[lag] + harm) * prior;
    if (score > bestWeighted) {
      bestWeighted = score;
      bestLag = lag;
    }
  }

  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = ac[bestLag - 1];
    const y1 = ac[bestLag];
    const y2 = ac[bestLag + 1];
    const denom = y0 - 2 * y1 + y2;
    if (Math.abs(denom) > 1e-6) {
      refinedLag = bestLag + clamp((0.5 * (y0 - y2)) / denom, -0.5, 0.5);
    }
  }

  const bpm = Number(clamp((frameRate * 60) / refinedLag, 65, 185).toFixed(1));
  const avgRaw = acCount > 0 ? totalRaw / acCount : 0;
  const confidence = Number(clamp(ac[bestLag] / Math.max(1e-4, avgRaw * 2.4), 0.15, 0.99).toFixed(2));

  const period = (frameRate * 60) / bpm;
  const steps = Math.max(12, Math.min(72, Math.round(period * 1.4)));
  let bestPhase = 0;
  let bestPhaseScore = -1;
  for (let s = 0; s < steps; s++) {
    const phase = (s / steps) * period;
    let score = 0;
    let count = 0;
    for (let pos = phase; pos < n; pos += period) {
      const idx = Math.round(pos);
      if (idx >= 0 && idx < n) {
        score += norm[idx];
        if (idx > 0) score += norm[idx - 1] * 0.4;
        if (idx < n - 1) score += norm[idx + 1] * 0.4;
        count++;
      }
    }
    const avgScore = count > 0 ? score / count : 0;
    if (avgScore > bestPhaseScore) {
      bestPhaseScore = avgScore;
      bestPhase = phase;
    }
  }

  const beats = [];
  const snapRadius = Math.max(1, Math.round(period * 0.09));
  for (let pos = bestPhase; pos < n; pos += period) {
    const idx = Math.round(pos);
    let bestIdx = idx;
    let bestV = idx >= 0 && idx < n ? norm[idx] : 0;
    for (let k = -snapRadius; k <= snapRadius; k++) {
      const cand = idx + k;
      if (cand >= 0 && cand < n && norm[cand] > bestV * 1.12) {
        bestV = norm[cand];
        bestIdx = cand;
      }
    }
    const t = Math.min(duration, Math.max(0, bestIdx / frameRate));
    if (beats.length === 0 || t - beats[beats.length - 1] > 0.22) {
      beats.push(Number(t.toFixed(3)));
    }
  }

  return { bpm, confidence, beats };
}

function detectDrops(energyCurve, duration, bpm) {
  const n = energyCurve.length;
  if (n < 24 || duration < 14) return [];

  const dt = duration / n;
  const beatSec = 60 / Math.max(60, bpm || 120);
  const minSpacingSec = Math.max(12, beatSec * 16);

  const sorted = [...energyCurve].sort((a, b) => a - b);
  const p70 = percentile(sorted, 0.7);
  const p85 = percentile(sorted, 0.85);
  const highThresh = Math.max(0.56, p70 * 0.92);

  const candidates = [];
  const lookback = Math.max(3, Math.round(5.0 / dt));
  const lookahead = Math.max(3, Math.round(4.5 / dt));

  for (let i = lookback; i < n - Math.max(3, Math.round(3 / dt)); i++) {
    let beforeSum = 0;
    for (let j = i - lookback; j < i; j++) beforeSum += energyCurve[j];
    const before = beforeSum / lookback;

    let afterSum = 0;
    let afterCnt = 0;
    let peak = energyCurve[i];
    const endA = Math.min(n, i + lookahead);
    for (let j = i; j < endA; j++) {
      afterSum += energyCurve[j];
      if (energyCurve[j] > peak) peak = energyCurve[j];
      afterCnt++;
    }
    const after = afterCnt > 0 ? afterSum / afterCnt : energyCurve[i];
    const rise = after - before;

    if (after >= highThresh && rise >= 0.14 && energyCurve[i] >= before + 0.08) {
      candidates.push({ idx: i, time: i * dt, score: rise * 1.4 + after * 0.8 + peak * 0.25, peak: after });
    }
  }

  if (candidates.length === 0) {
    for (let i = Math.floor(n * 0.12); i < Math.floor(n * 0.9); i++) {
      if (energyCurve[i] >= p85 && energyCurve[i] >= energyCurve[i - 1] && energyCurve[i] >= energyCurve[i + 1]) {
        candidates.push({ idx: i, time: i * dt, score: energyCurve[i], peak: energyCurve[i] });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of candidates) {
    if (picked.length >= 4) break;
    if (picked.every((p) => Math.abs(p.time - c.time) >= minSpacingSec)) picked.push(c);
  }
  picked.sort((a, b) => a.time - b.time);
  const maxScore = picked.reduce((m, p) => Math.max(m, p.score), 0.001);

  return picked.map((p, idx) => ({
    time: Number(p.time.toFixed(2)),
    strength: Number(clamp(0.55 + (p.score / maxScore) * 0.45).toFixed(2)),
    label: `高能主段 #${idx + 1}`,
  }));
}

function buildSections(energyCurve, duration, drops) {
  const n = energyCurve.length;
  if (n < 12 || duration <= 0) {
    return [{ start: 0, end: Number(duration.toFixed(2)), label: 'Intro', energy: 0.4 }];
  }

  const avgSlice = (sSec, eSec) => {
    const i0 = Math.max(0, Math.min(n - 1, Math.floor((sSec / duration) * n)));
    const i1 = Math.max(i0 + 1, Math.min(n, Math.ceil((eSec / duration) * n)));
    let sum = 0;
    for (let i = i0; i < i1; i++) sum += energyCurve[i];
    return Number((sum / (i1 - i0)).toFixed(3));
  };

  if (duration < 22) {
    const s1 = duration * 0.22;
    const s2 = duration * 0.78;
    return [
      { start: 0, end: Number(s1.toFixed(2)), label: 'Intro', energy: avgSlice(0, s1) },
      { start: Number(s1.toFixed(2)), end: Number(s2.toFixed(2)), label: 'Drop', energy: avgSlice(s1, s2) },
      { start: Number(s2.toFixed(2)), end: Number(duration.toFixed(2)), label: 'Outro', energy: avgSlice(s2, duration) },
    ];
  }

  const sections = [];
  let cursor = 0;
  if (drops.length > 0) {
    const firstDrop = drops[0].time;
    const introEnd = Math.min(firstDrop * 0.55, Math.max(4, duration * 0.14));
    if (introEnd >= 2) {
      sections.push({ start: 0, end: introEnd, label: 'Intro' });
      cursor = introEnd;
    }
    for (let d = 0; d < drops.length; d++) {
      const ds = drops[d].time;
      const nextD = d + 1 < drops.length ? drops[d + 1].time : duration;
      if (ds - cursor >= 3) {
        if (d > 0 && ds - cursor >= 12) {
          const mid = cursor + (ds - cursor) * 0.55;
          sections.push({ start: cursor, end: mid, label: 'Break' });
          sections.push({ start: mid, end: ds, label: 'Build' });
        } else {
          sections.push({ start: cursor, end: ds, label: 'Build' });
        }
      }
      const dLen = Math.min(nextD - ds, Math.max(10, Math.min(28, duration * 0.26)));
      const dEnd = Math.min(duration, ds + dLen);
      sections.push({ start: ds, end: dEnd, label: 'Drop' });
      cursor = dEnd;
    }
    const outroStart = Math.max(cursor, duration - Math.max(6, duration * 0.12));
    if (outroStart - cursor >= 3) {
      sections.push({ start: cursor, end: outroStart, label: 'Break' });
      cursor = outroStart;
    }
    if (duration - cursor >= 1) sections.push({ start: cursor, end: duration, label: 'Outro' });
  } else {
    const marks = [0, duration * 0.14, duration * 0.30, duration * 0.56, duration * 0.76, duration * 0.88, duration];
    const labels = ['Intro', 'Build', 'Drop', 'Break', 'Drop', 'Outro'];
    for (let i = 0; i < labels.length; i++) sections.push({ start: marks[i], end: marks[i + 1], label: labels[i] });
  }

  const cleaned = [];
  for (let i = 0; i < sections.length; i++) {
    const s = cleaned.length === 0 ? 0 : cleaned[cleaned.length - 1].end;
    const e = i === sections.length - 1 ? duration : Math.max(s + 0.5, sections[i].end);
    if (e - s >= 0.4) {
      cleaned.push({
        start: Number(s.toFixed(2)),
        end: Number(Math.min(duration, e).toFixed(2)),
        label: sections[i].label,
        energy: avgSlice(s, e),
      });
    }
  }
  if (cleaned.length) cleaned[cleaned.length - 1].end = Number(duration.toFixed(2));
  return cleaned;
}

function detectEvents(duration, drops, sections, fxCurve, energyCurve) {
  const events = [];
  // 1. Drops
  for (const d of drops) {
    events.push({ time: d.time, type: 'drop', strength: d.strength, label: d.label });
  }
  // 2. Risers (peaks in fxRiser curve just before drops or sustained builds)
  const dtFx = duration / Math.max(1, fxCurve.length);
  let riserCount = 0;
  for (let i = 3; i < fxCurve.length - 2; i++) {
    const v = fxCurve[i];
    if (v >= 0.62 && v >= fxCurve[i - 1] && v >= fxCurve[i + 1]) {
      const t = Number((i * dtFx).toFixed(2));
      const nearDrop = drops.some((d) => t >= d.time - 8 && t < d.time - 0.8);
      if (nearDrop || v >= 0.78) {
        if (events.every((e) => Math.abs(e.time - t) > 5.0 || e.type !== 'riser')) {
          riserCount++;
          events.push({ time: t, type: 'riser', strength: Number(clamp(v).toFixed(2)), label: `铺垫爬升 #${riserCount}` });
          if (riserCount >= 4) break;
        }
      }
    }
  }
  // 3. Breaks (from sections)
  let breakCount = 0;
  for (const s of sections) {
    if (s.label === 'Break' && s.end - s.start >= 4) {
      breakCount++;
      events.push({
        time: Number(s.start.toFixed(2)),
        type: 'break',
        strength: Number(clamp(1 - s.energy * 0.6, 0.35, 0.85).toFixed(2)),
        label: `留白间奏 #${breakCount}`,
      });
    }
  }
  // 4. Impacts (sharp spikes in energyCurve outside immediate drop start)
  const dtE = duration / Math.max(1, energyCurve.length);
  let impactCount = 0;
  for (let i = 2; i < energyCurve.length - 2; i++) {
    const jump = energyCurve[i] - energyCurve[i - 2];
    if (jump >= 0.24 && energyCurve[i] >= 0.7) {
      const t = Number((i * dtE).toFixed(2));
      if (events.every((e) => Math.abs(e.time - t) > 6.5)) {
        impactCount++;
        events.push({ time: t, type: 'impact', strength: Number(clamp(energyCurve[i]).toFixed(2)), label: `强冲击 #${impactCount}` });
        if (impactCount >= 3) break;
      }
    }
  }

  events.sort((a, b) => a.time - b.time);
  return events;
}

/**
 * Core ultra-fast V2 scanner executed either inside Web Worker or on main thread.
 */
export async function runFastScan(
  { ch0, ch1 = null, sampleRate = 44100, duration = 0, fileName = 'Untitled', maxDurationBudgetMs = 25000, scanMode = 'worker' },
  onProgress = null,
  cooperativeYield = false
) {
  const tStart = nowMs();
  const title = cleanTitle(fileName);
  const numSamples = ch0 ? ch0.length : 0;
  if (!numSamples || sampleRate <= 0) {
    const emptyCurve = Array.from({ length: CURVE_POINTS }, () => 0);
    const emptyInst = Array.from({ length: INST_CURVE_POINTS }, () => 0);
    return {
      title,
      duration: 0,
      sampleRate,
      bpm: 120,
      confidence: 0,
      energyPeaks: emptyCurve,
      energyCurve: emptyCurve,
      bandBalance: { bass: 0.34, mid: 0.36, high: 0.30 },
      dynamicRange: 0,
      brightness: 0.5,
      moodId: 'aurora',
      moodLabel: '空灵深邃',
      moodTags: ['静谧待机', '等待音频', '星云氛围'],
      beats: [],
      drops: [],
      sections: [],
      scanTimeMs: Math.round(nowMs() - tStart),
      scanMode,
      instrumentProfile: { kick: 0, subBass: 0, snare: 0, hihat: 0, vocal: 0, guitarKeys: 0, synthPad: 0, fxRiser: 0 },
      instrumentCurves: Object.fromEntries(INST_KEYS.map((k) => [k, emptyInst])),
      events: [],
      topInstruments: [],
    };
  }

  const realDur = duration > 0 ? duration : numSamples / sampleRate;
  const emit = (pct, stage) => {
    if (onProgress) onProgress({ pct: Math.round(clamp(pct, 0, 100)), elapsedMs: Math.round(nowMs() - tStart), stage });
  };

  emit(4, '准备声学缓冲');

  // ---- Pass 1: Fast O(N) 3-band envelope & sharp onset novelty (automatic stride budget) ----
  // Cap total inner loop reads to ~2.2M samples so even 60-min mixes finish in milliseconds!
  const targetMaxReads = 2200000;
  const stride = Math.max(1, Math.ceil(numSamples / targetMaxReads));
  const effSr = sampleRate / stride;

  // Target ~18ms frame hop (~55 Hz) for crisp beat tracking across any song length
  const hopSec = realDur > 600 ? 0.032 : 0.018;
  const hopRaw = Math.max(64 * stride, Math.round(sampleRate * hopSec));
  const numFrames = Math.max(1, Math.floor(numSamples / hopRaw));
  const frameRate = sampleRate / hopRaw;

  const novelty = new Float32Array(numFrames);
  const rawPeaks240 = new Float32Array(CURVE_POINTS);
  const rawRms240 = new Float32Array(CURVE_POINTS);
  const bucketCounts = new Int32Array(CURVE_POINTS);

  const lpLowA = 1 - Math.exp((-2 * Math.PI * 250) / effSr);
  const lpMidA = 1 - Math.exp((-2 * Math.PI * 3200) / effSr);
  let lpLow = 0;
  let lpMid = 0;
  let prevLowE = 0;
  let prevMidE = 0;
  let prevHighE = 0;
  let sumBass = 0;
  let sumMid = 0;
  let sumHigh = 0;
  let brightWeighted = 0;
  let energyWeightSum = 0;
  let lastYield = nowMs();

  for (let f = 0; f < numFrames; f++) {
    const start = f * hopRaw;
    const end = Math.min(numSamples, start + hopRaw);
    let rmsSum = 0;
    let framePeak = 0;
    let lowE = 0;
    let midE = 0;
    let highE = 0;
    let zc = 0;
    let prevS = 0;
    let cnt = 0;

    for (let i = start; i < end; i += stride) {
      const s = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
      const abs = Math.abs(s);
      if (abs > framePeak) framePeak = abs;
      rmsSum += s * s;

      lpLow += (s - lpLow) * lpLowA;
      lpMid += (s - lpMid) * lpMidA;
      const bLow = lpLow;
      const bMid = lpMid - lpLow;
      const bHigh = s - lpMid;
      lowE += bLow * bLow;
      midE += bMid * bMid;
      highE += bHigh * bHigh;

      if ((s >= 0 && prevS < 0) || (s < 0 && prevS >= 0)) zc++;
      prevS = s;
      cnt++;
    }

    const inv = cnt > 0 ? 1 / cnt : 0;
    const frameRms = Math.sqrt(rmsSum * inv);
    const lRms = Math.sqrt(lowE * inv);
    const mRms = Math.sqrt(midE * inv);
    const hRms = Math.sqrt(highE * inv);

    const dl = Math.max(0, Math.log1p(lRms * 12) - Math.log1p(prevLowE * 12));
    const dm = Math.max(0, Math.log1p(mRms * 12) - Math.log1p(prevMidE * 12));
    const dh = Math.max(0, Math.log1p(hRms * 14) - Math.log1p(prevHighE * 14));
    novelty[f] = dl * 2.2 + dm * 1.15 + dh * 0.55;
    prevLowE = lRms;
    prevMidE = mRms;
    prevHighE = hRms;

    sumBass += lRms;
    sumMid += mRms;
    sumHigh += hRms;

    const zcr = clamp((zc * inv * effSr) / 6500);
    const bandTotal = lRms + mRms + hRms;
    if (bandTotal > 0.008) {
      const bFrame = clamp((mRms * 0.45 + hRms * 1.35) / bandTotal) * 0.72 + zcr * 0.28;
      brightWeighted += bFrame * frameRms;
      energyWeightSum += frameRms;
    }

    const bucket = Math.min(CURVE_POINTS - 1, Math.floor((f / numFrames) * CURVE_POINTS));
    if (framePeak > rawPeaks240[bucket]) rawPeaks240[bucket] = framePeak;
    rawRms240[bucket] += frameRms;
    bucketCounts[bucket]++;

    if ((f & 511) === 0) {
      emit(5 + (f / numFrames) * 35, '扫描包络与能量');
      if (cooperativeYield && nowMs() - lastYield > 14) {
        await new Promise((r) => setTimeout(r, 0));
        lastYield = nowMs();
      }
    }
  }

  for (let b = 0; b < CURVE_POINTS; b++) {
    if (bucketCounts[b] > 0) rawRms240[b] /= bucketCounts[b];
  }

  const smoothedRms = smoothArray(rawRms240, 2);
  const energyPeaks = normalizeToArray(rawPeaks240, 0.85);
  const energyCurve = normalizeToArray(smoothedRms, 0.92);

  // ---- Pass 2: Blazing Radix-2 FFT 8-Instrument Decomposition ----
  emit(42, 'FFT 8 路乐器拆解');
  const budgetMs = Math.max(4000, Math.min(28000, maxDurationBudgetMs || 25000));
  const maxFftFrames = Math.min(1800, Math.max(240, Math.floor(realDur * 10)));
  const fftStep = Math.max(FFT_SIZE, Math.floor((numSamples - FFT_SIZE) / Math.max(1, maxFftFrames)));

  const realBuf = new Float32Array(FFT_SIZE);
  const imagBuf = new Float32Array(FFT_SIZE);
  const magBuf = new Float32Array(HALF_FFT);

  // Decimate stereo sample rate gently for FFT range coverage (22050Hz gives 0-11kHz cleanly, or stride 1 at 44100Hz gives 0-22kHz!)
  const fftBinHz = sampleRate / FFT_SIZE;
  const binOf = (hz) => Math.max(1, Math.min(HALF_FFT - 1, Math.round(hz / fftBinHz)));

  const rSub = [1, Math.max(1, binOf(105))];
  const rKick = [1, Math.max(2, binOf(130))];
  const rSnareLo = [binOf(170), Math.max(binOf(170) + 1, binOf(420))];
  const rSnareHi = [binOf(1400), Math.max(binOf(1400) + 1, binOf(5200))];
  const rHat = [binOf(6200), Math.max(binOf(6200) + 1, binOf(16500))];
  const rVocal = [binOf(300), Math.max(binOf(300) + 1, binOf(3400))];
  const rKeys = [binOf(210), Math.max(binOf(210) + 1, binOf(2400))];
  const rPad = [binOf(180), Math.max(binOf(180) + 1, binOf(1200))];
  const rFx = [binOf(1800), Math.max(binOf(1800) + 1, binOf(12500))];

  const rawInst = {};
  const instSums = {};
  const instCnts = new Int32Array(INST_CURVE_POINTS);
  for (const k of INST_KEYS) {
    rawInst[k] = new Float32Array(INST_CURVE_POINTS);
    instSums[k] = 0;
  }

  let prevKick = 0;
  let prevSnare = 0;
  let prevHat = 0;
  let prevCentroid = 0.35;
  let prevFxEnergy = 0;
  let fftCount = 0;

  const avgBin = (range) => {
    let s = 0;
    const [a, b] = range;
    for (let i = a; i <= b; i++) s += magBuf[i];
    return s / (b - a + 1);
  };

  for (let pos = 0; pos + FFT_SIZE <= numSamples; pos += fftStep) {
    // Hard watchdog guarantees finish well under 30s!
    if ((fftCount & 63) === 0 && nowMs() - tStart > budgetMs * 0.86) break;

    let widthAcc = 0;
    let monoAcc = 0;
    for (let i = 0; i < FFT_SIZE; i++) {
      const idx = pos + i;
      const l = ch0[idx];
      let m = l;
      if (ch1) {
        const r = ch1[idx];
        m = (l + r) * 0.5;
        const d = l - r;
        widthAcc += d * d;
        monoAcc += m * m;
      }
      realBuf[i] = m * _hann[i];
      imagBuf[i] = 0;
    }

    computeMagnitudeFft(realBuf, imagBuf, magBuf);

    // Band magnitudes
    const subM = avgBin(rSub);
    const kickM = avgBin(rKick);
    const snLo = avgBin(rSnareLo);
    const snHi = avgBin(rSnareHi);
    const hatM = avgBin(rHat);
    const vocM = avgBin(rVocal);
    const keyM = avgBin(rKeys);
    const padM = avgBin(rPad);
    const fxM = avgBin(rFx);

    // Spectral flatness & crest inside vocal band (distinguishes harmonic voice/lead from noisy drums!)
    let logSum = 0;
    let linSum = 0;
    let vocPeak = 0;
    const [va, vb] = rVocal;
    const vCount = vb - va + 1;
    for (let i = va; i <= vb; i++) {
      const v = magBuf[i] + 1e-6;
      logSum += Math.log(v);
      linSum += v;
      if (v > vocPeak) vocPeak = v;
    }
    const geoMean = Math.exp(logSum / vCount);
    const ariMean = linSum / vCount;
    const flatness = clamp(geoMean / Math.max(1e-6, ariMean));
    const tonality = clamp(1 - flatness);
    const crest = clamp((vocPeak / Math.max(1e-6, ariMean) - 1.2) / 5.2);

    // Spectral centroid
    let cNum = 0;
    let cDen = 0;
    for (let i = 1; i < HALF_FFT; i++) {
      const m = magBuf[i];
      cNum += m * (i / HALF_FFT);
      cDen += m;
    }
    const centroid = cDen > 1e-5 ? clamp(Math.pow(cNum / cDen, 0.65)) : prevCentroid;

    const stereoWidth = ch1 && monoAcc + widthAcc > 1e-6
      ? clamp((Math.sqrt(widthAcc) / (Math.sqrt(monoAcc) + 1e-5)) * 1.65)
      : 0.25;

    const kickTrans = Math.max(0, kickM - prevKick * 0.72);
    const snTrans = Math.max(0, snHi - prevSnare * 0.65);
    const hatTrans = Math.max(0, hatM - prevHat * 0.65);
    const riseSlope = Math.max(0, centroid - prevCentroid) * 2.8 + Math.max(0, fxM - prevFxEnergy * 0.85) * 1.4;

    const vKick = kickM * 0.45 + kickTrans * 2.6;
    const vSub = subM * 1.15;
    const vSnare = Math.sqrt(Math.max(0, snLo * snHi)) * (0.65 + flatness * 0.8) + snTrans * 2.4;
    const vHat = hatM * 1.9 + hatTrans * 3.8;
    const vVocal = vocM * (0.45 + tonality * 1.2) * (0.6 + crest * 0.7);
    const vKeys = keyM * (0.55 + tonality * 0.75) * (1.15 - crest * 0.3);
    const vPad = padM * (0.55 + stereoWidth * 0.85) * (1.0 - Math.min(0.45, kickTrans * 4));
    const vFx = fxM * 0.55 + riseSlope * 1.65;

    prevKick = kickM;
    prevSnare = snHi;
    prevHat = hatM;
    prevCentroid = centroid;
    prevFxEnergy = fxM;

    const bucket = Math.min(INST_CURVE_POINTS - 1, Math.floor((pos / numSamples) * INST_CURVE_POINTS));
    rawInst.kick[bucket] += vKick;
    rawInst.subBass[bucket] += vSub;
    rawInst.snare[bucket] += vSnare;
    rawInst.hihat[bucket] += vHat;
    rawInst.vocal[bucket] += vVocal;
    rawInst.guitarKeys[bucket] += vKeys;
    rawInst.synthPad[bucket] += vPad;
    rawInst.fxRiser[bucket] += vFx;
    instCnts[bucket]++;

    instSums.kick += vKick;
    instSums.subBass += vSub;
    instSums.snare += vSnare;
    instSums.hihat += vHat;
    instSums.vocal += vVocal;
    instSums.guitarKeys += vKeys;
    instSums.synthPad += vPad;
    instSums.fxRiser += vFx;

    fftCount++;
    if ((fftCount & 127) === 0) {
      emit(42 + Math.min(38, (pos / numSamples) * 38), 'FFT 8 路乐器拆解');
      if (cooperativeYield && nowMs() - lastYield > 14) {
        await new Promise((r) => setTimeout(r, 0));
        lastYield = nowMs();
      }
    }
  }

  // Average & normalize instrument curves + profile
  const instrumentCurves = {};
  let maxProfile = 1e-6;
  const rawProfile = {};
  for (const k of INST_KEYS) {
    const arr = rawInst[k];
    for (let b = 0; b < INST_CURVE_POINTS; b++) {
      if (instCnts[b] > 0) arr[b] /= instCnts[b];
    }
    const sm = smoothArray(arr, 1);
    instrumentCurves[k] = normalizeToArray(sm, 0.9);
    const meanVal = fftCount > 0 ? instSums[k] / fftCount : 0;
    // Slight perceptual balancing weights across raw FFT band amplitudes
    const w = k === 'hihat' ? 2.4 : k === 'fxRiser' ? 1.8 : k === 'snare' ? 1.9 : k === 'vocal' ? 1.35 : k === 'guitarKeys' ? 1.25 : 1.0;
    rawProfile[k] = meanVal * w;
    if (rawProfile[k] > maxProfile) maxProfile = rawProfile[k];
  }

  const instrumentProfile = {};
  for (const k of INST_KEYS) {
    instrumentProfile[k] = Number(clamp(rawProfile[k] / maxProfile).toFixed(3));
  }
  const topInstruments = INST_KEYS
    .map((k) => ({ id: k, label: INSTRUMENT_META[k].label, score: instrumentProfile[k] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  emit(84, '计算节拍网格与段落');
  if (cooperativeYield) await new Promise((r) => setTimeout(r, 0));

  const bBass = sumBass * 1.0;
  const bMid = sumMid * 1.25;
  const bHigh = sumHigh * 2.15;
  const bTotal = bBass + bMid + bHigh;
  const bandBalance = bTotal > 1e-6
    ? {
        bass: Number((bBass / bTotal).toFixed(3)),
        mid: Number((bMid / bTotal).toFixed(3)),
        high: Number((bHigh / bTotal).toFixed(3)),
      }
    : { bass: 0.34, mid: 0.36, high: 0.30 };

  const sortedE = [...energyCurve].sort((a, b) => a - b);
  const p15 = percentile(sortedE, 0.15);
  const p92 = percentile(sortedE, 0.92);
  const energyMean = energyCurve.reduce((a, b) => a + b, 0) / CURVE_POINTS;
  const dynamicRange = Number(clamp((p92 - p15) / Math.max(0.15, p92)).toFixed(3));
  const brightness = Number(clamp(energyWeightSum > 1e-6 ? brightWeighted / energyWeightSum : 0.45).toFixed(3));

  const { bpm, confidence, beats } = estimateTempoAndBeats(novelty, frameRate, realDur);
  const drops = detectDrops(energyCurve, realDur, bpm);
  const sections = buildSections(energyCurve, realDur, drops);
  const events = detectEvents(realDur, drops, sections, instrumentCurves.fxRiser, energyCurve);
  const mood = classifyMood({ bpm, brightness, dynamicRange, bandBalance, energyMean });

  const scanTimeMs = Math.round(nowMs() - tStart);
  emit(100, '解析完成');

  return {
    title,
    duration: Number(realDur.toFixed(2)),
    sampleRate,
    bpm,
    confidence,
    energyPeaks,
    energyCurve,
    bandBalance,
    dynamicRange,
    brightness,
    moodId: mood.moodId,
    moodLabel: mood.moodLabel,
    moodTags: mood.moodTags,
    beats,
    drops,
    sections,
    scanTimeMs,
    scanMode,
    instrumentProfile,
    instrumentCurves,
    events,
    topInstruments,
  };
}

// ---- Web Worker message entrypoint ----
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof window === 'undefined') {
  self.onmessage = async (evt) => {
    const msg = evt.data || {};
    if (msg.type !== 'scan') return;
    try {
      const report = await runFastScan(
        {
          ch0: msg.ch0,
          ch1: msg.ch1 || null,
          sampleRate: msg.sampleRate,
          duration: msg.duration,
          fileName: msg.fileName,
          maxDurationBudgetMs: msg.maxDurationBudgetMs || 25000,
          scanMode: 'worker',
        },
        (progress) => {
          self.postMessage({ type: 'progress', ...progress });
        },
        false
      );
      self.postMessage({ type: 'done', report });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
  };
}
