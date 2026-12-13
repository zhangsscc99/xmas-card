// 随机圣诞树贺卡：预设清单、自定义主色状态、手写字体与列序、确定性随机种子、树几何生成与双场景共享状态。
// Feed 与详情页共同导入本模块，切换场景时自动保留当前已选预设与进度。

import {
  PALETTES,
  DEFAULT_CUSTOM_HEX,
  clampNum,
  wrapHue,
  hslToRgb,
  rgbToHsl,
  rgbToHex,
  hexToRgb,
  normalizeCustomHex,
  makeCustomPaletteId,
  parseCustomPaletteId,
  deriveCustomPalette,
  getPaletteById,
} from './palettes.js';
import { HANDWRITE_FONTS, DEFAULT_FONT_ID } from './fonts.js';
import { DEFAULT_COLUMN_ORDER, MAX_BLESSING_CHARS, normalizeColumnOrder } from './vertical-layout.js';

export { PALETTES, HANDWRITE_FONTS, MAX_BLESSING_CHARS };

export const NAMES = [
  { id: 'xiaoman', label: '小满', sub: '岁岁安澜' },
  { id: 'axing', label: '阿星', sub: '星光同行' },
  { id: 'linxi', label: '林溪', sub: '冬日晴朗' },
  { id: 'zhiyi', label: '知意', sub: '心想事成' },
  { id: 'wanfeng', label: '晚风', sub: '温柔相伴' },
  { id: 'zhiyou', label: '挚友', sub: '圣诞快乐' },
];

// 全部 6 条祝福语均严格 <= 16 字，且 100% 覆盖于 3 款随包手写 TTF 子集中（零缺字/零方框），
// 其中第 6 条为精确 16 字边界祝福（含数字 2026 与中文标点），用于体验自动拆列与标点竖排效果。
export const GREETINGS = [
  {
    id: 'peace',
    short: '平安喜乐\n万事胜意',
    compact: '平安喜乐，万事胜意',
    full: '愿这棵星光树，带给你平安喜乐！',
  },
  {
    id: 'stars',
    short: '愿星光伴你\n温暖过冬',
    compact: '愿星光伴你温暖过冬',
    full: '愿星光伴你温暖过冬！',
  },
  {
    id: 'lucky',
    short: '好运常伴\n岁岁如愿',
    compact: '好运常伴，岁岁如愿',
    full: '满树许愿星，祝你好运常伴！',
  },
  {
    id: 'sparkle',
    short: '常伴所爱\n闪闪发光',
    compact: '常伴所爱，闪闪发光',
    full: '愿你常伴所爱，一直闪闪发光！',
  },
  {
    id: 'sweet',
    short: '冬天快乐\n天天开心',
    compact: '冬天快乐，天天开心',
    full: '把星河藏进信封，祝你圣诞快乐！',
  },
  {
    id: 'reunion',
    short: '星夜长明\n2026所念如愿',
    compact: '星夜长明，所念如愿',
    full: '星夜长明，愿你2026所念如愿！',
  },
];

