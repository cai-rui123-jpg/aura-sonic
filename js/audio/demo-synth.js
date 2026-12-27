/**
 * AURA // SONIC V2 — Procedural Web Audio Demo Synthesizer
 * Three museum-grade musical demo tracks generated in real time with Web Audio API:
 *   1. nebula — 《星穹回响》 (86 BPM, Ambient Cosmic)
 *   2. pulse  — 《脉冲纪元》 (124 BPM, Melodic Synthwave)
 *   3. ink    — 《松风墨雨》 (98 BPM, Oriental Pentatonic)
 *
 * Includes real FX Riser sweeps & crisp 8-instrument separation so all 8 V2 reactors
 * fire distinctly. Returns full V2 songReport matching ARCHITECTURE.md.
 */

const CURVE_POINTS = 240;
const INST_CURVE_POINTS = 120;

const INST_LABELS = {
  kick: '底鼓 Kick',
  subBass: '贝斯 Sub',
  snare: '军鼓 Snare',
  hihat: '踩镲 Hi-Hat',
  vocal: '人声 Vocal',
  guitarKeys: '琴键/吉他 Keys',
  synthPad: '氛围铺底 Pad',
  fxRiser: '音效 FX',
};

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

export const DEMO_TRACKS = [
  {
    id: 'nebula',
    title: '《星穹回响》',
    subtitle: '深空氛围 · Ambient Cosmic',
    bpm: 86,
    duration: 96,
    moodId: 'aurora',
    tags: ['空灵深邃', '星云氛围', '缓慢呼吸'],
  },
  {
    id: 'pulse',
    title: '《脉冲纪元》',
    subtitle: '旋律合成波 · Melodic Synthwave',
    bpm: 124,
    duration: 84,
    moodId: 'ember',
    tags: ['霓虹驱动', '高频脉冲', '强律动'],
  },
  {
    id: 'ink',
    title: '《松风墨雨》',
    subtitle: '东方五声 · Oriental Pentatonic',
    bpm: 98,
    duration: 88,
    moodId: 'inkgold',
    tags: ['水墨禅意', '五声清韵', '雨夜松风'],
  },
];

