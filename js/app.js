// js/app.js — AURA // SONIC V2 (曜声 · 3D 环绕声景版) Application Controller
// Pure ES Modules, zero external CDN dependencies, GitHub Pages & offline ready.

import { AudioAnalyzer } from './audio/analyzer.js';
import { scanAudioBuffer, scanViaServer } from './audio/offline-scanner.js';
import { DEMO_TRACKS, DemoSynthPlayer } from './audio/demo-synth.js';
import { PALETTES, ARCHITECTURES, FORMATIONS, VISUAL_MODES } from './visuals/palettes.js';
import {
  TOTAL_PRESETS,
  PRESET_LIST,
  CURATED_PRESETS,
  getPresetById,
  getRandomPreset,
  filterPresets,
} from './visuals/preset-matrix.js';
import { VisualEngine } from './visuals/engine.js';
import { HudController, formatTime } from './ui/hud.js';
import { WaveformScrubber } from './ui/waveform.js';
import { StudioInspector } from './ui/inspector.js';
import { AnalysisCard } from './ui/analysis-card.js';
import { PresetBrowser } from './ui/preset-browser.js';
import { InstrumentRadar } from './ui/instrument-radar.js';

const STORAGE_KEY = 'aura-sonic-prefs-v2';
const LOCAL_SERVER_URL = 'http://127.0.0.1:8799';

