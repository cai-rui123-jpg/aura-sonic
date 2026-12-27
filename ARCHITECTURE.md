# AURA // SONIC V2 (曜声 · 3D 环绕声景版) — Shared Architecture & Module Contract

Root directory: `C:\Users\wq686\.gemini\antigravity\scratch\aura-sonic`
Target hardware: Silky smooth on Intel HD 620 / 12GB RAM (Windows 10) and deploys directly to GitHub Pages (pure ES Modules, zero bundler, zero `node_modules`, zero external CDN).

## V2 Core Goals
1. **True 3D Surround Audio-Visual Engine**: 6 genuinely distinct 3D WebGL2 / Projected-3D architectures with interactive 360° orbit camera (drag/zoom/auto-dolly/drop-punch/first-person fly) + optional Web Audio 3D spatial soundfield enhancer.
2. **8-Channel Instrument & SFX Decomposition**: Separate real-time + offline reactors for `kick`, `subBass`, `snare`, `hihat`, `vocal`, `guitarKeys`, `synthPad`, `fxRiser` — each drives distinct 3D visual elements!
3. **576 Real Combinatorial Visual Effects**: `6 3D Architectures × 8 3D Formations × 12 Studio Palettes = 576` genuinely distinct real-time effects, plus 24 curated Master Scenes, Auto-Evolve on song Drops/Sections, Favorites (`localStorage`), and searchable Preset Matrix Drawer.
4. **Blazing Fast <30s Frontend Audio Analysis**: Dedicated Web Worker (`js/audio/scan-worker.js`) with pure-JS Radix-2 FFT + zero-GC TypedArrays + automatic stride budget watchdog guaranteeing ANY song finishes full analysis well under 30s (typical 3–5min song in **0.5–3s**!) with live progress callback and 0 UI blocking.
5. **Big-Tech AAA Studio UI**: Obsidian spatial glass design (Dolby Atmos × Apple Spatial × TouchDesigner), crisp hairline telemetry, 8-instrument live reactor matrix, 576-effect browser modal, spatial camera controls, Flow 2K art backdrops.

## Directory Ownership
- `audio-core`: `js/audio/analyzer.js`, `js/audio/offline-scanner.js`, `js/audio/scan-worker.js`, `js/audio/demo-synth.js`, `server/analyze_server.py`
- `visual-engine`: `js/visuals/palettes.js`, `js/visuals/preset-matrix.js`, `js/visuals/engine.js`, `js/visuals/cathedral-3d.js`, `js/visuals/nebula-sphere-3d.js`, `js/visuals/cyber-tunnel-3d.js`, `js/visuals/prism-lotus-3d.js`, `js/visuals/ink-pavilion-3d.js`, `js/visuals/particle-galaxy-3d.js`
  (Keep legacy filenames untouched or remove unused references cleanly — `engine.js` imports the 6 new 3D scenes; `luminous-bloom.js` can remain as ultra-safe zero-WebGL 2D fallback!)
- `ui-shell`: `index.html`, `css/styles.css`, `js/app.js`, `js/ui/hud.js`, `js/ui/waveform.js`, `js/ui/inspector.js`, `js/ui/analysis-card.js`, `js/ui/preset-browser.js`, `js/ui/instrument-radar.js`
- `repo-qa`: `README.md`, `tests/verify_app.py`, `.github/workflows/pages.yml`

## Shared Data Shapes (V2)

### 1. Real-Time Audio Frame (`features` from `AudioAnalyzer.getFrame()`)
All V1 fields preserved (`active, time, duration, subBass, bass, lowMid, mid, highMid, high, energy, peak, centroid, stereoBalance, stereoWidth, flux, beat, beatPulse, beatPhase, bpm, spectrum[128], waveform[256]`) **PLUS**:
```js
instruments: {
  kick: number,       // 0..1 底鼓 (35-105 Hz punch transient)
  subBass: number,    // 0..1 贝斯 (20-90 Hz sustained sub)
  snare: number,      // 0..1 军鼓/拍手 (180-400 + 1.5-5kHz crack)
  hihat: number,      // 0..1 踩镲/铙钹 (6.5-16 kHz shimmer transient)
  vocal: number,      // 0..1 人声/主旋律 (300-3400 Hz tonal prominence)
  guitarKeys: number, // 0..1 吉他/钢琴/和弦 (220-2400 Hz sustained harmonic)
  synthPad: number,   // 0..1 氛围铺底 Pad (smooth wide mid-low)
  fxRiser: number     // 0..1 音效 Riser/Impact/Sweep (spectral slope + surge)
},
instrumentHits: {
  kick: number,       // 0..1 fast decaying impulse (for floor shockwave, camera kick)
  snare: number,      // 0..1 fast decaying impulse (for lightning arc, flash)
  hihat: number,      // 0..1 fast decaying impulse (for sparks)
  fx: number          // 0..1 fast decaying impulse (for warp surge)
},
dominantInstrument: 'kick' | 'subBass' | 'snare' | 'hihat' | 'vocal' | 'guitarKeys' | 'synthPad' | 'fxRiser',
sectionEnergy: number, // 0..1 macro loudness
stereoPan: number      // -1..1 instant L/R pan center
```

