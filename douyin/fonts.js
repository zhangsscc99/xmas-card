// 共享目录只提供元数据。所有运行时字族使用宿主注册的本地 TTF。
import { FONTS, EN_HANDWRITE_PARTNERS, isEnglishText } from './shared/fonts.js';
export { isEnglishText };

export const UI_FONT_SPEC = {
  id: 'ui_sans',
  family: 'XmasUiSans',
  path: 'fonts/StarlightSans-Subset.ttf',
  fallback: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
};

export const EN_PARTNER_FONTS = [
  {
    id: 'caveat',
    name: 'Caveat',
    family: 'XmasCaveat',
    path: 'fonts/Caveat-Latin.ttf',
    unicodeRange: 'U+0020-007E, U+00B7',
  },
  {
    id: 'kalam',
    name: 'Kalam',
    family: 'XmasKalam',
    path: 'fonts/Kalam-Latin.ttf',
    unicodeRange: 'U+0020-007E, U+00B7',
  },
  {
    id: 'sacramento',
    name: 'Sacramento',
    family: 'XmasSacramento',
    path: 'fonts/Sacramento-Latin.ttf',
    unicodeRange: 'U+0020-007E, U+00B7',
  },
];

const paths = {
  longcang: 'LongCang', yozai: 'Yozai', mashanzheng: 'MaShanZheng',
  wenkai: 'WenKai', serif: 'NotoSerifSC', sans: 'StarlightSans',
  kuaile: 'KuaiLe', zhimang: 'ZhiMang', smiley: 'SmileySans',
};
export const CARD_FONTS = FONTS.map(face => ({
  id: face.id, name: face.name, tag: face.tag, family: face.family,
  path: 'fonts/' + paths[face.id] + '-Subset.ttf',
  partnerId: face.blessingEnPartnerId, fallback: face.fallback,
}));
export const HANDWRITE_FONTS = CARD_FONTS.filter((_, i) => FONTS[i].isHandwrite);
export const BUNDLED_FONTS = [UI_FONT_SPEC, ...EN_PARTNER_FONTS, ...CARD_FONTS.filter(f => f.id !== 'sans')];

const registeredFamilies = new Map();

function quoteSingleFamily(name) {
  // C2D-11：仅对单一已注册字族名加引号，避免把含回退项的字体串二次加引号
  const clean = String(name || '').replace(/^["']+|["']+$/g, '').trim();
  return clean ? JSON.stringify(clean) : '';
}

// 共享模块按 family 生成字体栈。宿主可能为 TTF 分配不同的注册名。
function bindCardFamilies() {
  for (const spec of EN_PARTNER_FONTS) {
    EN_HANDWRITE_PARTNERS[spec.id].family = registeredFamilies.get(spec.id) || spec.family;
  }
  for (const [i, spec] of CARD_FONTS.entries()) {
    FONTS[i].family = getRegisteredFontFamily(spec.id) || spec.family;
  }
}

export function getPartnerFontById(partnerId) {
  for (let i = 0; i < EN_PARTNER_FONTS.length; i++) {
    if (EN_PARTNER_FONTS[i].id === partnerId) return EN_PARTNER_FONTS[i];
  }
  return EN_PARTNER_FONTS[0];
}

export function getRegisteredFontFamily(id) {
  return registeredFamilies.get(id === 'sans' ? UI_FONT_SPEC.id : id) || null;
}

export function resetRegisteredFonts() {
  registeredFamilies.clear();
  bindCardFamilies();
}

export function getUiFontStack() {
  const reg = registeredFamilies.get(UI_FONT_SPEC.id);
  const primary = reg ? quoteSingleFamily(reg) : quoteSingleFamily(UI_FONT_SPEC.family);
  return primary + ', ' + UI_FONT_SPEC.fallback;
}

async function loadSingleTtf(id, family, path, unicodeRange) {
  if (registeredFamilies.has(id)) return registeredFamilies.get(id);
  let loadedFamily = null;
  try {
    if (typeof dy !== 'undefined' && typeof dy.loadFont === 'function') {
      loadedFamily = dy.loadFont(path) || null;
    }
  } catch (err) {
    console.warn('[font] dy.loadFont 失败:', path, err);
  }

  if (!loadedFamily && typeof FontFace === 'function' && typeof document !== 'undefined' && document.fonts) {
    try {
      const descriptors = { style: 'normal', weight: '400' };
      if (unicodeRange) descriptors.unicodeRange = unicodeRange;
      const face = await new FontFace(family, 'url(' + path + ')', descriptors).load();
      document.fonts.add(face);
      loadedFamily = face.family || family;
    } catch (err) {
      console.warn('[font] FontFace 加载失败:', path, err);
    }
  }

  if (loadedFamily) {
    registeredFamilies.set(id, loadedFamily);
    bindCardFamilies();
  }
  return loadedFamily;
}

// 随包全部 TTF 在首屏 Ready 后并行加载，任一字体就绪立即触发重绘
export async function loadAllBundledFonts(onUpdate) {
  await Promise.all(BUNDLED_FONTS.map(async spec => {
    const family = await loadSingleTtf(spec.id, spec.family, spec.path, spec.unicodeRange);
    if (family) onUpdate?.();
  }));
}
