/**
 * Curated nocturnal neon holiday palettes + default blessings.
 * Every palette is tuned for a deep near-black sky with luminous glowing highlights.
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
  },
];

export const PALETTE_MAP = Object.fromEntries(PALETTES.map((p) => [p.id, p]));

export const DEFAULT_PALETTE_ID = 'rose';

export const DEFAULT_BLESSINGS = [
  '愿这棵发光的圣诞树，把一整年的好运与温柔都点亮给你。',
  '圣诞快乐，愿你被冬日星光拥抱，所有心愿都悄然发光。',
  '把今夜最亮的星屑折进信封，愿你新岁喜乐常伴、万事胜意。',
  '叮咚～圣诞树上的每一颗光点，都是我对你的平安与偏爱。',
  '愿漫天雪花与霓虹灯火，都落成你明年的惊喜与晴朗。',
  '平安喜乐，不止圣诞，愿你每一天都有被星光照亮的瞬间。',
];

export function getPaletteById(id) {
  return PALETTE_MAP[id] || PALETTE_MAP[DEFAULT_PALETTE_ID];
}

export function resolvePaletteId(choice, prng) {
  if (choice && PALETTE_MAP[choice]) {
    return choice;
  }
  const idx = Math.floor(prng() * PALETTES.length) % PALETTES.length;
  return PALETTES[idx].id;
}

export function pickDefaultBlessing(prng) {
  const idx = Math.floor(prng() * DEFAULT_BLESSINGS.length) % DEFAULT_BLESSINGS.length;
  return DEFAULT_BLESSINGS[idx];
}