const ARRANGEMENTS = {
  nebula: {
    bpm: 86,
    duration: 96,
    moodId: 'aurora',
    moodLabel: '空灵深邃',
    moodTags: ['空灵深邃', '星云氛围', '缓慢呼吸'],
    bandBalance: { bass: 0.36, mid: 0.42, high: 0.22 },
    dynamicRange: 0.62,
    brightness: 0.48,
    confidence: 0.98,
    sections: [
      { start: 0, end: 16.74, label: 'Intro', energy: 0.28 },
      { start: 16.74, end: 33.49, label: 'Build', energy: 0.52 },
      { start: 33.49, end: 55.81, label: 'Drop', energy: 0.88 },
      { start: 55.81, end: 72.56, label: 'Break', energy: 0.44 },
      { start: 72.56, end: 96, label: 'Outro', energy: 0.24 },
    ],
    drops: [{ time: 33.49, strength: 0.92, label: '高能主段 #1' }],
    events: [
      { time: 29.0, type: 'riser', strength: 0.78, label: '星云爬升 #1' },
      { time: 33.49, type: 'drop', strength: 0.92, label: '高能主段 #1' },
      { time: 44.65, type: 'impact', strength: 0.84, label: '强冲击 #1' },
      { time: 55.81, type: 'break', strength: 0.72, label: '留白间奏 #1' },
    ],
    instrumentProfile: {
      kick: 0.46, subBass: 0.82, snare: 0.14, hihat: 0.32,
      vocal: 0.64, guitarKeys: 0.74, synthPad: 1.0, fxRiser: 0.68,
    },
  },
  pulse: {
    bpm: 124,
    duration: 84,
    moodId: 'ember',
    moodLabel: '炽烈脉冲',
    moodTags: ['霓虹驱动', '高频脉冲', '强律动'],
    bandBalance: { bass: 0.46, mid: 0.31, high: 0.23 },
    dynamicRange: 0.56,
    brightness: 0.61,
    confidence: 0.99,
    sections: [
      { start: 0, end: 7.74, label: 'Intro', energy: 0.34 },
      { start: 7.74, end: 15.48, label: 'Build', energy: 0.62 },
      { start: 15.48, end: 38.71, label: 'Drop', energy: 0.94 },
      { start: 38.71, end: 46.45, label: 'Break', energy: 0.42 },
      { start: 46.45, end: 54.19, label: 'Build', energy: 0.68 },
      { start: 54.19, end: 73.55, label: 'Drop', energy: 0.98 },
      { start: 73.55, end: 84, label: 'Outro', energy: 0.26 },
    ],
    drops: [
      { time: 15.48, strength: 0.91, label: '高能主段 #1' },
      { time: 54.19, strength: 1.0, label: '高能主段 #2' },
    ],
    events: [
      { time: 11.61, type: 'riser', strength: 0.82, label: '铺垫爬升 #1' },
      { time: 15.48, type: 'drop', strength: 0.91, label: '高能主段 #1' },
      { time: 38.71, type: 'break', strength: 0.76, label: '留白间奏 #1' },
      { time: 50.32, type: 'riser', strength: 0.9, label: '铺垫爬升 #2' },
      { time: 54.19, type: 'drop', strength: 1.0, label: '高能主段 #2' },
    ],
    instrumentProfile: {
      kick: 1.0, subBass: 0.92, snare: 0.78, hihat: 0.82,
      vocal: 0.76, guitarKeys: 0.68, synthPad: 0.62, fxRiser: 0.72,
    },
  },
  ink: {
    bpm: 98,
    duration: 88,
    moodId: 'inkgold',
    moodLabel: '东方墨韵',
    moodTags: ['水墨禅意', '五声清韵', '雨夜松风'],
    bandBalance: { bass: 0.24, mid: 0.51, high: 0.25 },
    dynamicRange: 0.64,
    brightness: 0.51,
    confidence: 0.96,
    sections: [
      { start: 0, end: 14.69, label: 'Intro', energy: 0.31 },
      { start: 14.69, end: 29.39, label: 'Build', energy: 0.55 },
      { start: 29.39, end: 53.88, label: 'Drop', energy: 0.86 },
      { start: 53.88, end: 68.57, label: 'Break', energy: 0.43 },
      { start: 68.57, end: 88, label: 'Outro', energy: 0.27 },
    ],
    drops: [{ time: 29.39, strength: 0.88, label: '高能主段 #1' }],
    events: [
      { time: 24.5, type: 'riser', strength: 0.7, label: '风起云涌 #1' },
      { time: 29.39, type: 'drop', strength: 0.88, label: '高能主段 #1' },
      { time: 53.88, type: 'break', strength: 0.74, label: '留白间奏 #1' },
    ],
    instrumentProfile: {
      kick: 0.48, subBass: 0.36, snare: 0.52, hihat: 0.58,
      vocal: 0.84, guitarKeys: 1.0, synthPad: 0.76, fxRiser: 0.54,
    },
  },
};

function sectionAt(arr, t) {
  for (const s of arr.sections) {
    if (t >= s.start && t < s.end) return s;
  }
  return arr.sections[arr.sections.length - 1];
}