### 2. Offline Full-Song Analysis (`songReport` V2)
All V1 fields preserved (`title, duration, sampleRate, bpm, confidence, energyPeaks[240], energyCurve[240], bandBalance, dynamicRange, brightness, moodId, moodLabel, moodTags, beats, drops, sections`) **PLUS**:
```js
scanTimeMs: number,          // actual elapsed ms (must be < 30000!)
scanMode: 'worker' | 'main' | 'server' | 'demo',
instrumentProfile: {         // 0..1 normalized presence across full song
  kick: number,
  subBass: number,
  snare: number,
  hihat: number,
  vocal: number,
  guitarKeys: number,
  synthPad: number,
  fxRiser: number
},
instrumentCurves: {          // length 120 downsampled curves per instrument for timeline HUD
  kick: number[], subBass: number[], snare: number[], hihat: number[],
  vocal: number[], guitarKeys: number[], synthPad: number[], fxRiser: number[]
},
events: Array<{ time: number, type: 'drop' | 'riser' | 'break' | 'impact', strength: number, label: string }>,
topInstruments: Array<{ id: string, label: string, score: number }>
```

### 3. Module Exports (V2 Additions)
- `js/audio/analyzer.js` (`AudioAnalyzer`):
  - Adds `setSpatialMode(enabled)` (toggles subtle Web Audio stereo widener / 3D HRTF ambient spatial bus safely without distorting dry audio!)
  - Adds `getSpatialMode()`
  - `getFrame()` returns full V2 frame including `instruments`, `instrumentHits`, `dominantInstrument`, `stereoPan`.
- `js/audio/offline-scanner.js`:
  - `export async function scanAudioBuffer(audioBuffer, fileName = 'Untitled', options = {})`
    - `options`: `{ onProgress?: ({ pct, elapsedMs, stage }) => void, maxDurationBudgetMs?: 25000 }`
    - Spawns `new Worker(new URL('./scan-worker.js', import.meta.url), { type: 'module' })` (fallback to non-blocking main-thread fast Radix-2 FFT chunk scanner if Worker fails on `file://`!).
    - Guarantees resolution within `< 30,000 ms` with automatic stride budgeting.
  - `export async function scanViaServer(file, endpoint = 'http://127.0.0.1:8799')` (returns compatible V2 `songReport`).
- `js/visuals/palettes.js`:
  - `export const PALETTES`: **12** curated studio palettes (`aurora`, `inkgold`, `sakura`, `glacier`, `ember`, `cyber`, `emerald`, `pearl`, `cosmos`, `sunset`, `roseice`, `obsidian`).
  - `export const ARCHITECTURES`: **6** true 3D surround architectures (`cathedral3d`, `nebulaSphere`, `cyberTunnel`, `prismLotus`, `inkPavilion`, `particleGalaxy`).
  - `export const FORMATIONS`: **8** 3D geometry formations (`sphere`, `torus`, `helix`, `spiral`, `columns`, `matrix`, `lotus`, `waves`).
  - `export const VISUAL_MODES`: alias / summary array for top/dock quick switching (`1`–`6`!).
- `js/visuals/preset-matrix.js`:
  - `export const TOTAL_PRESETS` (= `576` = `6 × 8 × 12`)
  - `export const PRESET_LIST` (all 576 generated deterministically with `{ id, index, name, archId, archName, formationId, formationName, paletteId, paletteName, moodTags, favoriteKey, fxParams }`)
  - `export const CURATED_PRESETS` (24 handcrafted showcase scenes with poetic Chinese titles & instrument tuning!)
  - `export function getPresetById(id)`
  - `export function getRandomPreset(archFilter?, paletteFilter?)`
  - `export function filterPresets({ query, archId, formationId, paletteId, curatedOnly, favorites })`
- `js/visuals/engine.js` (`VisualEngine`):
  - Keeps ALL V1 methods (`start`, `stop`, `setMode`, `setPalette`, `setParams`, `loadFlowTextures`, `setIdle`, `capturePNG`, `getCanvas`, `setRecordingActive`, `getStats`, `destroy`)
  - **Adds**:
    - `applyPreset(preset)` (applies `archId`, `formationId`, `paletteId`, and `fxParams` seamlessly with smooth 0.45s crossfade!)
    - `setFormation(formationId)`
    - `setCameraMode(mode)` (`'orbit' | 'free' | 'reactive' | 'fly'`)
    - `setCameraOrbit(yaw, pitch, zoom)` / `nudgeCamera(dYaw, dPitch, dZoom)` / `resetCamera()`
    - `getCameraState()` -> `{ yaw, pitch, zoom, mode }`
    - `setAutoEvolve(bool)` & `triggerSectionEvent(eventType)` (`'drop' | 'break' | 'riser' | 'impact'`)
    - `setInstrumentBoost(instId, value)` (optional mute/highlight soloing!)
    - `getCurrentPresetInfo()` -> `{ archId, formationId, paletteId, presetId, totalPresets: 576 }`
  - `setParams(partial)` supports `{ reactivity, speed, bloom, trails, quality, flowBlend, showBackdrop, cameraShake, spatialDepth, particleDensity, autoEvolve }`

## Important Local Constraints
- **Port conflict avoidance**: `127.0.0.1:8765` is reserved by FlowAutoStudio. Optional Python backend MUST bind to **`127.0.0.1:8799`**.
- **GPU budget**: Keep Intel HD 620 smooth! Pure lightweight WebGL2 3D shaders + efficient batched Canvas2D 3D projection (`auto` DPR 0.75–1.5, skip DPR tank on background-tab `dt > 0.25s`).
- **Offline & GitHub Pages safe**: Relative paths only, zero external CDN scripts/fonts, zero `node_modules`.
