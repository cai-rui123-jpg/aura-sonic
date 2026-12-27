// AURA // SONIC V2 — 576 Real Combinatorial Effect Matrix
// 6 3D Architectures × 8 3D Formations × 12 Studio Palettes = 576 unique real-time presets
// Plus 24 handcrafted Master Curated Scenes with poetic Chinese titles & tuned fxParams.

import { ARCHITECTURES, FORMATIONS, PALETTES, PALETTE_LIST } from './palettes.js';

export const TOTAL_PRESETS = ARCHITECTURES.length * FORMATIONS.length * PALETTE_LIST.length; // 576

// Subtle deterministic pseudo-random helper so fxParams vary genuinely yet reproducibly
function hashInt(n) {
  let x = (n + 1) * 0x45d9f3b;
  x = ((x >> 16) ^ x) * 0x45d9f3b;
  x = ((x >> 16) ^ x);
  return ((x >>> 0) % 1000) / 1000;
}

const ARCH_TAGS = {
  cathedral3d:    ['3D穹顶', '建筑感'],
  nebulaSphere:   ['全景星云', '环绕'],
  cyberTunnel:    ['曲率跃迁', '高能'],
  prismLotus:     ['光学折射', '空灵'],
  inkPavilion:    ['东方意境', '水墨'],
  particleGalaxy: ['星海粒子', '形变'],
};

const FORM_SHORT_PREFIX = {
  sphere:  '苍穹',
  torus:   '星环',
  helix:   '双螺旋',
  spiral:  '旋臂',
  columns: '柱廊',
  matrix:  '晶阵',
  lotus:   '莲华',
  waves:   '沧浪',
};

const ARCH_SHORT_SUFFIX = {
  cathedral3d:    '圣殿',
  nebulaSphere:   '星核',
  cyberTunnel:    '隧道',
  prismLotus:     '琉璃',
  inkPavilion:    '云阁',
  particleGalaxy: '星海',
};

// 24 handcrafted Master Curated Showcase Presets
const CURATED_SPECS = [
  { id: 'cathedral3d__columns__obsidian',    name: '黑曜圣殿·回声柱廊', tags: ['建筑声场', '大气'] },
  { id: 'cathedral3d__helix__inkgold',       name: '鎏金殿堂·律动天梯', tags: ['东方史诗', '金光'] },
  { id: 'cathedral3d__sphere__pearl',        name: '月华穹顶·静默回响', tags: ['纯净极简', '人声'] },
  { id: 'cathedral3d__matrix__cyber',        name: '赛博大教堂·矩阵雷鸣', tags: ['电子高能', '震撼'] },

  { id: 'nebulaSphere__sphere__aurora',      name: '极光星核·八方轨道', tags: ['空灵环绕', '经典'] },
  { id: 'nebulaSphere__spiral__cosmos',      name: '深空织梦·引力旋臂', tags: ['浩瀚宇宙', '氛围'] },
  { id: 'nebulaSphere__torus__sakura',       name: '绯樱星环·暮霭漫游', tags: ['温柔浪漫', '流行'] },
  { id: 'nebulaSphere__waves__emerald',      name: '翡冷星森·呼吸波澜', tags: ['治愈自然', '轻音'] },

  { id: 'cyberTunnel__torus__cyber',         name: '霓光虫洞·超频跃迁', tags: ['电音电掣', 'EDM'] },
  { id: 'cyberTunnel__helix__ember',         name: '熔岩隧道·炽焰穿行', tags: ['燃爆节奏', '摇滚'] },
  { id: 'cyberTunnel__matrix__glacier',      name: '冰川裂隙·极速晶格', tags: ['清冽锐利', 'Synth'] },
  { id: 'cyberTunnel__spiral__sunset',       name: '落日航道·余晖穿梭', tags: ['史诗情绪', '驾车'] },

  { id: 'prismLotus__lotus__glacier',        name: '冰川琉璃·千瓣折射', tags: ['通透光学', '招牌'] },
  { id: 'prismLotus__lotus__sakura',         name: '绯樱莲境·晨露虹彩', tags: ['梦幻唯美', '国风'] },
  { id: 'prismLotus__sphere__roseice',       name: '冰玫幻镜·晶球协奏', tags: ['迷离柔美', 'R&B'] },
  { id: 'prismLotus__columns__pearl',        name: '珍珠圣莲·极简光学', tags: ['画廊美学', '古典'] },

  { id: 'inkPavilion__waves__inkgold',       name: '鎏金山水·松风墨雨', tags: ['东方神韵', '镇馆'] },
  { id: 'inkPavilion__lotus__sunset',        name: '落霞孤阁·金缮云海', tags: ['苍茫辽阔', '民乐'] },
  { id: 'inkPavilion__spiral__emerald',      name: '青绿烟峦·飞瀑天灯', tags: ['山水画卷', '禅意'] },
  { id: 'inkPavilion__sphere__obsidian',     name: '徽墨夜阁·银汉流萤', tags: ['冷峻东方', '器乐'] },

  { id: 'particleGalaxy__spiral__cosmos',    name: '银河星瀑·万象凝光', tags: ['宏大粒子', '招牌'] },
  { id: 'particleGalaxy__lotus__aurora',     name: '极光花海·星尘盛放', tags: ['柔美炫目', '电音'] },
  { id: 'particleGalaxy__torus__ember',      name: '琥珀星环·火种狂欢', tags: ['炽热律动', '现场'] },
  { id: 'particleGalaxy__matrix__roseice',   name: '粉晶矩阵·立体星阵', tags: ['未来美学', '流行'] },
];

