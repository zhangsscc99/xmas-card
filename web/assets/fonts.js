/**
 * Open-source commercial-use (SIL OFL 1.1) Chinese & paired English handwritten font catalog
 * with strict on-demand lazy loading via the CSS Font Loading API.
 *
 * - 3 new handwritten Chinese fonts (Long Cang, Yozai, Ma Shan Zheng), each paired with a
 *   matching OFL English handwritten font (Caveat, Kalam, Sacramento) for Latin characters
 *   such as "To Alice" & numbers.
 * - 6 existing curated Chinese fonts preserved alongside them (total 9 fonts, 3x3 picker grid).
 * - Every WOFF2 subset (and every Chinese+English pair combined) is strictly <= 350 KB,
 *   locally bundled in web/assets/fonts/, zero external URLs.
 * - Only the default font ('serif', Noto Serif SC) is loaded on first screen; all other
 *   fonts (including the 3 new handwritten pairs) are strictly lazy-loaded on demand.
 */

export const FONTS = [
  {
    id: 'longcang',
    name: '龙藏手写',
    fullName: '龙藏体（钢笔行楷）',
    tag: '钢笔手写',
    enName: 'Long Cang + Caveat',
    zhEnName: 'Long Cang',
    family: 'XmasLongCang',
    file: 'long-cang.woff2',
    enPartner: {
      id: 'caveat',
      name: 'Caveat',
      family: 'XmasCaveat',
      file: 'caveat-latin.woff2',
      unicodeRange: 'U+0020-007E, U+00B7',
    },
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
    isDefault: false,
    isHandwrite: true,
    desc: '钢笔/中性笔手写楷书带行意，清逸自然、最贴近手写信笺参考风格；搭档 Caveat 纤细手写英文',
  },
  {
    id: 'yozai',
    name: '悠哉手写',
    fullName: '悠哉字体（清秀硬笔）',
    tag: '清秀硬笔',
    enName: 'Yozai + Kalam',
    zhEnName: 'Yozai',
    family: 'XmasYozai',
    file: 'yozai.woff2',
    enPartner: {
      id: 'kalam',
      name: 'Kalam',
      family: 'XmasKalam',
      file: 'kalam-latin.woff2',
      unicodeRange: 'U+0020-007E, U+00B7',
    },
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
    isDefault: false,
    isHandwrite: true,
    desc: '秀气温润的硬笔日常手写楷体，笔画舒展清透、满载手账温度；搭档 Kalam 自然流畅手写英文',
  },
  {
    id: 'mashanzheng',
    name: '马善政楷书',
    fullName: '马善政毛笔楷书',
    tag: '笔锋行楷',
    enName: 'Ma Shan Zheng + Sacramento',
    zhEnName: 'Ma Shan Zheng',
    family: 'XmasMaShanZheng',
    file: 'ma-shan-zheng.woff2',
    enPartner: {
      id: 'sacramento',
      name: 'Sacramento',
      family: 'XmasSacramento',
      file: 'sacramento-latin.woff2',
      unicodeRange: 'U+0020-007E, U+00B7',
    },
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
    isDefault: false,
    isHandwrite: true,
    desc: '笔锋饱满有力的毛笔手写行楷，墨韵醇厚、节庆仪式感十足；搭档 Sacramento 复古花体手写英文',
  },
  {
    id: 'wenkai',
    name: '霞鹜文楷',
    tag: '温润手写',
    enName: 'LXGW WenKai',
    zhEnName: 'LXGW WenKai',
    family: 'XmasLXGWWenKai',
    file: 'lxgw-wenkai.woff2',
    enPartner: null,
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
    isDefault: false,
    isHandwrite: false,
    desc: '兼具楷书风骨与手写温情，笔触柔和亲切，宛如冬夜亲笔写就的问候',
  },
  {
    id: 'serif',
    name: '思源宋体',
    tag: '优雅衬线',
    enName: 'Noto Serif SC',
    zhEnName: 'Noto Serif SC',
    family: 'XmasNotoSerif',
    file: 'noto-serif-sc.woff2',
    enPartner: null,
    fallback: '"Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif',
    isDefault: true,
    isHandwrite: false,
    desc: '经典出版级衬线宋体，横细竖粗、端庄典雅，兼具冬夜信笺的仪式感',
  },
  {
    id: 'sans',
    name: '思源黑体',
    tag: '干净黑体',
    enName: 'Noto Sans SC',
    zhEnName: 'Noto Sans SC',
    family: 'XmasNotoSans',
    file: 'noto-sans-sc.woff2',
    enPartner: null,
    fallback: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    isDefault: false,
    isHandwrite: false,
    desc: '利落克制的现代无衬线黑体，深色夜空背景下通透清晰、极简高级',
  },
  {
    id: 'kuaile',
    name: '站酷快乐体',
    tag: '圆润俏皮',
    enName: 'ZCOOL KuaiLe',
    zhEnName: 'ZCOOL KuaiLe',
    family: 'XmasZCOOLKuaiLe',
    file: 'zcool-kuaile.woff2',
    enPartner: null,
    fallback: '"PingFang SC", "Hiragino Maru Gothic ProN", sans-serif',
    isDefault: false,
    isHandwrite: false,
    desc: '圆润饱满带手绘弧度的俏皮圆体，轻松明快、节日喜悦感十足',
  },
  {
    id: 'zhimang',
    name: '志莽行书',
    fullName: '钟齐志莽行书',
    tag: '复古书法',
    enName: 'Zhi Mang Xing',
    zhEnName: 'Zhi Mang Xing',
    family: 'XmasZhiMangXing',
    file: 'zhi-mang-xing.woff2',
    enPartner: null,
    fallback: '"Kaiti SC", "STKaiti", serif',
    isDefault: false,
    isHandwrite: false,
    desc: '奔放飘逸的中国毛笔行书，墨韵洒脱、古朴浪漫，赋予圣诞祝福东方诗意',
  },
  {
    id: 'smiley',
    name: '得意黑',
    tag: '现代几何',
    enName: 'Smiley Sans',
    zhEnName: 'Smiley Sans',
    family: 'XmasSmileySans',
    file: 'smiley-sans.woff2',
    enPartner: null,
    fallback: '"PingFang SC", "Microsoft YaHei", sans-serif',
    isDefault: false,
    isHandwrite: false,
    desc: '修长微斜的现代人文几何无衬线体，摩登轻快、海报视觉辨识度极强',
  },
];

