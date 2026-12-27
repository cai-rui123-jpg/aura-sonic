// js/ui/preset-browser.js — 576-Effect Visual Matrix Browser Modal
// Displays 6 3D Architectures × 8 Formations × 12 Studio Palettes = 576 real combinations.
// Uses chunked progressive rendering (48 cards per batch) for instant 60fps browsing on i5-7200U.

const FAVORITES_KEY = 'aura-sonic-favs-v2';
const PAGE_SIZE = 48;

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveFavorites(favSet) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favSet]));
  } catch {
    // ignore storage errors
  }
}

export class PresetBrowser {
  constructor(modalEl, {
    architectures = [],
    formations = [],
    palettes = {},
    presets = [],
    curated = [],
    totalPresets = 576,
    filterFn = null,
    callbacks = {},
  } = {}) {
    this.modalEl = modalEl;
    this.architectures = architectures;
    this.formations = formations;
    this.palettes = palettes;
    this.presets = presets;
    this.curated = curated;
    this.totalPresets = totalPresets;
    this.filterFn = filterFn;
    this.cb = callbacks;

    this.isOpen = false;
    this.tab = 'curated'; // 'curated' | 'all' | 'favorites'
    this.query = '';
    this.filterArch = '';
    this.filterForm = '';
    this.filterPal = '';
    this.activePresetId = '';
    this.autoEvolve = true;
    this.displayCount = PAGE_SIZE;
    this.favorites = loadFavorites();

    this._filtered = [];
    this._renderShell();
    this._cacheRefs();
    this._bindEvents();
    this._refreshList(true);
  }

  _renderShell() {
    if (!this.modalEl) return;

    const archChips = [
      `<button type="button" class="pb-chip is-active" data-arch="">全部架构</button>`,
      ...this.architectures.map(
        (a) => `<button type="button" class="pb-chip" data-arch="${escapeHtml(a.id)}">${escapeHtml(a.name)}</button>`
      ),
    ].join('');

    const formChips = [
      `<button type="button" class="pb-chip is-active" data-form="">全部形态</button>`,
      ...this.formations.map(
        (f) => `<button type="button" class="pb-chip" data-form="${escapeHtml(f.id)}">${escapeHtml(f.name)}</button>`
      ),
    ].join('');

    const palChips = [
      `<button type="button" class="pb-chip is-active" data-pal="">全部色盘</button>`,
      ...Object.values(this.palettes).map(
        (p) => `
          <button type="button" class="pb-chip pb-chip--pal" data-pal="${escapeHtml(p.id)}" title="${escapeHtml(p.name)}">
            <span class="pb-chip__dot" style="background:linear-gradient(135deg,${p.primary},${p.secondary})"></span>
            <span>${escapeHtml((p.name || p.id).slice(0, 2))}</span>
          </button>`
      ),
    ].join('');

    this.modalEl.innerHTML = `
      <div class="pb-backdrop" data-action="close"></div>
      <div class="pb-sheet" role="dialog" aria-modal="true" aria-label="百变视界 576 效果矩阵">
        <header class="pb-header">
          <div class="pb-header__left">
            <div class="pb-title">百变视界 <span class="pb-count-badge">${this.totalPresets}</span></div>
            <div class="pb-sub">6 大 3D 环绕架构 × 8 重几何形态 × 12 大师色盘 · 实时组合矩阵</div>
          </div>

          <div class="pb-header__actions">
            <label class="pb-switch-wrap" title="随曲目段落与 Drop/Break 自动演进视界">
              <span class="pb-switch-label">自动演进 <span class="mono-tag">EVOLVE</span></span>
              <button type="button" class="switch-btn" role="switch" aria-checked="true" data-action="auto-evolve"></button>
            </label>

            <button type="button" class="pb-random-btn" data-action="random" title="随机切换一个视界效果 (R)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M16 3h5v5" />
                <path d="M4 20 21 3" />
                <path d="M21 16v5h-5" />
                <path d="m15 15 6 6" />
                <path d="M4 4l5 5" />
              </svg>
              <span>随机灵感 R</span>
            </button>

            <button type="button" class="drawer-close-btn" data-action="close" title="关闭 (Esc / G)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </header>

        <div class="pb-toolbar">
          <div class="pb-tabs" role="tablist">
            <button type="button" class="pb-tab is-active" data-tab="curated" role="tab">精选大师 ${this.curated.length}</button>
            <button type="button" class="pb-tab" data-tab="all" role="tab">全部视界 ${this.totalPresets}</button>
            <button type="button" class="pb-tab" data-tab="favorites" role="tab">我的收藏 <span data-ref="fav-count">${this.favorites.size}</span></button>
          </div>

          <div class="pb-search-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input type="text" class="pb-search" data-ref="search" placeholder="搜索场景名、架构、形态或情绪标签…" autocomplete="off" />
          </div>
        </div>

        <div class="pb-filters">
          <div class="pb-filter-row" data-ref="arch-row">${archChips}</div>
          <div class="pb-filter-row" data-ref="form-row">${formChips}</div>
          <div class="pb-filter-row" data-ref="pal-row">${palChips}</div>
        </div>

        <div class="pb-results-meta">
          <span data-ref="result-label">匹配 0 个实时视界</span>
          <button type="button" class="pb-clear-btn" data-action="clear-filters">清除筛选</button>
        </div>

        <div class="pb-grid-scroll" data-ref="scroll">
          <div class="pb-grid" data-ref="grid"></div>
          <div class="pb-more-wrap" data-ref="more-wrap" hidden>
            <button type="button" class="ghost-btn pb-more-btn" data-action="load-more">加载更多视界</button>
          </div>
        </div>
      </div>
    `;
  }

