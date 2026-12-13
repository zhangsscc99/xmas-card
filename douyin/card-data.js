// 随机圣诞树贺卡：预设清单、确定性随机种子、树几何生成与双场景共享状态。
// Feed 与详情页共同导入本模块，切换场景时自动保留当前已选预设与进度。

export const NAMES = [
  { id: 'xiaoman', label: '小满', sub: '岁岁安澜' },
  { id: 'axing', label: '阿星', sub: '星光同行' },
  { id: 'linxi', label: '林溪', sub: '冬日晴朗' },
  { id: 'zhiyi', label: '知意', sub: '心想事成' },
  { id: 'wanfeng', label: '晚风', sub: '温柔相伴' },
  { id: 'zhiyou', label: '挚友', sub: '圣诞快乐' },
];

export const PALETTES = [
  {
    id: 'neon_pink',
    label: '霓虹粉雪',
    tag: '梦幻粉光',
    sky: ['#080612', '#0d091c', '#130c26', '#1a0f30'],
    primary: '#ff5fb2',
    secondary: '#ffc2e2',
    accent: '#fff0f8',
    auraRgb: '255, 95, 178',
    secondaryRgb: '255, 194, 226',
    envelopeBody: '#2b132b',
    envelopeFlap: '#3a1839',
    envelopeLining: '#521e4d',
    envelopeTrim: '#ff7ec4',
    sealColor: '#ff3d9a',
    topper: 'heart',
  },
  {
    id: 'aurora_cyan',
    label: '极光青蓝',
    tag: '清透极光',
    sky: ['#050c18', '#081325', '#0c1c34', '#102442'],
    primary: '#25f4ee',
    secondary: '#9efcff',
    accent: '#ecffff',
    auraRgb: '37, 244, 238',
    secondaryRgb: '158, 252, 255',
    envelopeBody: '#0f2738',
    envelopeFlap: '#143349',
    envelopeLining: '#1b4560',
    envelopeTrim: '#4ff8f3',
    sealColor: '#00d4cf',
    topper: 'star',
  },
  {
    id: 'starlight_gold',
    label: '星耀暖金',
    tag: '温暖星河',
    sky: ['#0d0a06', '#151009', '#1e160d', '#281d10'],
    primary: '#ffbe3b',
    secondary: '#fff0b3',
    accent: '#fffbe6',
    auraRgb: '255, 190, 59',
    secondaryRgb: '255, 240, 179',
    envelopeBody: '#302112',
    envelopeFlap: '#402b16',
    envelopeLining: '#573a1d',
    envelopeTrim: '#ffd36b',
    sealColor: '#f59e0b',
    topper: 'star',
  },
  {
    id: 'frost_blue',
    label: '冰晶银蓝',
    tag: '凛冬霜星',
    sky: ['#060a1a', '#0a1129', '#101a3b', '#16244f'],
    primary: '#60a5fa',
    secondary: '#c7d2fe',
    accent: '#f0f7ff',
    auraRgb: '96, 165, 250',
    secondaryRgb: '199, 210, 254',
    envelopeBody: '#152042',
    envelopeFlap: '#1c2b57',
    envelopeLining: '#263a72',
    envelopeTrim: '#93c5fd',
    sealColor: '#4f86f7',
    topper: 'star',
  },
  {
    id: 'crimson_velvet',
    label: '绯红暖夜',
    tag: '圣诞丝绒',
    sky: ['#14060b', '#1d0911', '#280d17', '#33111d'],
    primary: '#ff3b6b',
    secondary: '#ffb4a2',
    accent: '#fff1ed',
    auraRgb: '255, 59, 107',
    secondaryRgb: '255, 180, 162',
    envelopeBody: '#3b111e',
    envelopeFlap: '#4d1627',
    envelopeLining: '#661e34',
    envelopeTrim: '#ff7096',
    sealColor: '#e11d48',
    topper: 'heart',
  },
  {
    id: 'emerald_glow',
    label: '森屿霓绿',
    tag: '翡翠冷杉',
    sky: ['#05120d', '#081b14', '#0c261c', '#113225'],
    primary: '#34d399',
    secondary: '#fef08a',
    accent: '#f0fdf4',
    auraRgb: '52, 211, 153',
    secondaryRgb: '254, 240, 138',
    envelopeBody: '#112e23',
    envelopeFlap: '#163d2f',
    envelopeLining: '#1e523f',
    envelopeTrim: '#6ee7b7',
    sealColor: '#10b981',
    topper: 'star',
  },
];

