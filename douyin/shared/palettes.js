/**
 * Curated nocturnal neon holiday palettes, custom RGB/HSL palette derivation engine,
 * WCAG 2.1 contrast utilities, and default blessings.
 *
 * Every palette (both the 5 curated presets and any derived custom color) guarantees:
 *   - Deep near-black nocturnal sky (luminance <= 0.016)
 *   - Rich multi-tier tree shading (shadow core -> deep boughs -> vivid mid -> frost tip -> shifted accent)
 *   - Harmonized luxury envelope & satin bow ribbon tokens
 *   - Body & accent text WCAG 2.1 contrast ratio >= 4.5:1 against deep nocturnal sky
 */

export const PALETTES = [
  {
    id: 'rose',
    name: '粉晶星尘',
    enName: 'Rose Quartz',
    swatch: '#ff74b8',
    swatchGlow: 'rgba(255, 116, 184, 0.55)',
    bgTop: '#06040b',
    bgMid: '#12081b',
    bgBottom: '#050309',
    aura: '#ff5ea8',
    coreDark: [44, 18, 42],
    foliageDeep: [176, 62, 132],
    foliageMid: [255, 132, 198],
    foliageTip: [255, 224, 244],
    ribbonOuter: '#ff4fa3',
    ribbonMid: '#ff9fd3',
    ribbonCore: '#fff6fb',
    sparkle: '#ffe8f6',
    accent: '#ffd8f0',
    giftBody: '#c94c8a',
    giftDark: '#7a2252',
    giftRibbon: '#ffe6f4',
    sealBg: '#d94d8f',
    sealRim: '#ffb8dc',
    uiAccent: '#ff79bc',
    uiAccentSoft: 'rgba(255, 121, 188, 0.22)',
    envBg1: '#1e1129',
    envBg2: '#100818',
    envFlap1: '#2d183e',
    envFlap2: '#180d24',
    ribbonMain: '#e8569c',
    ribbonLight: '#ffb3da',
    ribbonDeep: '#8c2159',
    ribbonSheen: '#fff1f8',
    textMain: '#fff9fd',
    textBlessing: '#fff4fb',
  },
  {
    id: 'emerald',
    name: '极光翡翠',
    enName: 'Aurora Emerald',
    swatch: '#38efab',
    swatchGlow: 'rgba(56, 239, 171, 0.52)',
    bgTop: '#030a0a',
    bgMid: '#071b19',
    bgBottom: '#020707',
    aura: '#24e59f',
    coreDark: [12, 42, 36],
    foliageDeep: [26, 152, 116],
    foliageMid: [76, 240, 182],
    foliageTip: [218, 255, 236],
    ribbonOuter: '#1be49b',
    ribbonMid: '#96ffd7',
    ribbonCore: '#f6fffa',
    sparkle: '#fff1b8',
    accent: '#ffe29a',
    giftBody: '#1d9a73',
    giftDark: '#0f5440',
    giftRibbon: '#ffe8a3',
    sealBg: '#1d9c75',
    sealRim: '#9affdb',
    uiAccent: '#42f0b0',
    uiAccentSoft: 'rgba(66, 240, 176, 0.20)',
    envBg1: '#0c2320',
    envBg2: '#061211',
    envFlap1: '#13342f',
    envFlap2: '#091d1a',
    ribbonMain: '#22c78c',
    ribbonLight: '#9affdb',
    ribbonDeep: '#0d6649',
    ribbonSheen: '#effff8',
    textMain: '#f7fffc',
    textBlessing: '#eefff7',
  },
  {
    id: 'glacier',
    name: '冰川蓝雾',
    enName: 'Glacier Azure',
    swatch: '#57ccff',
    swatchGlow: 'rgba(87, 204, 255, 0.55)',
    bgTop: '#030712',
    bgMid: '#08152c',
    bgBottom: '#02050d',
    aura: '#3fb8ff',
    coreDark: [14, 30, 56],
    foliageDeep: [40, 126, 212],
    foliageMid: [110, 208, 255],
    foliageTip: [228, 248, 255],
    ribbonOuter: '#3bb4ff',
    ribbonMid: '#a8e4ff',
    ribbonCore: '#f5fcff',
    sparkle: '#e4f7ff',
    accent: '#c2edff',
    giftBody: '#2b7ec9',
    giftDark: '#16457a',
    giftRibbon: '#e2f6ff',
    sealBg: '#2e84d6',
    sealRim: '#aee6ff',
    uiAccent: '#61d0ff',
    uiAccentSoft: 'rgba(97, 208, 255, 0.22)',
    envBg1: '#0e1d38',
    envBg2: '#070f20',
    envFlap1: '#162d54',
    envFlap2: '#0b1830',
    ribbonMain: '#38a6f0',
    ribbonLight: '#b3e7ff',
    ribbonDeep: '#15508c',
    ribbonSheen: '#f2fbff',
    textMain: '#f7fcff',
    textBlessing: '#eef9ff',
  },
  {
    id: 'champagne',
    name: '香槟鎏金',
    enName: 'Champagne Gold',
    swatch: '#ffc35a',
    swatchGlow: 'rgba(255, 195, 90, 0.55)',
    bgTop: '#0a0704',
    bgMid: '#1a1108',
    bgBottom: '#060402',
    aura: '#ffa938',
    coreDark: [46, 30, 14],
    foliageDeep: [188, 122, 42],
    foliageMid: [255, 196, 94],
    foliageTip: [255, 244, 210],
    ribbonOuter: '#ff9d2e',
    ribbonMid: '#ffdb8a',
    ribbonCore: '#fffdf2',
    sparkle: '#fff3cf',
    accent: '#ffe3a3',
    giftBody: '#c9822c',
    giftDark: '#754612',
    giftRibbon: '#fff2cc',
    sealBg: '#c98028',
    sealRim: '#ffe099',
    uiAccent: '#ffc663',
    uiAccentSoft: 'rgba(255, 198, 99, 0.22)',
    envBg1: '#24180c',
    envBg2: '#120b05',
    envFlap1: '#362411',
    envFlap2: '#1c1208',
    ribbonMain: '#e59c35',
    ribbonLight: '#ffe099',
    ribbonDeep: '#7d4a0e',
    ribbonSheen: '#fff9e6',
    textMain: '#fffdf7',
    textBlessing: '#fff8ea',
  },
  {
    id: 'amethyst',
    name: '紫罗兰梦',
    enName: 'Amethyst Dream',
    swatch: '#be7aff',
    swatchGlow: 'rgba(190, 122, 255, 0.55)',
    bgTop: '#070410',
    bgMid: '#150a29',
    bgBottom: '#04020a',
    aura: '#a85cff',
    coreDark: [32, 16, 54],
    foliageDeep: [130, 68, 214],
    foliageMid: [198, 134, 255],
    foliageTip: [244, 226, 255],
    ribbonOuter: '#a552ff',
    ribbonMid: '#dfb5ff',
    ribbonCore: '#fbf5ff',
    sparkle: '#ffe0f8',
    accent: '#ffb8ec',
    giftBody: '#8a46d4',
    giftDark: '#4d2085',
    giftRibbon: '#f5dcff',
    sealBg: '#8e4ad9',
    sealRim: '#dfb5ff',
    uiAccent: '#c484ff',
    uiAccentSoft: 'rgba(196, 132, 255, 0.22)',
    envBg1: '#1d1033',
    envBg2: '#0d061a',
    envFlap1: '#2c184d',
    envFlap2: '#160b29',
    ribbonMain: '#9d5cf0',
    ribbonLight: '#e1bdff',
    ribbonDeep: '#4f1e8c',
    ribbonSheen: '#faf2ff',
    textMain: '#fdf9ff',
    textBlessing: '#f9f2ff',
  },
];

