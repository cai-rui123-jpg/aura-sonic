// AURA // SONIC V2 (曜声 · 3D 环绕声景版)
// 12 Curated Studio Palettes, 6 True-3D Architectures & 8 Geometry Formations.

/**
 * Convert a hex color string into normalized [r, g, b] floats (0..1).
 * @param {string} hex
 * @returns {[number, number, number]}
 */
export function hexToRgb01(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function makePalette({ id, name, moodName, bg, primary, secondary, accent, highlight, glowHex }) {
  return {
    id,
    name,
    moodName,
    bg,
    primary,
    secondary,
    accent,
    highlight,
    glowHex,
    rgb: {
      bg: hexToRgb01(bg),
      primary: hexToRgb01(primary),
      secondary: hexToRgb01(secondary),
      accent: hexToRgb01(accent),
      highlight: hexToRgb01(highlight),
    },
  };
}

/**
 * 12 Big-Tech studio dark-gallery palettes tuned for museum projection contrast.
 */
export const PALETTES = {
  aurora: makePalette({
    id: 'aurora',
    name: '极光青紫',
    moodName: '空灵深邃',
    bg: '#050812',
    primary: '#3FE0D0',
    secondary: '#7B68EE',
    accent: '#4F9CF9',
    highlight: '#D8FBF8',
    glowHex: '#5EF0E2',
  }),
  inkgold: makePalette({
    id: 'inkgold',
    name: '鎏金墨玉',
    moodName: '东方沉雅',
    bg: '#07080B',
    primary: '#D4AF6A',
    secondary: '#1E3A4C',
    accent: '#9C7846',
    highlight: '#F6E6BF',
    glowHex: '#E8C57B',
  }),
  sakura: makePalette({
    id: 'sakura',
    name: '绯樱暮霭',
    moodName: '柔和缱绻',
    bg: '#0D0711',
    primary: '#F29BB2',
    secondary: '#8A63D2',
    accent: '#E87A90',
    highlight: '#FDE8EE',
    glowHex: '#FFACC2',
  }),
  glacier: makePalette({
    id: 'glacier',
    name: '冰川钴蓝',
    moodName: '清冽通透',
    bg: '#040912',
    primary: '#5EC8F2',
    secondary: '#2B6CE6',
    accent: '#9AE8FF',
    highlight: '#EDF9FF',
    glowHex: '#7AD8FA',
  }),
  ember: makePalette({
    id: 'ember',
    name: '熔岩琥珀',
    moodName: '炽烈沸腾',
    bg: '#0D0606',
    primary: '#F48C42',
    secondary: '#B8324F',
    accent: '#F7C25B',
    highlight: '#FFEED1',
    glowHex: '#FFA15C',
  }),
  cyber: makePalette({
    id: 'cyber',
    name: '霓光赛博',
    moodName: '先锋未来',
    bg: '#060512',
    primary: '#00F0FF',
    secondary: '#FF2D95',
    accent: '#7D5CFF',
    highlight: '#EAFBFF',
    glowHex: '#33F3FF',
  }),
  emerald: makePalette({
    id: 'emerald',
    name: '翡冷星森',
    moodName: '静谧生机',
    bg: '#040C0B',
    primary: '#35D49B',
    secondary: '#176B6D',
    accent: '#7EE8C2',
    highlight: '#E3FFF4',
    glowHex: '#52E6B1',
  }),
  pearl: makePalette({
    id: 'pearl',
    name: '月华珍珠',
    moodName: '纯净典雅',
    bg: '#090A10',
    primary: '#CBD5E8',
    secondary: '#5B678A',
    accent: '#E2D4C5',
    highlight: '#FFFFFF',
    glowHex: '#E4EAF6',
  }),
  cosmos: makePalette({
    id: 'cosmos',
    name: '深空星云',
    moodName: '浩瀚无垠',
    bg: '#04040E',
    primary: '#8E7BFF',
    secondary: '#262B73',
    accent: '#E86DA8',
    highlight: '#F0EAFF',
    glowHex: '#A696FF',
  }),
  sunset: makePalette({
    id: 'sunset',
    name: '落日金霞',
    moodName: '温暖史诗',
    bg: '#0F070A',
    primary: '#FF7E5F',
    secondary: '#7B346E',
    accent: '#F9C46B',
    highlight: '#FFF0DC',
    glowHex: '#FF9878',
  }),
  roseice: makePalette({
    id: 'roseice',
    name: '冰玫幻镜',
    moodName: '迷离梦境',
    bg: '#090711',
    primary: '#E8A2C6',
    secondary: '#4589C8',
    accent: '#9DD6F2',
    highlight: '#FAF2F8',
    glowHex: '#F2B8D6',
  }),
  obsidian: makePalette({
    id: 'obsidian',
    name: '黑曜铂金',
    moodName: '极简建筑',
    bg: '#050608',
    primary: '#B8C0CC',
    secondary: '#2D333D',
    accent: '#C9B28B',
    highlight: '#F5F7FA',
    glowHex: '#D8DFE8',
  }),
};

export const PALETTE_LIST = [
  PALETTES.aurora,
  PALETTES.inkgold,
  PALETTES.sakura,
  PALETTES.glacier,
  PALETTES.ember,
  PALETTES.cyber,
  PALETTES.emerald,
  PALETTES.pearl,
  PALETTES.cosmos,
  PALETTES.sunset,
  PALETTES.roseice,
  PALETTES.obsidian,
];

/**
 * 6 genuinely distinct true-3D surround visualization architectures.
 */
export const ARCHITECTURES = [
  {
    id: 'cathedral3d',
    index: 1,
    name: '圣殿声穹',
    enName: 'Acoustic Cathedral 3D',
    desc: '360° 环形柱阵穹顶、镜像涟漪地面与乐器雷霆光柱',
    defaultPalette: 'obsidian',
    defaultFormation: 'columns',
  },
  {
    id: 'nebulaSphere',
    index: 2,
    name: '星核球穹',
    enName: 'Nebula Sphere 3D',
    desc: '全景星云天穹、8 路乐器轨道星环与跃迁光丝',
    defaultPalette: 'aurora',
    defaultFormation: 'sphere',
  },
  {
    id: 'cyberTunnel',
    index: 3,
    name: '时空隧道',
    enName: 'Hyper Tunnel 3D',
    desc: '穿梭无尽变形光环隧道、鼓点脉动与 FX 曲率跃迁',
    defaultPalette: 'cyber',
    defaultFormation: 'torus',
  },
  {
    id: 'prismLotus',
    index: 4,
    name: '琉璃莲境',
    enName: 'Prism Lotus 3D',
    desc: '多面色散晶体核心、立体多层绽放玻璃莲瓣',
    defaultPalette: 'glacier',
    defaultFormation: 'lotus',
  },
  {
    id: 'inkPavilion',
    index: 5,
    name: '水墨云阁',
    enName: 'Ink Pavilion 3D',
    desc: '东方悬浮山水云海、金缮闪电与升腾孔明光灯',
    defaultPalette: 'inkgold',
    defaultFormation: 'waves',
  },
  {
    id: 'particleGalaxy',
    index: 6,
    name: '星海矩阵',
    enName: 'Particle Galaxy 3D',
    desc: '两千颗 3D 散景粒子丝滑形变于八大几何形态',
    defaultPalette: 'cosmos',
    defaultFormation: 'spiral',
  },
];

/**
 * 8 true-3D geometry formations usable across every architecture.
 */
export const FORMATIONS = [
  { id: 'sphere',  index: 0, name: '天球', enName: 'Sphere',  desc: '斐波那契均布球壳' },
  { id: 'torus',   index: 1, name: '环面', enName: 'Torus',   desc: '无限环绕声场环面' },
  { id: 'helix',   index: 2, name: '螺旋', enName: 'Helix',   desc: '双链基因律动螺旋' },
  { id: 'spiral',  index: 3, name: '旋臂', enName: 'Spiral',  desc: '银河对数旋臂星盘' },
  { id: 'columns', index: 4, name: '柱阵', enName: 'Columns', desc: '环形圣殿声学立柱' },
  { id: 'matrix',  index: 5, name: '晶格', enName: 'Matrix',  desc: '悬浮立方立体点阵' },
  { id: 'lotus',   index: 6, name: '莲华', enName: 'Lotus',   desc: '多层立体绽放花瓣' },
  { id: 'waves',   index: 7, name: '波浪', enName: 'Waves',   desc: '三维驻波起伏曲面' },
];

// Alias matching V1 & V2 quick-dock switching (1..6)
export const VISUAL_MODES = ARCHITECTURES;

/**
 * Deep-clone a palette's numeric RGB state for smooth zero-allocation lerping.
 */
export function clonePaletteRgb(palette) {
  const src = (palette && palette.rgb) ? palette.rgb : PALETTES.aurora.rgb;
  return {
    bg: [src.bg[0], src.bg[1], src.bg[2]],
    primary: [src.primary[0], src.primary[1], src.primary[2]],
    secondary: [src.secondary[0], src.secondary[1], src.secondary[2]],
    accent: [src.accent[0], src.accent[1], src.accent[2]],
    highlight: [src.highlight[0], src.highlight[1], src.highlight[2]],
  };
}

/**
 * Linearly interpolate `out` RGB triplets toward `target.rgb` by factor `k` (0..1).
 */
export function lerpPaletteRgbInto(out, target, k) {
  const src = target.rgb;
  const keys = ['bg', 'primary', 'secondary', 'accent', 'highlight'];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const d = out[key];
    const s = src[key];
    d[0] += (s[0] - d[0]) * k;
    d[1] += (s[1] - d[1]) * k;
    d[2] += (s[2] - d[2]) * k;
  }
}
