// 随机圣诞树贺卡：预设清单、42 句分组祝福语库（中 32 + 英 10，全部 <=16 字）、
// 自定义主色状态、手写字体、确定性随机种子、双场景共享状态。
// Feed 与详情页共同导入本模块，切换场景时自动保留当前已选预设与进度。

import {
  PALETTES as presets, BLESSING_ENTRIES, DEFAULT_CUSTOM_HEX,
  clampNum, wrapHue, hslToRgb, rgbToHsl, rgbToHex, hexToRgb,
  normalizeCustomHex, parseCustomPaletteId, deriveCustomPalette,
} from './shared/palettes.js';
import { hashStringTo4x32 } from './shared/prng.js';
import { buildTreeModel } from './shared/tree-renderer.js';
import { CARD_FONTS } from './fonts.js';

export { HANDWRITE_FONTS, CARD_FONTS } from './fonts.js';
export const MAX_BLESSING_CHARS = 16;

// 保留六个可点色位，第六位用网页的定制色入口。旧云档仍按原来的颜色归类。
const legacyColors = {
  neon_pink: 'rose', aurora_cyan: 'custom-4ceaea', starlight_gold: 'champagne',
  frost_blue: 'glacier', crimson_velvet: 'custom-ff5c80', emerald_glow: 'emerald',
};

function uiPalette(palette, label, tag) {
  return {
    ...palette, primary: palette.uiAccent, secondary: palette.ribbonMid,
    auraRgb: hexToRgb(palette.aura), label: label || '定制 ' + palette.customHex.toUpperCase(), tag,
  };
}

const labels = [
  ['霓虹粉雪', '梦幻粉光'], ['森屿霓绿', '翡翠冷杉'], ['冰晶银蓝', '凛冬霜星'],
  ['星耀暖金', '温暖星河'], ['梦幻星夜', '星光同行'], ['极光青蓝', '清透极光'],
];
export const PALETTES = [...presets, deriveCustomPalette('#4ceaea')]
  .map((p, i) => uiPalette(p, ...labels[i]));

export const NAME_GROUPS = [
  { id: 'partner', label: '伴侣/亲密' },
  { id: 'family', label: '家人' },
  { id: 'male_friend', label: '男生朋友' },
  { id: 'female_friend', label: '女生朋友' },
  { id: 'general', label: '通用' },
];

export const NAMES = [
  { id: 'laogong', label: '老公', group: 'partner' },
  { id: 'laopo', label: '老婆', group: 'partner' },
  { id: 'baobei', label: '宝贝', group: 'partner' },
  { id: 'baobao', label: '宝宝', group: 'partner' },
  { id: 'qinaide', label: '亲爱的', group: 'partner' },
  { id: 'xiaobao', label: '小宝', group: 'partner' },
  { id: 'baba', label: '爸爸', group: 'family' },
  { id: 'mama', label: '妈妈', group: 'family' },
  { id: 'yeye', label: '爷爷', group: 'family' },
  { id: 'nainai', label: '奶奶', group: 'family' },
  { id: 'waigong', label: '外公', group: 'family' },
  { id: 'waipo', label: '外婆', group: 'family' },
  { id: 'erzi', label: '儿子', group: 'family' },
  { id: 'nver', label: '女儿', group: 'family' },
  { id: 'xiongdi', label: '兄弟', group: 'male_friend' },
  { id: 'gemen', label: '哥们', group: 'male_friend' },
  { id: 'sidang', label: '死党', group: 'male_friend' },
  { id: 'laotie', label: '老铁', group: 'male_friend' },
  { id: 'guimi', label: '闺蜜', group: 'female_friend' },
  { id: 'jiemei', label: '姐妹', group: 'female_friend' },
  { id: 'xiaojiemei', label: '小姐妹', group: 'female_friend' },
  { id: 'ta', label: 'TA', group: 'general' },
];
export const DEFAULT_NAME_ID = 'ta';
export const DEFAULT_NAME_INDEX = NAMES.findIndex(n => n.id === DEFAULT_NAME_ID);