const DEFAULT_PREFS = {
  archId: ARCHITECTURES[0]?.id || 'cathedral3d',
  formationId: FORMATIONS[0]?.id || 'sphere',
  paletteId: 'aurora',
  presetId: 'nebulaSphere__sphere__aurora',
  cameraMode: 'orbit',
  autoMood: true,
  autoEvolve: true,
  spatialAudio: false,
  reactivity: 1.0,
  speed: 1.0,
  bloom: 0.78,
  spatialDepth: 1.0,
  trails: 0.56,
  flowBlend: 0.55,
  quality: 'auto',
  volume: 0.82,
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function cleanFileTitle(name) {
  if (!name) return '未命名曲目';
  return name.replace(/\.(mp3|wav|flac|ogg|m4a|aac|opus|webm)$/i, '').trim() || name;
}

function safeFileSlug(title) {
  return (
    String(title || 'aura-sonic')
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'aura-sonic'
  );
}

function timestampSlug() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Lightweight zero-dependency ID3v2 APIC cover extractor for MP3 files.
 */
async function extractEmbeddedCover(file) {
  if (!file || !/\.mp3$/i.test(file.name)) return null;
  try {
    const slice = file.slice(0, Math.min(file.size, 4 * 1024 * 1024));
    const buf = await slice.arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 10) return null;
    if (view.getUint8(0) !== 0x49 || view.getUint8(1) !== 0x44 || view.getUint8(2) !== 0x33) {
      return null;
    }
    const version = view.getUint8(3);
    const tagSize =
      ((view.getUint8(6) & 0x7f) << 21) |
      ((view.getUint8(7) & 0x7f) << 14) |
      ((view.getUint8(8) & 0x7f) << 7) |
      (view.getUint8(9) & 0x7f);
    const limit = Math.min(view.byteLength, 10 + tagSize);

    let offset = 10;
    while (offset + 10 <= limit) {
      const id = String.fromCharCode(
        view.getUint8(offset),
        view.getUint8(offset + 1),
        view.getUint8(offset + 2),
        view.getUint8(offset + 3)
      );
      if (!/^[A-Z0-9]{4}$/.test(id)) break;

      const frameSize =
        version === 4
          ? ((view.getUint8(offset + 4) & 0x7f) << 21) |
            ((view.getUint8(offset + 5) & 0x7f) << 14) |
            ((view.getUint8(offset + 6) & 0x7f) << 7) |
            (view.getUint8(offset + 7) & 0x7f)
          : view.getUint32(offset + 4, false);

      if (frameSize <= 0 || offset + 10 + frameSize > view.byteLength) break;

      if (id === 'APIC') {
        const bytes = new Uint8Array(buf, offset + 10, frameSize);
        const enc = bytes[0];
        let p = 1;
        while (p < bytes.length && bytes[p] !== 0) p++;
        const mime = new TextDecoder('ascii').decode(bytes.subarray(1, p)) || 'image/jpeg';
        p += 2;
        if (enc === 1 || enc === 2) {
          while (p + 1 < bytes.length && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
          p += 2;
        } else {
          while (p < bytes.length && bytes[p] !== 0) p++;
          p += 1;
        }
        if (p < bytes.length) {
          const blob = new Blob([bytes.slice(p)], { type: mime.includes('/') ? mime : 'image/jpeg' });
          return URL.createObjectURL(blob);
        }
      }
      offset += 10 + frameSize;
    }
  } catch {
    return null;
  }
  return null;
}

class AuraSonicApp {
  constructor() {
    this.prefs = loadPrefs();
    this.stageEl = document.getElementById('visualizer-stage');
    this.analyzer = new AudioAnalyzer();
    this.engine = new VisualEngine(this.stageEl);
    this.demoPlayer = null;
    this.activeMicStream = null;
    this.activeCoverUrl = null;
    this.activeReport = null;
    this.activeTitle = '';
    this.sourceKind = 'none'; // 'none' | 'file' | 'demo' | 'mic'
    this.isMuted = false;
    this.zenMode = false;
    this.analysisOpen = false;
    this.inspectorOpen = false;
    this.localServerAvailable = false;
    this.scanTicket = 0;

    // Event auto-evolve tracking
    this.lastEventIdx = -1;
    this.lastTimeCheck = -1;

    // 3D Orbit pointer inertia state
    this.orbitDragging = false;
    this.orbitLastX = 0;
    this.orbitLastY = 0;
    this.orbitVelYaw = 0;
    this.orbitVelPitch = 0;

    // MediaRecorder state
    this.mediaRecorder = null;
    this.recordChunks = [];

    // Build UI modules
    this.waveform = new WaveformScrubber(document.getElementById('waveform-host'), {
      onSeek: (timeSec, evHit) => this.handleSeek(timeSec, evHit),
    });

    this.analysisCard = new AnalysisCard(document.getElementById('analysis-drawer'), {
      onSeek: (timeSec) => this.handleSeek(timeSec, null),
      onClose: () => this.toggleDrawer('analysis', false),
    });

    this.instrumentRadar = new InstrumentRadar(document.getElementById('instrument-radar'), {
      onBoostChange: (instId, value) => {
        this.engine.setInstrumentBoost?.(instId, value);
      },
    });

    this.inspector = new StudioInspector(
      document.getElementById('inspector-drawer'),
      PALETTES,
      FORMATIONS,
      this.prefs,
      {
        onClose: () => this.toggleDrawer('inspector', false),
        onPaletteChange: (id) => this.setPalette(id, true),
        onFormationChange: (id) => this.setFormation(id, true),
        onCameraModeChange: (mode) => this.setCameraMode(mode, true),
        onResetCamera: () => this.resetCamera(true),
        onAutoMoodChange: (enabled) => this.setAutoMood(enabled),
        onAutoEvolveChange: (enabled) => this.setAutoEvolve(enabled),
        onParamChange: (key, val) => this.updateParam(key, val),
        onReset: () => this.resetParams(),
      }
    );

    this.presetBrowser = new PresetBrowser(document.getElementById('preset-browser-modal'), {
      architectures: ARCHITECTURES,
      formations: FORMATIONS,
      palettes: PALETTES,
      presets: PRESET_LIST,
      curated: CURATED_PRESETS,
      totalPresets: TOTAL_PRESETS,
      filterFn: filterPresets,
      callbacks: {
        onSelect: (preset) => this.applyPreset(preset, true),
        onRandom: (filters) => this.applyRandomPreset(filters),
        onAutoEvolveChange: (enabled) => this.setAutoEvolve(enabled),
        onClose: () => this.hud.setPresetsOpen(false),
      },
    });

    this.hud = new HudController({
      demoTracks: DEMO_TRACKS,
      visualModes: VISUAL_MODES.length ? VISUAL_MODES : ARCHITECTURES,
      palettes: PALETTES,
      callbacks: {
        onFileSelected: (file) => this.loadAudioFile(file),
        onDemoSelected: (id) => this.startDemoTrack(id),
        onHomeClick: () => this.returnToWelcome(),
        onToggleSpatial: () => this.toggleSpatialMode(),
        onTogglePresets: () => this.togglePresetBrowser(),
        onToggleMic: () => this.toggleMic(),
        onToggleAnalysis: () => this.toggleDrawer('analysis'),
        onToggleInspector: () => this.toggleDrawer('inspector'),
        onToggleZen: () => this.toggleZenMode(),
        onToggleFullscreen: () => this.toggleFullscreen(),
        onTogglePlay: () => this.togglePlayPause(),
        onModeChange: (archId) => this.setArchitecture(archId, true),
        onCycleFormation: (dir) => this.cycleFormation(dir),
        onRandomPreset: () => this.applyRandomPreset(),
        onVolumeChange: (v) => this.setVolume(v),
        onToggleMute: () => this.toggleMute(),
        onSnapshot: () => this.captureSnapshot(),
        onToggleRecord: () => this.toggleRecording(),
      },
    });

    this._initEngine();
    this._bindStageOrbit();
    this._bindAudioAndKeyboard();
    this._startUiLoop();
    this._probeLocalServer();
  }

  _initEngine() {
    this.analyzer.setVolume(this.prefs.volume);
    this.analyzer.setSpatialMode?.(Boolean(this.prefs.spatialAudio));
    this.hud.setMuted(false, this.prefs.volume);
    this.hud.setSpatialMode(Boolean(this.prefs.spatialAudio));

    const initialPreset = getPresetById?.(this.prefs.presetId) || CURATED_PRESETS[4] || PRESET_LIST[0];
    if (initialPreset && typeof this.engine.applyPreset === 'function') {
      this.prefs.archId = initialPreset.archId;
      this.prefs.formationId = initialPreset.formationId;
      this.prefs.paletteId = initialPreset.paletteId;
      this.prefs.presetId = initialPreset.id;
      this.engine.applyPreset(initialPreset);
    } else {
      this.engine.setMode(this.prefs.archId);
      this.engine.setPalette(this.prefs.paletteId);
      this.engine.setFormation?.(this.prefs.formationId);
    }

    this.engine.setCameraMode?.(this.prefs.cameraMode);
    this.engine.setAutoEvolve?.(Boolean(this.prefs.autoEvolve));
    this.engine.setParams({
      reactivity: this.prefs.reactivity,
      speed: this.prefs.speed,
      bloom: this.prefs.bloom,
      spatialDepth: this.prefs.spatialDepth,
      trails: this.prefs.trails,
      flowBlend: this.prefs.flowBlend,
      quality: this.prefs.quality,
      autoEvolve: this.prefs.autoEvolve,
    });
    this.engine.setIdle(true);

    const pal = PALETTES[this.prefs.paletteId] || PALETTES.aurora;
    const form = FORMATIONS.find((f) => f.id === this.prefs.formationId) || FORMATIONS[0];

    this.hud.setActiveMode(this.prefs.archId);
    this.hud.setFormationLabel(form?.name || '天球');
    this.hud.applyPaletteCssVars(pal);
    this.waveform.setPalette(pal);
    this.analysisCard.setPalette(pal);
    this.inspector.setState(this.prefs);
    this.presetBrowser.setActivePreset(this.prefs.presetId);
    this.presetBrowser.setAutoEvolve(this.prefs.autoEvolve);

    this.engine.loadFlowTextures({
      hero: './assets/ui-hero-backdrop.png',
      ink: './assets/ui-ink-texture.png',
      cover: './assets/ui-prism-cover.png',
    }).then((status) => {
      this.inspector.setInkTextureStatus(Boolean(status?.ink));
    }).catch(() => {
      this.inspector.setInkTextureStatus(false);
    });

    this.engine.start(() => this.analyzer.getFrame());
  }

  _bindStageOrbit() {
    const stage = this.stageEl;
    if (!stage) return;

    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.orbitDragging = true;
      this.orbitLastX = e.clientX;
      this.orbitLastY = e.clientY;
      this.orbitVelYaw = 0;
      this.orbitVelPitch = 0;
      stage.classList.add('is-orbiting');
      stage.setPointerCapture(e.pointerId);
      this.hud.dismissOrbitHint();
    });

    stage.addEventListener('pointermove', (e) => {
      if (!this.orbitDragging) return;
      const dx = e.clientX - this.orbitLastX;
      const dy = e.clientY - this.orbitLastY;
      this.orbitLastX = e.clientX;
      this.orbitLastY = e.clientY;
      const dYaw = dx * 0.0065;
      const dPitch = dy * 0.0052;
      this.orbitVelYaw = dYaw;
      this.orbitVelPitch = dPitch;
      this.engine.nudgeCamera?.(dYaw, dPitch, 0);
      if (this.prefs.cameraMode === 'orbit') {
        this.setCameraMode('free', false);
      }
    });

    const endDrag = (e) => {
      if (!this.orbitDragging) return;
      this.orbitDragging = false;
      stage.classList.remove('is-orbiting');
      try {
        stage.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const dz = e.deltaY * 0.0012;
      this.engine.nudgeCamera?.(0, 0, dz);
      this.hud.dismissOrbitHint();
    }, { passive: false });

    stage.addEventListener('dblclick', () => {
      this.resetCamera(true);
    });
  }

  _bindAudioAndKeyboard() {
    this.analyzer.onEnded(() => {
      if (this.sourceKind === 'file' || this.sourceKind === 'demo') {
        this.hud.setPlaying(false);
      }
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (this.presetBrowser.isOpen) {
          this.togglePresetBrowser(false);
        } else if (this.zenMode) {
          this.toggleZenMode(false);
        } else if (this.analysisOpen || this.inspectorOpen) {
          this.toggleDrawer('analysis', false);
          this.toggleDrawer('inspector', false);
        }
        return;
      }

      if (isEditable && target.type !== 'range') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (target?.tagName === 'BUTTON') target.blur();
        this.togglePlayPause();
        return;
      }

      const key = e.key.toLowerCase();
      if (key >= '1' && key <= '6') {
        const idx = parseInt(key, 10) - 1;
        const arch = ARCHITECTURES[idx];
        if (arch) this.setArchitecture(arch.id, true);
        return;
      }

      if (key === 'g') {
        this.togglePresetBrowser();
      } else if (key === 'r' && !e.ctrlKey && !e.metaKey) {
        this.applyRandomPreset();
      } else if (key === 'q') {
        this.cycleFormation(-1);
      } else if (key === 'e') {
        this.cycleFormation(1);
      } else if (key === 'h') {
        this.toggleZenMode();
      } else if (key === 'f') {
        this.toggleFullscreen();
      } else if (key === 's' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        this.captureSnapshot();
      } else if (key === 'm') {
        this.toggleMute();
      } else if (e.key === 'ArrowLeft') {
        this.seekRelative(-5);
      } else if (e.key === 'ArrowRight') {
        this.seekRelative(5);
      }
    });

    window.addEventListener('beforeunload', () => {
      this._revokeCoverUrl();
      this._stopMicStream();
      this._stopDemoPlayer();
    });
  }

  _startUiLoop() {
    let lastStatsTick = 0;
    const tick = (now) => {
      // Smooth 3D orbit inertia coasting
      if (!this.orbitDragging && (Math.abs(this.orbitVelYaw) > 0.0001 || Math.abs(this.orbitVelPitch) > 0.0001)) {
        this.engine.nudgeCamera?.(this.orbitVelYaw, this.orbitVelPitch, 0);
        this.orbitVelYaw *= 0.91;
        this.orbitVelPitch *= 0.91;
      }

      const frame = this.analyzer.getFrame();
      const playing = this.analyzer.isPlaying();
      const isLive = this.sourceKind === 'mic';

      if (this.sourceKind !== 'none') {
        const t = this.analyzer.getCurrentTime();
        const dur = this.analyzer.getDuration();
        this.hud.setTime(t, dur, isLive);
        if (isLive) {
          this.waveform.pushLiveLevel(frame.energy || 0);
        } else {
          this.waveform.setProgress(t, dur);
          this.analysisCard.setCurrentTime(t);
          if (playing) this._checkAutoEvolveEvents(t);
        }

        if (!this.analysisOpen) {
          this.instrumentRadar.update(frame);
        }
      }

      if (this.analysisOpen) {
        this.analysisCard.updateLive(frame);
      }

      if (now - lastStatsTick > 420) {
        lastStatsTick = now;
        const stats = this.engine.getStats();
        this.inspector.updateStats(stats);
        if (this.sourceKind === 'none') {
          this.hud.setTrackPill('待机呼吸态', `${String(stats.backend || 'WEBGL2').toUpperCase()} · ${TOTAL_PRESETS} 视界`);
        } else if (!playing && this.sourceKind !== 'mic') {
          this.hud.setPlaying(false);
        }
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _checkAutoEvolveEvents(t) {
    if (!this.prefs.autoEvolve || !this.activeReport) return;
    const events = Array.isArray(this.activeReport.events) ? this.activeReport.events : [];
    if (events.length === 0) return;

    if (this.lastTimeCheck >= 0 && Math.abs(t - this.lastTimeCheck) > 1.2) {
      // User seeked
      this.lastEventIdx = events.findLastIndex
        ? events.findLastIndex((ev) => ev.time <= t)
        : events.reduce((acc, ev, i) => (ev.time <= t ? i : acc), -1);
      this.lastTimeCheck = t;
      return;
    }
    this.lastTimeCheck = t;

    const idx = events.reduce((acc, ev, i) => (ev.time <= t ? i : acc), -1);
    if (idx > this.lastEventIdx && idx >= 0) {
      this.lastEventIdx = idx;
      const ev = events[idx];
      this.engine.triggerSectionEvent?.(ev.type || 'drop');
      if (ev.type === 'drop') {
        this.cycleFormation(1, false);
        this.hud.showToast(`高能演进 · ${ev.label || 'DROP'}`, 'accent', 1500);
      }
    }
  }

  async _probeLocalServer() {
    const isLocal =
      location.hostname === '127.0.0.1' ||
      location.hostname === 'localhost' ||
      location.protocol === 'file:';
    if (!isLocal) return;

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 900);
      const res = await fetch(`${LOCAL_SERVER_URL}/api/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        this.localServerAvailable = true;
        this.inspector.setServerStatus(true, '分析引擎：本地精析服务 (8799) 已就绪');
      }
    } catch {
      this.localServerAvailable = false;
    }
  }

  _revokeCoverUrl() {
    if (this.activeCoverUrl) {
      URL.revokeObjectURL(this.activeCoverUrl);
      this.activeCoverUrl = null;
    }
  }

  _stopMicStream() {
    if (this.activeMicStream) {
      this.activeMicStream.getTracks().forEach((tr) => tr.stop());
      this.activeMicStream = null;
    }
    this.hud.setLiveMic(false);
    this.waveform.setLiveMode(false);
  }

  _stopDemoPlayer() {
    if (this.demoPlayer) {
      try {
        this.demoPlayer.stop();
      } catch {
        // ignore
      }
    }
  }

  _getSharedAudioContext() {
    if (typeof this.analyzer._ensureContext === 'function') {
      return this.analyzer._ensureContext();
    }
    if (this.analyzer.ctx) return this.analyzer.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    return new AudioCtx();
  }

  async loadAudioFile(file) {
    if (!file) return;
    const myTicket = ++this.scanTicket;

    this._stopMicStream();
    this._stopDemoPlayer();
    this._revokeCoverUrl();

    const title = cleanFileTitle(file.name);
    this.activeTitle = title;
    this.activeReport = null;
    this.lastEventIdx = -1;
    this.lastTimeCheck = -1;
    this.sourceKind = 'file';

    this.hud.setHasTrack(true);
    this.hud.setTrackPill(title, '极速扫描中…');
    this.hud.showScanProgress({ pct: 6, elapsedMs: 0, stage: '正在解码音频波形…' });
    this.engine.setIdle(false);
    this.analysisCard.setScanning(true, title);

    const coverPromise = extractEmbeddedCover(file);
    const t0 = performance.now();

    try {
      const { audioBuffer, duration } = await this.analyzer.loadFile(file);
      if (myTicket !== this.scanTicket) return;

      this.waveform.setReport(null);
      this.waveform.setProgress(0, duration);
      this.hud.setTime(0, duration, false);

      await this.analyzer.play();
      this.hud.setPlaying(true);

      const coverUrl = await coverPromise;
      if (myTicket === this.scanTicket) {
        this.activeCoverUrl = coverUrl;
        this.analysisCard.setCover(coverUrl);
      }

      let report = null;
      if (this.localServerAvailable) {
        this.hud.showScanProgress({ pct: 32, elapsedMs: performance.now() - t0, stage: '本地 8799 精析服务高速运算中…' });
        try {
          report = await scanViaServer(file, LOCAL_SERVER_URL);
        } catch {
          report = null;
        }
      }
      if (!report && audioBuffer) {
        report = await scanAudioBuffer(audioBuffer, title, {
          maxDurationBudgetMs: 25000,
          onProgress: ({ pct, elapsedMs, stage }) => {
            if (myTicket !== this.scanTicket) return;
            this.hud.showScanProgress({
              pct: Math.max(12, pct || 0),
              elapsedMs: elapsedMs ?? (performance.now() - t0),
              stage: stage || '正在极速解析音频频谱与 8 路乐器…',
            });
          },
        });
      }
      if (myTicket !== this.scanTicket) return;

      if (report) {
        const totalMs = report.scanTimeMs || (performance.now() - t0);
        this.hud.finishScanProgress(totalMs);
        this._applySongReport(
          report,
          title,
          coverUrl,
          `${(file.size / (1024 * 1024)).toFixed(1)} MB · ${formatTime(report.duration || duration)}`
        );
      } else {
        this.hud.hideScanProgress();
        this.hud.setTrackPill(title, '实时解析');
        this.analysisCard.setReport(null, { title, subtitle: '流式播放 · 实时频谱驱动', coverUrl });
      }
    } catch (err) {
      console.error('[AURA] loadAudioFile error:', err);
      this.hud.hideScanProgress();
      this.hud.showToast('音频加载失败，请换一个 MP3/WAV/FLAC/OGG 文件', 'error', 3600);
      this.sourceKind = 'none';
      this.hud.setHasTrack(false);
      this.hud.setPlaying(false);
      this.engine.setIdle(true);
    }
  }

  async startDemoTrack(trackId) {
    const meta = DEMO_TRACKS.find((t) => t.id === trackId);
    if (!meta) return;

    this.scanTicket++;
    this._stopMicStream();
    this._stopDemoPlayer();
    this._revokeCoverUrl();
    this.hud.hideScanProgress();
    this.lastEventIdx = -1;
    this.lastTimeCheck = -1;

    try {
      const ctx = this._getSharedAudioContext();
      if (ctx.state === 'suspended') await ctx.resume();

      if (!this.demoPlayer) {
        this.demoPlayer = new DemoSynthPlayer(ctx);
        if (typeof this.demoPlayer.onEnded === 'function') {
          this.demoPlayer.onEnded(() => {
            if (this.sourceKind === 'demo') this.hud.setPlaying(false);
          });
        }
      }

      const report = await this.demoPlayer.start(trackId);
      const outputNode = this.demoPlayer.getOutputNode();
      const player = this.demoPlayer;

      this.analyzer.connectAudioNode(
        outputNode,
        () => ({
          time: player.getCurrentTime(),
          duration: player.getDuration(),
          playing: player.isPlaying(),
          bpm: meta.bpm,
        }),
        {
          pause: () => player.pause(),
          resume: () => player.resume(),
          seek: (sec) => player.seek(sec),
        }
      );

      this.sourceKind = 'demo';
      this.activeTitle = meta.title;
      this.hud.setHasTrack(true);
      this.hud.setPlaying(true);
      this.engine.setIdle(false);

      this._applySongReport(report, meta.title, null, `${meta.subtitle} · 示范曲`);

      // Showcase matching V2 curated 3D master scenes
      const sceneMap = {
        nebula: 'nebulaSphere__sphere__aurora',
        pulse: 'cyberTunnel__torus__cyber',
        ink: 'inkPavilion__waves__inkgold',
      };
      const targetPreset = getPresetById?.(sceneMap[trackId]);
      if (targetPreset) {
        this.applyPreset(targetPreset, false);
      }

      this.hud.showToast(`正在播放示范曲 ${meta.title}`, 'accent');
    } catch (err) {
      console.error('[AURA] Demo track failed:', err);
      this.hud.showToast('示范曲启动失败，请重试', 'error');
    }
  }

  _applySongReport(report, title, coverUrl, subtitle) {
    this.activeReport = report;
    this.analyzer.setScanMeta(report);
    this.waveform.setReport(report);
    this.analysisCard.setReport(report, { title, subtitle, coverUrl });

    const bpmTxt = Number.isFinite(report.bpm) && report.bpm > 0 ? `${Math.round(report.bpm)} BPM` : 'LIVE';
    const moodTxt = report.moodLabel || '';
    this.hud.setTrackPill(title, moodTxt ? `${bpmTxt} · ${moodTxt}` : bpmTxt);

    if (this.prefs.autoMood && report.moodId && PALETTES[report.moodId]) {
      this.setPalette(report.moodId, false);
    }
  }

  async toggleMic() {
    if (this.sourceKind === 'mic') {
      this._stopMicStream();
      this.sourceKind = 'none';
      this.hud.setHasTrack(false);
      this.hud.setPlaying(false);
      this.hud.setTrackPill('待机呼吸态', `${String(this.engine.getStats().backend || 'WEBGL2').toUpperCase()} · ${TOTAL_PRESETS} 视界`);
      this.engine.setIdle(true);
      this.analysisCard.setReport(null);
      this.hud.showToast('已关闭实时麦克风');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.hud.showToast('当前环境不支持麦克风捕获（需 HTTPS 或 localhost）', 'error', 3600);
      return;
    }

    try {
      this.scanTicket++;
      this._stopDemoPlayer();
      this._revokeCoverUrl();
      this.hud.hideScanProgress();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.activeMicStream = stream;
      this.analyzer.connectStream(stream);

      this.sourceKind = 'mic';
      this.activeTitle = '实时麦克风';
      this.activeReport = null;

      this.hud.setHasTrack(true);
      this.hud.setLiveMic(true);
      this.hud.setPlaying(true);
      this.hud.setTrackPill('实时麦克风', 'LIVE INPUT');
      this.hud.setTime(0, 0, true);
      this.waveform.setLiveMode(true, 0);
      this.analysisCard.setLiveMic(true);
      this.engine.setIdle(false);
      this.hud.showToast('麦克风已连接 · 8 路声部实时响应中', 'accent');
    } catch (err) {
      console.error('[AURA] Mic access denied:', err);
      this.hud.showToast('未能获取麦克风权限', 'error');
    }
  }

  returnToWelcome() {
    if (this.sourceKind === 'none') return;
    this.scanTicket++;
    this.analyzer.pause();
    this._stopDemoPlayer();
    this._stopMicStream();
    this.hud.hideScanProgress();
    this.sourceKind = 'none';
    this.activeReport = null;
    this.hud.setHasTrack(false);
    this.hud.setPlaying(false);
    this.hud.setTime(0, 0, false);
    this.hud.setTrackPill('待机呼吸态', `${String(this.engine.getStats().backend || 'WEBGL2').toUpperCase()} · ${TOTAL_PRESETS} 视界`);
    this.waveform.reset();
    this.analysisCard.setReport(null);
    this.engine.setIdle(true);
  }

  async togglePlayPause() {
    if (this.sourceKind === 'none') {
      this.startDemoTrack(DEMO_TRACKS[0]?.id || 'nebula');
      return;
    }
    if (this.sourceKind === 'mic') {
      this.toggleMic();
      return;
    }
    if (this.analyzer.isPlaying()) {
      this.analyzer.pause();
      this.hud.setPlaying(false);
    } else {
      try {
        await this.analyzer.play();
        this.hud.setPlaying(true);
      } catch (err) {
        console.warn('[AURA] Play error:', err);
      }
    }
  }

  handleSeek(timeSec, evHit) {
    if (this.sourceKind === 'none' || this.sourceKind === 'mic') return;
    this.analyzer.seek(timeSec);
    this.waveform.setProgress(timeSec, this.analyzer.getDuration());
    this.analysisCard.setCurrentTime(timeSec);
    if (evHit) {
      const evType = (evHit.type || 'drop').toUpperCase();
      this.engine.triggerSectionEvent?.(evHit.type || 'drop');
      this.hud.showToast(`${evType} · ${evHit.label || '关键节点'} (${formatTime(timeSec)})`, 'accent', 1700);
    }
  }

  seekRelative(deltaSec) {
    if (this.sourceKind === 'none' || this.sourceKind === 'mic') return;
    const dur = this.analyzer.getDuration();
    if (dur <= 0) return;
    const next = Math.max(0, Math.min(dur - 0.1, this.analyzer.getCurrentTime() + deltaSec));
    this.handleSeek(next, null);
  }

  applyPreset(preset, announce = true) {
    if (!preset) return;
    this.prefs.archId = preset.archId;
    this.prefs.formationId = preset.formationId;
    this.prefs.paletteId = preset.paletteId;
    this.prefs.presetId = preset.id;
    if (preset.fxParams) {
      Object.assign(this.prefs, preset.fxParams);
    }
    savePrefs(this.prefs);

    if (typeof this.engine.applyPreset === 'function') {
      this.engine.applyPreset(preset);
    } else {
      this.engine.setMode(preset.archId);
      this.engine.setFormation?.(preset.formationId);
      this.engine.setPalette(preset.paletteId);
      if (preset.fxParams) this.engine.setParams(preset.fxParams);
    }

    const pal = PALETTES[preset.paletteId] || PALETTES.aurora;
    const form = FORMATIONS.find((f) => f.id === preset.formationId);

    this.hud.setActiveMode(preset.archId);
    this.hud.setFormationLabel(form?.name || preset.formationName || '');
    this.hud.applyPaletteCssVars(pal);
    this.waveform.setPalette(pal);
    this.analysisCard.setPalette(pal);
    this.inspector.setState(this.prefs);
    this.presetBrowser.setActivePreset(preset.id);

    if (announce) {
      this.hud.showToast(`${preset.name}`, 'accent', 1700);
    }
  }

  applyRandomPreset(filters = {}) {
    const preset = getRandomPreset?.(filters.archId, filters.paletteId)
      || PRESET_LIST[Math.floor(Math.random() * PRESET_LIST.length)];
    if (preset) this.applyPreset(preset, true);
  }

  setArchitecture(archId, announce = false) {
    const arch = ARCHITECTURES.find((a) => a.id === archId) || ARCHITECTURES[0];
    if (!arch) return;
    this.prefs.archId = arch.id;
    this.prefs.presetId = `${arch.id}__${this.prefs.formationId}__${this.prefs.paletteId}`;
    savePrefs(this.prefs);

    this.engine.setMode(arch.id);
    this.hud.setActiveMode(arch.id);
    this.presetBrowser.setActivePreset(this.prefs.presetId);
    if (announce) {
      this.hud.showToast(`${arch.index} · ${arch.name}`, 'accent', 1400);
    }
  }

  setFormation(formationId, announce = false) {
    const form = FORMATIONS.find((f) => f.id === formationId);
    if (!form) return;
    this.prefs.formationId = form.id;
    this.prefs.presetId = `${this.prefs.archId}__${form.id}__${this.prefs.paletteId}`;
    savePrefs(this.prefs);

    this.engine.setFormation?.(form.id);
    this.hud.setFormationLabel(form.name);
    this.inspector.setState({ formationId: form.id });
    this.presetBrowser.setActivePreset(this.prefs.presetId);
    if (announce) {
      this.hud.showToast(`形态 · ${form.name}`, 'accent', 1200);
    }
  }

  cycleFormation(dir = 1, announce = true) {
    if (FORMATIONS.length === 0) return;
    const curIdx = Math.max(0, FORMATIONS.findIndex((f) => f.id === this.prefs.formationId));
    const nextIdx = (curIdx + dir + FORMATIONS.length) % FORMATIONS.length;
    this.setFormation(FORMATIONS[nextIdx].id, announce);
  }

  setPalette(paletteId, manual = false) {
    const pal = PALETTES[paletteId];
    if (!pal) return;
    this.prefs.paletteId = pal.id;
    this.prefs.presetId = `${this.prefs.archId}__${this.prefs.formationId}__${pal.id}`;
    if (manual && this.prefs.autoMood) this.prefs.autoMood = false;
    savePrefs(this.prefs);

    this.engine.setPalette(pal.id);
    this.hud.applyPaletteCssVars(pal);
    this.waveform.setPalette(pal);
    this.analysisCard.setPalette(pal);
    this.inspector.setState({ paletteId: pal.id, autoMood: this.prefs.autoMood });
    this.presetBrowser.setActivePreset(this.prefs.presetId);
  }

  setCameraMode(mode, announce = false) {
    this.prefs.cameraMode = mode;
    savePrefs(this.prefs);
    this.engine.setCameraMode?.(mode);
    this.inspector.setState({ cameraMode: mode });
    if (announce) {
      const names = { orbit: '自动环绕', free: '自由拖拽', reactive: '鼓点震镜', fly: '穿梭飞跃' };
      this.hud.showToast(`镜头 · ${names[mode] || mode}`, 'default', 1200);
    }
  }

  resetCamera(announce = false) {
    this.orbitVelYaw = 0;
    this.orbitVelPitch = 0;
    this.engine.resetCamera?.();
    if (announce) this.hud.showToast('3D 视角已归位', 'default', 1100);
  }

  setAutoMood(enabled) {
    this.prefs.autoMood = Boolean(enabled);
    savePrefs(this.prefs);
    if (this.prefs.autoMood && this.activeReport?.moodId && PALETTES[this.activeReport.moodId]) {
      this.setPalette(this.activeReport.moodId, false);
    }
  }

  setAutoEvolve(enabled) {
    this.prefs.autoEvolve = Boolean(enabled);
    savePrefs(this.prefs);
    this.engine.setAutoEvolve?.(this.prefs.autoEvolve);
    this.inspector.setState({ autoEvolve: this.prefs.autoEvolve });
    this.presetBrowser.setAutoEvolve(this.prefs.autoEvolve);
  }

  toggleSpatialMode() {
    this.prefs.spatialAudio = !this.prefs.spatialAudio;
    savePrefs(this.prefs);
    this.analyzer.setSpatialMode?.(this.prefs.spatialAudio);
    this.hud.setSpatialMode(this.prefs.spatialAudio);
    this.hud.showToast(
      this.prefs.spatialAudio ? '已开启 3D 环绕声场增强' : '已关闭 3D 环绕声场（直通原声）',
      this.prefs.spatialAudio ? 'accent' : 'default',
      1700
    );
  }

  togglePresetBrowser(force) {
    this.presetBrowser.toggle(force);
    this.hud.setPresetsOpen(this.presetBrowser.isOpen);
  }

  updateParam(key, value) {
    this.prefs[key] = value;
    savePrefs(this.prefs);
    this.engine.setParams({ [key]: value });
  }

  resetParams() {
    this.prefs = {
      ...DEFAULT_PREFS,
      volume: this.prefs.volume,
      spatialAudio: this.prefs.spatialAudio,
    };
    savePrefs(this.prefs);
    this.engine.setParams({
      reactivity: this.prefs.reactivity,
      speed: this.prefs.speed,
      bloom: this.prefs.bloom,
      spatialDepth: this.prefs.spatialDepth,
      trails: this.prefs.trails,
      flowBlend: this.prefs.flowBlend,
      quality: this.prefs.quality,
      autoEvolve: this.prefs.autoEvolve,
    });
    this.setPalette(this.prefs.paletteId, false);
    this.setFormation(this.prefs.formationId, false);
    this.setCameraMode(this.prefs.cameraMode, false);
    this.inspector.setState(this.prefs);
    this.instrumentRadar.resetBoosts();
    this.hud.showToast('已恢复默认 3D 视觉参数');
  }

  setVolume(val) {
    this.prefs.volume = val;
    this.isMuted = val <= 0.001;
    this.analyzer.setVolume(val);
    this.analyzer.setMuted(this.isMuted);
    this.hud.setMuted(this.isMuted, val);
    savePrefs(this.prefs);
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    this.analyzer.setMuted(this.isMuted);
    this.hud.setMuted(this.isMuted, this.prefs.volume);
    this.hud.showToast(this.isMuted ? '已静音' : '已取消静音', 'default', 1200);
  }

  toggleDrawer(kind, force) {
    if (kind === 'analysis') {
      this.analysisOpen = typeof force === 'boolean' ? force : !this.analysisOpen;
      this.hud.setDrawerState('analysis', this.analysisOpen);
      document.body.classList.toggle('analysis-open', this.analysisOpen);
    } else if (kind === 'inspector') {
      this.inspectorOpen = typeof force === 'boolean' ? force : !this.inspectorOpen;
      this.hud.setDrawerState('inspector', this.inspectorOpen);
    }
  }

  toggleZenMode(force) {
    this.zenMode = typeof force === 'boolean' ? force : !this.zenMode;
    this.hud.setZenMode(this.zenMode);
  }

  async toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      this.hud.showToast('当前浏览器限制全屏切换', 'error', 2000);
    }
  }

  async captureSnapshot() {
    try {
      this.hud.triggerSnapshotFlash();
      const blob = await this.engine.capturePNG();
      if (!blob || blob.size === 0) throw new Error('Empty snapshot');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aura-sonic-${safeFileSlug(this.activeTitle)}-${timestampSlug()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.hud.showToast('高清 3D 视觉截图已保存', 'accent', 2000);
    } catch (err) {
      console.error('[AURA] Snapshot failed:', err);
      this.hud.showToast('截图导出失败', 'error');
    }
  }

  toggleRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      this.hud.showToast('当前浏览器不支持 WebM 视频录制', 'error', 3200);
      return;
    }

    try {
      const canvas = this.engine.getCanvas();
      if (!canvas || typeof canvas.captureStream !== 'function') {
        throw new Error('Canvas captureStream unavailable');
      }
      const videoStream = canvas.captureStream(30);
      const tracks = [...videoStream.getVideoTracks()];

      const audioStream = this.analyzer.getCaptureStream();
      if (audioStream) {
        const audioTracks = audioStream.getAudioTracks();
        if (audioTracks.length > 0) tracks.push(audioTracks[0]);
      }

      const combined = new MediaStream(tracks);
      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

      this.recordChunks = [];
      const recorder = new MediaRecorder(combined, mimeType ? { mimeType, videoBitsPerSecond: 4500000 } : undefined);
      this.mediaRecorder = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recordChunks.push(ev.data);
      };

      recorder.onstop = () => {
        this.engine.setRecordingActive?.(false);
        this.hud.setRecording(false);
        const blob = new Blob(this.recordChunks, { type: recorder.mimeType || 'video/webm' });
        this.recordChunks = [];
        this.mediaRecorder = null;

        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `aura-sonic-${safeFileSlug(this.activeTitle)}-${timestampSlug()}.webm`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 6000);
          this.hud.showToast('WebM 视频录制完成并已下载', 'accent', 2800);
        }
      };

      recorder.onerror = (ev) => {
        console.error('[AURA] MediaRecorder error:', ev);
        this.engine.setRecordingActive?.(false);
        this.hud.setRecording(false);
        this.hud.showToast('录制过程中出现错误', 'error');
      };

      recorder.start(250);
      this.hud.setRecording(true);
      this.hud.showToast('开始录制 WebM 视频，再次点击停止导出', 'accent', 2400);
    } catch (err) {
      console.error('[AURA] Failed to start recording:', err);
      this.engine.setRecordingActive?.(false);
      this.hud.setRecording(false);
      this.hud.showToast('无法启动视频录制，请检查浏览器支持', 'error', 3200);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  try {
    window.__AURA_APP__ = new AuraSonicApp();
  } catch (err) {
    console.error('[AURA] Fatal initialization error:', err);
  }
});