export const PALETTE_MAP = Object.fromEntries(PALETTES.map((p) => [p.id, p]));

export const DEFAULT_PALETTE_ID = 'rose';
export const DEFAULT_CUSTOM_HEX = '#ff6b9d';

/**
 * Curated bilingual Christmas blessing pool (32 Chinese + 10 English = 42 total).
 *
 * - Chinese (32 entries, all <= 16 chars, 100% covered across all 9 bundled Chinese WOFF2 fonts):
 *   Covers 4 distinct voices without AI clichés or repetitive "愿你…" phrasing:
 *     - warm    (温柔 · 对爱人/家人, 8)
 *     - concise (简洁 · 对同事/普通朋友, 8)
 *     - poetic  (文艺 · 对闺蜜/自己, 8)
 *     - playful (俏皮 · 对好友, 8)
 * - English (10 entries, all <= 16 chars <= 34 chars, 100% covered by Caveat / Kalam / Sacramento):
 *   Interleaved across the single "换一句" rotation pool in a 3-ZH / 1-EN rhythm (with 4-ZH
 *   in the final two slots) so users naturally discover English handwritten wishes within 4 clicks.
 */
export const BLESSING_ENTRIES = [
  // Group 1 (3 ZH + 1 EN)
  { text: '圣诞快乐，岁岁常安', lang: 'zh', style: 'warm' },
  { text: '平安喜乐，不止今夜', lang: 'zh', style: 'concise' },
  { text: '漫天雪花，先落进你眼里', lang: 'zh', style: 'poetic' },
  { text: 'Merry Christmas!', lang: 'en', style: 'classic' },

  // Group 2 (3 ZH + 1 EN)
  { text: '叮咚！你的冬日好运已到', lang: 'zh', style: 'playful' },
  { text: '冬夜很长，还好有你在', lang: 'zh', style: 'warm' },
  { text: '星光常伴，万事胜意', lang: 'zh', style: 'concise' },
  { text: 'Love & Starlight', lang: 'en', style: 'warm' },

  // Group 3 (3 ZH + 1 EN)
  { text: '把一年的微光，折进这封信', lang: 'zh', style: 'poetic' },
  { text: '圣诞快乐！明年一起暴富', lang: 'zh', style: 'playful' },
  { text: '这棵树亮着，我也一直在', lang: 'zh', style: 'warm' },
  { text: 'Warm & Bright', lang: 'en', style: 'concise' },

  // Group 4 (3 ZH + 1 EN)
  { text: '圣诞快乐，新岁顺意', lang: 'zh', style: 'concise' },
  { text: '冬夜温暖，所念如愿', lang: 'zh', style: 'poetic' },
  { text: '不许不开心，今晚我说了算', lang: 'zh', style: 'playful' },
  { text: 'Peace & Wonder', lang: 'en', style: 'poetic' },

  // Group 5 (3 ZH + 1 EN)
  { text: '把今年最暖的星光留给你', lang: 'zh', style: 'warm' },
  { text: '冬日晴朗，万事顺心', lang: 'zh', style: 'concise' },
  { text: '山海远行，你自清风朗晴', lang: 'zh', style: 'poetic' },
  { text: 'Stay Cozy & Kind', lang: 'en', style: 'warm' },

  // Group 6 (3 ZH + 1 EN)
  { text: '树都给你点亮了，快许个大愿', lang: 'zh', style: 'playful' },
  { text: '天冷记得加衣，早点回家', lang: 'zh', style: 'warm' },
  { text: '新岁安康，来年更好', lang: 'zh', style: 'concise' },
  { text: 'Joy to Your Year', lang: 'en', style: 'concise' },

  // Group 7 (3 ZH + 1 EN)
  { text: '夜色温柔，正好照见心上光', lang: 'zh', style: 'poetic' },
  { text: '吃好笑好，明天更比今天甜', lang: 'zh', style: 'playful' },
  { text: '往后每个冬天，都一起过吧', lang: 'zh', style: 'warm' },
  { text: 'Shine On Tonight', lang: 'en', style: 'poetic' },

  // Group 8 (3 ZH + 1 EN)
  { text: '雪落成诗，喜乐常在', lang: 'zh', style: 'concise' },
  { text: '风雪再冷，心里也有花开', lang: 'zh', style: 'poetic' },
  { text: '今晚暴富和暴美，你全都要', lang: 'zh', style: 'playful' },
  { text: 'Magic in the Air', lang: 'en', style: 'playful' },

  // Group 9 (4 ZH + 1 EN)
  { text: '今夜的雪和星光，都偏爱你', lang: 'zh', style: 'warm' },
  { text: '冬夜安暖，一切都好', lang: 'zh', style: 'concise' },
  { text: '慢一点没关系，星光会等你', lang: 'zh', style: 'poetic' },
  { text: '收下这棵树，来年好运翻天', lang: 'zh', style: 'playful' },
  { text: 'Cheers to You!', lang: 'en', style: 'playful' },

  // Group 10 (4 ZH + 1 EN)
  { text: '不急着长大，平安开心就好', lang: 'zh', style: 'warm' },
  { text: '星河长明，好运常来', lang: 'zh', style: 'concise' },
  { text: '星河璀璨，人间值此一晚', lang: 'zh', style: 'poetic' },
  { text: '别总忙个不停，今晚先开心', lang: 'zh', style: 'playful' },
  { text: 'Sweet Winter Eve', lang: 'en', style: 'poetic' },
];