// 点击字表只提交完整的名字。中点只可放在两个字之间，待补字时保留上次有效云档。
export const NAME_CHARS = Array.from('安晴雪明心乐宁川夏冬晨阳然欣梦诗暖嘉云清');
export const SEPARATOR = '·';

export function validName(value) {
  if (typeof value !== 'string') return false;
  if (NAMES.some(n => n.label === value)) return true;
  const chars = Array.from(value);
  return chars.length >= 1 && chars.length <= 3 &&
    chars.every((c, i) => NAME_CHARS.includes(c) || (c === SEPARATOR && i === 1 && chars.length === 3));
}

export function appendNameChar(draft, char) {
  if (draft.length >= 3 || (char === SEPARATOR && draft.length !== 1)) return draft;
  return NAME_CHARS.includes(char) || char === SEPARATOR ? draft + char : draft;
}

export function selectComposedName(value) {
  if (!validName(value)) return false;
  const quick = NAMES.findIndex(n => n.label === value);
  if (quick >= 0) selectName(quick);
  else cardState.composedName = value;
  return true;
}

// 5 个语气/语言分组（先选组、再选句，每页 4 句）：温柔 8 / 简洁 8 / 文艺 8 / 调皮 8 / 英文 10 = 42 句
export const BLESSING_GROUPS = [
  { id: 'warm', label: '温柔', tag: '爱人/家人', lang: 'zh' },
  { id: 'concise', label: '简洁', tag: '同事/朋友', lang: 'zh' },
  { id: 'poetic', label: '文艺', tag: '诗意冬夜', lang: 'zh' },
  { id: 'playful', label: '调皮', tag: '好友趣祝', lang: 'zh' },
  { id: 'en', label: '英文', tag: '手写英文', lang: 'en' },
];

export const GREETING_PAGE_SIZE = 4;

// 分组编号沿用历史云档 ID。文案、语种、风格只从共享词库读取。
const counts = new Map();
export const GREETINGS = BLESSING_ENTRIES.map(({ text, lang, style }) => {
  const group = lang === 'en' ? lang : style;
  const index = (counts.get(group) || 0) + 1;
  counts.set(group, index);
  const id = lang === 'en' ? 'en_' + index : 'zh_' + group + '_' + index;
  return { id, full: text, lang, style, group };
});

// 兼容旧版 6 句云档 ID 映射，平滑迁移不报错
const LEGACY_GREETING_ID_MAP = {
  peace: 'zh_concise_1',
  stars: 'zh_warm_2',
  lucky: 'zh_concise_2',
  sparkle: 'zh_warm_4',
  sweet: 'zh_warm_1',
  reunion: 'zh_poetic_3',
};

export function getGreetingsByGroup(groupId) {
  const list = [];
  for (let i = 0; i < GREETINGS.length; i++) {
    if (GREETINGS[i].group === groupId) {
      list.push({ globalIndex: i, item: GREETINGS[i] });
    }
  }
  return list;
}

export function getGroupPageCount(groupId) {
  const items = getGreetingsByGroup(groupId);
  return Math.max(1, Math.ceil(items.length / GREETING_PAGE_SIZE));
}

export function getGreetingGroupMeta(groupId) {
  for (let i = 0; i < BLESSING_GROUPS.length; i++) {
    if (BLESSING_GROUPS[i].id === groupId) return BLESSING_GROUPS[i];
  }
  return BLESSING_GROUPS[0];
}

// 沿用按点选组合确定编号的交互。树模型由共享模块按完整贺卡参数生成。
export function deriveSeed(nameId, paletteId, greetingId) {
  return hashStringTo4x32([nameId, paletteId, greetingId].join('|'))[0];
}