const CURATED_MAP = new Map(CURATED_SPECS.map((s) => [s.id, s]));

function buildFxParams(archIdx, formIdx, palIdx) {
  const h1 = hashInt(archIdx * 97 + formIdx * 31 + palIdx * 7);
  const h2 = hashInt(archIdx * 53 + formIdx * 19 + palIdx * 23);
  const h3 = hashInt(archIdx * 13 + formIdx * 67 + palIdx * 41);
  return {
    speed: Number((0.78 + h1 * 0.62).toFixed(2)),
    bloom: Number((0.55 + h2 * 0.55).toFixed(2)),
    trails: Number((0.42 + h3 * 0.44).toFixed(2)),
    spatialDepth: Number((0.72 + ((archIdx + formIdx) % 5) * 0.14).toFixed(2)),
    cameraShake: Number((0.4 + h1 * 0.55).toFixed(2)),
    reactivity: Number((0.88 + h2 * 0.36).toFixed(2)),
    particleDensity: Number((0.85 + h3 * 0.35).toFixed(2)),
    flowBlend: archIdx === 4 ? 0.62 : Number((0.25 + h1 * 0.4).toFixed(2)),
  };
}

/** @type {Array<object>} All 576 generated visual presets. */
export const PRESET_LIST = [];
const PRESET_BY_ID = new Map();

let seq = 0;
for (let a = 0; a < ARCHITECTURES.length; a++) {
  const arch = ARCHITECTURES[a];
  for (let f = 0; f < FORMATIONS.length; f++) {
    const form = FORMATIONS[f];
    for (let p = 0; p < PALETTE_LIST.length; p++) {
      const pal = PALETTE_LIST[p];
      const id = `${arch.id}__${form.id}__${pal.id}`;
      const curated = CURATED_MAP.get(id);
      const name = curated
        ? curated.name
        : `${pal.name.slice(0, 2)}${FORM_SHORT_PREFIX[form.id]}·${ARCH_SHORT_SUFFIX[arch.id]}`;
      const moodTags = curated
        ? [...curated.tags, pal.moodName]
        : [ARCH_TAGS[arch.id][0], form.name, pal.moodName];

      const preset = {
        id,
        index: seq++,
        name,
        archId: arch.id,
        archName: arch.name,
        formationId: form.id,
        formationName: form.name,
        paletteId: pal.id,
        paletteName: pal.name,
        paletteColors: [pal.bg, pal.primary, pal.secondary, pal.accent, pal.highlight],
        moodTags,
        isCurated: !!curated,
        favoriteKey: id,
        fxParams: buildFxParams(a, f, p),
      };
      PRESET_LIST.push(preset);
      PRESET_BY_ID.set(id, preset);
    }
  }
}

/** @type {Array<object>} 24 handcrafted showcase presets preserving curated order. */
export const CURATED_PRESETS = CURATED_SPECS
  .map((spec) => PRESET_BY_ID.get(spec.id))
  .filter(Boolean);

/**
 * Look up a preset by its composite ID (`archId__formationId__paletteId`).
 */
export function getPresetById(id) {
  if (!id) return CURATED_PRESETS[0] || PRESET_LIST[0];
  return PRESET_BY_ID.get(id) || null;
}

/**
 * Construct or resolve a preset matching any triple of (archId, formationId, paletteId).
 */
export function getPresetByCombo(archId, formationId, paletteId) {
  const id = `${archId}__${formationId}__${paletteId}`;
  return PRESET_BY_ID.get(id) || CURATED_PRESETS[0] || PRESET_LIST[0];
}

/**
 * Pick a random preset optionally constrained by architecture and/or palette.
 */
export function getRandomPreset(archFilter = null, paletteFilter = null) {
  const pool = PRESET_LIST.filter((p) => {
    if (archFilter && p.archId !== archFilter) return false;
    if (paletteFilter && p.paletteId !== paletteFilter) return false;
    return true;
  });
  const src = pool.length ? pool : PRESET_LIST;
  return src[Math.floor(Math.random() * src.length)];
}

/**
 * Search and filter the 576-preset matrix cleanly.
 */
export function filterPresets({
  query = '',
  archId = '',
  formationId = '',
  paletteId = '',
  curatedOnly = false,
  favorites = null,
} = {}) {
  const q = String(query || '').trim().toLowerCase();
  const favSet = favorites instanceof Set
    ? favorites
    : (Array.isArray(favorites) ? new Set(favorites) : null);

  const source = curatedOnly ? CURATED_PRESETS : PRESET_LIST;
  return source.filter((p) => {
    if (archId && p.archId !== archId) return false;
    if (formationId && p.formationId !== formationId) return false;
    if (paletteId && p.paletteId !== paletteId) return false;
    if (favSet && !favSet.has(p.id)) return false;
    if (q) {
      const hay = `${p.name} ${p.archName} ${p.archId} ${p.formationName} ${p.formationId} ${p.paletteName} ${p.paletteId} ${p.moodTags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// Re-export palette lookup convenience for UI consumers
export { PALETTES };