// FNV-1a 32-bit 确定性哈希：名字、配色（含定制 HEX）、祝福任一改变都会改变种子
export function deriveSeed(nameId, paletteId, greetingId) {
  const input = String(nameId) + '|' + String(paletteId) + '|' + String(greetingId) + '|xmas-v2';
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function formatSeedCode(seed) {
  return '#' + (seed & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

// Mulberry32 确定性 PRNG
export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function findById(list, id) {
  const idx = list.findIndex(function (item) { return item.id === id; });
  return idx >= 0 ? idx : 0;
}

function coneRadiusAt(v, tierCount, lobeAmp) {
  const base = 0.025 + 0.975 * Math.pow(v, 0.88);
  const tierWave = Math.sin(v * tierCount * Math.PI * 2 - Math.PI * 0.45);
  const scallop = 1 + lobeAmp * (0.55 + 0.45 * tierWave) * (0.28 + 0.72 * v);
  const skirt = v > 0.86 ? 1 + (v - 0.86) * 0.42 : 1;
  return base * scallop * skirt;
}

// 根据名字/配色（支持 6 套预设或定制 custom-xxxxxx）/祝福语确定性构建完整程序化圣诞树几何数据
export function buildTreeSpec(nameId, paletteId, greetingId) {
  const name = NAMES[findById(NAMES, nameId)];
  const palette = getPaletteById(paletteId);
  const greeting = GREETINGS[findById(GREETINGS, greetingId)];
  const seed = deriveSeed(name.id, palette.id, greeting.id);
  const rng = createRng(seed);

  const tierCount = 7 + Math.floor(rng() * 3); // 7..9 层松枝轮廓
  const lobeAmp = 0.08 + rng() * 0.05;
  const sway = (rng() - 0.5) * 0.04;
  const spiralTurns = 4.6 + rng() * 1.4; // 4.6..6.0 圈螺旋灯带
  const spiralDir = rng() < 0.5 ? 1 : -1;
  const spiralPhase = rng() * Math.PI * 2;
  const topperKind = rng() < 0.72 ? palette.topper : (palette.topper === 'heart' ? 'star' : 'heart');

  // 1. 背景闪烁星空（80 颗）
  const skyStars = [];
  for (let i = 0; i < 80; i++) {
    skyStars.push({
      x: rng(),
      y: rng(),
      size: 1.0 + rng() * 2.2,
      phase: rng() * Math.PI * 2,
      speed: 1.2 + rng() * 2.4,
      bright: rng() > 0.72,
    });
  }

  // 2. 树体四层层次松针星屑（680 颗，按深暗核 → 深枝 → 亮中层 → 霜白尖分层）
  const foliage = [];
  const foliageCount = 680;
  for (let i = 0; i < foliageCount; i++) {
    let u;
    if (i < foliageCount * 0.45) {
      const tierIdx = Math.floor(Math.pow(rng(), 0.65) * tierCount);
      const center = (tierIdx + 0.64) / tierCount;
      u = Math.max(0.015, Math.min(0.99, center + (rng() - 0.5) * 0.08));
    } else {
      u = Math.pow(rng(), 0.60);
    }
    const maxR = coneRadiusAt(u, tierCount, lobeAmp);
    const angle = rng() * Math.PI * 2;
    const radialSpread = rng() < 0.62 ? Math.pow(rng(), 0.32) : Math.pow(rng(), 0.72);
    const r = maxR * radialSpread;
    const depth = Math.sin(angle);
    const xNorm = Math.cos(angle) * r + sway * u * u;
    const yNorm = u + depth * r * 0.065 + radialSpread * radialSpread * 0.02 * u;

    const toneRoll = rng();
    const layer =
      radialSpread < 0.38
        ? 'core'
        : toneRoll < 0.28
          ? 'deep'
          : toneRoll < 0.72
            ? 'mid'
            : toneRoll < 0.90
              ? 'tip'
              : 'white';

    foliage.push({
      u,
      xNorm,
      yNorm,
      depth,
      size: (1.6 + rng() * 3.2 * (0.65 + 0.4 * u)) * (radialSpread > 0.78 ? 1.15 : 0.9),
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 3.0,
      layer,
    });
  }

  // 3. 外圈星尘光晕粒子（90 颗，收敛于 ±1.20*maxW 内）
  const haloDots = [];
  for (let i = 0; i < 90; i++) {
    const u = rng();
    const baseR = coneRadiusAt(Math.max(0.04, u), tierCount, lobeAmp);
    const side = rng() < 0.5 ? -1 : 1;
    const xNorm = Math.max(-1.18, Math.min(1.18, side * baseR * (0.95 + rng() * 0.25)));
    haloDots.push({
      xNorm,
      yNorm: u,
      size: 1.1 + rng() * 2.1,
      phase: rng() * Math.PI * 2,
      speed: 1.4 + rng() * 2.2,
    });
  }

  // 4. 连续 3D 螺旋霓虹灯带（180 个采样点）
  const ribbonPoints = [];
  const ribbonCount = 180;
  for (let i = 0; i <= ribbonCount; i++) {
    const u = 0.015 + (i / ribbonCount) * 0.955;
    const theta = spiralPhase + spiralDir * (i / ribbonCount) * spiralTurns * Math.PI * 2;
    const radius = coneRadiusAt(u, tierCount, lobeAmp) * 1.02;
    const depth = Math.sin(theta);
    const xNorm = Math.cos(theta) * radius + sway * u * u;
    const yNorm = u + depth * radius * 0.09;
    ribbonPoints.push({
      u,
      xNorm,
      yNorm,
      depth,
      bead: i % 4 === 0,
      phase: theta,
    });
  }

  // 5. 树身闪烁四角星芒（18 颗）
  const stars = [];
  for (let i = 0; i < 18; i++) {
    const u = 0.10 + rng() * 0.84;
    const maxR = coneRadiusAt(u, tierCount, lobeAmp);
    const side = (rng() - 0.5) * 2;
    stars.push({
      xNorm: side * maxR * (0.28 + rng() * 0.68) + sway * u * u,
      yNorm: u,
      size: 6 + rng() * 9.5,
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 2.5,
    });
  }

  // 6. 彩光挂球装饰（16 颗）
  const ornaments = [];
  for (let i = 0; i < 16; i++) {
    const u = 0.16 + (i / 16) * 0.76;
    const maxR = coneRadiusAt(u, tierCount, lobeAmp);
    const side = (i % 2 === 0 ? 1 : -1) * (0.30 + rng() * 0.56);
    ornaments.push({
      xNorm: side * maxR + sway * u * u,
      yNorm: u + (rng() - 0.5) * 0.025,
      size: 4.8 + rng() * 4.0,
      phase: rng() * Math.PI * 2,
      highlight: i % 3 === 0,
    });
  }

  return {
    seed,
    code: formatSeedCode(seed),
    name,
    palette,
    greeting,
    tierCount,
    lobeAmp,
    sway,
    spiralTurns,
    spiralDir,
    topperKind,
    skyStars,
    foliage,
    haloDots,
    ribbonPoints,
    stars,
    ornaments,
  };
}

// ---------------- 双场景共享状态 ----------------
export const OPEN_DURATION = 0.85;

const defaultHsl = (function () {
  const rgb = hexToRgb(DEFAULT_CUSTOM_HEX) || [255, 107, 157];
  return rgbToHsl(rgb[0], rgb[1], rgb[2]);
})();

export const cardState = {
  nameIndex: 0,
  paletteIndex: 0,
  useCustomColor: false,
  customColorOpen: false,
  customH: defaultHsl.h,
  customS: defaultHsl.s,
  customL: defaultHsl.l,
  customHex: DEFAULT_CUSTOM_HEX,
  greetingIndex: 0,
  fontIndex: 0,
  columnOrder: DEFAULT_COLUMN_ORDER,
  activeTab: 0, // 0: 名字, 1: 配色, 2: 祝福, 3: 字体
  phase: 'select', // 'select' | 'envelope' | 'tree'
  opening: false,
  openProgress: 0,
  generatedCount: 0,
  feedPulse: 0,
};

let cachedSpecKey = '';
let cachedSpec = null;

export function getCustomHex() {
  if (cardState.customHex) return cardState.customHex;
  const rgb = hslToRgb(cardState.customH, cardState.customS, cardState.customL);
  return rgbToHex(rgb[0], rgb[1], rgb[2]);
}

export function getEffectivePalette() {
  if (cardState.useCustomColor) {
    const derived = deriveCustomPalette(getCustomHex());
    if (derived) return derived;
  }
  return PALETTES[cardState.paletteIndex % PALETTES.length];
}

export function getSelection() {
  const name = NAMES[cardState.nameIndex % NAMES.length];
  const palette = getEffectivePalette();
  const greeting = GREETINGS[cardState.greetingIndex % GREETINGS.length];
  const font = HANDWRITE_FONTS[cardState.fontIndex % HANDWRITE_FONTS.length];
  const columnOrder = normalizeColumnOrder(cardState.columnOrder);
  const seed = deriveSeed(name.id, palette.id, greeting.id);
  return {
    name,
    palette,
    greeting,
    font,
    columnOrder,
    seed,
    code: formatSeedCode(seed),
  };
}

export function getCurrentTreeSpec() {
  const sel = getSelection();
  const key = sel.name.id + '|' + sel.palette.id + '|' + sel.greeting.id;
  if (cachedSpecKey !== key || !cachedSpec) {
    cachedSpec = buildTreeSpec(sel.name.id, sel.palette.id, sel.greeting.id);
    cachedSpecKey = key;
  }
  return cachedSpec;
}

export function selectName(index) {
  cardState.nameIndex = ((index % NAMES.length) + NAMES.length) % NAMES.length;
}

export function selectPalette(index) {
  cardState.paletteIndex = ((index % PALETTES.length) + PALETTES.length) % PALETTES.length;
  cardState.useCustomColor = false;
}

export function setCustomColorHsl(h, s, l) {
  cardState.customH = Math.round(wrapHue(h));
  cardState.customS = Math.round(clampNum(s, 0, 100));
  cardState.customL = Math.round(clampNum(l, 0, 100));
  const rgb = hslToRgb(cardState.customH, cardState.customS, cardState.customL);
  cardState.customHex = rgbToHex(rgb[0], rgb[1], rgb[2]);
  cardState.useCustomColor = true;
}

export function setCustomColorHex(rawHex) {
  const norm = normalizeCustomHex(rawHex);
  if (!norm) {
    cardState.useCustomColor = false;
    cardState.paletteIndex = 0;
    return false;
  }
  const rgb = hexToRgb(norm);
  const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  cardState.customH = hsl.h;
  cardState.customS = hsl.s;
  cardState.customL = hsl.l;
  cardState.customHex = norm;
  cardState.useCustomColor = true;
  return true;
}

export function toggleCustomColorOpen(force) {
  const next = typeof force === 'boolean' ? force : !cardState.customColorOpen;
  cardState.customColorOpen = next;
  if (next) {
    cardState.useCustomColor = true;
  }
}

export function selectGreeting(index) {
  cardState.greetingIndex = ((index % GREETINGS.length) + GREETINGS.length) % GREETINGS.length;
}

export function selectFont(index) {
  cardState.fontIndex = ((index % HANDWRITE_FONTS.length) + HANDWRITE_FONTS.length) % HANDWRITE_FONTS.length;
}

export function setColumnOrder(order) {
  cardState.columnOrder = normalizeColumnOrder(order);
}

export function toggleColumnOrder() {
  cardState.columnOrder = cardState.columnOrder === 'ltr' ? 'rtl' : 'ltr';
  return cardState.columnOrder;
}

export function cyclePalette() {
  if (cardState.useCustomColor) {
    cardState.useCustomColor = false;
  } else {
    cardState.paletteIndex = (cardState.paletteIndex + 1) % PALETTES.length;
  }
  cardState.feedPulse = 1;
}

export function setActiveTab(tab) {
  cardState.activeTab = Math.max(0, Math.min(3, tab | 0));
}

export function generateCard() {
  cardState.phase = 'envelope';
  cardState.opening = false;
  cardState.openProgress = 0;
  cardState.generatedCount += 1;
  return getCurrentTreeSpec();
}

export function startOpenEnvelope() {
  if (cardState.phase !== 'envelope' || cardState.opening) return false;
  cardState.opening = true;
  cardState.openProgress = 0;
  return true;
}

export function advanceOpenAnimation(dt) {
  if (cardState.phase !== 'envelope' || !cardState.opening) return false;
  cardState.openProgress = Math.min(1, cardState.openProgress + dt / OPEN_DURATION);
  if (cardState.openProgress >= 1) {
    cardState.opening = false;
    cardState.phase = 'tree';
  }
  return true;
}

export function resetToSelect() {
  cardState.phase = 'select';
  cardState.activeTab = 0;
  cardState.opening = false;
  cardState.openProgress = 0;
}

export function regenerateCard(randomFn) {
  const rand = typeof randomFn === 'function' ? randomFn : Math.random;
  const prevName = cardState.nameIndex;
  const prevPalette = cardState.paletteIndex;
  const prevGreeting = cardState.greetingIndex;

  let nextName = Math.floor(rand() * NAMES.length) % NAMES.length;
  let nextPalette = Math.floor(rand() * PALETTES.length) % PALETTES.length;
  let nextGreeting = Math.floor(rand() * GREETINGS.length) % GREETINGS.length;

  if (nextName === prevName && nextPalette === prevPalette && nextGreeting === prevGreeting) {
    nextPalette = (prevPalette + 1) % PALETTES.length;
    nextName = (prevName + 1) % NAMES.length;
  }

  cardState.nameIndex = nextName;
  cardState.paletteIndex = nextPalette;
  cardState.useCustomColor = false;
  cardState.customColorOpen = false;
  cardState.greetingIndex = nextGreeting;
  cardState.phase = 'select';
  cardState.activeTab = 0;
  cardState.opening = false;
  cardState.openProgress = 0;
  return getSelection();
}

export function exportProgressSnapshot() {
  const sel = getSelection();
  return {
    generatedCount: cardState.generatedCount,
    nameId: sel.name.id,
    paletteId: sel.palette.id,
    greetingId: sel.greeting.id,
    fontId: sel.font.id,
    columnOrder: sel.columnOrder,
  };
}

export function restoreProgressSnapshot(record) {
  if (!record || typeof record !== 'object') throw new Error('无效的贺卡云档');
  if (!Number.isSafeInteger(record.generatedCount) || record.generatedCount < 0) {
    throw new Error('无效的生成次数');
  }
  if (record.generatedCount > cardState.generatedCount) {
    cardState.generatedCount = record.generatedCount;
  }
  if (cardState.phase === 'select' && cardState.generatedCount === record.generatedCount) {
    if (typeof record.nameId === 'string') cardState.nameIndex = findById(NAMES, record.nameId);
    if (typeof record.paletteId === 'string') {
      const customHex = parseCustomPaletteId(record.paletteId);
      if (customHex) {
        setCustomColorHex(customHex);
      } else {
        cardState.useCustomColor = false;
        cardState.paletteIndex = findById(PALETTES, record.paletteId);
      }
    }
    if (typeof record.greetingId === 'string') cardState.greetingIndex = findById(GREETINGS, record.greetingId);
    if (typeof record.fontId === 'string') cardState.fontIndex = findById(HANDWRITE_FONTS, record.fontId);
    if (typeof record.columnOrder === 'string') cardState.columnOrder = normalizeColumnOrder(record.columnOrder);
  }
}
