// js/ui/inspector.js — V2 Right Collapsible Studio Inspector Drawer
// Controls 12 studio palettes, 8 3D formations, 4 camera modes, auto-mood / auto-evolve,
// shader & 3D depth sliders, Flow ink texture blend, quality preset, and live FPS/DPR telemetry.

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

const SLIDER_SPECS = [
  { key: 'reactivity', label: '反应灵敏度', en: 'REACT', min: 0.3, max: 2.0, step: 0.05, def: 1.0, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'speed', label: '流动速度', en: 'SPEED', min: 0.2, max: 2.0, step: 0.05, def: 1.0, fmt: (v) => `${v.toFixed(2)}×` },
  { key: 'bloom', label: '辉光强度', en: 'BLOOM', min: 0.0, max: 1.6, step: 0.05, def: 0.78, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'spatialDepth', label: '空间景深', en: 'DEPTH', min: 0.2, max: 1.6, step: 0.05, def: 1.0, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'trails', label: '拖影留存', en: 'TRAILS', min: 0.0, max: 0.95, step: 0.02, def: 0.56, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: 'flowBlend', label: '墨韵纹理', en: 'FLOW', min: 0.0, max: 1.0, step: 0.02, def: 0.55, fmt: (v) => `${Math.round(v * 100)}%` },
];

const CAMERA_MODES = [
  { id: 'orbit', label: '自动环绕' },
  { id: 'free', label: '自由拖拽' },
  { id: 'reactive', label: '鼓点震镜' },
  { id: 'fly', label: '穿梭飞跃' },
];

export class StudioInspector {
  constructor(drawerEl, palettesMap, formationsList, initialState, callbacks = {}) {
    this.drawerEl = drawerEl;
    this.palettesMap = palettesMap || {};
    this.formationsList = Array.isArray(formationsList) ? formationsList : [];
    this.state = { ...initialState };
    this.cb = callbacks;

    this._render();
    this._cacheRefs();
    this._bindEvents();
    this.setState(this.state);
  }