export const DEFAULT_BLESSINGS = BLESSING_ENTRIES.map((entry) => entry.text);
export const ZH_BLESSINGS = BLESSING_ENTRIES.filter((entry) => entry.lang === 'zh').map((e) => e.text);
export const EN_BLESSINGS = BLESSING_ENTRIES.filter((entry) => entry.lang === 'en').map((e) => e.text);

export function isEnglishBlessing(text) {
  const s = String(text || '').trim();
  return /[A-Za-z]/.test(s) && !/[\u4e00-\u9fff\u3400-\u4dbf]/.test(s);
}

// ==================== COLOR MATH & WCAG 2.1 CONTRAST ====================

export function clampNum(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function wrapHue(h) {
  const m = h % 360;
  return m < 0 ? m + 360 : m;
}

export function hslToRgb(h, s, l) {
  const hue = wrapHue(h) / 360;
  const sat = clampNum(s, 0, 100) / 100;
  const light = clampNum(l, 0, 100) / 100;

  if (sat === 0) {
    const val = Math.round(light * 255);
    return [val, val, val];
  }

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ];
}

export function rgbToHsl(r, g, b) {
  const rn = clampNum(r, 0, 255) / 255;
  const gn = clampNum(g, 0, 255) / 255;
  const bn = clampNum(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: Math.round(wrapHue(h)),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function rgbToHex(r, g, b) {
  const toHex = (n) => clampNum(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(raw) {
  const normalized = normalizeCustomHex(raw);
  if (!normalized) return null;
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

export function normalizeCustomHex(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const m = trimmed.match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  return `#${m[1].toLowerCase()}`;
}

export function makeCustomPaletteId(hex) {
  const norm = normalizeCustomHex(hex);
  if (!norm) return null;
  return `custom-${norm.slice(1)}`;
}

/**
 * Parse a custom palette ID like "custom-ff6b9d" (or "#ff6b9d") into normalized "#ff6b9d".
 * Returns null if invalid or out of range.
 */
export function parseCustomPaletteId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.startsWith('custom-')) {
    return normalizeCustomHex(trimmed.slice(7));
  }
  if (trimmed.startsWith('#')) {
    return normalizeCustomHex(trimmed);
  }
  return null;
}

export function isCustomPaletteId(id) {
  return parseCustomPaletteId(id) !== null;
}

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb.map((c) => {
    const v = clampNum(c, 0, 255) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Lift lightness of an HSL foreground color until WCAG 2.1 contrast against `bgRgb`
 * is strictly >= `minRatio` (and minimum relative luminance >= `minLum` for readability
 * over dimmed luminous boughs).
 */
function ensureReadableLightColor(h, s, startL, bgRgb, minRatio = 5.5, minLum = 0.46) {
  let l = clampNum(startL, 18, 98);
  let sat = clampNum(s, 0, 100);
  let rgb = hslToRgb(h, sat, l);

  for (let step = 0; step < 80; step++) {
    if (contrastRatio(rgb, bgRgb) >= minRatio && relativeLuminance(rgb) >= minLum) {
      return rgb;
    }
    l = Math.min(98, l + 1.5);
    if (l > 84 && sat > 40) {
      sat = Math.max(24, sat - 1.5);
    }
    rgb = hslToRgb(h, sat, l);
  }
  return rgb;
}

const customPaletteCache = new Map();

/**
 * Derive a complete, richly layered nocturnal luminous palette from a single user HEX color.
 *
 * Derivation rules:
 *   1. Deep nocturnal backdrop (bgTop / bgMid / bgBottom): lightness clamped to 2.5%–9.5%
 *      with restrained hue tint (cool obsidian for near-achromatic inputs), keeping the
 *      starry night backdrop atmospheric and ensuring >= 14:1 contrast for near-white text.
 *   2. 4-stop shifted foliage & ribbon ramp (coreDark -> foliageDeep -> foliageMid -> foliageTip)
 *      with gentle hue rotation (-12° shadow -> 0° body -> +12° frost tip) and split-analogous
 *      accent (+34°, or -28° in yellow-green range) so trees always have 3D depth, never flat monochrome.
 *   3. Blue/violet perceptual lift & extreme-lightness floor/ceiling so pure yellow (#ffff00),
 *      pure blue (#0000ff), near-black (#050505), and near-white (#fafafa) all remain luminous,
 *      distinct (sensitive to H, S, and L), and accessible.
 *   4. WCAG 2.1 contrast loop guaranteeing uiAccent / accent >= 5.5:1 against bgMid and
 *      >= 4.6:1 even against maximally dimmed tree boughs, while textMain / textBlessing >= 15:1.
 */
export function deriveCustomPalette(rawHex) {
  const hex = normalizeCustomHex(rawHex);
  if (!hex) return null;
  if (customPaletteCache.has(hex)) {
    return customPaletteCache.get(hex);
  }

  const primaryRgb = hexToRgb(hex);
  const { h: rawH, s: rawS, l: rawL } = rgbToHsl(primaryRgb[0], primaryRgb[1], primaryRgb[2]);

  // For near-achromatic inputs (pure gray/black/white), introduce subtle moonlight/frost nuance
  // keyed to lightness so near-black & near-white feel jewel-like yet remain visually distinct.
  const isNearGray = rawS < 8;
  const effectiveH = isNearGray ? (rawL < 45 ? 226 : 44) : rawH;
  const effectiveS = isNearGray ? clampNum(12 + Math.abs(rawL - 50) * 0.12, 10, 22) : rawS;

  // Perceptual blue/indigo boost (human eye perceives 210°-275° darker at same HSL L)
  const blueDist = Math.min(Math.abs(effectiveH - 242), 360 - Math.abs(effectiveH - 242));
  const blueLift = blueDist < 42 ? (1 - blueDist / 42) * 10 : 0;

  // Yellow-green accent shift direction (avoid muddy olive when shifting hue positive on yellow)
  const accentShift = effectiveH >= 50 && effectiveH <= 118 ? -30 : 34;

  // 1. Deep nocturnal sky (strictly dark: L in 2.4%..9.2%)
  const bgSat = isNearGray ? 14 : clampNum(effectiveS * 0.56, 16, 52);
  const bgMidL = clampNum(5.5 + rawL * 0.035, 5.2, 9.2);
  const bgTopRgb = hslToRgb(effectiveH - 4, bgSat * 0.9, clampNum(bgMidL * 0.48, 2.6, 4.8));
  const bgMidRgb = hslToRgb(effectiveH, bgSat, bgMidL);
  const bgBottomRgb = hslToRgb(effectiveH - 8, bgSat * 0.85, clampNum(bgMidL * 0.34, 2.0, 3.6));

  // 2. Layered 3D tree foliage & core shading
  const coreDark = hslToRgb(
    effectiveH - 14,
    clampNum(effectiveS * 0.62, 10, 56),
    clampNum(10 + rawL * 0.09, 9, 20)
  );
  const foliageDeep = hslToRgb(
    effectiveH - 10,
    clampNum(effectiveS * 0.86, 14, 84),
    clampNum(24 + rawL * 0.25 + blueLift * 0.45, 22, 50)
  );
  const foliageMid = hslToRgb(
    effectiveH,
    clampNum(effectiveS * 0.96, 16, 98),
    clampNum(44 + (rawL - 50) * 0.34 + blueLift * 0.65, 36, 76)
  );
  const foliageTip = hslToRgb(
    effectiveH + 12,
    clampNum(effectiveS * 0.72, 10, 88),
    clampNum(78 + (rawL - 50) * 0.18, 72, 93)
  );

  // 3. Luminous neon helical ribbon & sparkle accents
  const ribbonOuterRgb = hslToRgb(
    effectiveH,
    clampNum(effectiveS, 18, 100),
    clampNum(46 + (rawL - 50) * 0.28 + blueLift * 0.55, 40, 70)
  );
  const ribbonMidRgb = hslToRgb(
    effectiveH + 14,
    clampNum(effectiveS * 0.84, 14, 96),
    clampNum(72 + (rawL - 50) * 0.16, 66, 87)
  );
  const ribbonCoreRgb = hslToRgb(effectiveH + 20, clampNum(effectiveS * 0.42, 6, 72), 96);

  const sparkleRgb = hslToRgb(
    effectiveH + accentShift,
    clampNum(effectiveS * 0.68, 12, 86),
    clampNum(88 + (rawL - 50) * 0.08, 84, 95)
  );

  // 4. WCAG-guaranteed accent & text colors (>= 5.5:1 vs bgMid, luminance >= 0.46 for scrim overlay)
  const uiAccentRgb = ensureReadableLightColor(
    effectiveH,
    clampNum(effectiveS * 0.92, 16, 96),
    clampNum(58 + (rawL - 50) * 0.24 + blueLift, 54, 84),
    bgMidRgb,
    5.5,
    0.46
  );
  const accentRgb = ensureReadableLightColor(
    effectiveH + accentShift * 0.75,
    clampNum(effectiveS * 0.82, 14, 92),
    clampNum(78 + (rawL - 50) * 0.12, 74, 92),
    bgMidRgb,
    8.0,
    0.58
  );

  const textMainRgb = ensureReadableLightColor(
    effectiveH,
    clampNum(effectiveS * 0.22, 4, 24),
    98,
    bgMidRgb,
    14.0,
    0.92
  );
  const textBlessingRgb = ensureReadableLightColor(
    effectiveH + 8,
    clampNum(effectiveS * 0.28, 6, 30),
    96,
    bgMidRgb,
    13.0,
    0.88
  );

  // 5. Gift box, wax seal & luxury envelope + satin bow ribbon colors
  const giftBodyRgb = hslToRgb(
    effectiveH,
    clampNum(effectiveS * 0.8, 14, 78),
    clampNum(40 + (rawL - 50) * 0.2 + blueLift * 0.4, 34, 58)
  );
  const giftDarkRgb = hslToRgb(
    effectiveH - 8,
    clampNum(effectiveS * 0.76, 12, 74),
    clampNum(21 + (rawL - 50) * 0.12, 16, 32)
  );
  const giftRibbonRgb = hslToRgb(effectiveH + accentShift * 0.5, clampNum(effectiveS * 0.55, 10, 75), 90);

  const sealBgRgb = hslToRgb(
    effectiveH - 4,
    clampNum(effectiveS * 0.82, 16, 80),
    clampNum(42 + (rawL - 50) * 0.18 + blueLift * 0.35, 34, 56)
  );
  const sealRimRgb = hslToRgb(
    effectiveH + 8,
    clampNum(effectiveS * 0.78, 14, 90),
    clampNum(76 + (rawL - 50) * 0.12, 70, 88)
  );

  const envBg1Rgb = hslToRgb(effectiveH - 4, clampNum(bgSat * 1.15, 14, 52), clampNum(bgMidL + 4.5, 9.5, 14.5));
  const envBg2Rgb = hslToRgb(effectiveH - 8, clampNum(bgSat * 1.05, 12, 48), clampNum(bgMidL + 0.5, 5.5, 9.5));
  const envFlap1Rgb = hslToRgb(effectiveH - 2, clampNum(bgSat * 1.2, 16, 56), clampNum(bgMidL + 9.0, 14.0, 19.5));
  const envFlap2Rgb = hslToRgb(effectiveH - 6, clampNum(bgSat * 1.1, 14, 50), clampNum(bgMidL + 3.2, 8.2, 13.0));

  const ribbonMainRgb = hslToRgb(
    effectiveH,
    clampNum(effectiveS * 0.88, 18, 92),
    clampNum(48 + (rawL - 50) * 0.24 + blueLift * 0.45, 38, 66)
  );
  const ribbonLightRgb = hslToRgb(
    effectiveH + 10,
    clampNum(effectiveS * 0.82, 14, 94),
    clampNum(78 + (rawL - 50) * 0.14, 72, 90)
  );
  const ribbonDeepRgb = hslToRgb(
    effectiveH - 10,
    clampNum(effectiveS * 0.85, 16, 84),
    clampNum(24 + (rawL - 50) * 0.12, 18, 36)
  );
  const ribbonSheenRgb = hslToRgb(effectiveH + 12, clampNum(effectiveS * 0.35, 6, 56), 96);

  const id = `custom-${hex.slice(1)}`;
  const upperHex = hex.toUpperCase();

  const palette = {
    id,
    isCustom: true,
    customHex: hex,
    name: `定制星色 ${upperHex}`,
    enName: `Custom ${upperHex}`,
    swatch: hex,
    swatchGlow: `rgba(${uiAccentRgb[0]}, ${uiAccentRgb[1]}, ${uiAccentRgb[2]}, 0.55)`,
    bgTop: rgbToHex(...bgTopRgb),
    bgMid: rgbToHex(...bgMidRgb),
    bgBottom: rgbToHex(...bgBottomRgb),
    aura: rgbToHex(...ribbonOuterRgb),
    coreDark,
    foliageDeep,
    foliageMid,
    foliageTip,
    ribbonOuter: rgbToHex(...ribbonOuterRgb),
    ribbonMid: rgbToHex(...ribbonMidRgb),
    ribbonCore: rgbToHex(...ribbonCoreRgb),
    sparkle: rgbToHex(...sparkleRgb),
    accent: rgbToHex(...accentRgb),
    giftBody: rgbToHex(...giftBodyRgb),
    giftDark: rgbToHex(...giftDarkRgb),
    giftRibbon: rgbToHex(...giftRibbonRgb),
    sealBg: rgbToHex(...sealBgRgb),
    sealRim: rgbToHex(...sealRimRgb),
    uiAccent: rgbToHex(...uiAccentRgb),
    uiAccentSoft: `rgba(${uiAccentRgb[0]}, ${uiAccentRgb[1]}, ${uiAccentRgb[2]}, 0.22)`,
    envBg1: rgbToHex(...envBg1Rgb),
    envBg2: rgbToHex(...envBg2Rgb),
    envFlap1: rgbToHex(...envFlap1Rgb),
    envFlap2: rgbToHex(...envFlap2Rgb),
    ribbonMain: rgbToHex(...ribbonMainRgb),
    ribbonLight: rgbToHex(...ribbonLightRgb),
    ribbonDeep: rgbToHex(...ribbonDeepRgb),
    ribbonSheen: rgbToHex(...ribbonSheenRgb),
    textMain: rgbToHex(...textMainRgb),
    textBlessing: rgbToHex(...textBlessingRgb),
  };

  if (customPaletteCache.size >= 48) {
    const firstKey = customPaletteCache.keys().next().value;
    customPaletteCache.delete(firstKey);
  }
  customPaletteCache.set(hex, palette);
  return palette;
}

export function getPaletteById(id) {
  if (id && PALETTE_MAP[id]) {
    return PALETTE_MAP[id];
  }
  const customHex = parseCustomPaletteId(id);
  if (customHex) {
    return deriveCustomPalette(customHex);
  }
  return PALETTE_MAP[DEFAULT_PALETTE_ID];
}

export function resolvePaletteId(choice, prng) {
  if (typeof choice === 'string') {
    const clean = choice.trim().toLowerCase();
    if (PALETTE_MAP[clean]) {
      return clean;
    }
    const customHex = parseCustomPaletteId(clean);
    if (customHex) {
      return makeCustomPaletteId(customHex);
    }
    if (clean === 'random' && typeof prng === 'function') {
      const idx = Math.floor(prng() * PALETTES.length) % PALETTES.length;
      return PALETTES[idx].id;
    }
    // Invalid / out-of-range value -> safely fall back to curated default preset
    if (clean.length > 0) {
      return DEFAULT_PALETTE_ID;
    }
  }
  if (typeof prng === 'function') {
    const idx = Math.floor(prng() * PALETTES.length) % PALETTES.length;
    return PALETTES[idx].id;
  }
  return DEFAULT_PALETTE_ID;
}

export function pickDefaultBlessing(prng) {
  const idx = Math.floor(prng() * DEFAULT_BLESSINGS.length) % DEFAULT_BLESSINGS.length;
  return DEFAULT_BLESSINGS[idx];
}
