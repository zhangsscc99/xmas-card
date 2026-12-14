// 抖音小站版随包手写字体目录与加载器（纯 TTF 子集，零 woff2、零外链）：
//   - 3 款中文手写 TTF：龙藏手写（LongCang）、悠哉手写（Yozai）、马善政楷书（MaShanZheng）
//   - 3 款英文手写搭档 TTF：Caveat（配龙藏）、Kalam（配悠哉）、Sacramento（配马善政楷书）
//   - 1 款界面无衬线 TTF：NotoSansSC-Subset.ttf（用于按钮/标签/HEX 清晰可读）
//   - 优先调用 dy.loadFont(path)，浏览器直开/模拟器回退到 FontFace API，严格遵守 C2D-11 单名加引号规则。

import { HANDWRITE_FONTS as cardFonts, isEnglishText } from './shared/fonts.js';
export { isEnglishText };

export const UI_FONT_SPEC = {
  id: 'ui_sans',
  family: 'XmasUiSans',
  path: 'fonts/NotoSansSC-Subset.ttf',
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

export const HANDWRITE_FONTS = [
  {
    id: 'longcang',
    name: '龙藏手写',
    tag: '钢笔行楷',
    enName: 'Long Cang + Caveat',
    family: 'XmasLongCang',
    path: 'fonts/LongCang-Subset.ttf',
    partnerId: 'caveat',
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
  },
  {
    id: 'yozai',
    name: '悠哉手写',
    tag: '清秀硬笔',
    enName: 'Yozai + Kalam',
    family: 'XmasYozai',
    path: 'fonts/Yozai-Subset.ttf',
    partnerId: 'kalam',
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
  },
  {
    id: 'mashanzheng',
    name: '马善政楷书',
    tag: '毛笔行楷',
    enName: 'Ma Shan Zheng + Sacramento',
    family: 'XmasMaShanZheng',
    path: 'fonts/MaShanZheng-Subset.ttf',
    partnerId: 'sacramento',
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
  },
];

export const DEFAULT_FONT_ID = 'longcang';

const registeredFamilies = new Map();

function quoteSingleFamily(name) {
  // C2D-11：仅对单一已注册字族名加引号，避免把含回退项的字体串二次加引号
  const clean = String(name || '').replace(/^["']+|["']+$/g, '').trim();
  return clean ? JSON.stringify(clean) : '';
}

// 共享模块按 family 生成字体栈。宿主可能为 TTF 分配不同的注册名。
function bindCardFamilies() {
  for (const face of cardFonts) {
    const spec = getHandwriteFontById(face.id);
    const en = getPartnerFontById(spec.partnerId);
    face.family = registeredFamilies.get(spec.id) || spec.family;
    face.enPartner.family = registeredFamilies.get(en.id) || en.family;
  }
}

export function getHandwriteFontById(id) {
  for (let i = 0; i < HANDWRITE_FONTS.length; i++) {
    if (HANDWRITE_FONTS[i].id === id) return HANDWRITE_FONTS[i];
  }
  return HANDWRITE_FONTS[0];
}

export function getPartnerFontById(partnerId) {
  for (let i = 0; i < EN_PARTNER_FONTS.length; i++) {
    if (EN_PARTNER_FONTS[i].id === partnerId) return EN_PARTNER_FONTS[i];
  }
  return EN_PARTNER_FONTS[0];
}

export function getRegisteredFontFamily(id) {
  return registeredFamilies.get(id) || null;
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

export function getHandwriteFontStack(fontId) {
  const spec = getHandwriteFontById(fontId);
  const regZh = registeredFamilies.get(spec.id) || spec.family;
  return quoteSingleFamily(regZh) + ', ' + spec.fallback;
}

export function getHandwriteLatinStack(fontId) {
  const spec = getHandwriteFontById(fontId);
  const partner = getPartnerFontById(spec.partnerId);
  const regEn = registeredFamilies.get(partner.id) || partner.family;
  const regZh = registeredFamilies.get(spec.id) || spec.family;
  return quoteSingleFamily(regEn) + ', ' + quoteSingleFamily(regZh) + ', ' + spec.fallback;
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
  const jobs = [
    loadSingleTtf(UI_FONT_SPEC.id, UI_FONT_SPEC.family, UI_FONT_SPEC.path, null),
  ];
  for (let i = 0; i < EN_PARTNER_FONTS.length; i++) {
    const en = EN_PARTNER_FONTS[i];
    jobs.push(loadSingleTtf(en.id, en.family, en.path, en.unicodeRange));
  }
  for (let i = 0; i < HANDWRITE_FONTS.length; i++) {
    const zh = HANDWRITE_FONTS[i];
    jobs.push(loadSingleTtf(zh.id, zh.family, zh.path, null));
  }

  await Promise.all(
    jobs.map(function (p) {
      return p.then(function (fam) {
        if (fam && typeof onUpdate === 'function') onUpdate();
        return fam;
      });
    })
  );
}