  _render() {
    const paletteChips = Object.values(this.palettesMap)
      .map(
        (p) => `
        <button
          type="button"
          class="palette-chip"
          data-palette="${p.id}"
          style="--chip-primary:${p.primary};--chip-secondary:${p.secondary};--chip-accent:${p.accent};"
          title="${p.name} · ${p.moodName || ''}"
        >
          <span class="palette-chip__swatch" aria-hidden="true"></span>
          <span class="palette-chip__name">${(p.name || p.id).slice(0, 2)}</span>
        </button>`
      )
      .join('');

    const formationChips = this.formationsList
      .map(
        (f) => `<button type="button" class="mini-chip" data-formation="${f.id}" title="${f.enName || ''}">${f.name}</button>`
      )
      .join('');

    const camButtons = CAMERA_MODES.map(
      (c) => `<button type="button" class="segmented-btn" data-cam="${c.id}">${c.label}</button>`
    ).join('');

    const slidersHtml = SLIDER_SPECS.map(
      (s) => `
      <div class="slider-field">
        <div class="panel-label-row">
          <span>${s.label} <span class="mono-tag">${s.en}</span></span>
          <span class="mono-val" data-val="${s.key}">${s.fmt(s.def)}</span>
        </div>
        <input
          class="hairline-slider"
          type="range"
          min="${s.min}"
          max="${s.max}"
          step="${s.step}"
          value="${this.state[s.key] ?? s.def}"
          data-param="${s.key}"
          data-default="${s.def}"
          title="双击恢复默认值"
        />
      </div>`
    ).join('');

    this.drawerEl.innerHTML = `
      <div class="drawer-header">
        <div class="drawer-header__titles">
          <div class="drawer-header__title">3D 视觉调音台</div>
          <div class="drawer-header__en">SPATIAL INSPECTOR</div>
        </div>
        <button class="drawer-close-btn" type="button" data-action="close" title="收起调音台">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <section class="panel-section">
        <div class="telemetry-chip">
          <div class="telemetry-cell">
            <div class="telemetry-cell__val" data-ref="fps">--</div>
            <div class="telemetry-cell__key">FPS</div>
          </div>
          <div class="telemetry-cell">
            <div class="telemetry-cell__val" data-ref="dpr">1.0</div>
            <div class="telemetry-cell__key">DPR</div>
          </div>
          <div class="telemetry-cell">
            <div class="telemetry-cell__val" data-ref="backend">GL2</div>
            <div class="telemetry-cell__key">ENGINE</div>
          </div>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>3D 环绕镜头 · CAMERA</span>
          <button type="button" class="inline-link-btn" data-action="reset-cam">归位</button>
        </div>
        <div class="segmented-control segmented-control--4" role="group" aria-label="镜头模式">
          ${camButtons}
        </div>
      </section>

      ${formationChips ? `
      <section class="panel-section">
        <div class="panel-label-row">
          <span>几何形态 · FORMATION</span>
          <span class="mono-val" data-ref="formation-name">Q / E</span>
        </div>
        <div class="mini-chip-grid">${formationChips}</div>
      </section>` : ''}

      <section class="panel-section">
        <div class="panel-label-row">
          <span>大师色盘 · 12 PALETTES</span>
          <span class="mono-val" data-ref="palette-name">--</span>
        </div>
        <div class="palette-grid palette-grid--6">${paletteChips}</div>
        <div class="toggle-row">
          <span>随曲目情绪切色 <span class="mono-tag">MOOD</span></span>
          <button type="button" class="switch-btn" role="switch" aria-checked="true" data-action="auto-mood" aria-label="自动情绪配色"></button>
        </div>
        <div class="toggle-row">
          <span>随段落自动换景 <span class="mono-tag">EVOLVE</span></span>
          <button type="button" class="switch-btn" role="switch" aria-checked="true" data-action="auto-evolve" aria-label="自动演进"></button>
        </div>
      </section>

      <section class="panel-section">
        ${slidersHtml}
        <div class="tex-status-note">
          <span class="tex-status-dot" data-ref="ink-dot"></span>
          <span data-ref="ink-status">墨韵纹理：检测中</span>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>渲染画质 · QUALITY</span>
          <span class="mono-tag">HD620 SAFE</span>
        </div>
        <div class="segmented-control" role="group" aria-label="渲染画质">
          <button type="button" class="segmented-btn" data-quality="auto">自动</button>
          <button type="button" class="segmented-btn" data-quality="eco">省电</button>
          <button type="button" class="segmented-btn" data-quality="high">高清</button>
        </div>
      </section>

      <section class="panel-section">
        <div class="tex-status-note">
          <span class="tex-status-dot" data-ref="server-dot"></span>
          <span data-ref="server-status">分析引擎：Web Worker 极速模式</span>
        </div>
        <button type="button" class="ghost-btn" data-action="reset">恢复默认视觉参数</button>
      </section>
    `;
  }

  _cacheRefs() {
    const q = (ref) => this.drawerEl.querySelector(`[data-ref="${ref}"]`);
    this.refs = {
      fps: q('fps'),
      dpr: q('dpr'),
      backend: q('backend'),
      paletteName: q('palette-name'),
      formationName: q('formation-name'),
      inkDot: q('ink-dot'),
      inkStatus: q('ink-status'),
      serverDot: q('server-dot'),
      serverStatus: q('server-status'),
      autoMoodBtn: this.drawerEl.querySelector('[data-action="auto-mood"]'),
      autoEvolveBtn: this.drawerEl.querySelector('[data-action="auto-evolve"]'),
    };
  }

