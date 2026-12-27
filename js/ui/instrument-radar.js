// js/ui/instrument-radar.js — 8-Channel Live Instrument & SFX Reactor Matrix
// Displays real-time decomposition meters + hit-flash pips for all 8 instruments/SFX
// with click-to-boost/solo control driving engine.setInstrumentBoost(id, value).

const INSTRUMENT_SPECS = [
  { id: 'kick', label: '底鼓', en: 'KICK', hint: '驱动地面冲击波与镜头微震' },
  { id: 'subBass', label: '贝斯', en: 'SUB', hint: '驱动核心脉动与星云呼吸' },
  { id: 'snare', label: '军鼓', en: 'SNARE', hint: '驱动闪电弧光与棱镜爆闪' },
  { id: 'hihat', label: '踩镲', en: 'HAT', hint: '驱动星芒雨落与火花碎光' },
  { id: 'vocal', label: '人声', en: 'VOCAL', hint: '驱动穹顶拱弧与天灯主光' },
  { id: 'guitarKeys', label: '和弦', en: 'KEYS', hint: '驱动环绕音柱与晶瓣共鸣' },
  { id: 'synthPad', label: '氛围', en: 'PAD', hint: '驱动苍穹雾幕与空间光晕' },
  { id: 'fxRiser', label: '音效', en: 'FX', hint: '驱动跃迁拉丝与视场推冲' },
];

const HIT_MAP = {
  kick: 'kick',
  snare: 'snare',
  hihat: 'hihat',
  fxRiser: 'fx',
};