export function formatSeedCode(seed) {
  return '#' + (seed & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

export function findById(list, id, fallback = 0) {
  const idx = list.findIndex(function (item) { return item.id === id; });
  return idx >= 0 ? idx : fallback;
}

export function findGreetingIndexById(rawId) {
  const mapped = LEGACY_GREETING_ID_MAP[rawId] || rawId;
  return findById(GREETINGS, mapped);
}

// ---------------- 双场景共享状态 ----------------
// web/assets/app.js openEnvelopeToTree 的两个阶段，单位为秒。
export const UNWRAP_DURATION = 0.54;
export const OPEN_DURATION = UNWRAP_DURATION + 0.68;

const defaultHsl = (function () {
  const rgb = hexToRgb(DEFAULT_CUSTOM_HEX) || [255, 107, 157];
  return rgbToHsl(rgb[0], rgb[1], rgb[2]);
})();

export const cardState = {
  nameIndex: DEFAULT_NAME_INDEX,
  composedName: '',
  randomPalette: false,
  randomFont: false,
  paletteIndex: 0,
  useCustomColor: false,
  customColorOpen: false,
  customH: defaultHsl.h,
  customS: defaultHsl.s,
  customL: defaultHsl.l,
  customHex: DEFAULT_CUSTOM_HEX,
  greetingIndex: 0,
  greetingGroup: GREETINGS[0].group,
  greetingPage: 0,
  fontIndex: CARD_FONTS.findIndex(f => f.id === 'serif'),
  phase: 'select', // 'select' | 'envelope' | 'tree'
  opening: false,
  openProgress: 0,
  generatedCount: 0,
  feedPulse: 0,
};

let cachedSpecKey = '';
let cachedSpec = null;

function syncGroupAndPageForGreeting(globalIdx) {
  const item = GREETINGS[globalIdx % GREETINGS.length];
  cardState.greetingGroup = item.group;
  const list = getGreetingsByGroup(item.group);
  const pos = list.findIndex(function (e) { return e.globalIndex === globalIdx; });
  cardState.greetingPage = pos >= 0 ? Math.floor(pos / GREETING_PAGE_SIZE) : 0;
}

export function getCustomHex() {
  if (cardState.customHex) return cardState.customHex;
  const rgb = hslToRgb(cardState.customH, cardState.customS, cardState.customL);
  return rgbToHex(rgb[0], rgb[1], rgb[2]);
}

export function getEffectivePalette() {
  if (cardState.useCustomColor) {
    const derived = deriveCustomPalette(getCustomHex());
    if (derived) return uiPalette(derived);
  }
  return PALETTES[cardState.paletteIndex % PALETTES.length];
}

export function getSelection() {
  const value = cardState.composedName;
  const name = value ? { id: 'chars-' + value, label: value } : NAMES[cardState.nameIndex];
  const palette = getEffectivePalette();
  const greeting = GREETINGS[cardState.greetingIndex % GREETINGS.length];
  const font = CARD_FONTS[cardState.fontIndex];
  const seed = deriveSeed(name.id, palette.id, greeting.id);
  return {
    name,
    palette,
    greeting,
    font,
    seed,
    code: formatSeedCode(seed),
  };
}

export function getCurrentTreeSpec() {
  const { name, palette, greeting, font, seed } = getSelection();
  const key = [name.id, palette.id, greeting.id, font.id, seed].join('|');
  if (cachedSpecKey !== key) {
    cachedSpec = buildTreeModel({
      name: name.label, blessing: greeting.full, palette: palette.id,
      font: font.id, seed: String(seed),
    });
    cachedSpecKey = key;
  }
  return cachedSpec;
}

export function selectName(index) {
  cardState.composedName = '';
  cardState.nameIndex = ((index % NAMES.length) + NAMES.length) % NAMES.length;
}

export function selectPalette(index) {
  cardState.randomPalette = false;
  cardState.paletteIndex = ((index % PALETTES.length) + PALETTES.length) % PALETTES.length;
  cardState.useCustomColor = false;
}

export function setCustomColorHsl(h, s, l) {
  cardState.randomPalette = false;
  cardState.customH = Math.round(wrapHue(h));
  cardState.customS = Math.round(clampNum(s, 0, 100));
  cardState.customL = Math.round(clampNum(l, 0, 100));
  const rgb = hslToRgb(cardState.customH, cardState.customS, cardState.customL);
  cardState.customHex = rgbToHex(rgb[0], rgb[1], rgb[2]);
  cardState.useCustomColor = true;
}

export function setCustomColorHex(rawHex) {
  cardState.randomPalette = false;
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
    cardState.randomPalette = false;
    cardState.useCustomColor = true;
  }
}

export function selectGreeting(index) {
  const norm = ((index % GREETINGS.length) + GREETINGS.length) % GREETINGS.length;
  cardState.greetingIndex = norm;
  syncGroupAndPageForGreeting(norm);
}

export function selectGreetingGroup(groupId) {
  const meta = getGreetingGroupMeta(groupId);
  cardState.greetingGroup = meta.id;
  cardState.greetingPage = 0;
}

export function setGreetingPage(page) {
  const count = getGroupPageCount(cardState.greetingGroup);
  cardState.greetingPage = ((page % count) + count) % count;
}

export function nextGreetingPage() {
  setGreetingPage(cardState.greetingPage + 1);
}

export function prevGreetingPage() {
  setGreetingPage(cardState.greetingPage - 1);
}

export function pickRandomGreeting(randomFn) {
  const rand = typeof randomFn === 'function' ? randomFn : Math.random;
  let next = Math.floor(rand() * GREETINGS.length) % GREETINGS.length;
  if (next === cardState.greetingIndex) {
    next = (cardState.greetingIndex + 1) % GREETINGS.length;
  }
  selectGreeting(next);
  return GREETINGS[next];
}

export function selectFont(index) {
  cardState.randomFont = false;
  cardState.fontIndex = ((index % CARD_FONTS.length) + CARD_FONTS.length) % CARD_FONTS.length;
}

export function cyclePalette() {
  cardState.randomPalette = false;
  if (cardState.useCustomColor) {
    cardState.useCustomColor = false;
  } else {
    cardState.paletteIndex = (cardState.paletteIndex + 1) % PALETTES.length;
  }
  cardState.feedPulse = 1;
}

export function generateCard() {
  if (cardState.randomPalette) selectPalette(Math.floor(Math.random() * presets.length));
  if (cardState.randomFont) selectFont(Math.floor(Math.random() * CARD_FONTS.length));
  cardState.phase = 'envelope';
  cardState.opening = false;
  cardState.openProgress = 0;
  cardState.generatedCount += 1;
  return getCurrentTreeSpec();
}

export function closeEnvelope() {
  cardState.phase = 'envelope';
  cardState.opening = false;
  cardState.openProgress = 0;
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

  selectName(nextName);
  cardState.randomPalette = cardState.randomFont = false;
  cardState.paletteIndex = nextPalette;
  cardState.useCustomColor = false;
  cardState.customColorOpen = false;
  selectGreeting(nextGreeting);
  cardState.phase = 'select';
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
    if (typeof record.nameId === 'string') {
      if (!record.nameId.startsWith('chars-') || !selectComposedName(record.nameId.slice(6))) {
        selectName(findById(NAMES, record.nameId, DEFAULT_NAME_INDEX));
      }
    }
    if (typeof record.paletteId === 'string') {
      cardState.randomPalette = false;
      const id = legacyColors[record.paletteId] || record.paletteId;
      const customHex = parseCustomPaletteId(id);
      if (customHex) {
        setCustomColorHex(customHex);
      } else {
        cardState.useCustomColor = false;
        cardState.paletteIndex = findById(PALETTES, id);
      }
    }
    if (typeof record.greetingId === 'string') {
      selectGreeting(findGreetingIndexById(record.greetingId));
    }
    if (typeof record.fontId === 'string') selectFont(findById(CARD_FONTS, record.fontId));
  }
}
