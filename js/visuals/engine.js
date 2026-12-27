// AURA // SONIC V2 (曜声 · 3D 环绕声景版) — Core Real-Time 3D Rendering Engine
// Manages 6 true-3D WebGL2 + Canvas2D architectures × 8 formations × 12 palettes (576 effects),
// 3D orbit/reactive/fly camera with smooth inertia, 8-channel instrument decomposition + boost,
// dynamic Intel HD 620 DPR scaling with background-tab spike protection, Flow texture loading,
// smooth 0.45s mode crossfade dissolves, and zero-overhead snapshot/WebM recording compositing.

import { PALETTES, ARCHITECTURES, FORMATIONS, clonePaletteRgb, lerpPaletteRgbInto } from './palettes.js';
import { TOTAL_PRESETS, getPresetById, getPresetByCombo, getRandomPreset } from './preset-matrix.js';
import { createCathedral3D } from './cathedral-3d.js';
import { createNebulaSphere3D } from './nebula-sphere-3d.js';
import { createCyberTunnel3D } from './cyber-tunnel-3d.js';
import { createPrismLotus3D } from './prism-lotus-3d.js';
import { createInkPavilion3D } from './ink-pavilion-3d.js';
import { createParticleGalaxy3D } from './particle-galaxy-3d.js';
import { createLuminousBloom } from './luminous-bloom.js';

const FULLSCREEN_VERT_SRC = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  vec2 pos;
  if (gl_VertexID == 0) pos = vec2(-1.0, -1.0);
  else if (gl_VertexID == 1) pos = vec2(3.0, -1.0);
  else pos = vec2(-1.0, 3.0);
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

const INST_KEYS = ['kick', 'subBass', 'snare', 'hihat', 'vocal', 'guitarKeys', 'synthPad', 'fxRiser'];

function compileShader(gl, type, src, label = 'Shader') {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    console.error(`[AURA VisualEngine] ${label} compile error:\n${info}`);
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createFullscreenProgram(gl, fragSrc, label = 'Program') {
  const vert = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERT_SRC, `${label}:vert`);
  if (!vert) return null;
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc, `${label}:frag`);
  if (!frag) {
    gl.deleteShader(vert);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Unknown program link error';
    console.error(`[AURA VisualEngine] ${label} link error:\n${info}`);
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function getUniforms(gl, program, names) {
  const map = {};
  for (let i = 0; i < names.length; i++) {
    map[names[i]] = gl.getUniformLocation(program, names[i]);
  }
  return map;
}

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function createIdleFeatures(time) {
  const spec = new Float32Array(128);
  const wave = new Float32Array(256);
  const b1 = 0.5 + 0.5 * Math.sin(time * 0.55);
  const b2 = 0.5 + 0.5 * Math.sin(time * 0.31 + 1.4);
  for (let i = 0; i < 128; i++) {
    const x = i / 127;
    spec[i] = Math.max(0.02, (0.14 * Math.exp(-x * 2.4) * (0.65 + 0.35 * b1))
      + 0.06 * Math.sin(x * 12 - time * 1.1) * Math.exp(-x * 1.5)
      + 0.025 * (0.5 + 0.5 * Math.sin(x * 28 + time * 1.8)));
  }
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    wave[i] = (Math.sin(x * Math.PI * 4 + time * 1.2) * 0.10
      + Math.sin(x * Math.PI * 9 - time * 0.7) * 0.04) * (0.4 + 0.6 * b2);
  }
  const slowPulse = Math.pow(Math.max(0, Math.sin(time * 0.78)), 10);
  const kickWave = Math.pow(Math.max(0, Math.sin(time * 1.15)), 12);
  const snareWave = Math.pow(Math.max(0, Math.sin(time * 0.57 + 1.8)), 14);
  return {
    active: false,
    time,
    duration: 0,
    subBass: 0.18 + b1 * 0.14,
    bass: 0.14 + b2 * 0.12,
    lowMid: 0.12 + 0.07 * Math.sin(time * 0.43 + 0.8),
    mid: 0.14 + 0.09 * Math.sin(time * 0.62 + 2.1),
    highMid: 0.09 + 0.06 * Math.sin(time * 0.85),
    high: 0.08 + 0.06 * Math.sin(time * 1.13 + 0.5),
    energy: 0.16 + b1 * 0.1,
    peak: 0.14 + slowPulse * 0.25,
    centroid: 0.44 + 0.12 * Math.sin(time * 0.27),
    stereoBalance: 0.15 * Math.sin(time * 0.21),
    stereoWidth: 0.45,
    stereoPan: 0.15 * Math.sin(time * 0.21),
    flux: slowPulse * 0.2,
    beat: kickWave > 0.9,
    beatPulse: kickWave * 0.5,
    beatPhase: (time * 0.25) % 1,
    bpm: 0,
    spectrum: spec,
    waveform: wave,
    instruments: {
      kick: kickWave * 0.55,
      subBass: 0.2 + b1 * 0.18,
      snare: snareWave * 0.42,
      hihat: 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(time * 2.1)),
      vocal: 0.14 + 0.14 * b2,
      guitarKeys: 0.12 + 0.12 * (0.5 + 0.5 * Math.cos(time * 0.72)),
      synthPad: 0.28 + 0.18 * b1,
      fxRiser: 0.04 + 0.08 * Math.pow(Math.max(0, Math.sin(time * 0.22)), 6),
    },
    instrumentHits: {
      kick: kickWave * 0.48,
      snare: snareWave * 0.36,
      hihat: 0.1 * (0.5 + 0.5 * Math.sin(time * 3.1)),
      fx: 0.08 * Math.pow(Math.max(0, Math.sin(time * 0.22)), 8),
    },
    dominantInstrument: 'synthPad',
    sectionEnergy: 0.22,
  };
}

