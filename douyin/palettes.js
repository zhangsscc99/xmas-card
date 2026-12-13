// 抖音小站版随机圣诞树贺卡：6 套深色夜空预设配色 + 单主色定制派生引擎 + WCAG 2.1 对比度保障
// 派生规则与对比度标准与网页版 web/assets/palettes.js 保持一致：
//   - 6 套既有预设全部完整保留，并补充缎面蝴蝶结丝带与四层松针色彩令牌
//   - 用户定制仅选主色（H/S/L -> HEX），其余深色夜空、四层树体层次、信封与丝带、高对比文字全部自动派生
//   - 保证所有定制色（含纯黄 #ffff00、纯蓝 #0000ff、近黑 #050505、近白 #fafafa）深色底成立、正文对比度 >= 4.5:1

export const PALETTES = [
  {
    id: 'neon_pink',
    isCustom: false,
    customHex: null,
    label: '霓虹粉雪',
    tag: '梦幻粉光',
    sky: ['#080612', '#0d091c', '#130c26', '#1a0f30'],
    bgBottom: '#06040d',
    primary: '#ff5fb2',
    secondary: '#ffc2e2',
    accent: '#fff0f8',
    uiAccent: '#ff79bc',
    auraRgb: '255, 95, 178',
    secondaryRgb: '255, 194, 226',
    coreDark: [44, 18, 42],
    foliageDeep: [176, 62, 132],
    foliageMid: [255, 118, 190],
    foliageTip: [255, 224, 244],
    envelopeBody: '#2b132b',
    envelopeFlap: '#3a1839',
    envelopeLining: '#521e4d',
    envelopeTrim: '#ff7ec4',
    sealColor: '#ff3d9a',
    ribbonMain: '#e8569c',
    ribbonLight: '#ffb3da',
    ribbonDeep: '#8c2159',
    ribbonSheen: '#fff1f8',
    textMain: '#fff9fd',
    textBlessing: '#fff4fb',
    topper: 'heart',
  },
  {
    id: 'aurora_cyan',
    isCustom: false,
    customHex: null,
    label: '极光青蓝',
    tag: '清透极光',
    sky: ['#050c18', '#081325', '#0c1c34', '#102442'],
    bgBottom: '#030812',
    primary: '#25f4ee',
    secondary: '#9efcff',
    accent: '#ecffff',
    uiAccent: '#42f4ee',
    auraRgb: '37, 244, 238',
    secondaryRgb: '158, 252, 255',
    coreDark: [12, 36, 48],
    foliageDeep: [26, 146, 172],
    foliageMid: [76, 234, 238],
    foliageTip: [222, 255, 255],
    envelopeBody: '#0f2738',
    envelopeFlap: '#143349',
    envelopeLining: '#1b4560',
    envelopeTrim: '#4ff8f3',
    sealColor: '#00d4cf',
    ribbonMain: '#1bc9c4',
    ribbonLight: '#9efcff',
    ribbonDeep: '#0d686b',
    ribbonSheen: '#f0ffff',
    textMain: '#f7ffff',
    textBlessing: '#eefffe',
    topper: 'star',
  },
  {
    id: 'starlight_gold',
    isCustom: false,
    customHex: null,
    label: '星耀暖金',
    tag: '温暖星河',
    sky: ['#0d0a06', '#151009', '#1e160d', '#281d10'],
    bgBottom: '#080603',
    primary: '#ffbe3b',
    secondary: '#fff0b3',
    accent: '#fffbe6',
    uiAccent: '#ffc957',
    auraRgb: '255, 190, 59',
    secondaryRgb: '255, 240, 179',
    coreDark: [46, 30, 14],
    foliageDeep: [188, 122, 42],
    foliageMid: [255, 196, 86],
    foliageTip: [255, 244, 210],
    envelopeBody: '#302112',
    envelopeFlap: '#402b16',
    envelopeLining: '#573a1d',
    envelopeTrim: '#ffd36b',
    sealColor: '#f59e0b',
    ribbonMain: '#e59c35',
    ribbonLight: '#ffe099',
    ribbonDeep: '#7d4a0e',
    ribbonSheen: '#fff9e6',
    textMain: '#fffdf7',
    textBlessing: '#fff8ea',
    topper: 'star',
  },
  {
    id: 'frost_blue',
    isCustom: false,
    customHex: null,
    label: '冰晶银蓝',
    tag: '凛冬霜星',
    sky: ['#060a1a', '#0a1129', '#101a3b', '#16244f'],
    bgBottom: '#040712',
    primary: '#60a5fa',
    secondary: '#c7d2fe',
    accent: '#f0f7ff',
    uiAccent: '#78b6ff',
    auraRgb: '96, 165, 250',
    secondaryRgb: '199, 210, 254',
    coreDark: [16, 28, 58],
    foliageDeep: [48, 118, 212],
    foliageMid: [112, 184, 255],
    foliageTip: [228, 242, 255],
    envelopeBody: '#152042',
    envelopeFlap: '#1c2b57',
    envelopeLining: '#263a72',
    envelopeTrim: '#93c5fd',
    sealColor: '#4f86f7',
    ribbonMain: '#4d92ec',
    ribbonLight: '#b8d7ff',
    ribbonDeep: '#1d4487',
    ribbonSheen: '#f2f8ff',
    textMain: '#f7fcff',
    textBlessing: '#eef6ff',
    topper: 'star',
  },
  {
    id: 'crimson_velvet',
    isCustom: false,
    customHex: null,
    label: '绯红暖夜',
    tag: '圣诞丝绒',
    sky: ['#14060b', '#1d0911', '#280d17', '#33111d'],
    bgBottom: '#0d0407',
    primary: '#ff3b6b',
    secondary: '#ffb4a2',
    accent: '#fff1ed',
    uiAccent: '#ff648b',
    auraRgb: '255, 59, 107',
    secondaryRgb: '255, 180, 162',
    coreDark: [52, 14, 26],
    foliageDeep: [188, 38, 78],
    foliageMid: [255, 92, 128],
    foliageTip: [255, 216, 214],
    envelopeBody: '#3b111e',
    envelopeFlap: '#4d1627',
    envelopeLining: '#661e34',
    envelopeTrim: '#ff7096',
    sealColor: '#e11d48',
    ribbonMain: '#e03160',
    ribbonLight: '#ff9eb6',
    ribbonDeep: '#7d1232',
    ribbonSheen: '#fff0f4',
    textMain: '#fff9fa',
    textBlessing: '#fff2f4',
    topper: 'heart',
  },
  {
    id: 'emerald_glow',
    isCustom: false,
    customHex: null,
    label: '森屿霓绿',
    tag: '翡翠冷杉',
    sky: ['#05120d', '#081b14', '#0c261c', '#113225'],
    bgBottom: '#030b08',
    primary: '#34d399',
    secondary: '#fef08a',
    accent: '#f0fdf4',
    uiAccent: '#46e5ab',
    auraRgb: '52, 211, 153',
    secondaryRgb: '254, 240, 138',
    coreDark: [12, 42, 34],
    foliageDeep: [26, 152, 114],
    foliageMid: [76, 232, 174],
    foliageTip: [224, 255, 224],
    envelopeBody: '#112e23',
    envelopeFlap: '#163d2f',
    envelopeLining: '#1e523f',
    envelopeTrim: '#6ee7b7',
    sealColor: '#10b981',
    ribbonMain: '#22c78c',
    ribbonLight: '#9affdb',
    ribbonDeep: '#0d6649',
    ribbonSheen: '#effff8',
    textMain: '#f7fffc',
    textBlessing: '#eefff7',
    topper: 'star',
  },
];

