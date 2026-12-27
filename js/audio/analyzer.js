/**
 * AURA // SONIC V2 — Real-Time Web Audio Analyzer (3D Spatial + 8-Instrument Decomposition)
 * Handles local file streaming (<audio> + single MediaElementSource), live mic input,
 * procedural synth node routing, optional Web Audio 3D surround soundfield enhancer,
 * locked BPM/beat-grid sync, stereo metrics, 6-band energies, 8-channel instrument/SFX
 * decomposition, fast hit impulses, 128-bin log spectrum, 256-sample waveform, and
 * WebM capture stream export.
 */

const SPECTRUM_BINS = 128;
const WAVEFORM_SAMPLES = 256;
const FFT_SIZE = 2048;
const STEREO_FFT_SIZE = 256;

const INST_KEYS = ['kick', 'subBass', 'snare', 'hihat', 'vocal', 'guitarKeys', 'synthPad', 'fxRiser'];

const clamp = (v, min = 0, max = 1) => (v < min ? min : v > max ? max : v);

function smoothStep(current, target, attack, release) {
  const k = target > current ? attack : release;
  return current + (target - current) * k;
}

export class AudioAnalyzer {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.leftAnalyser = null;
    this.rightAnalyser = null;
    this.splitter = null;
    this.sourceBus = null;
    this.monitorBus = null;
    this.masterGain = null;
    this.captureDest = null;

    // Subtle 3D Spatial Soundfield enhancer bus (safe parallel dry/wet headroom)
    this.spatialMode = false;
    this.dryGain = null;
    this.spatialWetGain = null;
    this.spatialNodes = null;

    this.mediaElement = null;
    this.mediaSourceNode = null;
    this.objectUrl = null;
    this.micStream = null;
    this.micSourceNode = null;
    this.synthNode = null;
    this.synthMetaFn = null;

    this.mode = 'idle'; // 'idle' | 'file' | 'mic' | 'synth'
    this.duration = 0;
    this.volume = 0.85;
    this.muted = false;

    // Pre-allocated buffers (zero GC at 60fps!)
    this.freqData = new Uint8Array(FFT_SIZE / 2);
    this.prevFreq = new Float32Array(FFT_SIZE / 2);
    this.timeData = new Float32Array(WAVEFORM_SAMPLES);
    this.leftTimeData = new Float32Array(STEREO_FFT_SIZE);
    this.rightTimeData = new Float32Array(STEREO_FFT_SIZE);
    this.spectrum = new Float32Array(SPECTRUM_BINS);
    this.waveform = new Float32Array(WAVEFORM_SAMPLES);

    this.binMap = null;
    this.bandRanges = null;
    this.instRanges = null;

    // V1 smoothed feature state
    this.bands = { subBass: 0, bass: 0, lowMid: 0, mid: 0, highMid: 0, high: 0 };
    this.energy = 0;
    this.sectionEnergy = 0;
    this.peak = 0;
    this.centroid = 0.35;
    this.prevCentroid = 0.35;
    this.stereoBalance = 0;
    this.stereoPan = 0;
    this.stereoWidth = 0.25;
    this.flux = 0;

    // V2 8-channel real-time instrument reactors (pre-allocated!)
    this.instruments = {
      kick: 0,
      subBass: 0,
      snare: 0,
      hihat: 0,
      vocal: 0,
      guitarKeys: 0,
      synthPad: 0,
      fxRiser: 0,
    };
    this.instrumentHits = { kick: 0, snare: 0, hihat: 0, fx: 0 };
    this.dominantInstrument = 'synthPad';

    // Adaptive baseline trackers for crisp transient hits
    this._kickBase = 0;
    this._snareBase = 0;
    this._hihatBase = 0;
    this._fxBase = 0;
    this._lastKickHit = -10;
    this._lastSnareHit = -10;
    this._lastHatHit = -10;
    this._lastFxHit = -10;

    // Live flux / beat tracking state
    this.fluxHistory = new Float32Array(43);
    this.fluxHistIdx = 0;
    this.fluxHistCount = 0;
    this.lastBeatTime = -10;
    this.beatTimesLive = [];
    this.liveBpm = 120;
    this.beatPulse = 0;
    this.beatPhase = 0;

    // Scanned beat grid lock state
    this.scanMeta = null;
    this.lastGridBeatIdx = -1;
    this.lastFrameTimestamp = performance.now();
    this.lastObservedTime = -1;
    this.liveElapsed = 0;