  _cacheRefs() {
    const q = (s) => this.modalEl.querySelector(`[data-ref="${s}"]`);
    this.refs = {
      favCount: q('fav-count'),
      search: q('search'),
      archRow: q('arch-row'),
      formRow: q('form-row'),
      palRow: q('pal-row'),
      resultLabel: q('result-label'),
      scroll: q('scroll'),
      grid: q('grid'),
      moreWrap: q('more-wrap'),
      moreBtn: this.modalEl.querySelector('[data-action="load-more"]'),
      autoEvolveBtn: this.modalEl.querySelector('[data-action="auto-evolve"]'),
    };
  }

  _bindEvents() {
    this.modalEl.querySelectorAll('[data-action="close"]').forEach((el) => {
      el.addEventListener('click', () => this.close());
    });

    this.modalEl.querySelector('[data-action="random"]')?.addEventListener('click', () => {
      this.cb.onRandom?.({
        archId: this.filterArch || undefined,
        paletteId: this.filterPal || undefined,
      });
    });

    this.refs.autoEvolveBtn?.addEventListener('click', () => {
      this.autoEvolve = !this.autoEvolve;
      this.refs.autoEvolveBtn.setAttribute('aria-checked', String(this.autoEvolve));
      this.cb.onAutoEvolveChange?.(this.autoEvolve);
    });

    this.modalEl.querySelectorAll('.pb-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.tab;
        this.modalEl.querySelectorAll('.pb-tab').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        this._refreshList(true);
      });
    });

    let searchTimer = null;
    this.refs.search?.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        this.query = this.refs.search.value.trim();
        this._refreshList(true);
      }, 90);
    });

    this.refs.archRow?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-arch]');
      if (!chip) return;
      this.filterArch = chip.dataset.arch;
      this._markChip(this.refs.archRow, chip);
      if (this.tab === 'curated' && this.filterArch) this._switchTab('all');
      else this._refreshList(true);
    });

    this.refs.formRow?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-form]');
      if (!chip) return;
      this.filterForm = chip.dataset.form;
      this._markChip(this.refs.formRow, chip);
      if (this.tab === 'curated' && this.filterForm) this._switchTab('all');
      else this._refreshList(true);
    });

    this.refs.palRow?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-pal]');
      if (!chip) return;
      this.filterPal = chip.dataset.pal;
      this._markChip(this.refs.palRow, chip);
      if (this.tab === 'curated' && this.filterPal) this._switchTab('all');
      else this._refreshList(true);
    });

    this.modalEl.querySelector('[data-action="clear-filters"]')?.addEventListener('click', () => {
      this.query = '';
      this.filterArch = '';
      this.filterForm = '';
      this.filterPal = '';
      if (this.refs.search) this.refs.search.value = '';
      this._markChip(this.refs.archRow, this.refs.archRow.querySelector('[data-arch=""]'));
      this._markChip(this.refs.formRow, this.refs.formRow.querySelector('[data-form=""]'));
      this._markChip(this.refs.palRow, this.refs.palRow.querySelector('[data-pal=""]'));
      this._refreshList(true);
    });

    this.refs.moreBtn?.addEventListener('click', () => {
      this.displayCount += PAGE_SIZE;
      this._renderCards();
    });

    this.refs.grid?.addEventListener('click', (e) => {
      const favBtn = e.target.closest('[data-fav-id]');
      if (favBtn) {
        e.stopPropagation();
        const id = favBtn.dataset.favId;
        this._toggleFavorite(id);
        return;
      }
      const card = e.target.closest('[data-preset-id]');
      if (!card) return;
      const id = card.dataset.presetId;
      const preset = this._filtered.find((p) => p.id === id)
        || this.curated.find((p) => p.id === id)
        || this.presets.find((p) => p.id === id);
      if (preset) {
        this.activePresetId = preset.id;
        this._markActiveCard();
        this.cb.onSelect?.(preset);
      }
    });
  }

  _switchTab(tab) {
    this.tab = tab;
    this.modalEl.querySelectorAll('.pb-tab').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.tab === tab);
    });
    this._refreshList(true);
  }

  _markChip(row, activeBtn) {
    row?.querySelectorAll('.pb-chip').forEach((c) => c.classList.toggle('is-active', c === activeBtn));
  }

  _toggleFavorite(id) {
    if (this.favorites.has(id)) {
      this.favorites.delete(id);
    } else {
      this.favorites.add(id);
    }
    saveFavorites(this.favorites);
    if (this.refs.favCount) this.refs.favCount.textContent = String(this.favorites.size);

    if (this.tab === 'favorites') {
      this._refreshList(false);
    } else {
      const btn = this.refs.grid.querySelector(`[data-fav-id="${CSS.escape(id)}"]`);
      if (btn) btn.classList.toggle('is-fav', this.favorites.has(id));
    }
  }

  _refreshList(resetPage = true) {
    if (resetPage) {
      this.displayCount = PAGE_SIZE;
      if (this.refs.scroll) this.refs.scroll.scrollTop = 0;
    }

    if (typeof this.filterFn === 'function') {
      this._filtered = this.filterFn({
        query: this.query,
        archId: this.filterArch || undefined,
        formationId: this.filterForm || undefined,
        paletteId: this.filterPal || undefined,
        curatedOnly: this.tab === 'curated',
        favorites: this.tab === 'favorites' ? this.favorites : undefined,
      }) || [];
    } else {
      const pool = this.tab === 'curated' ? this.curated : this.presets;
      const q = this.query.toLowerCase();
      this._filtered = pool.filter((p) => {
        if (this.tab === 'favorites' && !this.favorites.has(p.id)) return false;
        if (this.filterArch && p.archId !== this.filterArch) return false;
        if (this.filterForm && p.formationId !== this.filterForm) return false;
        if (this.filterPal && p.paletteId !== this.filterPal) return false;
        if (!q) return true;
        const hay = `${p.name} ${p.archName || ''} ${p.formationName || ''} ${p.paletteName || ''} ${(p.moodTags || []).join(' ')}`.toLowerCase();
        return hay.includes(q);
      });
    }

    if (this.refs.resultLabel) {
      const shown = Math.min(this.displayCount, this._filtered.length);
      this.refs.resultLabel.textContent = this._filtered.length > shown
        ? `匹配 ${this._filtered.length} 个视界 · 当前显示 ${shown}`
        : `匹配 ${this._filtered.length} 个实时视界`;
    }

    this._renderCards();
  }

  _renderCards() {
    if (!this.refs.grid) return;
    if (this._filtered.length === 0) {
      this.refs.grid.innerHTML = `
        <div class="pb-empty">
          ${this.tab === 'favorites' ? '还没有收藏任何视界，点击卡片右上角星标即可收藏。' : '未找到匹配组合，请尝试清除部分筛选条件。'}
        </div>`;
      if (this.refs.moreWrap) this.refs.moreWrap.hidden = true;
      return;
    }

    const slice = this._filtered.slice(0, this.displayCount);
    this.refs.grid.innerHTML = slice.map((p) => this._cardHtml(p)).join('');

    if (this.refs.moreWrap) {
      const remain = this._filtered.length - slice.length;
      this.refs.moreWrap.hidden = remain <= 0;
      if (remain > 0 && this.refs.moreBtn) {
        this.refs.moreBtn.textContent = `加载更多视界（剩余 ${remain}）`;
      }
    }
  }

  _cardHtml(p) {
    const pal = this.palettes[p.paletteId] || {};
    const c1 = pal.primary || '#5ef2d6';
    const c2 = pal.secondary || '#7c6cff';
    const c3 = pal.accent || '#ff7eb3';
    const bg = pal.bg || '#080a12';
    const isFav = this.favorites.has(p.id);
    const isActive = p.id === this.activePresetId;
    const tags = Array.isArray(p.moodTags)
      ? p.moodTags.slice(0, 2).map((t) => `<span class="pb-tag">${escapeHtml(t)}</span>`).join('')
      : '';

    return `
      <div
        role="button"
        tabindex="0"
        class="pb-card${isActive ? ' is-active' : ''}"
        data-preset-id="${escapeHtml(p.id)}"
        style="--pc1:${c1};--pc2:${c2};--pc3:${c3};--pbg:${bg};"
      >
        <div class="pb-card__visual">
          <div class="pb-card__orb"></div>
          <button
            type="button"
            class="pb-fav-btn${isFav ? ' is-fav' : ''}"
            data-fav-id="${escapeHtml(p.id)}"
            title="${isFav ? '取消收藏' : '收藏视界'}"
            aria-label="收藏"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 3.2l2.6 5.27 5.82.85-4.21 4.1.99 5.8L12 16.48l-5.2 2.74.99-5.8-4.21-4.1 5.82-.85L12 3.2z" />
            </svg>
          </button>
        </div>
        <div class="pb-card__body">
          <div class="pb-card__name">${escapeHtml(p.name)}</div>
          <div class="pb-card__meta">${escapeHtml(p.archName || p.archId)} · ${escapeHtml(p.formationName || p.formationId)}</div>
          <div class="pb-card__tags">${tags}<span class="pb-tag pb-tag--pal">${escapeHtml(p.paletteName || p.paletteId)}</span></div>
        </div>
      </div>
    `;
  }

  _markActiveCard() {
    this.refs.grid?.querySelectorAll('.pb-card').forEach((card) => {
      card.classList.toggle('is-active', card.dataset.presetId === this.activePresetId);
    });
  }

  setActivePreset(presetId) {
    this.activePresetId = presetId || '';
    if (this.isOpen) this._markActiveCard();
  }

  setAutoEvolve(enabled) {
    this.autoEvolve = Boolean(enabled);
    this.refs.autoEvolveBtn?.setAttribute('aria-checked', String(this.autoEvolve));
  }

  open() {
    this.isOpen = true;
    this.modalEl.classList.add('is-open');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this._markActiveCard();
  }

  close() {
    this.isOpen = false;
    this.modalEl.classList.remove('is-open');
    this.modalEl.setAttribute('aria-hidden', 'true');
    this.cb.onClose?.();
  }

  toggle(force) {
    const next = typeof force === 'boolean' ? force : !this.isOpen;
    if (next) this.open();
    else this.close();
  }

  destroy() {
    if (this.modalEl) this.modalEl.innerHTML = '';
  }
}
