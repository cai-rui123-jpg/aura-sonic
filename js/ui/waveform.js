// js/ui/waveform.js — High-DPI Interactive Full-Song Waveform Scrubber
// Displays energy heatmap gradient, progress fill, section bands, and clickable Drop markers.

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function hexToRgb(hex, fallback = [94, 242, 214]) {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) ? fallback : [r, g, b];
  }
  if (clean.length !== 6) return fallback;
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpRgb(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

function rgba(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export class WaveformScrubber {
  constructor(hostEl, { onSeek } = {}) {
    this.hostEl = hostEl;
    this.onSeek = typeof onSeek === 'function' ? onSeek : () => {};

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'waveform-canvas';
    this.ctx = this.canvas.getContext('2d');

    this.tooltip = document.createElement('div');
    this.tooltip.className = 'waveform-tooltip';
    this.hostEl.appendChild(this.canvas);
    this.hostEl.appendChild(this.tooltip);

    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.report = null;
    this.currentTime = 0;
    this.duration = 0;
    this.isLive = false;
    this.liveHistory = new Float32Array(96);
    this.liveCursor = 0;

    this.primaryRgb = [94, 242, 214];
    this.secondaryRgb = [124, 108, 255];
    this.accentRgb = [255, 126, 179];
    this.highlightRgb = [235, 255, 252];

    this.hoverRatio = -1;
    this.hoverDrop = null;
    this.isDragging = false;
    this.rafPending = false;

    this._bindEvents();
    this._setupResize();
    this.resize();
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (this.isLive || this.duration <= 0) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      this.canvas.setPointerCapture(e.pointerId);
      const hitDrop = this._findDropNearEvent(e);
      if (hitDrop && !this.isDragging) {
        this.isDragging = false;
        this.onSeek(hitDrop.time, hitDrop);
        return;
      }
      this.isDragging = true;
      this._seekFromEvent(e);
    };

    this._onPointerMove = (e) => {
      if (this.isLive) {
        this._hideTooltip();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      this.hoverRatio = ratio;
      this.hoverDrop = this._findDropNearEvent(e);

      if (this.isDragging && this.duration > 0) {
        this._seekFromEvent(e);
      }
      this._updateTooltip(ratio, rect.width);
      this._scheduleRender();
    };

    this._onPointerUp = (e) => {
      if (this.isDragging) {
        this.isDragging = false;
        try {
          this.canvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    };

    this._onPointerLeave = () => {
      if (!this.isDragging) {
        this.hoverRatio = -1;
        this.hoverDrop = null;
        this._hideTooltip();
        this._scheduleRender();
      }
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('pointerleave', this._onPointerLeave);
  }

  _setupResize() {
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.hostEl);
    } else {
      this._onWinResize = () => this.resize();
      window.addEventListener('resize', this._onWinResize);
    }
  }

  _getEvents() {
    if (!this.report) return [];
    if (Array.isArray(this.report.events) && this.report.events.length > 0) {
      return this.report.events;
    }
    if (Array.isArray(this.report.drops) && this.report.drops.length > 0) {
      return this.report.drops.map((d) => ({ ...d, type: 'drop' }));
    }
    return [];
  }

  _findDropNearEvent(e) {
    const events = this._getEvents();
    if (events.length === 0 || this.duration <= 0) {
      return null;
    }
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const hitRadius = 11;
    let best = null;
    let bestDist = hitRadius;
    for (const ev of events) {
      const dx = Math.abs((ev.time / this.duration) * rect.width - px);
      if (dx <= bestDist) {
        best = ev;
        bestDist = dx;
      }
    }
    return best;
  }

  _seekFromEvent(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || this.duration <= 0) return;
    const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const t = ratio * this.duration;
    this.currentTime = t;
    this.onSeek(t, null);
    this._scheduleRender();
  }

  _updateTooltip(ratio, width) {
    if (this.duration <= 0 || ratio < 0) {
      this._hideTooltip();
      return;
    }
    const leftPx = clamp(ratio * width, 44, Math.max(44, width - 44));
    this.tooltip.style.left = `${leftPx}px`;
    if (this.hoverDrop) {
      const evType = (this.hoverDrop.type || 'drop').toUpperCase();
      this.tooltip.classList.add('is-drop');
      this.tooltip.textContent = `${evType} · ${formatTime(this.hoverDrop.time)} · ${this.hoverDrop.label || '关键节点'}`;
    } else {
      this.tooltip.classList.remove('is-drop');
      const t = ratio * this.duration;
      const sec = this._findSectionAt(t);
      this.tooltip.textContent = sec
        ? `${formatTime(t)} · ${sec.label.toUpperCase()}`
        : formatTime(t);
    }
    this.tooltip.classList.add('is-visible');
  }

  _hideTooltip() {
    this.tooltip.classList.remove('is-visible', 'is-drop');
  }

  _findSectionAt(timeSec) {
    if (!this.report || !Array.isArray(this.report.sections)) return null;
    return this.report.sections.find((s) => timeSec >= s.start && timeSec < s.end) || null;
  }

  setPalette(palette) {
    if (!palette) return;
    this.primaryRgb = hexToRgb(palette.primary, this.primaryRgb);
    this.secondaryRgb = hexToRgb(palette.secondary, this.secondaryRgb);
    this.accentRgb = hexToRgb(palette.accent, this.accentRgb);
    this.highlightRgb = hexToRgb(palette.highlight, this.highlightRgb);
    this._scheduleRender();
  }

  setReport(report) {
    this.report = report || null;
    if (report && Number.isFinite(report.duration)) {
      this.duration = report.duration;
    }
    this._scheduleRender();
  }

  setProgress(timeSec, durationSec) {
    if (Number.isFinite(timeSec)) this.currentTime = Math.max(0, timeSec);
    if (Number.isFinite(durationSec) && durationSec > 0) this.duration = durationSec;
    this._scheduleRender();
  }

  setLiveMode(active, energy = 0) {
    this.isLive = Boolean(active);
    if (this.isLive) {
      this.liveHistory[this.liveCursor] = clamp(energy, 0, 1);
      this.liveCursor = (this.liveCursor + 1) % this.liveHistory.length;
    }
    this._scheduleRender();
  }

  pushLiveLevel(energy) {
    if (!this.isLive) return;
    this.liveHistory[this.liveCursor] = clamp(energy, 0, 1);
    this.liveCursor = (this.liveCursor + 1) % this.liveHistory.length;
    this._scheduleRender();
  }

  reset() {
    this.report = null;
    this.currentTime = 0;
    this.duration = 0;
    this.isLive = false;
    this.liveHistory.fill(0);
    this._hideTooltip();
    this._scheduleRender();
  }

  resize() {
    const rect = this.hostEl.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(32, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.render();
  }

  _scheduleRender() {
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.render();
    });
  }

  render() {
    const ctx = this.ctx;
    if (!ctx || this.width <= 0 || this.height <= 0) return;

    const w = this.width;
    const h = this.height;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    if (this.isLive) {
      this._renderLiveRibbon(ctx, w, h);
      ctx.restore();
      return;
    }

    const sectionBandH = 7;
    const waveTop = sectionBandH + 4;
    const waveH = h - waveTop - 4;
    const midY = waveTop + waveH * 0.54;
    const progressRatio = this.duration > 0 ? clamp(this.currentTime / this.duration, 0, 1) : 0;

    // 1. Subtle section bands along top edge
    if (this.report && Array.isArray(this.report.sections) && this.duration > 0) {
      for (const sec of this.report.sections) {
        const x0 = clamp((sec.start / this.duration) * w, 0, w);
        const x1 = clamp((sec.end / this.duration) * w, x0, w);
        const sw = Math.max(1, x1 - x0 - 1);
        let fill = 'rgba(255,255,255,0.08)';
        if (sec.label === 'Drop') fill = rgba(this.primaryRgb, 0.52);
        else if (sec.label === 'Build') fill = rgba(this.secondaryRgb, 0.36);
        else if (sec.label === 'Break') fill = rgba(this.accentRgb, 0.25);
        else if (sec.label === 'Intro' || sec.label === 'Outro') fill = 'rgba(190,200,225,0.14)';
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.roundRect(x0 + 0.5, 1.5, sw, sectionBandH - 2.5, 2.5);
        ctx.fill();
      }
    }

    // 2. Center subtle baseline
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, midY - 0.5, w, 1);

    // 3. Waveform bars (with energy heatmap gradient)
    const peaks =
      this.report && Array.isArray(this.report.energyPeaks) && this.report.energyPeaks.length > 0
        ? this.report.energyPeaks
        : null;
    const curve =
      this.report && Array.isArray(this.report.energyCurve) && this.report.energyCurve.length > 0
        ? this.report.energyCurve
        : peaks;

    const barStep = w < 420 ? 3.5 : 3.2;
    const barW = Math.max(1.5, barStep - 1.35);
    const barCount = Math.max(36, Math.floor((w - 8) / barStep));

    for (let i = 0; i < barCount; i++) {
      const r = i / Math.max(1, barCount - 1);
      const x = 4 + i * barStep;
      let amp = 0.08;
      let heat = 0.2;

      if (peaks) {
        const idx = Math.min(peaks.length - 1, Math.floor(r * peaks.length));
        amp = clamp(peaks[idx], 0.05, 1);
        const cIdx = Math.min(curve.length - 1, Math.floor(r * curve.length));
        heat = clamp(curve[cIdx], 0, 1);
      } else {
        // Idle gentle decorative waveform groove
        amp = 0.08 + 0.09 * Math.abs(Math.sin(r * Math.PI * 6.5));
        heat = amp * 2;
      }

      const played = r <= progressRatio && this.duration > 0;
      const hovered = this.hoverRatio >= 0 && r <= this.hoverRatio && !played;

      // Energy heatmap interpolation: secondary (calm) -> primary (energetic) -> highlight (peak)
      const heatColor =
        heat < 0.6
          ? lerpRgb(this.secondaryRgb, this.primaryRgb, heat / 0.6)
          : lerpRgb(this.primaryRgb, heat > 0.85 ? this.highlightRgb : this.accentRgb, (heat - 0.6) / 0.4);

      if (played) {
        ctx.fillStyle = rgba(heatColor, 0.96);
      } else if (hovered) {
        ctx.fillStyle = rgba(heatColor, 0.48);
      } else {
        ctx.fillStyle = rgba(peaks ? heatColor : [165, 178, 210], peaks ? 0.24 : 0.14);
      }

      const bh = Math.max(2, amp * waveH * 0.94);
      const by = midY - bh * 0.52;
      ctx.beginPath();
      ctx.roundRect(x, by, barW, bh, 1.2);
      ctx.fill();
    }

    // 4. Detected Multi-Event Markers (Drop / Riser / Impact / Break)
    const events = this._getEvents();
    if (events.length > 0 && this.duration > 0) {
      for (const ev of events) {
        const dx = clamp((ev.time / this.duration) * w, 6, w - 6);
        const isHot = this.hoverDrop === ev;
        const type = ev.type || 'drop';

        if (type === 'drop') {
          ctx.strokeStyle = rgba(this.accentRgb, isHot ? 0.96 : 0.55);
          ctx.lineWidth = isHot ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.moveTo(dx, sectionBandH + 1);
          ctx.lineTo(dx, h - 2);
          ctx.stroke();

          ctx.save();
          ctx.translate(dx, sectionBandH + 2.5);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = isHot ? rgba(this.highlightRgb, 1) : rgba(this.primaryRgb, 0.96);
          const s = isHot ? 5.2 : 4.2;
          ctx.fillRect(-s / 2, -s / 2, s, s);
          ctx.restore();
        } else if (type === 'riser') {
          ctx.strokeStyle = rgba(this.secondaryRgb, isHot ? 0.9 : 0.42);
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(dx, sectionBandH + 2);
          ctx.lineTo(dx, h - 3);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = isHot ? rgba(this.highlightRgb, 1) : rgba(this.secondaryRgb, 0.95);
          ctx.beginPath();
          ctx.moveTo(dx, sectionBandH - 0.5);
          ctx.lineTo(dx - 3.6, sectionBandH + 5);
          ctx.lineTo(dx + 3.6, sectionBandH + 5);
          ctx.closePath();
          ctx.fill();
        } else if (type === 'impact') {
          ctx.fillStyle = isHot ? rgba(this.highlightRgb, 1) : rgba(this.accentRgb, 0.92);
          ctx.beginPath();
          ctx.arc(dx, sectionBandH + 2.5, isHot ? 3.4 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // break
          ctx.strokeStyle = isHot ? rgba(this.highlightRgb, 0.95) : 'rgba(220,228,248,0.58)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(dx, sectionBandH + 2.5, isHot ? 3.2 : 2.4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // 5. Hover ghost cursor
    if (this.hoverRatio >= 0 && this.duration > 0) {
      const hx = this.hoverRatio * w;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, waveTop - 2);
      ctx.lineTo(hx, h - 2);
      ctx.stroke();
    }

    // 6. Active Playhead with subtle halo
    if (this.duration > 0) {
      const px = clamp(progressRatio * w, 1, w - 1);
      const grad = ctx.createLinearGradient(px - 10, 0, px + 10, 0);
      grad.addColorStop(0, rgba(this.primaryRgb, 0));
      grad.addColorStop(0.5, rgba(this.primaryRgb, 0.34));
      grad.addColorStop(1, rgba(this.primaryRgb, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(px - 10, 0, 20, h);

      ctx.strokeStyle = rgba(this.highlightRgb, 0.98);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(px, 1);
      ctx.lineTo(px, h - 1);
      ctx.stroke();
    }

    ctx.restore();
  }

  _renderLiveRibbon(ctx, w, h) {
    const midY = h * 0.5;
    const len = this.liveHistory.length;
    const step = w / Math.max(1, len - 1);

    ctx.strokeStyle = rgba(this.primaryRgb, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    for (let i = 0; i < len; i++) {
      const idx = (this.liveCursor + i) % len;
      const val = this.liveHistory[idx];
      const amp = Math.max(2, val * h * 0.78);
      const x = i * step;
      const age = i / len;
      const color = lerpRgb(this.secondaryRgb, this.primaryRgb, age);
      ctx.fillStyle = rgba(color, 0.22 + age * 0.72);
      ctx.beginPath();
      ctx.roundRect(x - 1, midY - amp / 2, Math.max(1.8, step - 1.4), amp, 1.2);
      ctx.fill();
    }
  }

  destroy() {
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    if (this._ro) this._ro.disconnect();
    if (this._onWinResize) window.removeEventListener('resize', this._onWinResize);
    this.hostEl.innerHTML = '';
  }
}