export const DEFAULT_CUSTOM_HEX = '#ff6b9d';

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
  const hue2rgb = function (t) {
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
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }

  return {
    h: Math.round(wrapHue(h)),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function rgbToHex(r, g, b) {
  const toHex = function (n) {
    return clampNum(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  };
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

export function normalizeCustomHex(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  return '#' + m[1].toLowerCase();
}

export function hexToRgb(raw) {
  const norm = normalizeCustomHex(raw);
  if (!norm) return null;
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16),
  ];
}

export function makeCustomPaletteId(hex) {
  const norm = normalizeCustomHex(hex);
  return norm ? 'custom-' + norm.slice(1) : null;
}

export function parseCustomPaletteId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.startsWith('custom-')) return normalizeCustomHex(trimmed.slice(7));
  if (trimmed.startsWith('#')) return normalizeCustomHex(trimmed);
  return null;
}

export function isCustomPaletteId(id) {
  return parseCustomPaletteId(id) !== null;
}

export function relativeLuminance(rgb) {
  const lin = rgb.map(function (c) {
    const v = clampNum(c, 0, 255) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function ensureReadableLightColor(h, s, startL, bgRgb, minRatio, minLum) {
  let l = clampNum(startL, 18, 98);
  let sat = clampNum(s, 0, 100);
  let rgb = hslToRgb(h, sat, l);
  const targetRatio = minRatio !== undefined ? minRatio : 5.5;
  const targetLum = minLum !== undefined ? minLum : 0.46;

  for (let step = 0; step < 80; step++) {
    if (contrastRatio(rgb, bgRgb) >= targetRatio && relativeLuminance(rgb) >= targetLum) {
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

// 与网页版 web/assets/palettes.js 一致的单主色派生算法：
// 1. 深色夜空（L 限制在 2.0%~9.5%，保证深色夜幕氛围与极高正文对比度）
// 2. 四层色相微旋树体层次（-14° 暗核 → -10° 深枝 → 0° 主光 → +12° 霜尖 + 分裂邻近辅光）
// 3. 蓝紫感知提亮 & 极端明度/纯灰兜底（纯黄/纯蓝/近黑/近白皆分层通透、各具差异）
// 4. WCAG 2.1 对比度迭代循环：uiAccent >= 5.5:1、accent >= 8.0:1、textMain/textBlessing >= 13.0:1
export function deriveCustomPalette(rawHex) {
  const hex = normalizeCustomHex(rawHex);
  if (!hex) return null;
  if (customPaletteCache.has(hex)) return customPaletteCache.get(hex);

  const primaryRgb = hexToRgb(hex);
  const hsl = rgbToHsl(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const rawH = hsl.h;
  const rawS = hsl.s;
  const rawL = hsl.l;

  const isNearGray = rawS < 8;
  const effectiveH = isNearGray ? (rawL < 45 ? 226 : 44) : rawH;
  const effectiveS = isNearGray ? clampNum(12 + Math.abs(rawL - 50) * 0.12, 10, 22) : rawS;

  const blueDist = Math.min(Math.abs(effectiveH - 242), 360 - Math.abs(effectiveH - 242));
  const blueLift = blueDist < 42 ? (1 - blueDist / 42) * 10 : 0;
  const accentShift = effectiveH >= 50 && effectiveH <= 118 ? -30 : 34;

  // 1. 深色夜空 4 段（L ∈ [2.0%, 9.5%]）
  const bgSat = isNearGray ? 14 : clampNum(effectiveS * 0.56, 16, 52);
  const bgMidL = clampNum(5.5 + rawL * 0.035, 5.2, 9.2);
  const sky0 = hslToRgb(effectiveH - 6, bgSat * 0.88, clampNum(bgMidL * 0.44, 2.2, 4.4));
  const sky1 = hslToRgb(effectiveH - 3, bgSat * 0.94, clampNum(bgMidL * 0.72, 3.6, 6.8));
  const sky2 = hslToRgb(effectiveH, bgSat, bgMidL);
  const sky3 = hslToRgb(effectiveH + 3, bgSat * 1.04, clampNum(bgMidL * 1.15, 6.0, 9.5));
  const bgBottomRgb = hslToRgb(effectiveH - 8, bgSat * 0.85, clampNum(bgMidL * 0.34, 2.0, 3.6));

  // 2. 四层树体层次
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

  // 3. 螺旋主光带 + 辅光 + WCAG 高对比文字色
  const primaryOutRgb = hslToRgb(
    effectiveH,
    clampNum(effectiveS, 18, 100),
    clampNum(48 + (rawL - 50) * 0.28 + blueLift * 0.55, 42, 72)
  );
  const secondaryOutRgb = ensureReadableLightColor(
    effectiveH + accentShift * 0.55,
    clampNum(effectiveS * 0.84, 14, 94),
    clampNum(74 + (rawL - 50) * 0.14, 68, 88),
    sky2,
    7.0,
    0.52
  );
  const uiAccentRgb = ensureReadableLightColor(
    effectiveH,
    clampNum(effectiveS * 0.92, 16, 96),
    clampNum(58 + (rawL - 50) * 0.24 + blueLift, 54, 84),
    sky2,
    5.5,
    0.46
  );
  const accentRgb = ensureReadableLightColor(
    effectiveH + accentShift * 0.75,
    clampNum(effectiveS * 0.82, 14, 92),
    clampNum(82 + (rawL - 50) * 0.10, 78, 94),
    sky2,
    8.5,
    0.62
  );
  const textMainRgb = ensureReadableLightColor(
    effectiveH,
    clampNum(effectiveS * 0.22, 4, 24),
    98,
    sky2,
    14.0,
    0.92
  );
  const textBlessingRgb = ensureReadableLightColor(
    effectiveH + 8,
    clampNum(effectiveS * 0.28, 6, 30),
    96,
    sky2,
    13.0,
    0.88
  );

  // 4. 信封与缎面蝴蝶结丝带派生色
  const envBodyRgb = hslToRgb(effectiveH - 4, clampNum(bgSat * 1.15, 14, 52), clampNum(bgMidL + 5.5, 10.5, 15.5));
  const envFlapRgb = hslToRgb(effectiveH - 2, clampNum(bgSat * 1.2, 16, 56), clampNum(bgMidL + 9.5, 14.5, 20.0));
  const envLiningRgb = hslToRgb(effectiveH, clampNum(bgSat * 1.25, 18, 62), clampNum(bgMidL + 14.5, 19.0, 26.0));
  const sealRgb = hslToRgb(
    effectiveH - 4,
    clampNum(effectiveS * 0.84, 16, 84),
    clampNum(44 + (rawL - 50) * 0.18 + blueLift * 0.35, 36, 58)
  );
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

  const upperHex = hex.toUpperCase();
  const palette = {
    id: 'custom-' + hex.slice(1),
    isCustom: true,
    customHex: hex,
    label: '定制 ' + upperHex,
    tag: '自定义星色',
    sky: [
      rgbToHex(sky0[0], sky0[1], sky0[2]),
      rgbToHex(sky1[0], sky1[1], sky1[2]),
      rgbToHex(sky2[0], sky2[1], sky2[2]),
      rgbToHex(sky3[0], sky3[1], sky3[2]),
    ],
    bgBottom: rgbToHex(bgBottomRgb[0], bgBottomRgb[1], bgBottomRgb[2]),
    primary: rgbToHex(primaryOutRgb[0], primaryOutRgb[1], primaryOutRgb[2]),
    secondary: rgbToHex(secondaryOutRgb[0], secondaryOutRgb[1], secondaryOutRgb[2]),
    accent: rgbToHex(accentRgb[0], accentRgb[1], accentRgb[2]),
    uiAccent: rgbToHex(uiAccentRgb[0], uiAccentRgb[1], uiAccentRgb[2]),
    auraRgb: primaryOutRgb[0] + ', ' + primaryOutRgb[1] + ', ' + primaryOutRgb[2],
    secondaryRgb: secondaryOutRgb[0] + ', ' + secondaryOutRgb[1] + ', ' + secondaryOutRgb[2],
    coreDark,
    foliageDeep,
    foliageMid,
    foliageTip,
    envelopeBody: rgbToHex(envBodyRgb[0], envBodyRgb[1], envBodyRgb[2]),
    envelopeFlap: rgbToHex(envFlapRgb[0], envFlapRgb[1], envFlapRgb[2]),
    envelopeLining: rgbToHex(envLiningRgb[0], envLiningRgb[1], envLiningRgb[2]),
    envelopeTrim: rgbToHex(uiAccentRgb[0], uiAccentRgb[1], uiAccentRgb[2]),
    sealColor: rgbToHex(sealRgb[0], sealRgb[1], sealRgb[2]),
    ribbonMain: rgbToHex(ribbonMainRgb[0], ribbonMainRgb[1], ribbonMainRgb[2]),
    ribbonLight: rgbToHex(ribbonLightRgb[0], ribbonLightRgb[1], ribbonLightRgb[2]),
    ribbonDeep: rgbToHex(ribbonDeepRgb[0], ribbonDeepRgb[1], ribbonDeepRgb[2]),
    ribbonSheen: rgbToHex(ribbonSheenRgb[0], ribbonSheenRgb[1], ribbonSheenRgb[2]),
    textMain: rgbToHex(textMainRgb[0], textMainRgb[1], textMainRgb[2]),
    textBlessing: rgbToHex(textBlessingRgb[0], textBlessingRgb[1], textBlessingRgb[2]),
    topper: (effectiveH >= 280 || effectiveH <= 40) ? 'heart' : 'star',
  };

  if (customPaletteCache.size >= 48) {
    const firstKey = customPaletteCache.keys().next().value;
    customPaletteCache.delete(firstKey);
  }
  customPaletteCache.set(hex, palette);
  return palette;
}

export function getPaletteById(id) {
  if (typeof id === 'string') {
    for (let i = 0; i < PALETTES.length; i++) {
      if (PALETTES[i].id === id) return PALETTES[i];
    }
    const customHex = parseCustomPaletteId(id);
    if (customHex) {
      return deriveCustomPalette(customHex);
    }
  }
  return PALETTES[0];
}