const BOOST_CYCLE = [1.0, 1.7, 0.15];

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export class InstrumentRadar {
  constructor(hostEl, { onBoostChange } = {}) {
    this.hostEl = hostEl;
    this.onBoostChange = typeof onBoostChange === 'function' ? onBoostChange : () => {};
    this.boosts = {};
    this.collapsed = false;
    this.lastDominant = '';
    this.rows = {};

    for (const spec of INSTRUMENT_SPECS) {
      this.boosts[spec.id] = 1.0;
    }

    this._render();
    this._bindEvents();
  }

  _render() {
    if (!this.hostEl) return;
    const rowsHtml = INSTRUMENT_SPECS.map(
      (s) => `
      <button
        type="button"
        class="ir-row"
        data-inst="${s.id}"
        title="${s.label} (${s.en}) · ${s.hint} · 点击切换强化/静音"
      >
        <span class="ir-pip" data-pip="${s.id}" aria-hidden="true"></span>
        <span class="ir-name">${s.label}</span>
        <span class="ir-track">
          <span class="ir-fill" data-fill="${s.id}" style="width:0%"></span>
        </span>
        <span class="ir-en" data-mode="${s.id}">${s.en}</span>
      </button>`
    ).join('');

    this.hostEl.innerHTML = `
      <div class="ir-header">
        <button type="button" class="ir-toggle-btn" data-action="toggle" aria-expanded="true" title="展开/收起 8 路声部反应舱">
          <span class="ir-dot" aria-hidden="true"></span>
          <span class="ir-title">8 路声部</span>
          <span class="ir-dom" data-ref="dominant">STANDBY</span>
        </button>
        <button type="button" class="ir-reset-btn" data-action="reset-boost" title="重置全部声部增益">重置</button>
      </div>
      <div class="ir-body" data-ref="body">${rowsHtml}</div>
    `;

    this.refs = {
      toggleBtn: this.hostEl.querySelector('[data-action="toggle"]'),
      resetBtn: this.hostEl.querySelector('[data-action="reset-boost"]'),
      dominant: this.hostEl.querySelector('[data-ref="dominant"]'),
      body: this.hostEl.querySelector('[data-ref="body"]'),
    };

    for (const s of INSTRUMENT_SPECS) {
      this.rows[s.id] = {
        btn: this.hostEl.querySelector(`.ir-row[data-inst="${s.id}"]`),
        fill: this.hostEl.querySelector(`[data-fill="${s.id}"]`),
        pip: this.hostEl.querySelector(`[data-pip="${s.id}"]`),
        tag: this.hostEl.querySelector(`[data-mode="${s.id}"]`),
        en: s.en,
      };
    }
  }

  _bindEvents() {
    this.refs.toggleBtn?.addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
    });

    this.refs.resetBtn?.addEventListener('click', () => {
      this.resetBoosts();
    });

    this.refs.body?.addEventListener('click', (e) => {
      const btn = e.target.closest('.ir-row[data-inst]');
      if (!btn) return;
      const id = btn.dataset.inst;
      const cur = this.boosts[id] ?? 1.0;
      const idx = BOOST_CYCLE.findIndex((v) => Math.abs(v - cur) < 0.08);
      const next = BOOST_CYCLE[(idx + 1) % BOOST_CYCLE.length];
      this.setBoost(id, next, true);
    });
  }

  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    this.hostEl.classList.toggle('is-collapsed', this.collapsed);
    this.refs.toggleBtn?.setAttribute('aria-expanded', String(!this.collapsed));
  }

  setBoost(instId, value, notify = false) {
    const val = clamp(Number(value), 0, 2.5);
    this.boosts[instId] = val;
    const r = this.rows[instId];
    if (r) {
      const isBoosted = val > 1.2;
      const isMuted = val < 0.3;
      r.btn.classList.toggle('is-boosted', isBoosted);
      r.btn.classList.toggle('is-muted', isMuted);
      r.tag.textContent = isBoosted ? 'BOOST' : isMuted ? 'MUTE' : r.en;
    }
    if (notify) this.onBoostChange(instId, val);
  }

  resetBoosts() {
    for (const s of INSTRUMENT_SPECS) {
      this.setBoost(s.id, 1.0, true);
    }
  }

  update(features) {
    if (!features || !this.hostEl) return;
    const inst = features.instruments || null;
    const hits = features.instrumentHits || null;
    const dom = features.dominantInstrument || '';

    if (dom && dom !== this.lastDominant) {
      this.lastDominant = dom;
      const spec = INSTRUMENT_SPECS.find((s) => s.id === dom);
      if (this.refs.dominant) {
        this.refs.dominant.textContent = spec ? spec.en : dom.toUpperCase();
      }
      for (const s of INSTRUMENT_SPECS) {
        this.rows[s.id]?.btn.classList.toggle('is-dominant', s.id === dom && features.active);
      }
    } else if (!features.active && this.lastDominant !== '') {
      this.lastDominant = '';
      if (this.refs.dominant) this.refs.dominant.textContent = 'STANDBY';
      for (const s of INSTRUMENT_SPECS) {
        this.rows[s.id]?.btn.classList.remove('is-dominant');
      }
    }

    if (this.collapsed) return;

    for (const s of INSTRUMENT_SPECS) {
      const r = this.rows[s.id];
      if (!r) continue;
      let val = 0;
      if (inst && Number.isFinite(inst[s.id])) {
        val = inst[s.id];
      } else {
        // Fallback mapping if V1 audio frame
        if (s.id === 'kick') val = features.beatPulse || 0;
        else if (s.id === 'subBass') val = features.subBass || 0;
        else if (s.id === 'snare') val = features.flux || 0;
        else if (s.id === 'hihat') val = features.high || 0;
        else if (s.id === 'vocal') val = features.mid || 0;
        else if (s.id === 'guitarKeys') val = features.lowMid || 0;
        else if (s.id === 'synthPad') val = features.energy || 0;
        else if (s.id === 'fxRiser') val = features.centroid || 0;
      }
      const pct = Math.round(clamp(val, 0, 1) * 100);
      r.fill.style.width = `${pct}%`;

      const hitKey = HIT_MAP[s.id];
      const hitVal = hitKey && hits ? clamp(hits[hitKey] || 0, 0, 1) : val * 0.7;
      r.pip.style.opacity = String(0.18 + hitVal * 0.82);
      r.pip.style.transform = `scale(${(0.82 + hitVal * 0.5).toFixed(2)})`;
    }
  }

  destroy() {
    if (this.hostEl) this.hostEl.innerHTML = '';
  }
}

export { INSTRUMENT_SPECS };