    this._endedListeners = new Set();
    this._timeListeners = new Set();
    this._rafLastTimeNotify = 0;
    this._transportHooks = null;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) throw new Error('当前浏览器不支持 Web Audio API');
    this.ctx = new AudioCtx({ latencyHint: 'interactive' });

    this.sourceBus = this.ctx.createGain();
    this.sourceBus.gain.value = 1;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = FFT_SIZE;
    this.analyser.smoothingTimeConstant = 0.6;
    this.analyser.minDecibels = -92;
    this.analyser.maxDecibels = -12;

    this.splitter = this.ctx.createChannelSplitter(2);
    this.leftAnalyser = this.ctx.createAnalyser();
    this.rightAnalyser = this.ctx.createAnalyser();
    this.leftAnalyser.fftSize = STEREO_FFT_SIZE;
    this.rightAnalyser.fftSize = STEREO_FFT_SIZE;

    this.monitorBus = this.ctx.createGain();
    this.monitorBus.gain.value = 1;

    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = this.spatialMode ? 0.86 : 1.0;

    this.spatialWetGain = this.ctx.createGain();
    this.spatialWetGain.gain.value = this.spatialMode ? 0.36 : 0.0;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.captureDest = this.ctx.createMediaStreamDestination();

    // Analysis tap (always clean un-processed source)
    this.sourceBus.connect(this.analyser);
    this.sourceBus.connect(this.splitter);
    this.splitter.connect(this.leftAnalyser, 0);
    this.splitter.connect(this.rightAnalyser, 1);

    // Dry monitor path
    this.monitorBus.connect(this.dryGain);
    this.dryGain.connect(this.masterGain);

    // Subtle 3D Surround spatial cross-feed depth bus (Haas 11/14ms + gentle air shelf, zero clipping!)
    const spSplit = this.ctx.createChannelSplitter(2);
    const spMerge = this.ctx.createChannelMerger(2);
    const delayL = this.ctx.createDelay(0.05);
    const delayR = this.ctx.createDelay(0.05);
    delayL.delayTime.value = 0.011;
    delayR.delayTime.value = 0.014;

    const invL = this.ctx.createGain();
    const invR = this.ctx.createGain();
    invL.gain.value = -0.32;
    invR.gain.value = 0.32;

    const airShelf = this.ctx.createBiquadFilter();
    airShelf.type = 'highshelf';
    airShelf.frequency.value = 4600;
    airShelf.gain.value = 2.4;

    const hpSafe = this.ctx.createBiquadFilter();
    hpSafe.type = 'highpass';
    hpSafe.frequency.value = 180; // Keep sub-bass rock solid in center!

    this.monitorBus.connect(hpSafe);
    hpSafe.connect(spSplit);
    // Cross-feed slightly delayed anti-phase reflections for wide 3D spatial depth
    spSplit.connect(delayL, 1);
    delayL.connect(invL);
    invL.connect(spMerge, 0, 0);

    spSplit.connect(delayR, 0);
    delayR.connect(invR);
    invR.connect(spMerge, 0, 1);

    spMerge.connect(airShelf);
    airShelf.connect(this.spatialWetGain);
    this.spatialWetGain.connect(this.masterGain);
    this.spatialNodes = { spSplit, spMerge, delayL, delayR, invL, invR, airShelf, hpSafe };

    this.masterGain.connect(this.ctx.destination);
    this.masterGain.connect(this.captureDest);

    this._buildFrequencyMaps();
    return this.ctx;
  }

  _buildFrequencyMaps() {
    const sr = this.ctx ? this.ctx.sampleRate : 44100;
    const binCount = FFT_SIZE / 2;
    const nyquist = sr / 2;
    const freqPerBin = nyquist / binCount;
    const toBin = (hz) => Math.max(0, Math.min(binCount - 1, Math.round(hz / freqPerBin)));

    this.bandRanges = {
      subBass: [toBin(20), Math.max(toBin(20) + 1, toBin(80))],
      bass: [toBin(80), Math.max(toBin(80) + 1, toBin(200))],
      lowMid: [toBin(200), Math.max(toBin(200) + 1, toBin(500))],
      mid: [toBin(500), Math.max(toBin(500) + 1, toBin(2000))],
      highMid: [toBin(2000), Math.max(toBin(2000) + 1, toBin(6000))],
      high: [toBin(6000), Math.max(toBin(6000) + 1, toBin(16000))],
    };

    // V2 8-instrument semantic frequency bands
    this.instRanges = {
      kick: [Math.max(1, toBin(35)), Math.max(2, toBin(108))],
      subBass: [Math.max(1, toBin(20)), Math.max(2, toBin(90))],
      snareBody: [toBin(180), Math.max(toBin(180) + 1, toBin(420))],
      snareCrack: [toBin(1500), Math.max(toBin(1500) + 1, toBin(5000))],
      hihat: [toBin(6500), Math.max(toBin(6500) + 1, toBin(16000))],
      vocal: [toBin(300), Math.max(toBin(300) + 1, toBin(3400))],
      guitarKeys: [toBin(220), Math.max(toBin(220) + 1, toBin(2400))],
      synthPad: [toBin(190), Math.max(toBin(190) + 1, toBin(1200))],
      fxRiser: [toBin(2000), Math.max(toBin(2000) + 1, toBin(12500))],
    };

    const minHz = 28;
    const maxHz = Math.min(18000, nyquist * 0.94);
    const ratio = maxHz / minHz;
    this.binMap = new Array(SPECTRUM_BINS);
    for (let i = 0; i < SPECTRUM_BINS; i++) {
      const f0 = minHz * Math.pow(ratio, i / SPECTRUM_BINS);
      const f1 = minHz * Math.pow(ratio, (i + 1) / SPECTRUM_BINS);
      const rawStart = f0 / freqPerBin;
      const rawEnd = f1 / freqPerBin;
      const start = Math.max(1, Math.min(binCount - 1, Math.floor(rawStart)));
      const end = Math.max(start, Math.min(binCount - 1, Math.ceil(rawEnd)));
      this.binMap[i] = { start, end, pos: (rawStart + rawEnd) * 0.5, normFreq: i / (SPECTRUM_BINS - 1) };
    }
  }

  _ensureMediaElement() {
    if (this.mediaElement) return this.mediaElement;
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.playsInline = true;

    el.addEventListener('ended', () => {
      if (this.mode === 'file') {
        for (const cb of this._endedListeners) {
          try { cb(); } catch (err) { console.error(err); }
        }
      }
    });

    el.addEventListener('timeupdate', () => {
      if (this.mode === 'file') {
        const t = el.currentTime || 0;
        const d = Number.isFinite(el.duration) ? el.duration : this.duration;
        for (const cb of this._timeListeners) {
          try { cb(t, d); } catch (err) { console.error(err); }
        }
      }
    });

    el.addEventListener('loadedmetadata', () => {
      if (this.mode === 'file' && Number.isFinite(el.duration) && el.duration > 0) {
        this.duration = el.duration;
      }
    });

    this.mediaElement = el;
    return el;
  }

  _disconnectActiveSources({ keepMedia = false } = {}) {
    if (this.micSourceNode) {
      try { this.micSourceNode.disconnect(); } catch (_) {}
      this.micSourceNode = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        try { track.stop(); } catch (_) {}
      }
      this.micStream = null;
    }
    if (this.synthNode) {
      try { this.synthNode.disconnect(this.sourceBus); } catch (_) {}
      try { this.synthNode.disconnect(this.monitorBus); } catch (_) {}
      this.synthNode = null;
      this.synthMetaFn = null;
    }
    this._transportHooks = null;

    if (!keepMedia && this.mediaElement) {
      try { this.mediaElement.pause(); } catch (_) {}
      if (this.mediaSourceNode && this.sourceBus) {
        try { this.mediaSourceNode.disconnect(this.sourceBus); } catch (_) {}
        try { this.mediaSourceNode.disconnect(this.monitorBus); } catch (_) {}
      }
    }
  }

  _resetEnvelopes() {
    this.prevFreq.fill(0);
    this.fluxHistory.fill(0);
    this.fluxHistIdx = 0;
    this.fluxHistCount = 0;
    this.lastBeatTime = -10;
    this.beatTimesLive = [];
    this.lastGridBeatIdx = -1;
    this.lastObservedTime = -1;
    this.beatPulse = 0;
    this.beatPhase = 0;
    this.flux = 0;
    this._kickBase = 0;
    this._snareBase = 0;
    this._hihatBase = 0;
    this._fxBase = 0;
    this._lastKickHit = -10;
    this._lastSnareHit = -10;
    this._lastHatHit = -10;
    this._lastFxHit = -10;
    this.instrumentHits.kick = 0;
    this.instrumentHits.snare = 0;
    this.instrumentHits.hihat = 0;
    this.instrumentHits.fx = 0;
  }

  setSpatialMode(enabled) {
    this.spatialMode = Boolean(enabled);
    if (this.ctx && this.dryGain && this.spatialWetGain) {
      const t = this.ctx.currentTime;
      this.dryGain.gain.setTargetAtTime(this.spatialMode ? 0.86 : 1.0, t, 0.045);
      this.spatialWetGain.gain.setTargetAtTime(this.spatialMode ? 0.36 : 0.0, t, 0.045);
    }
  }

  getSpatialMode() {
    return this.spatialMode;
  }

  getAudioContext() {
    return this._ensureContext();
  }

  async resumeContext() {
    const ctx = this._ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();
  }

  async loadFile(file) {
    if (!file) throw new Error('未选择音频文件');
    const ctx = this._ensureContext();
    await this.resumeContext();

    this._disconnectActiveSources({ keepMedia: true });
    this._resetEnvelopes();
    this.scanMeta = null;

    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    const url = URL.createObjectURL(file);
    this.objectUrl = url;
    this.mode = 'file';
    this.duration = 0;

    const el = this._ensureMediaElement();
    el.pause();
    el.src = url;
    el.load();

    if (!this.mediaSourceNode) {
      this.mediaSourceNode = ctx.createMediaElementSource(el);
    } else {
      try { this.mediaSourceNode.disconnect(); } catch (_) {}
    }
    this.mediaSourceNode.connect(this.sourceBus);
    this.mediaSourceNode.connect(this.monitorBus);

    const metaPromise = new Promise((resolve) => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        resolve(el.duration);
        return;
      }
      const timer = setTimeout(() => {
        cleanup();
        resolve(Number.isFinite(el.duration) ? el.duration : 0);
      }, 3000);
      const onLoaded = () => { cleanup(); resolve(Number.isFinite(el.duration) ? el.duration : 0); };
      const onError = () => { cleanup(); resolve(0); };
      const cleanup = () => {
        clearTimeout(timer);
        el.removeEventListener('loadedmetadata', onLoaded);
        el.removeEventListener('error', onError);
      };
      el.addEventListener('loadedmetadata', onLoaded, { once: true });
      el.addEventListener('error', onError, { once: true });
    });

    let audioBuffer = null;
    const decodePromise = file
      .arrayBuffer()
      .then((buf) => ctx.decodeAudioData(buf.slice(0)))
      .then((decoded) => { audioBuffer = decoded; return decoded; })
      .catch((err) => {
        console.warn('[AudioAnalyzer] decodeAudioData failed, continuing with streaming element:', err);
        return null;
      });

    const [metaDur] = await Promise.all([metaPromise, decodePromise]);
    this.duration = audioBuffer?.duration || metaDur || 0;
    return { audioBuffer, duration: this.duration, url };
  }

  connectStream(mediaStream) {
    if (!mediaStream) throw new Error('无效的麦克风音频流');
    const ctx = this._ensureContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    this._disconnectActiveSources();
    this._resetEnvelopes();
    this.scanMeta = null;

    this.micStream = mediaStream;
    this.micSourceNode = ctx.createMediaStreamSource(mediaStream);
    this.micSourceNode.connect(this.sourceBus);
    this.micSourceNode.connect(this.captureDest);

    this.mode = 'mic';
    this.duration = 0;
    this.liveElapsed = 0;
  }

  connectAudioNode(node, getMeta = null, transportHooks = null) {
    if (!node) throw new Error('无效的音频节点');
    const ctx = this._ensureContext();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    this._disconnectActiveSources();
    this._resetEnvelopes();

    this.synthNode = node;
    this.synthMetaFn = typeof getMeta === 'function' ? getMeta : null;
    this._transportHooks = transportHooks || null;

    node.connect(this.sourceBus);
    node.connect(this.monitorBus);

    this.mode = 'synth';
    const meta = this.synthMetaFn ? this.synthMetaFn() : null;
    this.duration = meta?.duration || 0;
  }

  setScanMeta(songReport) {
    if (!songReport) {
      this.scanMeta = null;
      return;
    }
    const beats = Array.isArray(songReport.beats)
      ? songReport.beats.filter((t) => Number.isFinite(t)).sort((a, b) => a - b)
      : [];
    this.scanMeta = {
      bpm: Number.isFinite(songReport.bpm) && songReport.bpm > 0 ? songReport.bpm : 120,
      beats,
      duration: songReport.duration || this.duration || 0,
    };
    this.liveBpm = this.scanMeta.bpm;
    this.lastGridBeatIdx = -1;
    if (this.mode === 'file' && this.duration <= 0 && songReport.duration > 0) {
      this.duration = songReport.duration;
    }
  }

  async play() {
    const ctx = this._ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();
    if (this.mode === 'file' && this.mediaElement) await this.mediaElement.play();
    else if (this.mode === 'synth' && this._transportHooks?.resume) this._transportHooks.resume();
  }

  pause() {
    if (this.mode === 'file' && this.mediaElement) this.mediaElement.pause();
    else if (this.mode === 'synth' && this._transportHooks?.pause) this._transportHooks.pause();
  }

  seek(sec) {
    const dur = this.getDuration();
    const target = dur > 0 ? clamp(sec, 0, Math.max(0, dur - 0.01)) : Math.max(0, sec);
    if (this.mode === 'file' && this.mediaElement) {
      this.mediaElement.currentTime = target;
      this.lastGridBeatIdx = -1;
      this.lastObservedTime = target;
    } else if (this.mode === 'synth' && this._transportHooks?.seek) {
      this._transportHooks.seek(target);
      this.lastGridBeatIdx = -1;
      this.lastObservedTime = target;
    }
  }

  setVolume(v) {
    this.volume = clamp(Number.isFinite(v) ? v : 0.85, 0, 1);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.018);
    }
    if (this.mediaElement) this.mediaElement.volume = 1;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.018);
    }
  }

  getCurrentTime() {
    if (this.mode === 'file' && this.mediaElement) return this.mediaElement.currentTime || 0;
    if (this.mode === 'synth' && this.synthMetaFn) return this.synthMetaFn()?.time ?? 0;
    if (this.mode === 'mic') return this.liveElapsed;
    return 0;
  }

  getDuration() {
    if (this.mode === 'file') {
      const elDur = this.mediaElement?.duration;
      if (Number.isFinite(elDur) && elDur > 0) return elDur;
      return this.duration || 0;
    }
    if (this.mode === 'synth' && this.synthMetaFn) {
      const d = this.synthMetaFn()?.duration;
      if (Number.isFinite(d) && d > 0) return d;
      return this.duration || 0;
    }
    return 0;
  }

  isPlaying() {
    if (this.mode === 'file' && this.mediaElement) return !this.mediaElement.paused && !this.mediaElement.ended;
    if (this.mode === 'synth' && this.synthMetaFn) return Boolean(this.synthMetaFn()?.playing);
    if (this.mode === 'mic') return Boolean(this.micStream && this.micStream.active);
    return false;
  }

  getMediaElement() {
    return this.mediaElement;
  }

  getCaptureStream() {
    this._ensureContext();
    return this.captureDest ? this.captureDest.stream : null;
  }

  onEnded(cb) {
    if (typeof cb !== 'function') return () => {};
    this._endedListeners.add(cb);
    return () => this._endedListeners.delete(cb);
  }

  onTimeUpdate(cb) {
    if (typeof cb !== 'function') return () => {};
    this._timeListeners.add(cb);
    return () => this._timeListeners.delete(cb);
  }

  emitEnded() {
    for (const cb of this._endedListeners) {
      try { cb(); } catch (err) { console.error(err); }
    }
  }

  _avgBandNormalized(range) {
    const [start, end] = range;
    let sum = 0;
    for (let i = start; i <= end; i++) sum += this.freqData[i];
    return sum / ((end - start + 1) * 255);
  }

  _findBeatGridIndex(beats, t) {
    let lo = 0;
    let hi = beats.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (beats[mid] <= t) { ans = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    return ans;
  }

  getFrame() {
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTimestamp) / 1000));
    this.lastFrameTimestamp = now;

    const active = this.isPlaying() && Boolean(this.analyser);
    if (this.mode === 'mic' && active) this.liveElapsed += dt;

    const time = this.getCurrentTime();
    const duration = this.getDuration();

    if (active && this.mode === 'synth' && now - this._rafLastTimeNotify > 80) {
      this._rafLastTimeNotify = now;
      for (const cb of this._timeListeners) {
        try { cb(time, duration); } catch (_) {}
      }
    }

    if (!active) {
      const decay = Math.pow(0.08, dt);
      this.bands.subBass *= decay;
      this.bands.bass *= decay;
      this.bands.lowMid *= decay;
      this.bands.mid *= decay;
      this.bands.highMid *= decay;
      this.bands.high *= decay;
      this.energy *= decay;
      this.sectionEnergy *= Math.pow(0.35, dt);
      this.peak *= decay;
      this.flux *= decay;
      this.beatPulse *= Math.pow(0.04, dt);
      this.stereoBalance *= decay;
      this.stereoPan *= decay;
      for (let k = 0; k < INST_KEYS.length; k++) this.instruments[INST_KEYS[k]] *= decay;
      this.instrumentHits.kick *= Math.pow(0.02, dt);
      this.instrumentHits.snare *= Math.pow(0.015, dt);
      this.instrumentHits.hihat *= Math.pow(0.01, dt);
      this.instrumentHits.fx *= Math.pow(0.06, dt);
      for (let i = 0; i < SPECTRUM_BINS; i++) this.spectrum[i] *= decay;
      for (let i = 0; i < WAVEFORM_SAMPLES; i++) this.waveform[i] *= decay;

      return {
        active: false,
        time,
        duration,
        subBass: this.bands.subBass,
        bass: this.bands.bass,
        lowMid: this.bands.lowMid,
        mid: this.bands.mid,
        highMid: this.bands.highMid,
        high: this.bands.high,
        energy: this.energy,
        peak: this.peak,
        centroid: this.centroid,
        stereoBalance: this.stereoBalance,
        stereoWidth: this.stereoWidth,
        flux: this.flux,
        beat: false,
        beatPulse: this.beatPulse,
        beatPhase: this.beatPhase,
        bpm: this.scanMeta?.bpm || this.liveBpm || 120,
        spectrum: this.spectrum,
        waveform: this.waveform,
        instruments: this.instruments,
        instrumentHits: this.instrumentHits,
        dominantInstrument: this.dominantInstrument,
        sectionEnergy: this.sectionEnergy,
        stereoPan: this.stereoPan,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getFloatTimeDomainData(this.timeData);
    this.leftAnalyser.getFloatTimeDomainData(this.leftTimeData);
    this.rightAnalyser.getFloatTimeDomainData(this.rightTimeData);

    // Waveform
    let rmsSum = 0;
    let maxAbs = 0;
    for (let i = 0; i < WAVEFORM_SAMPLES; i++) {
      const s = this.timeData[i];
      this.waveform[i] = clamp(s, -1, 1);
      rmsSum += s * s;
      const a = Math.abs(s);
      if (a > maxAbs) maxAbs = a;
    }
    const rawRms = Math.min(1, Math.sqrt(rmsSum / WAVEFORM_SAMPLES) * 2.25);
    const rawPeak = Math.min(1, maxAbs * 1.15);

    // Stereo balance / instant pan / width
    let lSum = 0, rSum = 0, diffSum = 0, monoSum = 0;
    for (let i = 0; i < STEREO_FFT_SIZE; i++) {
      const l = this.leftTimeData[i];
      const r = this.rightTimeData[i];
      lSum += l * l;
      rSum += r * r;
      const d = l - r;
      const m = l + r;
      diffSum += d * d;
      monoSum += m * m;
    }
    const lRms = Math.sqrt(lSum / STEREO_FFT_SIZE);
    const rRms = Math.sqrt(rSum / STEREO_FFT_SIZE);
    const totalLR = lRms + rRms;
    const rawPan = totalLR > 0.004 ? clamp((rRms - lRms) / totalLR, -1, 1) : 0;
    const rawWidth = monoSum + diffSum > 0.0001
      ? clamp((Math.sqrt(diffSum) / (Math.sqrt(monoSum) + 0.0001)) * 1.85, 0, 1)
      : 0.15;

    this.stereoPan = smoothStep(this.stereoPan, rawPan, 0.36, 0.2);
    this.stereoBalance = smoothStep(this.stereoBalance, rawPan, 0.16, 0.1);
    this.stereoWidth = smoothStep(this.stereoWidth, rawWidth, 0.18, 0.08);

    // 6-band energies
    const rSub = Math.pow(this._avgBandNormalized(this.bandRanges.subBass) * 1.12, 1.18);
    const rBass = Math.pow(this._avgBandNormalized(this.bandRanges.bass) * 1.18, 1.15);
    const rLowMid = Math.pow(this._avgBandNormalized(this.bandRanges.lowMid) * 1.25, 1.12);
    const rMid = Math.pow(this._avgBandNormalized(this.bandRanges.mid) * 1.38, 1.08);
    const rHighMid = Math.pow(this._avgBandNormalized(this.bandRanges.highMid) * 1.55, 1.05);
    const rHigh = Math.pow(this._avgBandNormalized(this.bandRanges.high) * 1.85, 1.02);

    this.bands.subBass = smoothStep(this.bands.subBass, clamp(rSub), 0.42, 0.14);
    this.bands.bass = smoothStep(this.bands.bass, clamp(rBass), 0.45, 0.15);
    this.bands.lowMid = smoothStep(this.bands.lowMid, clamp(rLowMid), 0.36, 0.13);
    this.bands.mid = smoothStep(this.bands.mid, clamp(rMid), 0.34, 0.12);
    this.bands.highMid = smoothStep(this.bands.highMid, clamp(rHighMid), 0.4, 0.15);
    this.bands.high = smoothStep(this.bands.high, clamp(rHigh), 0.44, 0.18);

    const bandEnergy =
      this.bands.subBass * 0.22 + this.bands.bass * 0.24 + this.bands.lowMid * 0.14 +
      this.bands.mid * 0.18 + this.bands.highMid * 0.12 + this.bands.high * 0.1;
    this.energy = smoothStep(this.energy, clamp(Math.max(rawRms * 0.72, bandEnergy)), 0.36, 0.12);
    this.sectionEnergy = smoothStep(this.sectionEnergy, this.energy, 0.045, 0.02);
    this.peak = smoothStep(this.peak, rawPeak, 0.72, 0.16);

    // 128-bin log spectrum
    for (let i = 0; i < SPECTRUM_BINS; i++) {
      const m = this.binMap[i];
      let val = 0;
      if (m.start === m.end) {
        const idx0 = Math.min(this.freqData.length - 2, Math.floor(m.pos));
        const frac = m.pos - idx0;
        val = (this.freqData[idx0] * (1 - frac) + this.freqData[idx0 + 1] * frac) / 255;
      } else {
        let sum = 0;
        let maxV = 0;
        for (let b = m.start; b <= m.end; b++) {
          const v = this.freqData[b] / 255;
          sum += v;
          if (v > maxV) maxV = v;
        }
        val = (sum / (m.end - m.start + 1)) * 0.65 + maxV * 0.35;
      }
      const tilted = clamp(Math.pow(val, 1.08) * (0.94 + m.normFreq * 0.42));
      this.spectrum[i] = smoothStep(this.spectrum[i], tilted, 0.48, 0.18);
    }

    // Spectral centroid & flux
    let weightedSum = 0, magSum = 0, fluxAcc = 0;
    const lowEnd = this.bandRanges.high[1];
    for (let i = 1; i <= lowEnd && i < this.freqData.length; i++) {
      const mag = this.freqData[i] / 255;
      const diff = mag - this.prevFreq[i];
      if (diff > 0) {
        const w = i < this.bandRanges.bass[1] ? 2.1 : i < this.bandRanges.mid[1] ? 1.35 : 0.75;
        fluxAcc += diff * w;
      }
      this.prevFreq[i] = mag;
      if (mag > 0.02) {
        weightedSum += mag * (i / Math.max(1, lowEnd));
        magSum += mag;
      }
    }
    this.prevCentroid = this.centroid;
    const rawCentroid = magSum > 0.01 ? clamp(Math.pow(weightedSum / magSum, 0.62)) : this.centroid;
    this.centroid = smoothStep(this.centroid, rawCentroid, 0.2, 0.12);
    const rawFlux = clamp(fluxAcc / 38);
    this.flux = smoothStep(this.flux, rawFlux, 0.68, 0.22);

    // ---- V2 Real-Time 8-Instrument Decomposition ----
    const ir = this.instRanges;
    const rawKickB = this._avgBandNormalized(ir.kick);
    const rawSubB = this._avgBandNormalized(ir.subBass);
    const rawSnBody = this._avgBandNormalized(ir.snareBody);
    const rawSnCrack = this._avgBandNormalized(ir.snareCrack);
    const rawHatB = this._avgBandNormalized(ir.hihat);
    const rawVocB = this._avgBandNormalized(ir.vocal);
    const rawKeysB = this._avgBandNormalized(ir.guitarKeys);
    const rawPadB = this._avgBandNormalized(ir.synthPad);
    const rawFxB = this._avgBandNormalized(ir.fxRiser);

    // Vocal-band spectral flatness & peakiness (tonal voice/lead vs noisy hits)
    let logSum = 0, linSum = 0, vocPeak = 0;
    const [va, vb] = ir.vocal;
    for (let i = va; i <= vb; i++) {
      const v = this.freqData[i] / 255 + 0.008;
      logSum += Math.log(v);
      linSum += v;
      if (v > vocPeak) vocPeak = v;
    }
    const vCount = vb - va + 1;
    const ariMean = linSum / vCount;
    const flatness = clamp(Math.exp(logSum / vCount) / Math.max(0.008, ariMean));
    const tonality = clamp(1 - flatness * 1.15);
    const crest = clamp((vocPeak / Math.max(0.008, ariMean) - 1.15) / 3.8);

    // Adaptive baselines & transient deltas
    const kickDelta = Math.max(0, rawKickB - this._kickBase);
    const snareMetric = Math.sqrt(Math.max(0, rawSnBody * rawSnCrack)) * (0.72 + flatness * 0.75);
    const snareDelta = Math.max(0, snareMetric - this._snareBase);
    const hatDelta = Math.max(0, rawHatB - this._hihatBase);
    const centroidRise = Math.max(0, this.centroid - this.prevCentroid) * 14.0;
    const fxMetric = rawFxB * 1.15 + centroidRise * 0.55;
    const fxDelta = Math.max(0, fxMetric - this._fxBase);

    this._kickBase = smoothStep(this._kickBase, rawKickB, 0.14, 0.08);
    this._snareBase = smoothStep(this._snareBase, snareMetric, 0.14, 0.09);
    this._hihatBase = smoothStep(this._hihatBase, rawHatB, 0.18, 0.11);
    this._fxBase = smoothStep(this._fxBase, fxMetric, 0.08, 0.06);

    const tKick = clamp(rawKickB * 0.65 + kickDelta * 3.1);
    const tSub = clamp(Math.pow(rawSubB * 1.18, 1.15));
    const tSnare = clamp(snareMetric * 1.1 + snareDelta * 3.4);
    const tHat = clamp(rawHatB * 1.65 + hatDelta * 3.6);
    const tVocal = clamp(rawVocB * (0.55 + tonality * 1.15) * (0.65 + crest * 0.8));
    const tKeys = clamp(rawKeysB * (0.65 + tonality * 0.7) * (1.12 - kickDelta * 1.2));
    const tPad = clamp(rawPadB * (0.6 + this.stereoWidth * 0.85));
    const tFx = clamp(fxMetric * 1.05 + fxDelta * 1.9);

    this.instruments.kick = smoothStep(this.instruments.kick, tKick, 0.68, 0.14);
    this.instruments.subBass = smoothStep(this.instruments.subBass, tSub, 0.24, 0.08);
    this.instruments.snare = smoothStep(this.instruments.snare, tSnare, 0.65, 0.16);
    this.instruments.hihat = smoothStep(this.instruments.hihat, tHat, 0.72, 0.22);
    this.instruments.vocal = smoothStep(this.instruments.vocal, tVocal, 0.28, 0.11);
    this.instruments.guitarKeys = smoothStep(this.instruments.guitarKeys, tKeys, 0.34, 0.13);
    this.instruments.synthPad = smoothStep(this.instruments.synthPad, tPad, 0.12, 0.055);
    this.instruments.fxRiser = smoothStep(this.instruments.fxRiser, tFx, 0.22, 0.09);

    // Trigger crisp fast-decaying impulses
    const clockSec = now / 1000;
    if (kickDelta > 0.11 && rawKickB > 0.28 && clockSec - this._lastKickHit > 0.16) {
      this._lastKickHit = clockSec;
      this.instrumentHits.kick = Math.min(1, 0.68 + kickDelta * 1.8);
    }
    if (snareDelta > 0.085 && snareMetric > 0.16 && clockSec - this._lastSnareHit > 0.14) {
      this._lastSnareHit = clockSec;
      this.instrumentHits.snare = Math.min(1, 0.64 + snareDelta * 2.1);
    }
    if (hatDelta > 0.055 && rawHatB > 0.11 && clockSec - this._lastHatHit > 0.075) {
      this._lastHatHit = clockSec;
      this.instrumentHits.hihat = Math.min(1, 0.55 + hatDelta * 2.5);
    }
    if ((fxDelta > 0.14 || centroidRise > 0.28) && fxMetric > 0.25 && clockSec - this._lastFxHit > 0.45) {
      this._lastFxHit = clockSec;
      this.instrumentHits.fx = Math.min(1, 0.62 + fxDelta * 1.5);
    }

    this.instrumentHits.kick *= Math.exp(-7.2 * dt);
    this.instrumentHits.snare *= Math.exp(-8.5 * dt);
    this.instrumentHits.hihat *= Math.exp(-12.0 * dt);
    this.instrumentHits.fx *= Math.exp(-3.6 * dt);

    // Dominant instrument (zero allocation loop)
    let domKey = 'synthPad';
    let domVal = -1;
    for (let k = 0; k < INST_KEYS.length; k++) {
      const key = INST_KEYS[k];
      const val = this.instruments[key];
      if (val > domVal) { domVal = val; domKey = key; }
    }
    this.dominantInstrument = domKey;

    // Adaptive rolling flux onset & beat grid sync
    let mean = 0;
    for (let i = 0; i < this.fluxHistCount; i++) mean += this.fluxHistory[i];
    mean = this.fluxHistCount > 0 ? mean / this.fluxHistCount : 0;
    let variance = 0;
    for (let i = 0; i < this.fluxHistCount; i++) {
      const d = this.fluxHistory[i] - mean;
      variance += d * d;
    }
    const std = this.fluxHistCount > 4 ? Math.sqrt(variance / this.fluxHistCount) : 0.05;
    this.fluxHistory[this.fluxHistIdx] = rawFlux;
    this.fluxHistIdx = (this.fluxHistIdx + 1) % this.fluxHistory.length;
    if (this.fluxHistCount < this.fluxHistory.length) this.fluxHistCount++;

    const liveOnset = rawFlux > mean + std * 1.45 && rawFlux > 0.095;
    let beat = false;

    if (this.scanMeta && this.scanMeta.beats && this.scanMeta.beats.length > 1 && this.mode !== 'mic') {
      const beats = this.scanMeta.beats;
      if (this.lastObservedTime >= 0 && Math.abs(time - this.lastObservedTime) > 0.45) {
        this.lastGridBeatIdx = this._findBeatGridIndex(beats, time);
      }
      this.lastObservedTime = time;

      const idx = this._findBeatGridIndex(beats, time);
      if (idx > this.lastGridBeatIdx && idx >= 0) {
        this.lastGridBeatIdx = idx;
        beat = true;
        this.beatPulse = Math.max(this.beatPulse, 0.72 + Math.min(0.28, this.energy * 0.42));
      }
      if (idx >= 0 && idx < beats.length - 1) {
        const span = Math.max(0.15, beats[idx + 1] - beats[idx]);
        this.beatPhase = clamp((time - beats[idx]) / span, 0, 1);
      } else {
        const beatSec = 60 / Math.max(50, this.scanMeta.bpm || 120);
        this.beatPhase = ((time % beatSec) + beatSec) % beatSec / beatSec;
      }
      if (!beat && liveOnset && this.bands.bass > 0.35) {
        this.beatPulse = Math.max(this.beatPulse, Math.min(0.75, 0.32 + rawFlux * 1.4));
      }
    } else {
      const clock = this.mode === 'mic' ? this.liveElapsed : time;
      if (liveOnset && clock - this.lastBeatTime >= 0.29) {
        const interval = clock - this.lastBeatTime;
        this.lastBeatTime = clock;
        beat = true;
        this.beatPulse = Math.min(1, 0.65 + rawFlux * 1.2);
        if (interval >= 0.3 && interval <= 1.2) {
          this.beatTimesLive.push(interval);
          if (this.beatTimesLive.length > 10) this.beatTimesLive.shift();
          const sorted = [...this.beatTimesLive].sort((a, b) => a - b);
          let est = 60 / sorted[sorted.length >> 1];
          while (est < 75) est *= 2;
          while (est > 175) est /= 2;
          this.liveBpm = Math.round(this.liveBpm * 0.72 + est * 0.28);
        }
      }
      const beatSec = 60 / Math.max(60, this.liveBpm || 120);
      this.beatPhase = clamp((clock - Math.max(0, this.lastBeatTime)) / beatSec, 0, 1);
    }

    this.beatPulse *= Math.exp(-(this.scanMeta ? 4.8 : 5.4) * dt);
    if (this.beatPulse < 0.002) this.beatPulse = 0;

    return {
      active: true,
      time,
      duration,
      subBass: this.bands.subBass,
      bass: this.bands.bass,
      lowMid: this.bands.lowMid,
      mid: this.bands.mid,
      highMid: this.bands.highMid,
      high: this.bands.high,
      energy: this.energy,
      peak: this.peak,
      centroid: this.centroid,
      stereoBalance: this.stereoBalance,
      stereoWidth: this.stereoWidth,
      flux: this.flux,
      beat,
      beatPulse: this.beatPulse,
      beatPhase: this.beatPhase,
      bpm: this.scanMeta?.bpm || this.liveBpm || 120,
      spectrum: this.spectrum,
      waveform: this.waveform,
      instruments: this.instruments,
      instrumentHits: this.instrumentHits,
      dominantInstrument: this.dominantInstrument,
      sectionEnergy: this.sectionEnergy,
      stereoPan: this.stereoPan,
    };
  }

  dispose() {
    this._disconnectActiveSources();
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (this.mediaElement) {
      this.mediaElement.removeAttribute('src');
      this.mediaElement.load();
    }
    if (this.mediaSourceNode) {
      try { this.mediaSourceNode.disconnect(); } catch (_) {}
      this.mediaSourceNode = null;
    }
    this._endedListeners.clear();
    this._timeListeners.clear();
    if (this.ctx && this.ctx.state !== 'closed') this.ctx.close().catch(() => {});
    this.ctx = null;
  }
}