function buildSyntheticReport(trackId) {
  const track = DEMO_TRACKS.find((x) => x.id === trackId) || DEMO_TRACKS[0];
  const arr = ARRANGEMENTS[track.id];
  const beatSec = 60 / arr.bpm;

  const beats = [];
  for (let t = 0; t < arr.duration; t += beatSec) beats.push(Number(t.toFixed(3)));

  const energyCurve = new Array(CURVE_POINTS);
  const energyPeaks = new Array(CURVE_POINTS);
  for (let i = 0; i < CURVE_POINTS; i++) {
    const t = (i / (CURVE_POINTS - 1)) * arr.duration;
    const sec = sectionAt(arr, t);
    const localP = clamp((t - sec.start) / Math.max(0.1, sec.end - sec.start));
    let e = sec.energy;
    if (sec.label === 'Intro') e *= 0.45 + localP * 0.65;
    else if (sec.label === 'Build') e *= 0.72 + localP * 0.52;
    else if (sec.label === 'Drop') e *= 0.94 + Math.sin(localP * Math.PI) * 0.08;
    else if (sec.label === 'Break') e *= 1.05 - Math.sin(localP * Math.PI) * 0.22;
    else if (sec.label === 'Outro') e *= Math.max(0.08, 1.0 - localP * 0.92);

    const beatOsc = Math.pow(Math.abs(Math.cos((t / beatSec) * Math.PI)), 2.2);
    const groove = track.id === 'pulse' ? 0.14 : track.id === 'ink' ? 0.09 : 0.06;
    energyCurve[i] = clamp(e + Math.sin(t * 0.9) * 0.025);
    energyPeaks[i] = clamp(e * 1.06 + beatOsc * groove + Math.sin(i * 1.73) * 0.025);
  }
  const maxC = Math.max(...energyCurve, 0.001);
  const maxP = Math.max(...energyPeaks, 0.001);
  for (let i = 0; i < CURVE_POINTS; i++) {
    energyCurve[i] = Number((energyCurve[i] / maxC).toFixed(4));
    energyPeaks[i] = Number((energyPeaks[i] / maxP).toFixed(4));
  }

  // Build realistic 120-pt instrument curves aligned directly to section blueprint
  const instKeys = Object.keys(INST_LABELS);
  const instrumentCurves = {};
  for (const k of instKeys) {
    const baseProf = arr.instrumentProfile[k];
    const curve = new Array(INST_CURVE_POINTS);
    for (let i = 0; i < INST_CURVE_POINTS; i++) {
      const t = (i / (INST_CURVE_POINTS - 1)) * arr.duration;
      const sec = sectionAt(arr, t);
      const localP = clamp((t - sec.start) / Math.max(0.1, sec.end - sec.start));
      let v = baseProf * sec.energy;

      if (k === 'kick') v = sec.label === 'Drop' ? baseProf : sec.label === 'Build' ? baseProf * (0.4 + localP * 0.55) : baseProf * 0.18;
      else if (k === 'snare') v = sec.label === 'Drop' ? baseProf * 0.95 : sec.label === 'Build' ? baseProf * Math.pow(localP, 1.8) : baseProf * 0.12;
      else if (k === 'hihat') v = sec.label === 'Drop' ? baseProf : sec.label === 'Build' ? baseProf * 0.55 : sec.label === 'Outro' ? 0.06 : baseProf * 0.25;
      else if (k === 'fxRiser') v = sec.label === 'Build' ? Math.pow(localP, 1.6) * 0.98 : sec.label === 'Drop' && localP < 0.15 ? (1 - localP / 0.15) * 0.72 : 0.08 + sec.energy * 0.1;
      else if (k === 'synthPad') v = Math.max(0.18, baseProf * (0.55 + sec.energy * 0.45));
      else if (k === 'vocal') v = sec.label === 'Drop' ? baseProf : sec.label === 'Break' ? baseProf * 0.72 : baseProf * 0.35;

      v = clamp(v + Math.sin(i * 0.7 + k.length) * 0.04);
      curve[i] = Number(v.toFixed(4));
    }
    instrumentCurves[k] = curve;
  }

  const topInstruments = instKeys
    .map((k) => ({ id: k, label: INST_LABELS[k], score: arr.instrumentProfile[k] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return {
    title: track.title,
    duration: arr.duration,
    sampleRate: 44100,
    bpm: arr.bpm,
    confidence: arr.confidence,
    energyPeaks,
    energyCurve,
    bandBalance: { ...arr.bandBalance },
    dynamicRange: arr.dynamicRange,
    brightness: arr.brightness,
    moodId: arr.moodId,
    moodLabel: arr.moodLabel,
    moodTags: [...arr.moodTags],
    beats,
    drops: arr.drops.map((d) => ({ ...d })),
    sections: arr.sections.map((s) => ({ ...s })),
    scanTimeMs: 4,
    scanMode: 'demo',
    instrumentProfile: { ...arr.instrumentProfile },
    instrumentCurves,
    events: arr.events.map((e) => ({ ...e })),
    topInstruments,
  };
}

function createNoiseBuffer(ctx, durationSec = 2.0, pink = false) {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    if (!pink) {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.045;
        b6 = w * 0.115926;
      }
    }
  }
  return buf;
}

function createImpulseBuffer(ctx, durationSec = 2.1, decay = 2.8) {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      const raw = (Math.random() * 2 - 1) * env;
      lp += (raw - lp) * (0.28 + 0.08 * ch);
      data[i] = lp * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}

export class DemoSynthPlayer {
  constructor(audioContext) {
    this.ctx = audioContext;
    this.output = this.ctx.createGain();
    this.output.gain.value = 0.92;

    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.008;
    this.compressor.release.value = 0.18;

    this.dryBus = this.ctx.createGain();
    this.dryBus.gain.value = 0.85;
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.42;

    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = createImpulseBuffer(this.ctx, 2.2, 2.7);
    this.reverbTone = this.ctx.createBiquadFilter();
    this.reverbTone.type = 'lowpass';
    this.reverbTone.frequency.value = 4200;

    this.dryBus.connect(this.compressor);
    this.reverbSend.connect(this.convolver);
    this.convolver.connect(this.reverbTone);
    this.reverbTone.connect(this.compressor);
    this.compressor.connect(this.output);

    this.whiteNoise = createNoiseBuffer(this.ctx, 2.5, false);
    this.pinkNoise = createNoiseBuffer(this.ctx, 3.0, true);

    this.trackId = null;
    this.arrangement = null;
    this.duration = 0;
    this.playing = false;
    this.startOffset = 0;
    this.ctxStartTime = 0;
    this.pausedTime = 0;
    this.nextStepIdx = 0;
    this.timer = null;
    this.connectedDest = null;
    this.ambientNodes = [];
    this._endedListeners = new Set();
  }

  getOutputNode() { return this.output; }

  onEnded(cb) {
    if (typeof cb !== 'function') return () => {};
    this._endedListeners.add(cb);
    return () => this._endedListeners.delete(cb);
  }

  _emitEnded() {
    for (const cb of this._endedListeners) {
      try { cb(); } catch (err) { console.error(err); }
    }
  }

  _connectDest(dest) {
    if (dest && dest !== this.connectedDest) {
      if (this.connectedDest) {
        try { this.output.disconnect(this.connectedDest); } catch (_) {}
      }
      this.output.connect(dest);
      this.connectedDest = dest;
    }
  }

  _stopAmbient() {
    for (const n of this.ambientNodes) {
      try {
        if (n.stop) n.stop();
        if (n.disconnect) n.disconnect();
      } catch (_) {}
    }
    this.ambientNodes = [];
  }

  _startAmbientBed() {
    this._stopAmbient();
    if (!this.playing || !this.trackId) return;
    const now = this.ctx.currentTime;
    if (this.trackId === 'ink') {
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.pinkNoise;
      rainSrc.loop = true;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 650;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.095, now + 1.8);
      rainSrc.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.reverbSend);
      rainSrc.start(now);
      this.ambientNodes.push(rainSrc, hp, lp, g);
    } else if (this.trackId === 'nebula') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = midiToFreq(38);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.068, now + 2.2);
      osc.connect(g);
      g.connect(this.dryBus);
      osc.start(now);
      this.ambientNodes.push(osc, g);
    }
  }

  async start(trackId, destinationNode = null) {
    this.stop();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this._connectDest(destinationNode);

    const track = DEMO_TRACKS.find((t) => t.id === trackId) || DEMO_TRACKS[0];
    this.trackId = track.id;
    this.arrangement = ARRANGEMENTS[track.id];
    this.duration = this.arrangement.duration;
    this.reverbSend.gain.value = this.trackId === 'nebula' ? 0.62 : this.trackId === 'ink' ? 0.54 : 0.34;

    this.startOffset = 0;
    this.pausedTime = 0;
    this.ctxStartTime = this.ctx.currentTime + 0.04;
    this.nextStepIdx = 0;
    this.playing = true;
    this._startAmbientBed();
    this._startScheduler();
    return buildSyntheticReport(this.trackId);
  }

  pause() {
    if (!this.playing) return;
    this.pausedTime = this.getCurrentTime();
    this.playing = false;
    this._stopScheduler();
    this._stopAmbient();
  }

  resume() {
    if (this.playing || !this.trackId || !this.arrangement) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.pausedTime >= this.duration - 0.1) this.pausedTime = 0;
    const stepSec = 60 / this.arrangement.bpm / 4;
    this.startOffset = this.pausedTime;
    this.ctxStartTime = this.ctx.currentTime + 0.03;
    this.nextStepIdx = Math.max(0, Math.floor(this.pausedTime / stepSec));
    this.playing = true;
    this._startAmbientBed();
    this._startScheduler();
  }

  seek(sec) {
    if (!this.arrangement) return;
    const target = clamp(sec, 0, Math.max(0, this.duration - 0.05));
    const stepSec = 60 / this.arrangement.bpm / 4;
    this.pausedTime = target;
    this.startOffset = target;
    this.ctxStartTime = this.ctx.currentTime + 0.02;
    this.nextStepIdx = Math.max(0, Math.floor(target / stepSec));
  }

  stop() {
    this.playing = false;
    this._stopScheduler();
    this._stopAmbient();
    this.pausedTime = 0;
    this.startOffset = 0;
    this.nextStepIdx = 0;
  }

  getCurrentTime() {
    if (!this.arrangement) return 0;
    if (!this.playing) return clamp(this.pausedTime, 0, this.duration);
    return clamp(this.startOffset + (this.ctx.currentTime - this.ctxStartTime), 0, this.duration);
  }

  getDuration() { return this.duration || 0; }
  isPlaying() { return this.playing; }

  _startScheduler() {
    this._stopScheduler();
    this.timer = setInterval(() => this._tick(), 25);
    this._tick();
  }

  _stopScheduler() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  _tick() {
    if (!this.playing || !this.arrangement) return;
    const arr = this.arrangement;
    const stepSec = 60 / arr.bpm / 4;
    const lookahead = 0.14;
    const songNow = this.getCurrentTime();

    if (songNow >= arr.duration - 0.02) {
      this.stop();
      this._emitEnded();
      return;
    }

    while (true) {
      const stepSongTime = this.nextStepIdx * stepSec;
      if (stepSongTime > songNow + lookahead || stepSongTime >= arr.duration) break;
      if (stepSongTime >= songNow - 0.05) {
        const when = this.ctxStartTime + (stepSongTime - this.startOffset);
        if (when >= this.ctx.currentTime - 0.02) {
          const safeWhen = Math.max(this.ctx.currentTime + 0.005, when);
          const sec = sectionAt(arr, stepSongTime);
          if (this.trackId === 'nebula') this._scheduleNebula(this.nextStepIdx, stepSongTime, safeWhen, stepSec, sec);
          else if (this.trackId === 'pulse') this._schedulePulse(this.nextStepIdx, stepSongTime, safeWhen, stepSec, sec);
          else if (this.trackId === 'ink') this._scheduleInk(this.nextStepIdx, stepSongTime, safeWhen, stepSec, sec);
        }
      }
      this.nextStepIdx++;
    }
  }

  _routePan(node, panVal = 0, wet = 0.4) {
    let tail = node;
    if (typeof this.ctx.createStereoPanner === 'function' && Math.abs(panVal) > 0.01) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(panVal, -1, 1);
      node.connect(p);
      tail = p;
    }
    tail.connect(this.dryBus);
    if (wet > 0) {
      const wg = this.ctx.createGain();
      wg.gain.value = wet;
      tail.connect(wg);
      wg.connect(this.reverbSend);
    }
  }

  _playFxRiser(when, dur = 3.2, gain = 0.14) {
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.whiteNoise;
    ns.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.2;
    bp.frequency.setValueAtTime(340, when);
    bp.frequency.exponentialRampToValueAtTime(8600, when + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + dur * 0.94);
    g.gain.linearRampToValueAtTime(0.0001, when + dur);
    ns.connect(bp);
    bp.connect(g);
    this._routePan(g, 0, 0.72);
    ns.start(when);
    ns.stop(when + dur + 0.05);
  }

  _playKick(when, gain = 0.55, punch = 135, tailSec = 0.34) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punch, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.075);
    osc.frequency.exponentialRampToValueAtTime(34, when + tailSec);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, when + tailSec);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(when);
    osc.stop(when + tailSec + 0.02);
  }

  _playSnare(when, gain = 0.24) {
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.whiteNoise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 0.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(gain, when);
    ng.gain.exponentialRampToValueAtTime(0.001, when + 0.2);
    ns.connect(bp);
    bp.connect(ng);
    this._routePan(ng, 0, 0.45);
    ns.start(when);
    ns.stop(when + 0.22);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, when);
    osc.frequency.exponentialRampToValueAtTime(118, when + 0.09);
    og.gain.setValueAtTime(gain * 0.65, when);
    og.gain.exponentialRampToValueAtTime(0.001, when + 0.12);
    osc.connect(og);
    og.connect(this.dryBus);
    osc.start(when);
    osc.stop(when + 0.14);
  }

  _playHat(when, gain = 0.06, open = false, pan = 0) {
    const ns = this.ctx.createBufferSource();
    ns.buffer = this.whiteNoise;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = open ? 6800 : 8200;
    const g = this.ctx.createGain();
    const dur = open ? 0.19 : 0.045;
    g.gain.setValueAtTime(gain, when);
    g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
    ns.connect(hp);
    hp.connect(g);
    this._routePan(g, pan, 0.18);
    ns.start(when);
    ns.stop(when + dur + 0.02);
  }

  _playPadChord(when, midiNotes, dur, gain = 0.11, cutoff = 1100, wet = 0.72) {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff * 0.55, when);
    filter.frequency.linearRampToValueAtTime(cutoff, when + dur * 0.4);
    filter.frequency.linearRampToValueAtTime(cutoff * 0.5, when + dur);
    filter.Q.value = 1.2;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gain, when + Math.min(1.1, dur * 0.3));
    env.gain.setValueAtTime(gain * 0.85, when + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0006, when + dur);

    filter.connect(env);
    this._routePan(env, 0, wet);

    midiNotes.forEach((m, i) => {
      const freq = midiToFreq(m);
      for (const det of [-6, 6]) {
        const osc = this.ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = det + (i - 1.5) * 1.8;
        const vg = this.ctx.createGain();
        vg.gain.value = 1 / (midiNotes.length * 2.2);
        osc.connect(vg);
        vg.connect(filter);
        osc.start(when);
        osc.stop(when + dur + 0.08);
      }
    });
  }

  _playBellArp(when, midi, dur = 1.1, gain = 0.08, pan = 0) {
    const freq = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const hg = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    harm.type = 'triangle';
    harm.frequency.value = freq * 2.003;
    hg.gain.setValueAtTime(gain * 0.35, when);
    hg.gain.exponentialRampToValueAtTime(0.0005, when + dur * 0.45);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, when + dur);
    osc.connect(g);
    harm.connect(hg);
    hg.connect(g);
    this._routePan(g, pan, 0.78);
    osc.start(when);
    harm.start(when);
    osc.stop(when + dur + 0.05);
    harm.stop(when + dur + 0.05);
  }

  _playPluckGuzheng(when, midi, dur = 1.8, gain = 0.14, pan = 0, vibrato = false) {
    const freq = midiToFreq(midi);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 1.002, when);
    if (vibrato) {
      osc1.frequency.setValueAtTime(freq * 0.985, when);
      osc1.frequency.exponentialRampToValueAtTime(freq, when + 0.08);
      osc2.frequency.setValueAtTime(freq * 0.985, when);
      osc2.frequency.exponentialRampToValueAtTime(freq, when + 0.08);
    }
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(6200, freq * 7.5), when);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.5), when + dur * 0.65);
    filter.Q.value = 1.8;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.34;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * 0.25, when + 0.28);
    g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(g);
    this._routePan(g, pan, 0.65);
    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + dur + 0.06);
    osc2.stop(when + dur + 0.06);
  }

  _playFlutePad(when, midi, dur = 2.4, gain = 0.095, pan = -0.15) {
    const freq = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 4.6;
    lfoGain.gain.value = freq * 0.008;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    const air = this.ctx.createBufferSource();
    air.buffer = this.pinkNoise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq * 2.0;
    bp.Q.value = 5.0;
    const ag = this.ctx.createGain();
    ag.gain.value = gain * 0.26;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gain, when + 0.34);
    env.gain.setValueAtTime(gain * 0.85, when + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0005, when + dur);
    osc.connect(env);
    air.connect(bp);
    bp.connect(ag);
    ag.connect(env);
    this._routePan(env, pan, 0.72);
    osc.start(when);
    lfo.start(when);
    air.start(when);
    osc.stop(when + dur + 0.06);
    lfo.stop(when + dur + 0.06);
    air.stop(when + dur + 0.06);
  }

  _playWoodblock(when, midi = 76, gain = 0.14, pan = 0.25) {
    const freq = midiToFreq(midi);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.15, when);
    osc.frequency.exponentialRampToValueAtTime(freq, when + 0.018);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0005, when + 0.095);
    osc.connect(g);
    this._routePan(g, pan, 0.42);
    osc.start(when);
    osc.stop(when + 0.11);
  }

  _scheduleNebula(step, t, when, stepSec, sec) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chords = [
      [50, 57, 60, 64, 67],
      [46, 53, 57, 60, 64],
      [48, 55, 59, 62, 67],
      [45, 52, 55, 59, 62],
    ];
    const chord = chords[bar % chords.length];
    const energy = sec.energy;

    if (s === 0 && bar % 2 === 0) {
      const cutoff = sec.label === 'Drop' ? 1950 : sec.label === 'Build' ? 1380 : 880;
      this._playPadChord(when, chord, stepSec * 32, 0.12 + energy * 0.08, cutoff, 0.78);
    }
    if (sec.label === 'Build' && s === 0 && t > 27 && t < 31) {
      this._playFxRiser(when, 4.4, 0.13);
    }
    if ((sec.label === 'Drop' && (s === 0 || s === 8)) || (sec.label === 'Build' && s === 0)) {
      this._playKick(when, sec.label === 'Drop' ? 0.46 : 0.28, 92, 0.52);
    }
    const arpPattern = [0, 3, 2, 4, 1, 3, 4, 2];
    if (sec.label !== 'Outro' && s % 2 === 0 && (sec.label !== 'Intro' || s % 4 === 0)) {
      const note = chord[arpPattern[(s / 2 + bar) % arpPattern.length]] + 12;
      this._playBellArp(when, note, stepSec * 6.5, 0.048 + energy * 0.045, Math.sin(step * 0.37) * 0.68);
    }
    if (sec.label === 'Drop' && s === 0) {
      this._playBellArp(when, chord[4] + 24, stepSec * 14, 0.055, -0.32);
      this._playBellArp(when + stepSec * 0.5, chord[3] + 24, stepSec * 12, 0.048, 0.38);
    }
    if (sec.label === 'Drop' && (s === 4 || s === 12)) {
      this._playHat(when, 0.03, true, s === 4 ? -0.45 : 0.45);
    }
  }

  _schedulePulse(step, _t, when, stepSec, sec) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const roots = [42, 38, 45, 40];
    const root = roots[bar % 4];
    const chords = [
      [54, 57, 61, 64],
      [50, 54, 57, 61],
      [52, 57, 61, 64],
      [52, 56, 59, 63],
    ];
    const chord = chords[bar % 4];
    const isDrop = sec.label === 'Drop';
    const isBuild = sec.label === 'Build';
    const isIntro = sec.label === 'Intro';
    const isOutro = sec.label === 'Outro';

    if (isBuild && s === 0 && (sec.end - _t) < 4.5 && (sec.end - _t) > 2.2) {
      this._playFxRiser(when, Math.min(3.8, sec.end - _t), 0.16);
    }
    if ((isDrop || isBuild || (!isIntro && !isOutro && sec.label !== 'Break')) && s % 4 === 0) {
      this._playKick(when, isDrop ? 0.62 : 0.42, 155, 0.3);
    } else if (isIntro && s === 0) {
      this._playKick(when, 0.32, 115, 0.35);
    }
    if (isDrop && (s === 4 || s === 12)) this._playSnare(when, 0.28);
    else if (isBuild && (s === 12 || (bar % 2 === 1 && s % 2 === 0 && s >= 8))) {
      this._playSnare(when, 0.14 + (s / 16) * 0.12);
    }
    if (!isOutro && (isDrop || isBuild || sec.label === 'Break')) {
      if (s % 2 === 1) this._playHat(when, isDrop ? 0.068 : 0.036, isDrop && s === 15, 0.32);
      else if (isDrop) this._playHat(when, 0.025, false, -0.26);
    }
    if (!isOutro && (isDrop || isBuild || !isIntro || s % 4 === 0)) {
      const bassMidi = isDrop && s % 2 === 1 ? root : root - 12;
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToFreq(bassMidi);
      flt.type = 'lowpass';
      const cut = isDrop ? 1150 : isBuild ? 720 : 440;
      flt.frequency.setValueAtTime(cut * 1.4, when);
      flt.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.35), when + stepSec * 0.85);
      flt.Q.value = 3.2;
      const vol = (isDrop ? 0.19 : 0.11) * (isDrop && s % 4 === 0 ? 0.35 : 1.0);
      g.gain.setValueAtTime(vol, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + stepSec * 0.9);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.dryBus);
      osc.start(when);
      osc.stop(when + stepSec);
    }
    if (s === 0) {
      this._playPadChord(when, chord, stepSec * 15.5, isDrop ? 0.14 : 0.095, isDrop ? 2400 : isBuild ? 1450 : 950, 0.42);
    }
    if (isDrop) {
      const melody = [
        [69, 0, 0, 73, 0, 0, 76, 0, 73, 0, 69, 0, 68, 0, 66, 0],
        [66, 0, 0, 69, 0, 0, 74, 0, 73, 0, 71, 0, 69, 0, 0, 0],
        [73, 0, 0, 76, 0, 0, 81, 0, 78, 0, 76, 0, 73, 0, 71, 0],
        [71, 0, 0, 73, 0, 0, 76, 0, 74, 0, 73, 0, 68, 0, 0, 0],
      ];
      const n = melody[bar % 4][s];
      if (n > 0) {
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc2.type = 'triangle';
        osc.frequency.value = midiToFreq(n);
        osc2.frequency.value = midiToFreq(n);
        osc2.detune.value = 8;
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(3600, when);
        flt.frequency.exponentialRampToValueAtTime(1250, when + stepSec * 2.5);
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.115, when + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, when + stepSec * 2.8);
        osc.connect(flt);
        osc2.connect(flt);
        flt.connect(g);
        this._routePan(g, Math.sin(step * 0.25) * 0.38, 0.52);
        osc.start(when);
        osc2.start(when);
        osc.stop(when + stepSec * 3.0);
        osc2.stop(when + stepSec * 3.0);
      }
    }
  }

  _scheduleInk(step, t, when, stepSec, sec) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const isDrop = sec.label === 'Drop';
    const isBuild = sec.label === 'Build';
    const isOutro = sec.label === 'Outro';

    if (isBuild && s === 0 && t > 23 && t < 27) {
      this._playFxRiser(when, 4.2, 0.1);
    }
    const melodyBars = [
      [62, 0, 66, 0, 69, 0, 0, 71, 69, 0, 66, 0, 64, 0, 0, 0],
      [69, 0, 71, 0, 74, 0, 0, 76, 74, 0, 71, 0, 69, 0, 0, 0],
      [64, 0, 66, 0, 69, 0, 71, 0, 74, 0, 71, 0, 69, 0, 66, 0],
      [62, 0, 64, 0, 66, 0, 0, 64, 62, 0, 57, 0, 0, 0, 0, 0],
    ];
    const note = melodyBars[bar % 4][s];
    if (note > 0 && !(isOutro && s > 8)) {
      this._playPluckGuzheng(when, note, stepSec * 7.5, isDrop ? 0.16 : 0.13, -0.2 + (s / 16) * 0.4, s === 0 || s === 8);
      if (isDrop && (s === 0 || s === 8)) {
        this._playPluckGuzheng(when + 0.045, note + 12, stepSec * 6, 0.095, 0.38, false);
        this._playPluckGuzheng(when + 0.09, note - 12, stepSec * 8, 0.11, -0.38, false);
      }
    }
    if ((isDrop || isBuild) && s % 2 === 1 && s >= 7) {
      const arpNotes = [62, 64, 66, 69, 71, 74];
      const idx = (s + bar * 2) % arpNotes.length;
      this._playPluckGuzheng(when, arpNotes[idx] + 12, stepSec * 3.5, isDrop ? 0.068 : 0.042, 0.48 - idx * 0.16, false);
    }
    const fluteNotes = [74, 76, 71, 69];
    if (s === 0 && (bar % 2 === 0 || isDrop)) {
      this._playFlutePad(when, fluteNotes[bar % 4], stepSec * 14, isDrop ? 0.098 : 0.072, -0.24);
    }
    const bassRoots = [38, 45, 42, 40];
    if (s === 0) {
      this._playPluckGuzheng(when, bassRoots[bar % 4] + 12, stepSec * 12, isDrop ? 0.15 : 0.1, 0, true);
    }
    if ((isDrop && (s === 0 || s === 10)) || (isBuild && s === 0)) {
      this._playKick(when, isDrop ? 0.48 : 0.3, 86, 0.56);
    }
    if (!isOutro && (s === 4 || s === 12 || (isDrop && s === 14))) {
      this._playWoodblock(when, s === 12 ? 79 : 76, isDrop ? 0.13 : 0.085, s === 4 ? 0.32 : -0.28);
    }
  }
}
