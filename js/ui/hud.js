// js/ui/hud.js — Top Bar, Welcome Overlay, Mode Pills, Drag Halo, Auto-hide & Toasts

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

export function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class HudController {
  constructor({ demoTracks = [], visualModes = [], palettes = {}, callbacks = {} } = {}) {
    this.demoTracks = demoTracks;
    this.visualModes = visualModes;
    this.palettes = palettes;
    this.cb = callbacks;

    this.idleTimer = null;
    this.dragCounter = 0;
    this.isPlaying = false;
    this.isZen = false;
    this.hasTrack = false;
    this.isDrawerOpen = false;
    this.isRecording = false;
    this.recordStartMs = 0;
    this.recordTick = null;

    this._cacheRefs();
    this._renderDemoCards();
    this._renderModePills();
    this._bindEvents();
  }

  _cacheRefs() {
    const id = (s) => document.getElementById(s);
    this.el = {
      topbar: id('hud-topbar'),
      btnHome: id('btn-home'),
      trackPillTitle: id('track-pill-title'),
      trackPillMeta: id('track-pill-meta'),
      btnUpload: id('btn-upload'),
      btnSpatial: id('btn-spatial'),
      btnPresets: id('btn-presets'),
      btnMic: id('btn-mic'),
      btnAnalysis: id('btn-toggle-analysis'),
      btnInspector: id('btn-toggle-inspector'),
      btnZen: id('btn-zen'),
      btnFullscreen: id('btn-fullscreen'),
      btnFormPrev: id('btn-form-prev'),
      btnFormNext: id('btn-form-next'),
      formPillLabel: id('form-pill-label'),
      btnRandomPreset: id('btn-random-preset'),
      scanTelemetry: id('scan-telemetry'),
      scanStage: id('scan-stage'),
      scanMs: id('scan-ms'),
      scanFill: id('scan-fill'),
      orbitHint: id('orbit-hint'),
      fileInput: id('audio-file-input'),
      welcomeDropzone: id('welcome-dropzone'),
      btnWelcomePick: id('btn-welcome-pick'),
      demoGrid: id('demo-cards-grid'),
      analysisDrawer: id('analysis-drawer'),
      inspectorDrawer: id('inspector-drawer'),
      dock: id('hud-dock'),
      btnPlay: id('btn-play'),
      timeCurrent: id('time-current'),
      timeTotal: id('time-total'),
      modePills: id('mode-pills'),
      btnMute: id('btn-mute'),
      volumeSlider: id('volume-slider'),
      btnSnapshot: id('btn-snapshot'),
      btnRecord: id('btn-record'),
      recordLabel: id('record-label'),
      zenRestore: id('zen-restore-pill'),
      toastHost: id('toast-host'),
      snapshotFlash: id('snapshot-flash'),
    };
  }

  _renderDemoCards() {
    if (!this.el.demoGrid) return;
    this.el.demoGrid.innerHTML = this.demoTracks
      .map((t) => {
        const pal = this.palettes[t.moodId] || {};
        const accent = pal.primary || '#5ef2d6';
        const accent2 = pal.secondary || '#7c6cff';
        const glow = pal.glowHex
          ? `${pal.glowHex}44`
          : 'rgba(94, 242, 214, 0.25)';
        const tags = Array.isArray(t.tags)
          ? t.tags.slice(0, 3).map((tag) => `<span class="demo-card__tag">${escapeHtml(tag)}</span>`).join('')
          : '';
        return `
          <button
            type="button"
            class="demo-card"
            data-demo-id="${escapeHtml(t.id)}"
            style="--demo-accent:${accent};--demo-accent-2:${accent2};--demo-glow:${glow};"
          >
            <div class="demo-card__head">
              <span class="demo-card__orb" aria-hidden="true"></span>
              <span class="demo-card__bpm">${Math.round(t.bpm || 0)} BPM</span>
            </div>
            <div class="demo-card__title">${escapeHtml(t.title)}</div>
            <div class="demo-card__sub">${escapeHtml(t.subtitle || '')}</div>
            <div class="demo-card__tags">${tags}</div>
          </button>`;
      })
      .join('');
  }

  _renderModePills() {
    if (!this.el.modePills) return;
    this.el.modePills.innerHTML = this.visualModes
      .map(
        (m, i) => `
        <button
          type="button"
          class="mode-pill"
          data-mode-id="${escapeHtml(m.id)}"
          title="${escapeHtml(m.enName || '')} · 快捷键 ${m.index || i + 1}"
        >
          <span class="mode-pill__idx">${m.index || i + 1}</span>
          <span>${escapeHtml(m.name)}</span>
        </button>`
      )
      .join('');
  }

  _bindEvents() {
    const openPicker = () => {
      if (this.el.fileInput) {
        this.el.fileInput.value = '';
        this.el.fileInput.click();
      }
    };

    this.el.btnUpload?.addEventListener('click', openPicker);
    this.el.btnWelcomePick?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPicker();
    });
    this.el.welcomeDropzone?.addEventListener('click', openPicker);
    this.el.welcomeDropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPicker();
      }
    });

    this.el.fileInput?.addEventListener('change', () => {
      const file = this.el.fileInput.files?.[0];
      if (file) this.cb.onFileSelected?.(file);
    });

    this.el.btnHome?.addEventListener('click', () => this.cb.onHomeClick?.());
    this.el.btnSpatial?.addEventListener('click', () => this.cb.onToggleSpatial?.());
    this.el.btnPresets?.addEventListener('click', () => this.cb.onTogglePresets?.());
    this.el.btnMic?.addEventListener('click', () => this.cb.onToggleMic?.());
    this.el.btnFormPrev?.addEventListener('click', () => this.cb.onCycleFormation?.(-1));
    this.el.btnFormNext?.addEventListener('click', () => this.cb.onCycleFormation?.(1));
    this.el.btnRandomPreset?.addEventListener('click', () => this.cb.onRandomPreset?.());
    this.el.btnAnalysis?.addEventListener('click', () => this.cb.onToggleAnalysis?.());
    this.el.btnInspector?.addEventListener('click', () => this.cb.onToggleInspector?.());
    this.el.btnZen?.addEventListener('click', () => this.cb.onToggleZen?.());
    this.el.zenRestore?.addEventListener('click', () => this.cb.onToggleZen?.());
    this.el.btnFullscreen?.addEventListener('click', () => this.cb.onToggleFullscreen?.());
    this.el.btnPlay?.addEventListener('click', () => this.cb.onTogglePlay?.());
    this.el.btnMute?.addEventListener('click', () => this.cb.onToggleMute?.());
    this.el.btnSnapshot?.addEventListener('click', () => this.cb.onSnapshot?.());
    this.el.btnRecord?.addEventListener('click', () => this.cb.onToggleRecord?.());

    this.el.volumeSlider?.addEventListener('input', () => {
      const v = clamp(parseFloat(this.el.volumeSlider.value), 0, 1);
      this._updateVolumeFill(v);
      this.cb.onVolumeChange?.(v);
    });

    this.el.demoGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-demo-id]');
      if (!card) return;
      this.cb.onDemoSelected?.(card.dataset.demoId);
    });

    this.el.modePills?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-mode-id]');
      if (!pill) return;
      this.cb.onModeChange?.(pill.dataset.modeId);
    });

    // Global drag & drop halo
    window.addEventListener('dragenter', (e) => {
      if (!this._hasFiles(e)) return;
      e.preventDefault();
      this.dragCounter++;
      document.body.classList.add('is-dragover');
    });

    window.addEventListener('dragover', (e) => {
      if (!this._hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });

    window.addEventListener('dragleave', (e) => {
      if (!this._hasFiles(e)) return;
      this.dragCounter = Math.max(0, this.dragCounter - 1);
      if (this.dragCounter === 0) {
        document.body.classList.remove('is-dragover');
      }
    });

    window.addEventListener('drop', (e) => {
      if (!this._hasFiles(e)) return;
      e.preventDefault();
      this.dragCounter = 0;
      document.body.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this.cb.onFileSelected?.(file);
    });

    // Auto-hide HUD after idle pointer when playing
    const wake = () => this.wakeHud();
    window.addEventListener('pointermove', wake, { passive: true });
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake, { passive: true });
  }

  _hasFiles(e) {
    const types = e.dataTransfer?.types;
    if (!types) return false;
    return Array.from(types).includes('Files');
  }

  _updateVolumeFill(v) {
    if (!this.el.volumeSlider) return;
    this.el.volumeSlider.style.setProperty('--fill', `${Math.round(clamp(v, 0, 1) * 100)}%`);
  }

  setHasTrack(hasTrack) {
    this.hasTrack = Boolean(hasTrack);
    document.body.classList.toggle('has-track', this.hasTrack);
    if (!this.hasTrack) {
      document.body.classList.remove('dock-idle');
      clearTimeout(this.idleTimer);
    }
  }

  setPlaying(playing) {
    this.isPlaying = Boolean(playing);
    document.body.classList.toggle('is-playing', this.isPlaying);
    if (this.isPlaying) {
      this.wakeHud();
    } else {
      document.body.classList.remove('dock-idle');
      clearTimeout(this.idleTimer);
    }
  }

  setLiveMic(active) {
    document.body.classList.toggle('is-live-mic', Boolean(active));
    this.el.btnMic?.setAttribute('aria-pressed', String(Boolean(active)));
  }

  setSpatialMode(active) {
    this.el.btnSpatial?.setAttribute('aria-pressed', String(Boolean(active)));
    document.body.classList.toggle('is-spatial-audio', Boolean(active));
  }

  setPresetsOpen(open) {
    this.el.btnPresets?.setAttribute('aria-pressed', String(Boolean(open)));
  }

  setFormationLabel(name) {
    if (this.el.formPillLabel) this.el.formPillLabel.textContent = name || '球体';
  }

  dismissOrbitHint() {
    this.el.orbitHint?.classList.add('is-dismissed');
  }

  showScanProgress({ pct = 0, elapsedMs = 0, stage = '正在极速解析音频频谱与 8 路乐器…' } = {}) {
    if (!this.el.scanTelemetry) return;
    this.el.scanTelemetry.classList.add('is-visible');
    this.el.scanTelemetry.classList.remove('is-done');
    if (this.el.scanStage) this.el.scanStage.textContent = stage;
    if (this.el.scanMs) this.el.scanMs.textContent = `${Math.round(elapsedMs)} ms`;
    if (this.el.scanFill) this.el.scanFill.style.width = `${clamp(pct, 0, 100).toFixed(1)}%`;
  }

  finishScanProgress(elapsedMs = 0) {
    if (!this.el.scanTelemetry) return;
    const secStr = elapsedMs >= 1000 ? `${(elapsedMs / 1000).toFixed(2)}s` : `${Math.round(elapsedMs)}ms`;
    this.el.scanTelemetry.classList.add('is-visible', 'is-done');
    if (this.el.scanStage) this.el.scanStage.textContent = `${secStr} 解析完成 · 8 路乐器已就绪`;
    if (this.el.scanMs) this.el.scanMs.textContent = '100%';
    if (this.el.scanFill) this.el.scanFill.style.width = '100%';
    clearTimeout(this._scanHideTimer);
    this._scanHideTimer = setTimeout(() => {
      this.el.scanTelemetry?.classList.remove('is-visible', 'is-done');
    }, 2800);
  }

  hideScanProgress() {
    clearTimeout(this._scanHideTimer);
    this.el.scanTelemetry?.classList.remove('is-visible', 'is-done');
  }

  setMuted(muted, volume) {
    document.body.classList.toggle('is-muted', Boolean(muted));
    if (Number.isFinite(volume) && this.el.volumeSlider) {
      this.el.volumeSlider.value = String(volume);
      this._updateVolumeFill(muted ? 0 : volume);
    }
  }

  setActiveMode(modeId) {
    this.el.modePills?.querySelectorAll('[data-mode-id]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.modeId === modeId);
    });
  }

  setTrackPill(title, meta) {
    if (this.el.trackPillTitle) this.el.trackPillTitle.textContent = title || '待机呼吸态';
    if (this.el.trackPillMeta) this.el.trackPillMeta.textContent = meta || 'WEBGL2';
  }

  setTime(currentSec, totalSec, isLive = false) {
    if (this.el.timeCurrent) {
      this.el.timeCurrent.textContent = isLive ? 'LIVE' : formatTime(currentSec);
    }
    if (this.el.timeTotal) {
      this.el.timeTotal.textContent = isLive ? 'MIC' : formatTime(totalSec);
    }
  }

  setDrawerState(kind, open) {
    if (kind === 'analysis') {
      this.el.analysisDrawer?.classList.toggle('is-open', open);
      this.el.analysisDrawer?.setAttribute('aria-hidden', String(!open));
      this.el.btnAnalysis?.setAttribute('aria-pressed', String(open));
    } else if (kind === 'inspector') {
      this.el.inspectorDrawer?.classList.toggle('is-open', open);
      this.el.inspectorDrawer?.setAttribute('aria-hidden', String(!open));
      this.el.btnInspector?.setAttribute('aria-pressed', String(open));
    }
    this.isDrawerOpen =
      Boolean(this.el.analysisDrawer?.classList.contains('is-open')) ||
      Boolean(this.el.inspectorDrawer?.classList.contains('is-open'));
    if (this.isDrawerOpen) {
      document.body.classList.remove('dock-idle');
      clearTimeout(this.idleTimer);
    }
  }

  setZenMode(zen) {
    this.isZen = Boolean(zen);
    document.body.classList.toggle('ui-zen', this.isZen);
    this.el.btnZen?.setAttribute('aria-pressed', String(this.isZen));
    if (this.isZen) {
      clearTimeout(this.idleTimer);
    } else {
      this.wakeHud();
    }
  }

  setRecording(recording) {
    this.isRecording = Boolean(recording);
    this.el.btnRecord?.classList.toggle('is-recording', this.isRecording);
    this.el.btnRecord?.setAttribute('aria-pressed', String(this.isRecording));
    clearInterval(this.recordTick);

    if (this.isRecording) {
      this.recordStartMs = Date.now();
      this.el.recordLabel.textContent = '00:00';
      this.recordTick = setInterval(() => {
        const sec = Math.floor((Date.now() - this.recordStartMs) / 1000);
        this.el.recordLabel.textContent = formatTime(sec);
      }, 250);
    } else {
      this.el.recordLabel.textContent = 'REC';
    }
  }

  wakeHud() {
    document.body.classList.remove('dock-idle');
    clearTimeout(this.idleTimer);
    if (!this.isPlaying || !this.hasTrack || this.isZen || this.isDrawerOpen || this.isRecording) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      if (this.isPlaying && this.hasTrack && !this.isZen && !this.isDrawerOpen && !this.isRecording) {
        document.body.classList.add('dock-idle');
      }
    }, 3400);
  }

  triggerSnapshotFlash() {
    if (!this.el.snapshotFlash) return;
    this.el.snapshotFlash.classList.add('is-flashing');
    setTimeout(() => this.el.snapshotFlash.classList.remove('is-flashing'), 90);
  }

  showToast(message, variant = 'default', durationMs = 2600) {
    if (!this.el.toastHost) return;
    const node = document.createElement('div');
    node.className = `toast${variant === 'accent' ? ' toast--accent' : variant === 'error' ? ' toast--error' : ''}`;
    node.textContent = message;
    this.el.toastHost.appendChild(node);

    setTimeout(() => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 340);
    }, durationMs);
  }

  applyPaletteCssVars(palette) {
    if (!palette) return;
    const root = document.documentElement.style;
    if (palette.primary) root.setProperty('--accent', palette.primary);
    if (palette.secondary) root.setProperty('--accent-2', palette.secondary);
    if (palette.accent) root.setProperty('--accent-3', palette.accent);
    if (palette.highlight) root.setProperty('--accent-highlight', palette.highlight);
    if (palette.glowHex) {
      root.setProperty('--accent-glow', `${palette.glowHex}5c`);
    } else if (palette.primary) {
      root.setProperty('--accent-glow', `${palette.primary}5c`);
    }
  }
}
