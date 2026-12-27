// js/ui/analysis-card.js — Left Collapsible Song Analysis Card
// Shows artwork (embedded or Flow prism cover with CSS orb fallback), BPM, confidence,
// mood tags, live mini-spectrum, band balance, dynamic range & brightness, interactive
// sections strip, and clickable Jump-to-Drop list.

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export class AnalysisCard {
  constructor(drawerEl, { onSeek, onClose } = {}) {
    this.drawerEl = drawerEl;
    this.onSeek = typeof onSeek === 'function' ? onSeek : () => {};
    this.onClose = typeof onClose === 'function' ? onClose : () => {};

    this.report = null;
    this.coverUrl = null;
    this.fallbackCover = './assets/ui-prism-cover.png';
    this.metaSubtitle = '等待载入曲目';
    this.isScanning = false;
    this.isLiveMic = false;
    this.activeSectionIdx = -1;

    this.accentHex = '#5ef2d6';
    this.secondaryHex = '#7c6cff';

    this._renderShell();
    this._cacheRefs();
    this._bindEvents();
  }

  _renderShell() {
    this.drawerEl.innerHTML = `
      <div class="drawer-header">
        <div class="drawer-header__titles">
          <div class="drawer-header__title">曲目解析</div>
          <div class="drawer-header__en">SONIC ANALYSIS</div>
        </div>
        <button class="drawer-close-btn" type="button" data-action="close" title="收起面板">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <section class="panel-section">
        <div class="artwork-row">
          <div class="artwork-frame">
            <div class="artwork-frame__fallback" aria-hidden="true">
              <div class="artwork-frame__prism"></div>
            </div>
            <img class="artwork-frame__img" data-ref="cover-img" src="./assets/ui-prism-cover.png" alt="封面" decoding="async" />
          </div>
          <div class="artwork-meta">
            <div class="artwork-meta__title" data-ref="title">待机呼吸态</div>
            <div class="artwork-meta__sub" data-ref="subtitle">未载入音频 · 拖入或试听</div>
          </div>
        </div>
      </section>

      <section class="panel-section">
        <div class="bpm-hero">
          <div>
            <div class="mono-tag" style="margin-bottom:5px;">TEMPO / 节拍</div>
            <div class="bpm-readout">
              <span class="bpm-readout__num" data-ref="bpm">--</span>
              <span class="bpm-readout__unit">BPM</span>
            </div>
          </div>
          <span class="mood-badge" data-ref="mood-label">静谧待机</span>
        </div>

        <div class="confidence-bar">
          <div class="panel-label-row">
            <span>节拍置信度 · CONFIDENCE</span>
            <span class="mono-val" data-ref="confidence-val">--</span>
          </div>
          <div class="meter-track">
            <div class="meter-fill" data-ref="confidence-fill" style="width: 0%;"></div>
          </div>
        </div>

        <div class="mood-tags" data-ref="mood-tags"></div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>实时微频谱 · SPECTRUM</span>
          <span class="mono-val" data-ref="energy-val">0%</span>
        </div>
        <div class="mini-spectrum-wrap">
          <canvas class="mini-spectrum-canvas" data-ref="mini-spectrum" width="260" height="40"></canvas>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>频段能量占比</span>
          <span class="mono-tag">BANDS</span>
        </div>
        <div class="band-bars">
          <div class="band-row">
            <span class="band-row__name">低频</span>
            <div class="meter-track"><div class="meter-fill" data-ref="band-bass-fill" style="width:0%"></div></div>
            <span class="band-row__pct" data-ref="band-bass-pct">0%</span>
          </div>
          <div class="band-row">
            <span class="band-row__name">中频</span>
            <div class="meter-track"><div class="meter-fill" data-ref="band-mid-fill" style="width:0%"></div></div>
            <span class="band-row__pct" data-ref="band-mid-pct">0%</span>
          </div>
          <div class="band-row">
            <span class="band-row__name">高频</span>
            <div class="meter-track"><div class="meter-fill" data-ref="band-high-fill" style="width:0%"></div></div>
            <span class="band-row__pct" data-ref="band-high-pct">0%</span>
          </div>
        </div>

        <div class="gauge-grid" style="margin-top:4px;">
          <div class="gauge-card">
            <div class="gauge-card__top">
              <span>动态范围</span>
              <span class="gauge-card__val" data-ref="dyn-val">--</span>
            </div>
            <div class="meter-track"><div class="meter-fill" data-ref="dyn-fill" style="width:0%"></div></div>
          </div>
          <div class="gauge-card">
            <div class="gauge-card__top">
              <span>明亮度</span>
              <span class="gauge-card__val" data-ref="bright-val">--</span>
            </div>
            <div class="meter-track"><div class="meter-fill" data-ref="bright-fill" style="width:0%"></div></div>
          </div>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>段落结构 · SECTIONS</span>
          <span class="mono-val" data-ref="section-active">--</span>
        </div>
        <div data-ref="sections-host">
          <div class="empty-hint">载入音频后自动识别 Intro / Build / Drop / Break / Outro。</div>
        </div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>主导声部 · INSTRUMENTS</span>
          <span class="mono-val" data-ref="scan-badge">--</span>
        </div>
        <div class="mood-tags" data-ref="top-instruments"></div>
        <div class="inst-mini-profile" data-ref="inst-profile"></div>
      </section>

      <section class="panel-section">
        <div class="panel-label-row">
          <span>直达高能 · EVENTS</span>
          <span class="mono-val" data-ref="drop-count">0</span>
        </div>
        <div data-ref="drops-host">
          <div class="empty-hint">尚未检测到高能段落。</div>
        </div>
      </section>
    `;
  }

  _cacheRefs() {
    const q = (name) => this.drawerEl.querySelector(`[data-ref="${name}"]`);
    this.refs = {
      coverImg: q('cover-img'),
      title: q('title'),
      subtitle: q('subtitle'),
      bpm: q('bpm'),
      moodLabel: q('mood-label'),
      confidenceVal: q('confidence-val'),
      confidenceFill: q('confidence-fill'),
      moodTags: q('mood-tags'),
      energyVal: q('energy-val'),
      miniCanvas: q('mini-spectrum'),
      bandBassFill: q('band-bass-fill'),
      bandBassPct: q('band-bass-pct'),
      bandMidFill: q('band-mid-fill'),
      bandMidPct: q('band-mid-pct'),
      bandHighFill: q('band-high-fill'),
      bandHighPct: q('band-high-pct'),
      dynVal: q('dyn-val'),
      dynFill: q('dyn-fill'),
      brightVal: q('bright-val'),
      brightFill: q('bright-fill'),
      sectionActive: q('section-active'),
      sectionsHost: q('sections-host'),
      scanBadge: q('scan-badge'),
      topInstruments: q('top-instruments'),
      instProfile: q('inst-profile'),
      dropCount: q('drop-count'),
      dropsHost: q('drops-host'),
    };
    this.miniCtx = this.refs.miniCanvas.getContext('2d');
  }

  _bindEvents() {
    this.refs.coverImg.addEventListener('error', () => {
      if (this.coverUrl && this.refs.coverImg.src === this.coverUrl) {
        this.refs.coverImg.src = this.fallbackCover;
      } else {
        this.refs.coverImg.classList.add('is-missing');
      }
    });

    this.refs.coverImg.addEventListener('load', () => {
      this.refs.coverImg.classList.remove('is-missing');
    });

    this.drawerEl.querySelector('[data-action="close"]').addEventListener('click', () => {
      this.onClose();
    });

    this.refs.sectionsHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seek]');
      if (!btn) return;
      const t = parseFloat(btn.dataset.seek);
      if (Number.isFinite(t)) this.onSeek(t);
    });

    this.refs.dropsHost.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-seek]');
      if (!btn) return;
      const t = parseFloat(btn.dataset.seek);
      if (Number.isFinite(t)) this.onSeek(t);
    });
  }

  setPalette(palette) {
    if (!palette) return;
    this.accentHex = palette.primary || this.accentHex;
    this.secondaryHex = palette.secondary || this.secondaryHex;
  }

  setCover(url) {
    this.coverUrl = url || null;
    this.refs.coverImg.classList.remove('is-missing');
    this.refs.coverImg.src = this.coverUrl || this.fallbackCover;
  }

  setScanning(scanning, titleLabel = '') {
    this.isScanning = Boolean(scanning);
    if (this.isScanning) {
      if (titleLabel) this.refs.title.textContent = titleLabel;
      this.refs.subtitle.textContent = '正在扫描全曲节奏与结构…';
      this.refs.sectionsHost.innerHTML = '<div class="empty-hint"><span class="scanning-pulse">本地非阻塞声学分析中…</span></div>';
      this.refs.dropsHost.innerHTML = '<div class="empty-hint">正在定位高能 Drop 峰值…</div>';
    }
  }

  setLiveMic(active) {
    this.isLiveMic = Boolean(active);
    if (this.isLiveMic) {
      this.report = null;
      this.setCover(null);
      this.refs.title.textContent = '实时麦克风';
      this.refs.subtitle.textContent = 'LIVE INPUT · 实时环境声场分析';
      this.refs.moodLabel.textContent = '实时聆听';
      this.refs.moodTags.innerHTML = '<span class="mood-chip">环境声波</span><span class="mood-chip">实时响应</span>';
      this.refs.confidenceVal.textContent = 'LIVE';
      this.refs.confidenceFill.style.width = '100%';
      this.refs.sectionActive.textContent = 'LIVE';
      this.refs.sectionsHost.innerHTML = '<div class="empty-hint">麦克风实时输入模式无固定时间轴。</div>';
      this.refs.dropCount.textContent = '—';
      this.refs.dropsHost.innerHTML = '<div class="empty-hint">节拍与峰值正在随现场声音即时触发。</div>';
    }
  }

  setReport(report, { title, subtitle, coverUrl } = {}) {
    this.report = report || null;
    this.isScanning = false;
    this.isLiveMic = false;
    this.activeSectionIdx = -1;

    if (coverUrl !== undefined) {
      this.setCover(coverUrl);
    }

    if (!report) {
      this.refs.title.textContent = title || '待机呼吸态';
      this.refs.subtitle.textContent = subtitle || '未载入音频 · 拖入或试听';
      this.refs.bpm.textContent = '--';
      this.refs.moodLabel.textContent = '静谧待机';
      this.refs.confidenceVal.textContent = '--';
      this.refs.confidenceFill.style.width = '0%';
      this.refs.moodTags.innerHTML = '';
      this.refs.bandBassFill.style.width = '0%';
      this.refs.bandMidFill.style.width = '0%';
      this.refs.bandHighFill.style.width = '0%';
      this.refs.bandBassPct.textContent = '0%';
      this.refs.bandMidPct.textContent = '0%';
      this.refs.bandHighPct.textContent = '0%';
      this.refs.dynVal.textContent = '--';
      this.refs.dynFill.style.width = '0%';
      this.refs.brightVal.textContent = '--';
      this.refs.brightFill.style.width = '0%';
      this.refs.sectionActive.textContent = '--';
      if (this.refs.scanBadge) this.refs.scanBadge.textContent = '--';
      if (this.refs.topInstruments) this.refs.topInstruments.innerHTML = '';
      if (this.refs.instProfile) this.refs.instProfile.innerHTML = '';
      this.refs.sectionsHost.innerHTML = '<div class="empty-hint">载入音频后自动识别 Intro / Build / Drop / Break / Outro。</div>';
      this.refs.dropCount.textContent = '0';
      this.refs.dropsHost.innerHTML = '<div class="empty-hint">尚未检测到高能段落。</div>';
      return;
    }

    this.refs.title.textContent = title || report.title || '未命名曲目';
    const metaParts = [];
    if (report.duration > 0) metaParts.push(formatTime(report.duration));
    if (report.sampleRate) metaParts.push(`${(report.sampleRate / 1000).toFixed(1)} kHz`);
    this.refs.subtitle.textContent = subtitle || metaParts.join(' · ') || '本地解析完成';

    this.refs.bpm.textContent = Number.isFinite(report.bpm) && report.bpm > 0
      ? (Math.round(report.bpm * 10) / 10).toFixed(report.bpm % 1 === 0 ? 0 : 1)
      : '--';

    this.refs.moodLabel.textContent = report.moodLabel || '氛围解析';

    const confPct = Math.round(clamp(report.confidence || 0, 0, 1) * 100);
    this.refs.confidenceVal.textContent = `${confPct}%`;
    this.refs.confidenceFill.style.width = `${confPct}%`;

    const tags = Array.isArray(report.moodTags) ? report.moodTags : [];
    this.refs.moodTags.innerHTML = tags
      .slice(0, 4)
      .map((tag) => `<span class="mood-chip">${escapeHtml(tag)}</span>`)
      .join('');

    const bb = report.bandBalance || { bass: 0.33, mid: 0.34, high: 0.33 };
    const sum = Math.max(0.001, (bb.bass || 0) + (bb.mid || 0) + (bb.high || 0));
    const bassPct = Math.round(((bb.bass || 0) / sum) * 100);
    const midPct = Math.round(((bb.mid || 0) / sum) * 100);
    const highPct = Math.max(0, 100 - bassPct - midPct);

    this.refs.bandBassFill.style.width = `${bassPct}%`;
    this.refs.bandBassPct.textContent = `${bassPct}%`;
    this.refs.bandMidFill.style.width = `${midPct}%`;
    this.refs.bandMidPct.textContent = `${midPct}%`;
    this.refs.bandHighFill.style.width = `${highPct}%`;
    this.refs.bandHighPct.textContent = `${highPct}%`;

    const dynPct = Math.round(clamp(report.dynamicRange || 0, 0, 1) * 100);
    const brightPct = Math.round(clamp(report.brightness || 0, 0, 1) * 100);
    this.refs.dynVal.textContent = `${dynPct}`;
    this.refs.dynFill.style.width = `${dynPct}%`;
    this.refs.brightVal.textContent = `${brightPct}`;
    this.refs.brightFill.style.width = `${brightPct}%`;

    // Interactive Sections strip
    const sections = Array.isArray(report.sections) ? report.sections : [];
    const totalDur = Math.max(0.001, report.duration || 1);
    if (sections.length > 0) {
      const stripHtml = sections
        .map((s, idx) => {
          const flex = Math.max(0.04, (s.end - s.start) / totalDur);
          const shortLabel = (s.end - s.start) / totalDur >= 0.14 ? escapeHtml(s.label) : '';
          return `<button type="button" class="section-seg" data-idx="${idx}" data-kind="${escapeHtml(s.label)}" data-seek="${s.start.toFixed(2)}" style="flex:${flex.toFixed(4)}" title="${escapeHtml(s.label)} · ${formatTime(s.start)} – ${formatTime(s.end)}">${shortLabel}</button>`;
        })
        .join('');
      this.refs.sectionsHost.innerHTML = `<div class="sections-strip">${stripHtml}</div>`;
    } else {
      this.refs.sectionsHost.innerHTML = '<div class="empty-hint">未能切分出明显段落变化。</div>';
    }

    // V2: scan telemetry badge + top instruments + 8-bar presence profile
    if (this.refs.scanBadge) {
      const modeTag = String(report.scanMode || 'worker').toUpperCase();
      if (Number.isFinite(report.scanTimeMs) && report.scanTimeMs > 0) {
        const tStr = report.scanTimeMs >= 1000
          ? `${(report.scanTimeMs / 1000).toFixed(2)}s`
          : `${Math.round(report.scanTimeMs)}ms`;
        this.refs.scanBadge.textContent = `${tStr} · ${modeTag}`;
      } else {
        this.refs.scanBadge.textContent = modeTag;
      }
    }

    if (this.refs.topInstruments) {
      const tops = Array.isArray(report.topInstruments) ? report.topInstruments.slice(0, 3) : [];
      this.refs.topInstruments.innerHTML = tops
        .map((it) => `<span class="mood-chip mood-chip--accent">${escapeHtml(it.label || it.id)} ${Math.round(clamp(it.score || 0, 0, 1) * 100)}%</span>`)
        .join('');
    }

    if (this.refs.instProfile) {
      const prof = report.instrumentProfile || {};
      const order = [
        ['kick', '鼓'],
        ['subBass', '低'],
        ['snare', '军'],
        ['hihat', '镲'],
        ['vocal', '声'],
        ['guitarKeys', '琴'],
        ['synthPad', '垫'],
        ['fxRiser', '效'],
      ];
      this.refs.instProfile.innerHTML = order
        .map(([k, lbl]) => {
          const pct = Math.round(clamp(prof[k] || 0, 0, 1) * 100);
          return `<div class="inst-col" title="${k}: ${pct}%"><div class="inst-col__bar"><div class="inst-col__fill" style="height:${Math.max(8, pct)}%"></div></div><span class="inst-col__lbl">${lbl}</span></div>`;
        })
        .join('');
    }

    // Jump-to-Events list (prefers V2 events, falls back to V1 drops)
    const evList = Array.isArray(report.events) && report.events.length > 0
      ? report.events.slice(0, 6)
      : (Array.isArray(report.drops) ? report.drops.map((d) => ({ ...d, type: 'drop' })) : []);
    this.refs.dropCount.textContent = String(evList.length);
    if (evList.length > 0) {
      this.refs.dropsHost.innerHTML = `<div class="drop-list">${evList
        .map(
          (d) => `
          <button type="button" class="drop-item" data-seek="${d.time.toFixed(2)}" data-ev-type="${escapeHtml(d.type || 'drop')}">
            <span class="drop-item__diamond drop-item__diamond--${escapeHtml(d.type || 'drop')}" aria-hidden="true"></span>
            <span class="drop-item__label">${escapeHtml(d.label || (d.type || 'DROP').toUpperCase())}</span>
            <span class="drop-item__time">${formatTime(d.time)}</span>
          </button>`
        )
        .join('')}</div>`;
    } else {
      this.refs.dropsHost.innerHTML = '<div class="empty-hint">此曲目动态平缓，适合在星云或墨韵模式静听。</div>';
    }
  }

  setCurrentTime(timeSec) {
    if (!this.report || !Array.isArray(this.report.sections)) return;
    const idx = this.report.sections.findIndex((s) => timeSec >= s.start && timeSec < s.end);
    if (idx === this.activeSectionIdx) return;
    this.activeSectionIdx = idx;
    const segs = this.refs.sectionsHost.querySelectorAll('.section-seg');
    segs.forEach((el, i) => el.classList.toggle('is-active', i === idx));
    this.refs.sectionActive.textContent = idx >= 0 ? this.report.sections[idx].label.toUpperCase() : '--';
  }

  updateLive(features) {
    if (!features) return;
    const energyPct = Math.round(clamp(features.energy || 0, 0, 1) * 100);
    this.refs.energyVal.textContent = `${energyPct}%`;

    if (this.isLiveMic) {
      if (Number.isFinite(features.bpm) && features.bpm > 0) {
        this.refs.bpm.textContent = String(Math.round(features.bpm));
      }
      const b = clamp(features.bass || 0, 0, 1);
      const m = clamp(features.mid || 0, 0, 1);
      const h = clamp(features.high || 0, 0, 1);
      const s = Math.max(0.05, b + m + h);
      const bp = Math.round((b / s) * 100);
      const mp = Math.round((m / s) * 100);
      const hp = Math.max(0, 100 - bp - mp);
      this.refs.bandBassFill.style.width = `${bp}%`;
      this.refs.bandBassPct.textContent = `${bp}%`;
      this.refs.bandMidFill.style.width = `${mp}%`;
      this.refs.bandMidPct.textContent = `${mp}%`;
      this.refs.bandHighFill.style.width = `${hp}%`;
      this.refs.bandHighPct.textContent = `${hp}%`;
      const centPct = Math.round(clamp(features.centroid || 0, 0, 1) * 100);
      this.refs.brightVal.textContent = `${centPct}`;
      this.refs.brightFill.style.width = `${centPct}%`;
      const dynLive = Math.round(clamp((features.peak || 0) - (features.energy || 0) * 0.45, 0, 1) * 100);
      this.refs.dynVal.textContent = `${dynLive}`;
      this.refs.dynFill.style.width = `${dynLive}%`;
    }

    // Mini spectrum bar chart
    const ctx = this.miniCtx;
    const canvas = this.refs.miniCanvas;
    if (!ctx || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const spec = features.spectrum;
    const bars = 28;
    const gap = 3;
    const bw = (w - gap * (bars - 1)) / bars;

    const grad = ctx.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, this.secondaryHex);
    grad.addColorStop(1, this.accentHex);
    ctx.fillStyle = grad;

    for (let i = 0; i < bars; i++) {
      let val = 0.06;
      if (spec && spec.length > 0) {
        const start = Math.floor((i / bars) * spec.length * 0.9);
        const end = Math.max(start + 1, Math.floor(((i + 1) / bars) * spec.length * 0.9));
        let sum = 0;
        for (let k = start; k < end; k++) sum += spec[k] || 0;
        val = clamp(sum / (end - start), 0.05, 1);
      }
      const bh = Math.max(2, val * (h - 2));
      ctx.beginPath();
      ctx.roundRect(i * (bw + gap), h - bh, bw, bh, 1.5);
      ctx.fill();
    }
  }

  destroy() {
    this.drawerEl.innerHTML = '';
  }
}