export const HANDWRITE_FONTS = FONTS.filter((f) => f.isHandwrite);

export const FONT_MAP = Object.fromEntries(FONTS.map((f) => [f.id, f]));

export const DEFAULT_FONT_ID = 'serif';

const loadedPromises = new Map();
const loadedSet = new Set();

export function getFontById(id) {
  return FONT_MAP[id] || FONT_MAP[DEFAULT_FONT_ID];
}

export function getFontStack(id) {
  const font = getFontById(id);
  if (font.enPartner) {
    return `"${font.enPartner.family}", "${font.family}", ${font.fallback}`;
  }
  return `"${font.family}", ${font.fallback}`;
}

export function getExpectedFontFiles(id) {
  const font = getFontById(id);
  return font.enPartner ? [font.file, font.enPartner.file] : [font.file];
}

export function resolveFontId(choice, prng) {
  if (choice && FONT_MAP[choice]) {
    return choice;
  }
  if (choice === 'random' && typeof prng === 'function') {
    const idx = Math.floor(prng() * FONTS.length) % FONTS.length;
    return FONTS[idx].id;
  }
  return DEFAULT_FONT_ID;
}

export function isFontLoaded(id) {
  const font = getFontById(id);
  return loadedSet.has(font.id);
}

/**
 * Lazily fetch and register a local subset WOFF2 font (and its English handwritten partner,
 * if configured) via the CSS Font Loading API.
 * Deduplicates concurrent requests and never preloads unselected fonts.
 */
export function ensureFontLoaded(id) {
  const font = getFontById(id);
  if (loadedPromises.has(font.id)) {
    return loadedPromises.get(font.id);
  }

  const p = (async () => {
    if (typeof FontFace === 'undefined' || !document.fonts) {
      loadedSet.add(font.id);
      return font;
    }

    const tasks = [];

    const zhUrl = new URL(`./fonts/${font.file}`, import.meta.url).href;
    const zhFace = new FontFace(font.family, `url("${zhUrl}") format("woff2")`, {
      style: 'normal',
      weight: '400',
      display: 'swap',
    });
    tasks.push(
      zhFace.load().then(async (loaded) => {
        document.fonts.add(loaded);
        await document.fonts.load(`400 24px "${font.family}"`, '林晚圣诞快乐');
      })
    );

    if (font.enPartner) {
      const enUrl = new URL(`./fonts/${font.enPartner.file}`, import.meta.url).href;
      const enFace = new FontFace(font.enPartner.family, `url("${enUrl}") format("woff2")`, {
        style: 'normal',
        weight: '400',
        display: 'swap',
        unicodeRange: font.enPartner.unicodeRange || 'U+0020-007E, U+00B7',
      });
      tasks.push(
        enFace.load().then(async (loaded) => {
          document.fonts.add(loaded);
          await document.fonts.load(`400 24px "${font.enPartner.family}"`, 'ToAlice2026');
        })
      );
    }

    await Promise.all(tasks);
    loadedSet.add(font.id);
    return font;
  })().catch((err) => {
    loadedPromises.delete(font.id);
    throw err;
  });

  loadedPromises.set(font.id, p);
  return p;
}