export const GREETINGS = [
  {
    id: 'peace',
    short: '平安喜乐\n万事胜意',
    compact: '平安喜乐，万事胜意',
    full: '愿这棵星光树，带给你平安喜乐，万事胜意',
    wishes: ['平安', '喜乐', '顺意', '安康'],
  },
  {
    id: 'stars',
    short: '愿星光伴你\n温暖过冬',
    compact: '愿星光伴你温暖过冬',
    full: '圣诞的钟声敲响，愿星光伴你温暖过冬',
    wishes: ['星光', '温暖', '晴朗', '欢喜'],
  },
  {
    id: 'lucky',
    short: '好运常伴\n岁岁如愿',
    compact: '好运常伴，岁岁如愿',
    full: '枝头挂满许愿星，祝你好运常伴，岁岁如愿',
    wishes: ['好运', '暴富', '如愿', '惊喜'],
  },
  {
    id: 'sparkle',
    short: '奔赴热爱\n闪闪发光',
    compact: '奔赴热爱，闪闪发光',
    full: '新岁将至，愿你奔赴热爱，永远闪闪发光',
    wishes: ['热爱', '闪耀', '自由', '无畏'],
  },
  {
    id: 'sweet',
    short: '冬天快乐\n永远开心',
    compact: '冬天快乐，永远开心',
    full: '把整片星河藏进信封，祝你冬天快乐，永远开心',
    wishes: ['开心', '甜蜜', '浪漫', '满糖'],
  },
  {
    id: 'reunion',
    short: '岁岁年年\n常伴左右',
    compact: '岁岁年年，常伴左右',
    full: '感谢这一年的相遇，愿我们岁岁年年，常伴左右',
    wishes: ['相伴', '重逢', '温柔', '恒久'],
  },
];