export class VisualEngine {
  /**
   * @param {HTMLElement} containerEl
   */
  constructor(containerEl) {
    if (!containerEl) {
      throw new Error('VisualEngine requires a valid container element.');
    }
    this.container = containerEl;

    const cs = window.getComputedStyle(containerEl);
    if (cs.position === 'static') {
      containerEl.style.position = 'relative';
    }

    this.glCanvas = document.createElement('canvas');
    this.glCanvas.className = 'aura-canvas aura-canvas-gl';
    this.glCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';

    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.className = 'aura-canvas aura-canvas-2d';
    this.overlayCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';

    this.fadeCanvas = document.createElement('canvas');
    this.fadeCanvas.className = 'aura-canvas aura-canvas-fade';
    this.fadeCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;opacity:0;';

    this.container.appendChild(this.glCanvas);
    this.container.appendChild(this.overlayCanvas);
    this.container.appendChild(this.fadeCanvas);

    this.ctx2d = this.overlayCanvas.getContext('2d');
    this.fadeCtx = this.fadeCanvas.getContext('2d');

    this.recordCanvas = null;
    this.recordCtx = null;
    this.compositeForRecording = false;

    this.running = false;
    this.rafId = 0;
    this.getFeaturesFn = null;
    this.isIdle = true;
    this.destroyed = false;

    // Active V2 visual combo state
    this.modeId = ARCHITECTURES[1].id; // default: nebulaSphere (instant 3D surround impact!)
    this.formationId = FORMATIONS[0].id;
    this.formationIdx = 0;
    this.paletteId = PALETTES.aurora.id;
    this.currentPalette = clonePaletteRgb(PALETTES.aurora);
    this.targetPalette = PALETTES.aurora;
    this.presetId = getPresetByCombo(this.modeId, this.formationId, this.paletteId).id;

    this.params = {
      reactivity: 1.0,
      speed: 1.0,
      bloom: 0.78,
      trails: 0.62,
      quality: 'auto',      // 'auto' | 'eco' | 'high'
      flowBlend: 0.55,      // 0..1 ink marbling texture blend
      showBackdrop: true,
      cameraShake: 0.65,    // 0..1.5
      spatialDepth: 1.0,    // 0.4..1.5
      particleDensity: 1.0, // 0.5..1.2
      autoEvolve: false,
    };

    // 3D Orbit Camera State (smooth inertia + reactive punch)
    this._camera = {
      yaw: 0.0,
      pitch: 0.14,
      zoom: 1.0,
      targetYaw: 0.0,
      targetPitch: 0.14,
      targetZoom: 1.0,
      yawVel: 0,
      pitchVel: 0,
      mode: 'orbit', // 'orbit' | 'free' | 'reactive' | 'fly'
      shakeX: 0,
      shakeY: 0,
      flyZ: 0,
      fov: 60,
      depth: 1.0,
    };

    // Section / Drop Event Flash
    this._eventFlash = 0;
    this._eventType = 'none';

    // Optional per-instrument user boost multipliers (default 1.0)
    this._instBoost = {};
    for (let i = 0; i < INST_KEYS.length; i++) this._instBoost[INST_KEYS[i]] = 1.0;

    // Dimensions & Dynamic DPR tuning
    this.cssWidth = Math.max(1, containerEl.clientWidth || window.innerWidth);
    this.cssHeight = Math.max(1, containerEl.clientHeight || window.innerHeight);
    this.nativeDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.dpr = this._initialDpr();
    this.width = Math.round(this.cssWidth * this.dpr);
    this.height = Math.round(this.cssHeight * this.dpr);

    this.fps = 60;
    this._frameCount = 0;
    this._fpsTimer = performance.now();
    this._emaDt = 1 / 60;
    this._dprAdjustCooldown = 0;
    this._lastNow = performance.now();
    this._animTime = 0;

    this._fadeAlpha = 0;
    this._fadeDuration = 0.45;
    this._fadeElapsed = 1;

    // Smoothed V2 audio features (including 8 instruments + 4 hits)
    this._smooth = {
      subBass: 0.12, bass: 0.12, lowMid: 0.1, mid: 0.1, highMid: 0.08, high: 0.06,
      energy: 0.12, peak: 0.1, centroid: 0.4, stereoBalance: 0, stereoWidth: 0.3,
      stereoPan: 0, flux: 0, beat: false, beatPulse: 0, beatPhase: 0, bpm: 0,
      sectionEnergy: 0.15, dominantInstrument: 'synthPad',
      spectrum: new Float32Array(128),
      spectrumPeak: new Float32Array(128),
      waveform: new Float32Array(256),
      instruments: {
        kick: 0, subBass: 0.1, snare: 0, hihat: 0,
        vocal: 0.1, guitarKeys: 0.1, synthPad: 0.15, fxRiser: 0,
      },
      instrumentHits: {
        kick: 0, snare: 0, hihat: 0, fx: 0,
      },
    };
    this._audioTexData = new Uint8Array(128 * 2 * 4);

    // Flow textures
    this.flowImages = { hero: null, ink: null, cover: null };
    this.hasInkTex = false;
    this.inkTex = null;
    this.audioTex = null;

    this.gl = null;
    this.backend = 'canvas2d';
    this.quadVao = null;
    this.renderers = {};
    this._initGL();
    this._initRenderers();
    this._applySize();

    this._onContextLost = (e) => {
      e.preventDefault();
      console.warn('[AURA VisualEngine] WebGL2 context lost — falling back to Canvas2D.');
      this.backend = 'canvas2d';
      this.gl = null;
      this.glCanvas.style.opacity = '0';
      if (this.renderers.bloom) {
        this.renderers.bloom.init(null, this.ctx2d, null);
      }
      if (!this.renderers.particleGalaxy) {
        const pg = createParticleGalaxy3D();
        if (pg.init(null, this.ctx2d, null)) this.renderers.particleGalaxy = pg;
      }
      this.modeId = this.renderers.particleGalaxy ? 'particleGalaxy' : 'bloom';
      this._syncLayerVisibility();
    };
    this._onContextRestored = () => {
      this._initGL();
      this._initRenderers();
      this._applySize();
      if (this.flowImages.ink) this._uploadInkTexture(this.flowImages.ink);
      this._syncLayerVisibility();
    };
    this.glCanvas.addEventListener('webglcontextlost', this._onContextLost, false);
    this.glCanvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this._resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this._handleResize());
      this._resizeObserver.observe(this.container);
    }
    this._onWindowResize = () => this._handleResize();
    window.addEventListener('resize', this._onWindowResize);

    this._syncLayerVisibility();
  }

  _initialDpr() {
    if (this.params.quality === 'eco') return 0.75;
    if (this.params.quality === 'high') return Math.min(this.nativeDpr, 2.0);
    return Math.min(Math.max(0.75, this.nativeDpr), 1.25);
  }

  _qualityValue() {
    if (this.params.quality === 'eco') return 0.0;
    if (this.params.quality === 'high') return 1.0;
    return this.dpr <= 0.9 ? 0.25 : 0.65;
  }

  _initGL() {
    let gl = null;
    try {
      gl = this.glCanvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch (_err) {
      gl = null;
    }

    if (!gl) {
      this.gl = null;
      this.backend = 'canvas2d';
      this.glCanvas.style.opacity = '0';
      return;
    }

    this.gl = gl;
    this.backend = 'webgl2';
    this.quadVao = gl.createVertexArray();

    this.audioTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.audioTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, this._audioTexData);

    this.inkTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.inkTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([10, 14, 22, 255, 22, 26, 36, 255, 18, 20, 28, 255, 12, 16, 24, 255])
    );
    this.hasInkTex = false;
  }

  _initRenderers() {
    Object.values(this.renderers).forEach((r) => r && r.dispose && r.dispose());

    const helpers = this.gl ? {
      createFullscreenProgram,
      getUniforms,
      quadVao: this.quadVao,
    } : null;

    const factories = {
      cathedral3d: createCathedral3D,
      nebulaSphere: createNebulaSphere3D,
      cyberTunnel: createCyberTunnel3D,
      prismLotus: createPrismLotus3D,
      inkPavilion: createInkPavilion3D,
      particleGalaxy: createParticleGalaxy3D,
      bloom: createLuminousBloom,
    };

    this.renderers = {};
    for (const [id, factory] of Object.entries(factories)) {
      const inst = factory();
      if (inst.usesWebGL && !this.gl) continue;
      const ok = inst.init(this.gl, this.ctx2d, helpers);
      if (ok !== false) {
        this.renderers[id] = inst;
      } else {
        console.warn(`[AURA VisualEngine] Renderer "${id}" failed init; fallback available.`);
      }
    }

    if (!this.renderers[this.modeId]) {
      this.modeId = this.renderers.particleGalaxy ? 'particleGalaxy' : 'bloom';
    }
  }

  _activeRenderer() {
    return this.renderers[this.modeId] || this.renderers.particleGalaxy || this.renderers.bloom || null;
  }

  _syncLayerVisibility() {
    const active = this._activeRenderer();
    if (!active) return;
    if (active.usesWebGL && this.gl) {
      this.glCanvas.style.opacity = '1';
      this.overlayCanvas.style.opacity = active.usesOverlay2D ? '1' : '0';
      if (!active.usesOverlay2D && this.ctx2d) {
        this.ctx2d.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      }
    } else {
      this.glCanvas.style.opacity = '0';
      this.overlayCanvas.style.opacity = '1';
    }
  }

  _handleResize() {
    if (this.destroyed) return;
    this.cssWidth = Math.max(1, this.container.clientWidth || window.innerWidth);
    this.cssHeight = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.nativeDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    if (this.params.quality === 'eco') this.dpr = 0.75;
    else if (this.params.quality === 'high') this.dpr = Math.min(this.nativeDpr, 2.0);
    else this.dpr = Math.max(0.75, Math.min(this.dpr, 1.5));
    this._applySize();
  }

  _applySize() {
    this.width = Math.max(1, Math.round(this.cssWidth * this.dpr));
    this.height = Math.max(1, Math.round(this.cssHeight * this.dpr));

    if (this.glCanvas.width !== this.width || this.glCanvas.height !== this.height) {
      this.glCanvas.width = this.width;
      this.glCanvas.height = this.height;
    }
    if (this.overlayCanvas.width !== this.width || this.overlayCanvas.height !== this.height) {
      this.overlayCanvas.width = this.width;
      this.overlayCanvas.height = this.height;
    }
    if (this.fadeCanvas.width !== this.width || this.fadeCanvas.height !== this.height) {
      this.fadeCanvas.width = this.width;
      this.fadeCanvas.height = this.height;
    }
    if (this.gl) this.gl.viewport(0, 0, this.width, this.height);

    Object.values(this.renderers).forEach((r) => {
      if (r && r.resize) r.resize(this.width, this.height, this.dpr);
    });
  }

  _captureFadeSnapshot() {
    if (!this.fadeCtx) return;
    this._compositeInto(this.fadeCtx, this.fadeCanvas.width, this.fadeCanvas.height);
    this._fadeElapsed = 0;
    this._fadeAlpha = 1;
    this.fadeCanvas.style.opacity = '1';
  }

  _compositeInto(ctx, targetW, targetH) {
    const bg = this.currentPalette.bg;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${Math.round(bg[0] * 255)}, ${Math.round(bg[1] * 255)}, ${Math.round(bg[2] * 255)})`;
    ctx.fillRect(0, 0, targetW, targetH);

    const active = this._activeRenderer();
    if (active && active.usesWebGL && this.gl && this.glCanvas.width > 0 && this.glCanvas.height > 0) {
      ctx.drawImage(this.glCanvas, 0, 0, targetW, targetH);
    }
    if (active && active.usesOverlay2D && this.overlayCanvas.width > 0 && this.overlayCanvas.height > 0) {
      ctx.drawImage(this.overlayCanvas, 0, 0, targetW, targetH);
    }
    ctx.restore();
  }

  _uploadInkTexture(img) {
    if (!this.gl || !this.inkTex || !img) return;
    const gl = this.gl;
    try {
      gl.bindTexture(gl.TEXTURE_2D, this.inkTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.hasInkTex = true;
    } catch (err) {
      console.warn('[AURA VisualEngine] Unable to upload ink texture:', err);
      this.hasInkTex = false;
    }
  }

  _updateSmoothedFeatures(raw, dt) {
    const s = this._smooth;
    const attack = 1 - Math.exp(-dt * 24);
    const decay = 1 - Math.exp(-dt * 6.5);
    const slow = 1 - Math.exp(-dt * 5.0);

    const smoothScalar = (key, target) => {
      const k = target > s[key] ? attack : decay;
      s[key] += (target - s[key]) * k;
    };

    smoothScalar('subBass', clamp01(raw.subBass || 0));
    smoothScalar('bass', clamp01(raw.bass || 0));
    smoothScalar('lowMid', clamp01(raw.lowMid || 0));
    smoothScalar('mid', clamp01(raw.mid || 0));
    smoothScalar('highMid', clamp01(raw.highMid || 0));
    smoothScalar('high', clamp01(raw.high || 0));
    smoothScalar('energy', clamp01(raw.energy || 0));
    smoothScalar('peak', clamp01(raw.peak || 0));
    smoothScalar('flux', clamp01(raw.flux || 0));
    smoothScalar('beatPulse', clamp01(raw.beatPulse || 0));
    s.centroid += (clamp01(raw.centroid || 0) - s.centroid) * slow;
    s.stereoBalance += (Math.max(-1, Math.min(1, raw.stereoBalance || 0)) - s.stereoBalance) * slow;
    s.stereoWidth += (clamp01(raw.stereoWidth || 0) - s.stereoWidth) * slow;
    s.stereoPan += (Math.max(-1, Math.min(1, raw.stereoPan ?? raw.stereoBalance ?? 0)) - s.stereoPan) * slow;
    s.sectionEnergy += (clamp01(raw.sectionEnergy ?? raw.energy ?? 0) - s.sectionEnergy) * (1 - Math.exp(-dt * 2.5));
    s.beat = !!raw.beat;
    s.beatPhase = raw.beatPhase || 0;
    s.bpm = raw.bpm || 0;

    // 8-channel instrument smoothing with optional user boost multipliers & V1 fallback synthesis
    const ri = raw.instruments;
    const outI = s.instruments;
    let maxVal = -1;
    let dom = raw.dominantInstrument || 'synthPad';
    for (let i = 0; i < INST_KEYS.length; i++) {
      const k = INST_KEYS[i];
      let target = 0;
      if (ri && typeof ri[k] === 'number') {
        target = ri[k];
      } else {
        // Synthesize sensible estimates if V1 frame lacks .instruments
        if (k === 'kick') target = s.beatPulse * 0.9;
        else if (k === 'subBass') target = s.subBass;
        else if (k === 'snare') target = Math.min(1, s.peak * s.mid * 1.4);
        else if (k === 'hihat') target = s.high;
        else if (k === 'vocal') target = s.mid;
        else if (k === 'guitarKeys') target = s.lowMid * 0.7 + s.mid * 0.3;
        else if (k === 'synthPad') target = s.energy * 0.8 + s.stereoWidth * 0.2;
        else if (k === 'fxRiser') target = s.flux * s.highMid;
      }
      target = clamp01(target * (this._instBoost[k] ?? 1.0));
      const rate = target > outI[k] ? attack : decay;
      outI[k] += (target - outI[k]) * rate;
      if (outI[k] > maxVal) { maxVal = outI[k]; dom = k; }
    }
    s.dominantInstrument = dom;

    // 4 fast-decaying hits
    const rh = raw.instrumentHits;
    const outH = s.instrumentHits;
    const hitDecay = 1 - Math.exp(-dt * 9.5);
    const hitKeys = ['kick', 'snare', 'hihat', 'fx'];
    for (let i = 0; i < hitKeys.length; i++) {
      const k = hitKeys[i];
      const boostKey = k === 'fx' ? 'fxRiser' : k;
      const t = clamp01((rh && typeof rh[k] === 'number' ? rh[k] : (k === 'kick' ? s.beatPulse : outI[boostKey] * 0.7)) * (this._instBoost[boostKey] ?? 1.0));
      outH[k] = t > outH[k] ? t : outH[k] + (t - outH[k]) * hitDecay;
    }

    // Smooth 128-bin spectrum + upload packed audio texture
    const inSpec = raw.spectrum;
    const specOut = s.spectrum;
    const peakOut = s.spectrumPeak;
    const specAtk = 1 - Math.exp(-dt * 24);
    const specDec = 1 - Math.exp(-dt * 7.5);
    const peakDec = 1 - Math.exp(-dt * 1.9);
    const data = this._audioTexData;

    for (let i = 0; i < 128; i++) {
      const val = inSpec ? clamp01(inSpec[i] || 0) : 0;
      specOut[i] += (val - specOut[i]) * (val > specOut[i] ? specAtk : specDec);
      if (val > peakOut[i]) peakOut[i] = val;
      else peakOut[i] += (val - peakOut[i]) * peakDec;
      const idx = i * 4;
      data[idx] = Math.round(specOut[i] * 255);
      data[idx + 1] = Math.round(peakOut[i] * 255);
      data[idx + 2] = Math.round(s.energy * 255);
      data[idx + 3] = 255;
    }

    const inWave = raw.waveform;
    const waveOut = s.waveform;
    const wLerp = 1 - Math.exp(-dt * 30);
    for (let i = 0; i < 256; i++) {
      const wv = inWave ? Math.max(-1, Math.min(1, inWave[i] || 0)) : 0;
      waveOut[i] += (wv - waveOut[i]) * wLerp;
    }
    const rowOff = 128 * 4;
    for (let i = 0; i < 128; i++) {
      const w0 = Math.max(-1, Math.min(1, waveOut[i * 2]));
      const w1 = Math.max(-1, Math.min(1, waveOut[i * 2 + 1]));
      const idx = rowOff + i * 4;
      data[idx] = Math.round((w0 * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((w1 * 0.5 + 0.5) * 255);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }

    if (this.gl && this.audioTex) {
      this.gl.bindTexture(this.gl.TEXTURE_2D, this.audioTex);
      this.gl.texSubImage2D(
        this.gl.TEXTURE_2D, 0, 0, 0, 128, 2,
        this.gl.RGBA, this.gl.UNSIGNED_BYTE, data
      );
    }
  }

  _updateCamera(dt) {
    const c = this._camera;
    const inst = this._smooth.instruments;
    const hits = this._smooth.instrumentHits;
    const speed = 0.35 + this.params.speed * 0.65;

    c.depth = Math.max(0.4, Math.min(1.5, this.params.spatialDepth));
    c.flyZ += dt * (1.25 + this._smooth.energy * 2.1 + inst.fxRiser * 2.8) * speed * (c.mode === 'fly' ? 1.85 : 1.0);

    if (c.mode === 'orbit') {
      c.targetYaw += dt * 0.14 * speed;
      c.targetPitch = 0.12 + Math.sin(this._animTime * 0.22) * 0.14;
    } else if (c.mode === 'reactive') {
      c.targetYaw += dt * (0.08 + inst.vocal * 0.25) * speed;
      c.targetPitch = Math.sin(this._animTime * 0.45) * 0.22 + this._smooth.stereoPan * 0.16;
      c.targetZoom = 0.96 + hits.kick * 0.14 + inst.fxRiser * 0.16;
    } else if (c.mode === 'fly') {
      c.targetYaw = Math.sin(this._animTime * 0.35) * 0.35;
      c.targetPitch = Math.cos(this._animTime * 0.28) * 0.18;
    }

    // Apply residual drag inertia smoothly
    if (Math.abs(c.yawVel) > 0.0001 || Math.abs(c.pitchVel) > 0.0001) {
      c.targetYaw += c.yawVel * dt;
      c.targetPitch = Math.max(-0.85, Math.min(0.85, c.targetPitch + c.pitchVel * dt));
      const damp = Math.exp(-dt * 4.5);
      c.yawVel *= damp;
      c.pitchVel *= damp;
    }

    const follow = 1 - Math.exp(-dt * 6.5);
    c.yaw += (c.targetYaw - c.yaw) * follow;
    c.pitch += (c.targetPitch - c.pitch) * follow;
    c.zoom += (c.targetZoom - c.zoom) * follow;

    // Kick micro-shake & event punch
    const shakeAmp = (hits.kick * 5.5 + hits.snare * 3.0 + this._eventFlash * 7.5)
      * this.params.cameraShake * (c.mode === 'reactive' ? 1.5 : 0.75);
    c.shakeX = Math.sin(this._animTime * 47.0) * shakeAmp;
    c.shakeY = Math.cos(this._animTime * 53.0) * shakeAmp * 0.7;
    c.fov = 60 + inst.fxRiser * 20 + this._eventFlash * 10;
  }

  _updateDynamicDpr(rawDt, now) {
    if (this.params.quality !== 'auto') return;
    if (rawDt > 0.25 || document.hidden) return;
    this._emaDt = this._emaDt * 0.92 + Math.min(0.1, rawDt) * 0.08;
    const emaFps = 1 / Math.max(0.001, this._emaDt);

    if (now < this._dprAdjustCooldown) return;
    if (emaFps < 46 && this.dpr > 0.75) {
      this.dpr = Math.max(0.75, Math.round((this.dpr - 0.125) * 1000) / 1000);
      this._applySize();
      this._dprAdjustCooldown = now + 1800;
    } else if (emaFps > 57 && this.dpr < Math.min(1.5, this.nativeDpr)) {
      this.dpr = Math.min(1.5, this.nativeDpr, Math.round((this.dpr + 0.125) * 1000) / 1000);
      this._applySize();
      this._dprAdjustCooldown = now + 3200;
    }
  }

  _renderOneFrame(dt) {
    const speedFactor = (0.35 + this.params.speed * 0.65) * (this.isIdle ? 0.62 : 1.0);
    this._animTime += dt * speedFactor;

    const palLerp = 1 - Math.exp(-dt * 3.8);
    lerpPaletteRgbInto(this.currentPalette, this.targetPalette, palLerp);

    if (this._eventFlash > 0.001) {
      this._eventFlash *= Math.exp(-dt * 2.8);
      if (this._eventFlash < 0.005) this._eventFlash = 0;
    }

    let raw = null;
    if (this.getFeaturesFn) {
      try { raw = this.getFeaturesFn(); } catch (_err) { raw = null; }
    }
    const useIdle = this.isIdle || !raw || !raw.active;
    const frame = useIdle ? createIdleFeatures(this._animTime) : raw;
    this._updateSmoothedFeatures(frame, dt);
    this._updateCamera(dt);

    const active = this._activeRenderer();
    if (active) {
      active.render({
        time: this._animTime,
        dt,
        width: this.width,
        height: this.height,
        cssWidth: this.cssWidth,
        cssHeight: this.cssHeight,
        dpr: this.dpr,
        f: this._smooth,
        palette: this.currentPalette,
        params: this.params,
        qualityValue: this._qualityValue(),
        isIdle: useIdle,
        audioTex: this.audioTex,
        inkTex: this.inkTex,
        hasInkTex: this.hasInkTex,
        camera: this._camera,
        formationId: this.formationId,
        formationIdx: this.formationIdx,
        eventFlash: this._eventFlash,
        eventType: this._eventType,
      });
    }

    if (this._fadeAlpha > 0.001) {
      this._fadeElapsed += Math.min(dt, 0.12);
      const p = Math.min(1, this._fadeElapsed / this._fadeDuration);
      this._fadeAlpha = Math.pow(1 - p, 2.2);
      this.fadeCanvas.style.opacity = this._fadeAlpha.toFixed(3);
      if (this._fadeAlpha <= 0.005) {
        this._fadeAlpha = 0;
        this.fadeCanvas.style.opacity = '0';
      }
    }

    if (this.compositeForRecording && this.recordCtx) {
      this._compositeInto(this.recordCtx, this.recordCanvas.width, this.recordCanvas.height);
    }
  }

  _tick = (now) => {
    if (!this.running || this.destroyed) return;
    this.rafId = requestAnimationFrame(this._tick);
    const rawDt = Math.max(0.001, (now - this._lastNow) / 1000);
    this._lastNow = now;
    const dt = Math.min(0.05, rawDt);

    this._renderOneFrame(dt);
    this._updateDynamicDpr(rawDt, now);

    this._frameCount++;
    if (now - this._fpsTimer >= 500) {
      this.fps = Math.round((this._frameCount * 1000) / Math.max(1, now - this._fpsTimer));
      this._frameCount = 0;
      this._fpsTimer = now;
    }
  };

  // --- Public API (V1 + V2 complete contract) ---

  start(getFeaturesFn) {
    if (typeof getFeaturesFn === 'function') this.getFeaturesFn = getFeaturesFn;
    if (this.running || this.destroyed) return;
    this.running = true;
    this._lastNow = performance.now();
    this._fpsTimer = this._lastNow;
    this._frameCount = 0;
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  setMode(modeId) {
    const resolved = this.renderers[modeId]
      ? modeId
      : (this.renderers.nebulaSphere ? 'nebulaSphere' : (this.renderers.particleGalaxy ? 'particleGalaxy' : 'bloom'));
    if (resolved === this.modeId) return;
    this._captureFadeSnapshot();
    this.modeId = resolved;
    this.presetId = getPresetByCombo(this.modeId, this.formationId, this.paletteId).id;
    this._syncLayerVisibility();
    if (!this.running) this._renderOneFrame(1 / 60);
  }

  setFormation(formationId) {
    let idx = FORMATIONS.findIndex((f) => f.id === formationId);
    if (idx === -1) {
      if (formationId === 'next') idx = (this.formationIdx + 1) % FORMATIONS.length;
      else if (formationId === 'prev') idx = (this.formationIdx - 1 + FORMATIONS.length) % FORMATIONS.length;
      else if (typeof formationId === 'number') idx = ((formationId % FORMATIONS.length) + FORMATIONS.length) % FORMATIONS.length;
      else return;
    }
    this.formationIdx = idx;
    this.formationId = FORMATIONS[idx].id;
    this.presetId = getPresetByCombo(this.modeId, this.formationId, this.paletteId).id;
  }

  setPalette(paletteId) {
    const pal = PALETTES[paletteId];
    if (!pal) return;
    this.paletteId = pal.id;
    this.targetPalette = pal;
    this.presetId = getPresetByCombo(this.modeId, this.formationId, this.paletteId).id;
  }

  applyPreset(presetOrId) {
    const preset = typeof presetOrId === 'string' ? getPresetById(presetOrId) : presetOrId;
    if (!preset) return null;
    if (preset.archId && preset.archId !== this.modeId) {
      this.setMode(preset.archId);
    }
    if (preset.formationId) {
      this.setFormation(preset.formationId);
    }
    if (preset.paletteId) {
      this.setPalette(preset.paletteId);
    }
    if (preset.fxParams) {
      this.setParams(preset.fxParams);
    }
    this.presetId = preset.id || getPresetByCombo(this.modeId, this.formationId, this.paletteId).id;
    this._eventFlash = Math.max(this._eventFlash, 0.35);
    return preset;
  }

  setCameraMode(mode) {
    const valid = ['orbit', 'free', 'reactive', 'fly'];
    if (valid.includes(mode)) {
      this._camera.mode = mode;
    }
  }

  setCameraOrbit(yaw, pitch, zoom) {
    if (typeof yaw === 'number' && Number.isFinite(yaw)) this._camera.targetYaw = yaw;
    if (typeof pitch === 'number' && Number.isFinite(pitch)) this._camera.targetPitch = Math.max(-0.85, Math.min(0.85, pitch));
    if (typeof zoom === 'number' && Number.isFinite(zoom)) this._camera.targetZoom = Math.max(0.55, Math.min(2.2, zoom));
  }

  nudgeCamera(dYaw = 0, dPitch = 0, dZoom = 0) {
    this._camera.targetYaw += dYaw;
    this._camera.targetPitch = Math.max(-0.85, Math.min(0.85, this._camera.targetPitch + dPitch));
    this._camera.targetZoom = Math.max(0.55, Math.min(2.2, this._camera.targetZoom + dZoom));
    this._camera.yawVel = dYaw * 6;
    this._camera.pitchVel = dPitch * 6;
  }

  resetCamera() {
    this._camera.targetYaw = 0;
    this._camera.targetPitch = 0.14;
    this._camera.targetZoom = 1.0;
    this._camera.yawVel = 0;
    this._camera.pitchVel = 0;
  }

  getCameraState() {
    return {
      yaw: this._camera.yaw,
      pitch: this._camera.pitch,
      zoom: this._camera.zoom,
      mode: this._camera.mode,
    };
  }

  setAutoEvolve(enabled) {
    this.params.autoEvolve = !!enabled;
  }

  triggerSectionEvent(eventType = 'drop') {
    this._eventType = eventType;
    this._eventFlash = eventType === 'drop' || eventType === 'impact' ? 0.95 : (eventType === 'riser' ? 0.65 : 0.42);
    if (!this.params.autoEvolve) return null;

    if (eventType === 'drop') {
      const next = getRandomPreset(null, null);
      return this.applyPreset(next);
    }
    if (eventType === 'break' || eventType === 'riser') {
      this.setFormation('next');
      return getPresetByCombo(this.modeId, this.formationId, this.paletteId);
    }
    return null;
  }

  setInstrumentBoost(instId, value = 1.0) {
    if (!Object.prototype.hasOwnProperty.call(this._instBoost, instId)) return;
    this._instBoost[instId] = Math.max(0.0, Math.min(2.5, Number(value)));
  }

  getCurrentPresetInfo() {
    return {
      archId: this.modeId,
      formationId: this.formationId,
      paletteId: this.paletteId,
      presetId: this.presetId,
      totalPresets: TOTAL_PRESETS,
    };
  }

  setParams(partial) {
    if (!partial || typeof partial !== 'object') return;
    const prevQuality = this.params.quality;
    Object.assign(this.params, partial);

    this.params.reactivity = Math.max(0, Math.min(2.0, Number(this.params.reactivity ?? 1)));
    this.params.speed = Math.max(0.1, Math.min(2.5, Number(this.params.speed ?? 1)));
    this.params.bloom = Math.max(0, Math.min(1.5, Number(this.params.bloom ?? 0.78)));
    this.params.trails = Math.max(0, Math.min(1.0, Number(this.params.trails ?? 0.62)));
    this.params.flowBlend = Math.max(0, Math.min(1.0, Number(this.params.flowBlend ?? 0.55)));
    this.params.cameraShake = Math.max(0, Math.min(1.5, Number(this.params.cameraShake ?? 0.65)));
    this.params.spatialDepth = Math.max(0.4, Math.min(1.5, Number(this.params.spatialDepth ?? 1.0)));
    this.params.particleDensity = Math.max(0.5, Math.min(1.2, Number(this.params.particleDensity ?? 1.0)));

    if (this.params.quality !== prevQuality) {
      this.dpr = this._initialDpr();
      this._applySize();
    }
  }

  async loadFlowTextures(urls = {}) {
    const loadOne = (url) => new Promise((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });

    const [hero, ink, cover] = await Promise.all([
      loadOne(urls.hero),
      loadOne(urls.ink),
      loadOne(urls.cover),
    ]);

    if (hero) this.flowImages.hero = hero;
    if (cover) this.flowImages.cover = cover;
    if (ink) {
      this.flowImages.ink = ink;
      this._uploadInkTexture(ink);
    }
    return { hero: !!hero, ink: !!ink, cover: !!cover };
  }

  setIdle(bool) {
    this.isIdle = !!bool;
  }

  async capturePNG() {
    this._renderOneFrame(0.001);
    const outW = this.width;
    const outH = this.height;
    const snap = document.createElement('canvas');
    snap.width = outW;
    snap.height = outH;
    const sctx = snap.getContext('2d');
    this._compositeInto(sctx, outW, outH);

    return new Promise((resolve) => {
      if (snap.toBlob) {
        snap.toBlob((blob) => resolve(blob || new Blob([], { type: 'image/png' })), 'image/png', 1.0);
      } else {
        const bin = atob(snap.toDataURL('image/png').split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: 'image/png' }));
      }
    });
  }

  getCanvas() {
    if (!this.recordCanvas) {
      this.recordCanvas = document.createElement('canvas');
      this.recordCtx = this.recordCanvas.getContext('2d');
    }
    if (this.recordCanvas.width !== this.width || this.recordCanvas.height !== this.height) {
      this.recordCanvas.width = this.width;
      this.recordCanvas.height = this.height;
    }
    this.compositeForRecording = true;
    this._renderOneFrame(0.001);
    return this.recordCanvas;
  }

  setRecordingActive(active) {
    this.compositeForRecording = !!active;
  }

  getStats() {
    return {
      fps: this.fps,
      dpr: Number(this.dpr.toFixed(2)),
      modeId: this.modeId,
      formationId: this.formationId,
      paletteId: this.paletteId,
      presetId: this.presetId,
      totalPresets: TOTAL_PRESETS,
      cameraMode: this._camera.mode,
      backend: this.backend,
    };
  }

  destroy() {
    this.destroyed = true;
    this.stop();

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    window.removeEventListener('resize', this._onWindowResize);
    this.glCanvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.glCanvas.removeEventListener('webglcontextrestored', this._onContextRestored);

    Object.values(this.renderers).forEach((r) => r && r.dispose && r.dispose());
    this.renderers = {};

    if (this.gl) {
      if (this.audioTex) this.gl.deleteTexture(this.audioTex);
      if (this.inkTex) this.gl.deleteTexture(this.inkTex);
      if (this.quadVao) this.gl.deleteVertexArray(this.quadVao);
      const ext = this.gl.getExtension('WEBGL_lose_context');
      if (ext) {
        try { ext.loseContext(); } catch (_err) { /* ignore */ }
      }
      this.gl = null;
    }

    this.glCanvas.remove();
    this.overlayCanvas.remove();
    this.fadeCanvas.remove();
    this.recordCanvas = null;
    this.recordCtx = null;
  }
}