  _bindEvents() {
    this.drawerEl.querySelector('[data-action="close"]').addEventListener('click', () => {
      this.cb.onClose?.();
    });

    this.drawerEl.querySelector('[data-action="reset-cam"]')?.addEventListener('click', () => {
      this.cb.onResetCamera?.();
    });

    this.drawerEl.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.cam;
        this.state.cameraMode = mode;
        this._updateCamButtons(mode);
        this.cb.onCameraModeChange?.(mode);
      });
    });

    this.drawerEl.querySelectorAll('[data-formation]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onFormationChange?.(btn.dataset.formation);
      });
    });

    this.drawerEl.querySelectorAll('[data-palette]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onPaletteChange?.(btn.dataset.palette);
      });
    });

    this.refs.autoMoodBtn.addEventListener('click', () => {
      const next = !this.state.autoMood;
      this.state.autoMood = next;
      this.refs.autoMoodBtn.setAttribute('aria-checked', String(next));
      this.cb.onAutoMoodChange?.(next);
    });

    this.refs.autoEvolveBtn?.addEventListener('click', () => {
      const next = !this.state.autoEvolve;
      this.state.autoEvolve = next;
      this.refs.autoEvolveBtn.setAttribute('aria-checked', String(next));
      this.cb.onAutoEvolveChange?.(next);
    });

    this.drawerEl.querySelectorAll('input[data-param]').forEach((input) => {
      const key = input.dataset.param;
      const spec = SLIDER_SPECS.find((s) => s.key === key);
      const emit = () => {
        const val = parseFloat(input.value);
        this.state[key] = val;
        this._updateSliderFill(input, val, spec);
        this.cb.onParamChange?.(key, val);
      };
      input.addEventListener('input', emit);
      input.addEventListener('dblclick', () => {
        input.value = input.dataset.default;
        emit();
      });
    });

    this.drawerEl.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const quality = btn.dataset.quality;
        this.state.quality = quality;
        this._updateQualityButtons(quality);
        this.cb.onParamChange?.('quality', quality);
      });
    });

    this.drawerEl.querySelector('[data-action="reset"]').addEventListener('click', () => {
      this.cb.onReset?.();
    });
  }

  _updateSliderFill(input, val, spec) {
    const min = spec ? spec.min : parseFloat(input.min);
    const max = spec ? spec.max : parseFloat(input.max);
    const pct = clamp(((val - min) / Math.max(0.0001, max - min)) * 100, 0, 100);
    input.style.setProperty('--fill', `${pct.toFixed(1)}%`);
    const badge = this.drawerEl.querySelector(`[data-val="${input.dataset.param}"]`);
    if (badge && spec) badge.textContent = spec.fmt(val);
  }

  _updateQualityButtons(quality) {
    this.drawerEl.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.quality === quality);
    });
  }

  _updateCamButtons(mode) {
    this.drawerEl.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.cam === mode);
    });
  }

  setState(partial) {
    this.state = { ...this.state, ...partial };
    const pId = this.state.paletteId;
    this.drawerEl.querySelectorAll('[data-palette]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.palette === pId);
    });
    const palette = this.palettesMap[pId];
    this.refs.paletteName.textContent = palette ? palette.name : (pId || '--');

    if (this.state.formationId) {
      this.drawerEl.querySelectorAll('[data-formation]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.formation === this.state.formationId);
      });
      const formObj = this.formationsList.find((f) => f.id === this.state.formationId);
      if (this.refs.formationName && formObj) {
        this.refs.formationName.textContent = formObj.name;
      }
    }

    if (this.state.cameraMode) this._updateCamButtons(this.state.cameraMode);
    this.refs.autoMoodBtn.setAttribute('aria-checked', String(Boolean(this.state.autoMood)));
    this.refs.autoEvolveBtn?.setAttribute('aria-checked', String(Boolean(this.state.autoEvolve)));

    SLIDER_SPECS.forEach((spec) => {
      const input = this.drawerEl.querySelector(`input[data-param="${spec.key}"]`);
      if (input && Number.isFinite(this.state[spec.key])) {
        input.value = String(this.state[spec.key]);
        this._updateSliderFill(input, this.state[spec.key], spec);
      }
    });

    if (this.state.quality) this._updateQualityButtons(this.state.quality);
  }

  updateStats(stats) {
    if (!stats) return;
    if (Number.isFinite(stats.fps)) this.refs.fps.textContent = String(Math.round(stats.fps));
    if (Number.isFinite(stats.dpr)) this.refs.dpr.textContent = stats.dpr.toFixed(2);
    if (stats.backend) {
      const b = String(stats.backend).toUpperCase();
      this.refs.backend.textContent = b.includes('WEBGL') ? 'GL2' : '2D';
    }
  }

  setInkTextureStatus(loaded) {
    this.refs.inkDot.classList.toggle('is-ready', Boolean(loaded));
    this.refs.inkStatus.textContent = loaded
      ? '墨韵纹理：已加载 Flow 金箔纹理'
      : '墨韵纹理：程序化水墨兜底中';
  }

  setServerStatus(ready, label) {
    this.refs.serverDot.classList.toggle('is-ready', Boolean(ready));
    this.refs.serverStatus.textContent = label || (ready
      ? '分析引擎：本地精析服务 (8799) 已连接'
      : '分析引擎：Web Worker 极速模式');
  }

  destroy() {
    this.drawerEl.innerHTML = '';
  }
}