// FNV-1a 32-bit 确定性哈希：任一预设改变都会改变种子
export function deriveSeed(nameId, paletteId, greetingId) {
  const input = String(nameId) + '|' + String(paletteId) + '|' + String(greetingId) + '|xmas-v1';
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

// 根据三组预设确定性构建完整的程序化圣诞树几何数据
export function buildTreeSpec(nameId, paletteId, greetingId) {
  const name = NAMES[findById(NAMES, nameId)];
  const palette = PALETTES[findById(PALETTES, paletteId)];
  const greeting = GREETINGS[findById(GREETINGS, greetingId)];
  const seed = deriveSeed(name.id, palette.id, greeting.id);
  const rng = createRng(seed);

  const tierCount = 5 + Math.floor(rng() * 3); // 5..7 层
  const coneWidthRatio = 0.34 + rng() * 0.08; // 圆锥宽窄比例
  const sway = (rng() - 0.5) * 0.07; // 轻微优雅倾斜
  const spiralTurns = 4.1 + rng() * 1.5; // 4.1..5.6 圈螺旋灯带
  const spiralDir = rng() < 0.5 ? 1 : -1;
  const spiralPhase = rng() * Math.PI * 2;
  const topperKind = rng() < 0.72 ? palette.topper : (palette.topper === 'heart' ? 'star' : 'heart');

  // 1. 背景闪烁星空（72 颗）
  const skyStars = [];
  for (let i = 0; i < 72; i++) {
    skyStars.push({
      x: rng(),
      y: rng(),
      size: 1.0 + rng() * 2.2,
      phase: rng() * Math.PI * 2,
      speed: 1.2 + rng() * 2.4,
      bright: rng() > 0.75,
    });
  }

  // 2. 树体星屑松针粒子（520 颗）
  const foliage = [];
  const foliageCount = 520;
  for (let i = 0; i < foliageCount; i++) {
    // u: 0 (树顶) -> 1 (树底)，平方根分布让底部更丰盈
    const u = Math.pow(rng(), 0.62);
    const tierWave = 0.8 + 0.24 * Math.sin(u * tierCount * Math.PI * 2 - Math.PI * 0.5);
    const radialSpread = Math.pow(rng(), 0.45);
    const angle = rng() * Math.PI * 2;
    const xNorm = Math.cos(angle) * u * coneWidthRatio * tierWave * radialSpread + sway * u * u;
    const yNorm = u + Math.sin(angle) * 0.024 * u * radialSpread;
    foliage.push({
      u,
      xNorm,
      yNorm,
      depth: Math.sin(angle),
      size: 1.4 + rng() * 3.1 * (0.65 + 0.35 * u),
      phase: rng() * Math.PI * 2,
      speed: 1.8 + rng() * 3.2,
      tone: rng(), // 用于分配主色/辅色/高光白
    });
  }

  // 3. 连续螺旋霓虹灯带（156 个采样点）
  const ribbonPoints = [];
  const ribbonCount = 156;
  for (let i = 0; i <= ribbonCount; i++) {
    const u = i / ribbonCount;
    const theta = spiralPhase + spiralDir * u * spiralTurns * Math.PI * 2;
    const radius = (0.025 + Math.pow(u, 0.94) * (coneWidthRatio * 1.04));
    const xNorm = Math.cos(theta) * radius + sway * u * u;
    const yNorm = u + Math.sin(theta) * 0.028 * (0.2 + u);
    const depth = Math.sin(theta);
    ribbonPoints.push({
      u,
      xNorm,
      yNorm,
      depth,
      bead: i % 4 === 0,
      phase: theta,
    });
  }

  // 4. 树身闪烁四角星芒（16 颗）
  const stars = [];
  for (let i = 0; i < 16; i++) {
    const u = 0.12 + rng() * 0.82;
    const side = (rng() - 0.5) * 2;
    const xNorm = side * u * coneWidthRatio * (0.45 + rng() * 0.68) + sway * u * u;
    stars.push({
      xNorm,
      yNorm: u,
      size: 5 + rng() * 7.5,
      phase: rng() * Math.PI * 2,
      speed: 1.6 + rng() * 2.5,
    });
  }

  // 5. 彩光挂球装饰（14 颗）
  const ornaments = [];
  for (let i = 0; i < 14; i++) {
    const u = 0.18 + (i / 14) * 0.74;
    const side = (i % 2 === 0 ? 1 : -1) * (0.35 + rng() * 0.55);
    ornaments.push({
      xNorm: side * u * coneWidthRatio + sway * u * u,
      yNorm: u + (rng() - 0.5) * 0.03,
      size: 4.2 + rng() * 3.6,
      phase: rng() * Math.PI * 2,
      highlight: i % 3 === 0,
    });
  }

  // 6. 4 个挂树许愿星词（呼应参考图 ref_2 的四颗许愿星）
  const wishSlots = [
    { u: 0.34, side: -0.44 },
    { u: 0.48, side: 0.46 },
    { u: 0.67, side: -0.52 },
    { u: 0.80, side: 0.44 },
  ];
  const wishNodes = wishSlots.map(function (slot, i) {
    const jitterX = (rng() - 0.5) * 0.06;
    const jitterY = (rng() - 0.5) * 0.03;
    return {
      text: greeting.wishes[i % greeting.wishes.length],
      xNorm: slot.side * slot.u * coneWidthRatio + jitterX + sway * slot.u * slot.u,
      yNorm: slot.u + jitterY,
      phase: rng() * Math.PI * 2,
    };
  });

  return {
    seed,
    code: formatSeedCode(seed),
    name,
    palette,
    greeting,
    tierCount,
    coneWidthRatio,
    sway,
    spiralTurns,
    spiralDir,
    topperKind,
    skyStars,
    foliage,
    ribbonPoints,
    stars,
    ornaments,
    wishNodes,
  };
}

// ---------------- 双场景共享状态 ----------------
export const OPEN_DURATION = 0.65;

export const cardState = {
  nameIndex: 0,
  paletteIndex: 0,
  greetingIndex: 0,
  activeTab: 0, // 0: 名字, 1: 配色, 2: 祝福
  phase: 'select', // 'select' | 'envelope' | 'tree'
  opening: false,
  openProgress: 0,
  generatedCount: 0,
  feedPulse: 0,
};

let cachedSpecKey = '';
let cachedSpec = null;

export function getSelection() {
  const name = NAMES[cardState.nameIndex % NAMES.length];
  const palette = PALETTES[cardState.paletteIndex % PALETTES.length];
  const greeting = GREETINGS[cardState.greetingIndex % GREETINGS.length];
  const seed = deriveSeed(name.id, palette.id, greeting.id);
  return {
    name,
    palette,
    greeting,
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
}

export function selectGreeting(index) {
  cardState.greetingIndex = ((index % GREETINGS.length) + GREETINGS.length) % GREETINGS.length;
}

export function cyclePalette() {
  selectPalette(cardState.paletteIndex + 1);
  cardState.feedPulse = 1;
}

export function setActiveTab(tab) {
  cardState.activeTab = Math.max(0, Math.min(2, tab | 0));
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

// 返回选择态，保留当前已选项以便微调
export function resetToSelect() {
  cardState.phase = 'select';
  cardState.activeTab = 0;
  cardState.opening = false;
  cardState.openProgress = 0;
}

// 再生成一棵：复位到选择态，并随机切换到一组不同于当前的预设组合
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
    if (typeof record.paletteId === 'string') cardState.paletteIndex = findById(PALETTES, record.paletteId);
    if (typeof record.greetingId === 'string') cardState.greetingIndex = findById(GREETINGS, record.greetingId);
  }
}
