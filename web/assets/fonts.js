/**
 * Open-source commercial-use (SIL OFL 1.1) Chinese font catalog & on-demand lazy loader.
 *
 * - All 6 fonts are locally bundled WOFF2 subsets (<= 350 KB each, zero external URLs).
 * - Only the default font ('serif', Noto Serif SC) is loaded on first screen.
 * - The other 5 fonts are strictly lazy-loaded via the CSS Font Loading API
 *   (`new FontFace(...)`) only when selected by the user or specified in a share URL.
 */

export const FONTS = [
  {
    id: 'serif',
    name: '思源宋体',
    tag: '优雅衬线',
    enName: 'Noto Serif SC',
    family: 'XmasNotoSerif',
    file: 'noto-serif-sc.woff2',
    fallback: '"Songti SC", "STSong", "Noto Serif CJK SC", Georgia, serif',
    isDefault: true,
    desc: '经典出版级衬线宋体，横细竖粗、端庄典雅，兼具冬夜信笺的仪式感',
  },
  {
    id: 'sans',
    name: '思源黑体',
    tag: '干净黑体',
    enName: 'Noto Sans SC',
    family: 'XmasNotoSans',
    file: 'noto-sans-sc.woff2',
    fallback: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    isDefault: false,
    desc: '利落克制的现代无衬线黑体，深色夜空背景下通透清晰、极简高级',
  },
  {
    id: 'wenkai',
    name: '霞鹜文楷',
    tag: '温润手写',
    enName: 'LXGW WenKai',
    family: 'XmasLXGWWenKai',
    file: 'lxgw-wenkai.woff2',
    fallback: '"Kaiti SC", "STKaiti", Georgia, serif',
    isDefault: false,
    desc: '兼具楷书风骨与手写温情，笔触柔和亲切，宛如冬夜亲笔写就的问候',
  },
  {
    id: 'kuaile',
    name: '站酷快乐体',
    tag: '圆润俏皮',
    enName: 'ZCOOL KuaiLe',
    family: 'XmasZCOOLKuaiLe',
    file: 'zcool-kuaile.woff2',
    fallback: '"PingFang SC", "Hiragino Maru Gothic ProN", sans-serif',
    isDefault: false,
    desc: '圆润饱满带手绘弧度的俏皮圆体，轻松明快、节日喜悦感十足',
  },
  {
    id: 'zhimang',
    name: '志莽行书',
    fullName: '钟齐志莽行书',
    tag: '复古书法',
    enName: 'Zhi Mang Xing',
    family: 'XmasZhiMangXing',
    file: 'zhi-mang-xing.woff2',
    fallback: '"Kaiti SC", "STKaiti", serif',
    isDefault: false,
    desc: '奔放飘逸的中国毛笔行书，墨韵洒脱、古朴浪漫，赋予圣诞祝福东方诗意',
  },
  {
    id: 'smiley',
    name: '得意黑',
    tag: '现代几何',
    enName: 'Smiley Sans',
    family: 'XmasSmileySans',
    file: 'smiley-sans.woff2',
    fallback: '"PingFang SC", "Microsoft YaHei", sans-serif',
    isDefault: false,
    desc: '修长微斜的现代人文几何无衬线体，摩登轻快、海报视觉辨识度极强',
  },
];

export const FONT_MAP = Object.fromEntries(FONTS.map((f) => [f.id, f]));

export const DEFAULT_FONT_ID = 'serif';

const loadedPromises = new Map();
const loadedSet = new Set();

export function getFontById(id) {
  return FONT_MAP[id] || FONT_MAP[DEFAULT_FONT_ID];
}

export function getFontStack(id) {
  const font = getFontById(id);
  return `"${font.family}", ${font.fallback}`;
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
 * Lazily fetch and register a local subset WOFF2 font via the CSS Font Loading API.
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

    const fontUrl = new URL(`./fonts/${font.file}`, import.meta.url).href;
    const face = new FontFace(font.family, `url("${fontUrl}") format("woff2")`, {
      style: 'normal',
      weight: '400',
      display: 'swap',
    });

    const loadedFace = await face.load();
    document.fonts.add(loadedFace);
    // Warm up glyphs so Canvas 2D and document.fonts.check immediately report ready
    await document.fonts.load(`400 24px "${font.family}"`, '林晚圣诞快乐');
    loadedSet.add(font.id);
    return font;
  })().catch((err) => {
    loadedPromises.delete(font.id);
    throw err;
  });

  loadedPromises.set(font.id, p);
  return p;
}
