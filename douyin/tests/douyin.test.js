import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as cardData from '../card-data.js';
import {
  NAMES,
  NAME_GROUPS,
  DEFAULT_NAME_ID,
  DEFAULT_NAME_INDEX,
  PALETTES,
  DEFAULT_PALETTE_ID,
  DEFAULT_PALETTE_INDEX,
  GREETINGS,
  BLESSING_GROUPS,
  GREETING_PAGE_SIZE,
  HANDWRITE_FONTS,
  MAX_BLESSING_CHARS,
  OPEN_DURATION,
  cardState,
  getGreetingsByGroup,
  getGroupPageCount,
  deriveSeed,
  selectName,
  selectPalette,
  setCustomColorHsl,
  setCustomColorHex,
  toggleCustomColorOpen,
  getCustomHex,
  selectGreeting,
  selectFont,
  CARD_FONTS,
  generateCard,
  closeEnvelope,
  startOpenEnvelope,
  advanceOpenAnimation,
  resetToSelect,
  regenerateCard,
  getSelection,
  exportProgressSnapshot,
  restoreProgressSnapshot,
} from '../card-data.js';
import {
  BUNDLED_FONTS, EN_PARTNER_FONTS,
  UI_FONT_SPEC,
  isEnglishText,
  loadAllBundledFonts,
  resetRegisteredFonts,
  getRegisteredFontFamily,
} from '../fonts.js';
import {
  deriveCustomPalette,
  hexToRgb,
  relativeLuminance,
  contrastRatio,
} from '../shared/palettes.js';
import {
  splitBlessingLines,
  rectsOverlap as boxesOverlap,
  scanTreeTopContour,
  measureTreePixelsInBox,
  computeCardLayout,
  drawHorizontalTextOnCanvas,
} from '../shared/card-layout.js';
import { inside, rectsOverlap, rectInsideBox, centerSafeBox } from '../ui-kit.js';
import { buildTreeModel, renderTreeCanvas } from '../shared/tree-renderer.js';
import { showBackdrop, renderCardLayer, showCard, bakeFeedTree, FEED_TREE_STAGE } from '../stage.js';
import { showEnvelope, envelopeAssets } from '../envelope-frames.js';
import { clampText } from '../../web/assets/url-state.js';
import {
  createScene as createFeedScene,
  computeFeedLayout,
  FEED_TITLE_LINES,
  FEED_SUBTITLE_TEXT,
} from '../scenes/feed.js';
import { createScene as createDetailScene, computeDetailLayout, CLEAN_FADE_DURATION } from '../scenes/detail.js';
import { paintForm } from '../detail-paint.js';
import { resolveSceneForLifecycle } from '../url-entry.js';
import { createCanvas, GlobalFonts, Image } from '@napi-rs/canvas';
import { createHash } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOUYIN_DIR = path.resolve(__dirname, '..');

// 用真实光栅画布验证渐变、透明度、文字与图片合成。
globalThis.document = { createElement: () => createCanvas(1, 1) };
globalThis.window = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 1, addEventListener() {} };
globalThis.Image = class extends Image {
  set src(file) { super.src = fs.readFileSync(path.join(DOUYIN_DIR, file)); }
};
for (const spec of [...HANDWRITE_FONTS, ...EN_PARTNER_FONTS, UI_FONT_SPEC]) {
  GlobalFonts.registerFromPath(path.join(DOUYIN_DIR, spec.path), spec.family);
}

function pixels(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

function hash(canvas) {
  return createHash('sha256').update(pixels(canvas)).digest('hex');
}

function stats(canvas) {
  const data = pixels(canvas);
  const colors = new Set();
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i+3]) count++;
    colors.add((data[i] >> 4) * 256 + (data[i+1] >> 4) * 16 + (data[i+2] >> 4));
  }
  return { nonEmptyRatio: count / (canvas.width * canvas.height), uniqueQuantizedColors: colors.size };
}

const W = 720;
const H = 1560;
const MIN_HIT = 88;
const FALLBACK_BOX = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };
const TIGHT_BOX = { left: 72, top: 220, right: 560, bottom: 1120 };
const WIDE_DETAIL_BOX = { left: 48, top: 180, right: 632, bottom: 1420 };
const SIM_DETAIL_BOX = { left: 55.4, top: 199.4, right: 638.8, bottom: 1521.2 };
const BROWSER_DETAIL_BOX = { left: 48, top: 120, right: W - 48, bottom: H - 96 };

function createTestHostApp(canvas, box) {
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  let vibrated = 0;
  let invalidated = 0;
  let synced = 0;
  return {
    title: '随机圣诞树贺卡',
    W,
    H,
    canvas,
    font: 'sans-serif',
    dpr: 1,
    box,
    store: {
      get generatedCount() { return cardState.generatedCount; },
      syncSelection() { synced++; },
    },
    invalidate() { invalidated++; },
    vibrate() { vibrated++; },
    applyDesignTransform(target) {
      target.setTransform(scale, 0, 0, scale, ox, oy);
    },
    _counters() {
      return { vibrated, invalidated, synced };
    },
  };
}

function renderFullTreeScene({
  nameId = NAMES[0].id,
  paletteId = PALETTES[0].id,
  greetingId = GREETINGS[0].id,
  fontId = HANDWRITE_FONTS[0].id,
}) {
  const name = NAMES.find(n => n.id === nameId).label;
  const blessing = GREETINGS.find(g => g.id === greetingId).full;
  const seed = String(deriveSeed(nameId, paletteId, greetingId));
  const model = buildTreeModel({ name, blessing, palette: paletteId, font: fontId, seed });
  const canvas = createCanvas(390, 844);
  renderCardLayer(canvas, model, 390, 844, 1);
  return { seed, hash: hash(canvas), stats: stats(canvas) };
}

function sampleAvgRgb(canvas, designX, designY, radiusPx) {
  const cx = Math.round(designX);
  const cy = Math.round(designY);
  const r = Math.max(1, radiusPx || 2);
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let cnt = 0;
  for (let y = Math.max(0, cy - r); y <= Math.min(canvas.height - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(canvas.width - 1, cx + r); x++) {
      const idx = (y * canvas.width + x) * 4;
      sr += canvas.data[idx];
      sg += canvas.data[idx + 1];
      sb += canvas.data[idx + 2];
      cnt++;
    }
  }
  return cnt > 0 ? [sr / cnt, sg / cnt, sb / cnt] : [8, 6, 18];
}

function readTtfTablesAndCmap(filePath) {
  const buf = fs.readFileSync(filePath);
  const sfntHex = buf.subarray(0, 4).toString('hex');
  const numTables = buf.readUInt16BE(4);
  const tables = new Map();
  for (let i = 0; i < numTables; i++) {
    const off = 12 + i * 16;
    const tag = buf.toString('ascii', off, off + 4);
    tables.set(tag, { offset: buf.readUInt32BE(off + 8), length: buf.readUInt32BE(off + 12) });
  }
  const cmapEntry = tables.get('cmap');
  const chars = new Set();
  if (cmapEntry) {
    const cmapOffset = cmapEntry.offset;
    const numSubtables = buf.readUInt16BE(cmapOffset + 2);
    for (let i = 0; i < numSubtables; i++) {
      const subOff = cmapOffset + buf.readUInt32BE(cmapOffset + 4 + i * 8 + 4);
      const fmt = buf.readUInt16BE(subOff);
      if (fmt === 4) {
        const segCount = buf.readUInt16BE(subOff + 6) / 2;
        for (let s = 0; s < segCount; s++) {
          const end = buf.readUInt16BE(subOff + 14 + s * 2);
          const start = buf.readUInt16BE(subOff + 16 + segCount * 2 + s * 2);
          if (start === 0xffff && end === 0xffff) break;
          for (let cp = start; cp <= end; cp++) chars.add(cp);
        }
      } else if (fmt === 12) {
        const nGroups = buf.readUInt32BE(subOff + 12);
        for (let g = 0; g < nGroups; g++) {
          const start = buf.readUInt32BE(subOff + 16 + g * 12);
          const end = buf.readUInt32BE(subOff + 16 + g * 12 + 4);
          for (let cp = start; cp <= end; cp++) chars.add(cp);
        }
      }
    }
  }
  return { sfntHex, tables, chars };
}

test('42 句祝福语池子完整性（中 32 / 英 10 / 全部 <=16 字）& 随包 TTF 字体 100% 字形覆盖', () => {
  assert.equal(NAMES.length, 22, '称谓清单应精确包含 22 项');
  assert.ok(PALETTES.length >= 6 && PALETTES.length <= 8, '配色预设数量应在 6-8 之间');
  assert.equal(MAX_BLESSING_CHARS, 16, '祝福语上限应为 16 字');

  // 42 句完整性：总数 42、去重 42、中文 32、英文 10、每句 <= 16 字
  assert.equal(GREETINGS.length, 42, '祝福语池子应精确包含 42 句');
  const uniqueTexts = new Set(GREETINGS.map((g) => g.full));
  const uniqueIds = new Set(GREETINGS.map((g) => g.id));
  assert.equal(uniqueTexts.size, 42, '42 句祝福语不得有重复文案');
  assert.equal(uniqueIds.size, 42, '42 句祝福语不得有重复 ID');

  const zhList = GREETINGS.filter((g) => g.lang === 'zh');
  const enList = GREETINGS.filter((g) => g.lang === 'en');
  assert.equal(zhList.length, 32, '中文祝福语应为 32 句');
  assert.equal(enList.length, 10, '英文祝福语应为 10 句');

  // 4 中文语气各 8 句 + 英文组 10 句，分组总和精确覆盖 42/42
  const groupCounts = Object.fromEntries(BLESSING_GROUPS.map((grp) => [grp.id, getGreetingsByGroup(grp.id).length]));
  assert.deepEqual(groupCounts, { warm: 8, concise: 8, poetic: 8, playful: 8, en: 10 });

  let hasExact16 = false;
  for (const g of GREETINGS) {
    const len = Array.from(g.full).length;
    assert.ok(len >= 4 && len <= MAX_BLESSING_CHARS, `祝福语 ${g.id}("${g.full}") 长度 ${len} 超出 16 字上限`);
    if (len === MAX_BLESSING_CHARS) hasExact16 = true;
    if (g.lang === 'en') {
      assert.equal(isEnglishText(g.full), true, `英文祝福语 ${g.full} 应识别为纯英文`);
    } else {
      assert.equal(isEnglishText(g.full), false, `中文祝福语 ${g.full} 不应误判为英文`);
    }
  }
  assert.equal(hasExact16, true, '42 句中应包含精确 16 字边界祝福语');

  // 3 款中文手写 + 3 款英文搭档 + UI 无衬线 TTF 全部随包，真 TrueType(glyf) 且无 woff2
  assert.equal(HANDWRITE_FONTS.length, 3, '中文手写字体应为 3 款');
  assert.equal(EN_PARTNER_FONTS.length, 3, '英文手写搭档应为 3 款（Caveat / Kalam / Sacramento）');
  const allFontSpecs = BUNDLED_FONTS;
  const cmapById = new Map();
  for (const spec of allFontSpecs) {
    assert.ok(spec.path.endsWith('.ttf'), `随包字体必须为 .ttf: ${spec.path}`);
    const abs = path.join(DOUYIN_DIR, spec.path);
    assert.ok(fs.existsSync(abs), `随包字体文件缺失: ${spec.path}`);
    assert.ok(fs.statSync(abs).size > 1024, `随包字体文件异常偏小: ${spec.path}`);
    const info = readTtfTablesAndCmap(abs);
    assert.equal(info.tables.has('glyf'), true, `${spec.path} 必须是真 TrueType(glyf) 轮廓`);
    assert.equal(info.tables.has('CFF '), false, `${spec.path} 不应含 CFF 表`);
    assert.equal(info.tables.has('fvar'), false, `${spec.path} 应为静态 TTF（无 fvar）`);
    cmapById.set(spec.id, info.chars);
  }
  const fontFiles = fs.readdirSync(path.join(DOUYIN_DIR, 'fonts'));
  assert.equal(fontFiles.some((f) => f.endsWith('.woff2')), false, 'douyin/fonts/ 禁止保留 .woff2');

  // 校验界面 UI 文案与 42 句全部字符在 StarlightSans-Subset.ttf 中 100% 覆盖（零方框）
  const uiCmap = cmapById.get(UI_FONT_SPEC.id);
  const runtimeFiles = [
    'card-data.js',
    'stage.js', 'detail-layout.js', 'detail-paint.js',
    'envelope-frames.js',
    'fonts.js',
    'main.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
    path.join('detail', 'assets', 'card-config.json'),
  ];
  const missingUi = new Set();
  for (const g of GREETINGS) for (const ch of g.full) {
    if (!uiCmap.has(ch.codePointAt(0)) && !/\s/.test(ch)) missingUi.add(ch);
  }
  for (const rel of runtimeFiles) {
    const txt = fs.readFileSync(path.join(DOUYIN_DIR, rel), 'utf8');
    for (const m of txt.matchAll(/["']([^"'\n]*)["']/g)) {
      for (const ch of m[1]) {
        const cp = ch.codePointAt(0);
        if (cp > 127 && !/\s/.test(ch) && !uiCmap.has(cp)) {
          missingUi.add(ch);
        }
      }
    }
  }
  assert.deepEqual([...missingUi], [], `StarlightSans-Subset.ttf 缺少界面字符: ${[...missingUi].join('')}`);

  // 校验 32 句中文祝福 + 22 称谓 + 3 手写字体名在 3 款中文手写 TTF 中 100% 覆盖
  const hwZhChars = new Set(Array.from('，。、；：！？圣诞快乐'));
  for (const n of NAMES) for (const c of Array.from(n.label)) hwZhChars.add(c);
  for (const g of zhList) for (const c of Array.from(g.full)) hwZhChars.add(c);
  for (const f of HANDWRITE_FONTS) for (const c of Array.from(f.name)) hwZhChars.add(c);
  for (const spec of HANDWRITE_FONTS) {
    const cm = cmapById.get(spec.id);
    const miss = [...hwZhChars].filter((c) => c.codePointAt(0) > 127 && !cm.has(c.codePointAt(0)));
    assert.deepEqual(miss, [], `${spec.path} 缺少手写中文字符: ${miss.join('')}`);
  }

  // 校验 10 句英文祝福在 3 款英文手写搭档 TTF 中 100% 覆盖
  const hwEnChars = new Set(Array.from('To MerryChristmas!'));
  for (const g of enList) for (const c of Array.from(g.full)) hwEnChars.add(c);
  for (const spec of EN_PARTNER_FONTS) {
    const cm = cmapById.get(spec.id);
    const miss = [...hwEnChars].filter((c) => !/\s/.test(c) && !cm.has(c.codePointAt(0)));
    assert.deepEqual(miss, [], `${spec.path} 缺少英文手写字符: ${miss.join('')}`);
  }
});

test('竖排逻辑与列序参数已彻底删除（零残留代码 & 旧云档兼容）', () => {
  assert.equal(
    fs.existsSync(path.join(DOUYIN_DIR, 'vertical-layout.js')),
    false,
    'vertical-layout.js 必须已删除'
  );
  const runtimeFiles = [
    'card-data.js',
    'stage.js', 'detail-layout.js', 'detail-paint.js',
    'envelope-frames.js',
    'fonts.js',
    'main.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
  ];
  runtimeFiles.push(...fs.readdirSync(path.join(DOUYIN_DIR, 'shared')).filter(name => name.endsWith('.js')).map(name => 'shared/' + name));
  const hits = [];
  for (const rel of runtimeFiles) {
    const content = fs.readFileSync(path.join(DOUYIN_DIR, rel), 'utf8');
    if (/vertical-layout|columnOrder|COLUMN_ORDER|toggleColumnOrder|setColumnOrder|竖排列序/i.test(content)) {
      hits.push(rel);
    }
  }
  assert.deepEqual(hits, [], `仍存在竖排/列序残留: ${hits.join(', ')}`);

  // 导出快照不含 columnOrder，且兼容读取含旧 columnOrder/旧 greetingId/旧已删 nameId 的云档
  const snap = exportProgressSnapshot();
  assert.equal('columnOrder' in snap, false, '云档导出快照不应包含 columnOrder');
  resetToSelect();
  cardState.generatedCount = 0;
  restoreProgressSnapshot({
    generatedCount: 3,
    nameId: 'guimi',
    paletteId: 'aurora_cyan',
    greetingId: 'peace',
    fontId: 'yozai',
    columnOrder: 'ltr',
  });
  const sel = getSelection();
  assert.equal(sel.name.id, 'guimi');
  assert.equal(sel.palette.id, 'custom-4ceaea');
  assert.equal(sel.greeting.id, 'zh_concise_1');
  assert.equal(sel.font.id, 'yozai');
  // 已删除的旧预设人名 ID 平滑回退到默认中性称谓 TA
  restoreProgressSnapshot({
    generatedCount: 3,
    nameId: 'linxi',
    paletteId: 'aurora_cyan',
    greetingId: 'peace',
    fontId: 'yozai',
  });
  assert.equal(getSelection().name.id, 'ta');
  assert.equal(getSelection().name.label, 'TA');
});

test('横排文字包围盒内树像素 = 0（画布像素扫描断言）& 原比例居中大树 (>=92%) & 安全区零越界', () => {
  // 超长 40 字安全截断至 16 字
  const over40 = '星夜长明，愿你在2026漫长冬夜里被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途！';
  const clamped = clampText(over40, MAX_BLESSING_CHARS);
  assert.ok(clamped.length < over40.length);
  assert.equal(clamped.length, MAX_BLESSING_CHARS);

  // 英文断行不断单词
  const splitEn = splitBlessingLines('Merry Christmas!', 2);
  assert.deepEqual(splitEn, ['Merry', 'Christmas!']);

  const boxCases = [
    { label: 'FALLBACK', box: FALLBACK_BOX },
    { label: 'TIGHT', box: TIGHT_BOX },
    { label: 'WIDE_DETAIL', box: WIDE_DETAIL_BOX },
    { label: 'SIM_DETAIL', box: SIM_DETAIL_BOX },
    { label: 'BROWSER_DETAIL', box: BROWSER_DETAIL_BOX },
  ];
  const sampleBlessings = [
    GREETINGS[0].full, // 圣诞快乐，岁岁常安 (9)
    '树都给你点亮了，快许个大愿', // 最长中文 13 字
    'Merry Christmas!', // 最长英文 16 字符
    'Love & Starlight', // 16 字符
    over40, // 超长截断
  ];

  for (const { label, box } of boxCases) {
    for (const blessing of sampleBlessings) {
      for (const fontSpec of HANDWRITE_FONTS) {
        // 在高分辨率透明画布上仅渲染圣诞树，真实逐像素扫描树体轮廓与文字包围盒内树像素数
        const treeCanvas = createCanvas(390, 844);
        treeCanvas.getBoundingClientRect = () => ({ width: 390, height: 844 });
        const tCtx = treeCanvas.getContext('2d');
        const card = { name: 'TA', blessing: clampText(blessing, MAX_BLESSING_CHARS),
          font: fontSpec.id, seed: 'audit', palette: PALETTES[0].id };
        const ly = renderTreeCanvas(treeCanvas, buildTreeModel(card));
        const topContour = scanTreeTopContour(tCtx, 390, 844);
        // 实际按安全区重新调用内核，验证渲染目标而非事后收纳变换。
        const { area, editBtn } = computeDetailLayout(box, 'tree');
        const actual = renderCardLayer(createCanvas(1,1), buildTreeModel(card), area.w, area.h, 1);

        // 1. 树占比 >= 92% 且严格居中（偏差 <= 1%）
        assert.equal(ly.orientation, 'horizontal');
        assert.ok(ly.treeWidthRatio >= 0.92, `[${label}] 树宽占比 ${ly.treeWidthRatio} < 0.92`);
        assert.ok(ly.treeCenterOffsetRatio <= 0.01, `[${label}] 树水平居中偏移过大: ${ly.treeCenterOffsetRatio}`);
        assert.ok(actual.treeBox.bottom <= area.h, `[${label}] 树底越界`);
        assert.ok(Array.from(card.blessing).length <= MAX_BLESSING_CHARS);

        // 2. 横排文字顺序：收件人在祝福语上方，且整体严格位于安全区内
        const recLine = ly.lines.find((l) => l.role === 'recipient');
        const blessLine0 = ly.lines.find((l) => l.role === 'blessing');
        assert.ok(recLine && blessLine0, '应同时存在收件人与祝福语横排行');
        assert.ok(recLine.y + recLine.height <= blessLine0.y + 0.5, '横排版式中收件人应在祝福语上方');
        assert.ok(actual.textBox.left >= 0, `[${label}] 文字越出安全区左边`);
        assert.ok(actual.textBox.right <= area.w, `[${label}] 文字越出安全区右边`);
        assert.ok(actual.textBox.top >= editBtn.y + editBtn.h, `[${label}] 文字越出安全区顶边`);
        assert.ok(actual.textBox.bottom < actual.treeBox.top + 10, `[${label}] 文字压到底部按钮`);

        // 3. 三大禁区零重叠
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.topper), false, `[${label}] 文字遮挡树顶星`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.trunkAxis), false, `[${label}] 文字遮挡树干中轴`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.giftBase), false, `[${label}] 文字遮挡底座礼盒`);

        // 4. 画布像素扫描核心硬断言：文字包围盒内树体像素数 === 0
        const pixelAudit = measureTreePixelsInBox(tCtx, ly.textBox, 390, 844, topContour);
        assert.equal(
          pixelAudit.luminousPixels,
          0,
          `[${label}/${fontSpec.id}/${blessing}] 文字包围盒内树发光像素不为 0: ${pixelAudit.luminousPixels}`
        );
        assert.equal(
          pixelAudit.nonEmptyPixels,
          0,
          `[${label}/${fontSpec.id}/${blessing}] 文字包围盒内树非空像素不为 0: ${pixelAudit.nonEmptyPixels}`
        );
        assert.ok(
          pixelAudit.minClearanceGapCss !== null && pixelAudit.minClearanceGapCss > 0,
          `[${label}] 文字底边与树顶轮廓净距应 > 0，实测 ${pixelAudit.minClearanceGapCss}`
        );
      }
    }
  }
});

test('英文祝福语必须命中 dy.loadFont 加载的英文手写搭档字体（Caveat / Kalam / Sacramento）', async () => {
  const prevDy = globalThis.dy;
  const loadedPaths = [];
  const mockFamilyByPath = {
    'fonts/StarlightSans-Subset.ttf': 'DyHostUiSans',
    'fonts/LongCang-Subset.ttf': 'DyHostLongCang',
    'fonts/Yozai-Subset.ttf': 'DyHostYozai',
    'fonts/MaShanZheng-Subset.ttf': 'DyHostMaShanZheng',
    'fonts/Caveat-Latin.ttf': 'DyHostCaveat',
    'fonts/Kalam-Latin.ttf': 'DyHostKalam',
    'fonts/Sacramento-Latin.ttf': 'DyHostSacramento',
  };

  try {
    resetRegisteredFonts();
    globalThis.dy = {
      loadFont(p) {
        loadedPaths.push(p);
        return mockFamilyByPath[p] || null;
      },
    };
    await loadAllBundledFonts();

    // 验证全部 3 款英文手写搭档均经 dy.loadFont 加载
    assert.ok(loadedPaths.includes('fonts/Caveat-Latin.ttf'), '应通过 dy.loadFont 加载 Caveat-Latin.ttf');
    assert.ok(loadedPaths.includes('fonts/Kalam-Latin.ttf'), '应通过 dy.loadFont 加载 Kalam-Latin.ttf');
    assert.ok(loadedPaths.includes('fonts/Sacramento-Latin.ttf'), '应通过 dy.loadFont 加载 Sacramento-Latin.ttf');
    assert.equal(getRegisteredFontFamily('caveat'), 'DyHostCaveat');
    assert.equal(getRegisteredFontFamily('kalam'), 'DyHostKalam');
    assert.equal(getRegisteredFontFamily('sacramento'), 'DyHostSacramento');

    const expectedByFont = {
      longcang: 'DyHostCaveat',
      yozai: 'DyHostKalam',
      mashanzheng: 'DyHostSacramento',
    };

    const enGreetings = GREETINGS.filter((g) => g.lang === 'en');
    for (const fontSpec of HANDWRITE_FONTS) {
      const expectedEnFamily = expectedByFont[fontSpec.id];
      for (const eg of enGreetings.slice(0, 3)) {
        const card = { name: 'TA', blessing: eg.full, font: fontSpec.id };
        const ly = computeCardLayout({ width: 390, height: 844, card });
        assert.equal(ly.blessingIsEnglish, true);

        const drawnCalls = [];
        const spyCtx = {
          font: '',
          fillStyle: '',
          textAlign: '',
          textBaseline: '',
          globalAlpha: 1,
          save() {},
          restore() {},
          beginPath() {},
          moveTo() {},
          quadraticCurveTo() {},
          closePath() {},
          fill() {},
          measureText(str) { return { width: str.length * 16 }; },
          fillText(text) {
            drawnCalls.push({ text: String(text), font: this.font });
          },
        };
        drawHorizontalTextOnCanvas(spyCtx, ly, card, PALETTES[0]);

        const blessDraw = drawnCalls.find((c) => eg.full.includes(c.text) && c.text.length >= 4);
        assert.ok(blessDraw, `应绘制英文祝福语 "${eg.full}"`);
        assert.ok(
          blessDraw.font.includes('"' + expectedEnFamily + '"'),
          `${fontSpec.id} 渲染英文 "${eg.full}" 必须命中 dy.loadFont 返回的手写英文字体 ${expectedEnFamily}，实际: ${blessDraw.font}`
        );
      }
    }
  } finally {
    resetRegisteredFonts();
    if (prevDy === undefined) delete globalThis.dy;
    else globalThis.dy = prevDy;
  }
});

test('同参数确定性 & 换名/换色/换句(含英文)/换字体/定制色(H/S/L) 画面 hash 变化', () => {
  const enGreeting = GREETINGS.find((g) => g.lang === 'en');
  const base = renderFullTreeScene({
    nameId: NAMES[0].id,
    paletteId: PALETTES[0].id,
    greetingId: GREETINGS[0].id,
    fontId: HANDWRITE_FONTS[0].id,
  });
  const repeat = renderFullTreeScene({
    nameId: NAMES[0].id,
    paletteId: PALETTES[0].id,
    greetingId: GREETINGS[0].id,
    fontId: HANDWRITE_FONTS[0].id,
  });
  assert.equal(base.seed, repeat.seed);
  assert.equal(base.hash, repeat.hash, '同参数两次生成画面像素 hash 必须完全一致');
  assert.ok(base.stats.nonEmptyRatio > 0.12, '圣诞树渲染像素应非空');

  const diffName = renderFullTreeScene({ nameId: NAMES[1].id });
  const diffPalette = renderFullTreeScene({ paletteId: PALETTES[1].id });
  const diffGreetingZh = renderFullTreeScene({ greetingId: GREETINGS[1].id });
  const diffGreetingEn = renderFullTreeScene({ greetingId: enGreeting.id });
  assert.notEqual(base.hash, diffName.hash, '改变名字必须改变画面 hash');
  assert.notEqual(base.hash, diffPalette.hash, '改变配色必须改变画面 hash');
  assert.notEqual(base.hash, diffGreetingZh.hash, '改变中文祝福语必须改变画面 hash');
  assert.notEqual(base.hash, diffGreetingEn.hash, '切换为英文祝福语必须改变画面 hash');
  assert.notEqual(diffGreetingZh.hash, diffGreetingEn.hash, '不同祝福语之间 hash 应不同');

  // 3 款手写字体切换两两改变画面 hash（中英均不同）
  const zhFontHashes = HANDWRITE_FONTS.map((f) => renderFullTreeScene({ fontId: f.id }).hash);
  assert.equal(new Set(zhFontHashes).size, 3, '中文祝福切换 3 款手写字体 hash 应两两不同');
  const enFontHashes = HANDWRITE_FONTS.map((f) => renderFullTreeScene({ greetingId: enGreeting.id, fontId: f.id }).hash);
  assert.equal(new Set(enFontHashes).size, 3, '英文祝福切换 3 款手写搭档字体 hash 应两两不同');

  // 定制色改变 H/S/L 各自产出不同 hash
  const customA1 = renderFullTreeScene({ paletteId: 'custom-ff6b9d' });
  const customA2 = renderFullTreeScene({ paletteId: 'custom-ff6b9d' });
  const customDiffH = renderFullTreeScene({ paletteId: 'custom-38e5b8' });
  const customDiffS = renderFullTreeScene({ paletteId: 'custom-bf92a1' });
  const customDiffL = renderFullTreeScene({ paletteId: 'custom-ffd6e5' });
  assert.equal(customA1.hash, customA2.hash);
  assert.notEqual(base.hash, customA1.hash);
  assert.equal(
    new Set([customA1.hash, customDiffH.hash, customDiffS.hash, customDiffL.hash]).size,
    4,
    '改变定制色 H/S/L 必须产出互异画面 hash'
  );
});

function detailHost(box = FALLBACK_BOX) {
  resetToSelect();
  toggleCustomColorOpen(false);
  const scene = createDetailScene();
  scene.mount(createTestHostApp(createCanvas(390,844),box));
  function hit(id, value) {
    const find = r => r.id === id && (value === undefined || r.value === value);
    const ly = scene.layout();
    const item = ly.controls.find(find);
    assert.ok(item, id + ' ' + value);
    if (!ly.hitRects.some(h => find(h.item))) scene.scrollBy(item.y - ly.scroll - 30);
    const current = scene.layout().hitRects.find(h => find(h.item));
    assert.ok(current, id + ' in safe area');
    const { x,y,w,h } = current.rect;
    return { x:x+w/2, y:y+h/2 };
  }
  function pointer(type,p) { scene.onPointer('pointer'+type,p,{pointerId:1}); }
  function tap(id,value) {
    const p = hit(id,value);
    pointer('down',p);
    pointer('up',p);
  }
  return { scene, hit, pointer, tap };
}

test('定制颜色内联三段式（开→调色→关保色→再开保色）与无弹层交互', () => {
  selectPalette(0);
  const { scene, tap, pointer, hit } = detailHost();
  assert.equal(scene.layout().sliders,null);
  tap('custom');
  assert.equal(cardState.customColorOpen,true);
  assert.equal(cardState.useCustomColor,true);
  assert.equal(scene.layout().sliders.length,3);
  tap('cyan');
  assert.equal(getCustomHex(), '#4ceaea');
  const before = getCustomHex();
  for (const [channel,ratio] of [['H',.62],['S',.85],['L',.52]]) {
    const p = hit('slider',channel);
    const ly = scene.layout();
    const track = ly.sliders.find(r=>r.value===channel).track;
    const q = { ...p, x:2*(ly.area.x + track.x + track.w*ratio) };
    pointer('down',p);
    pointer('move',q);
    pointer('up',q);
    assert.equal(cardState['custom'+channel],Math.round(ratio*(channel==='H'?359:100)));
  }
  const tuned = getCustomHex();
  assert.notEqual(tuned,before);
  assert.match(tuned,/^#[0-9a-f]{6}$/);
  for (const open of [false,true,false]) {
    tap('custom');
    assert.equal(cardState.customColorOpen,open);
    assert.equal(cardState.useCustomColor,true);
    assert.equal(getCustomHex(),tuned);
  }
  scene.unmount();
});

test('定制色派生规则、深色夜空层次与横排逐字对比度 >= 4.5:1（含极端色）', () => {
  const testPalettes = [
    ...PALETTES,
    deriveCustomPalette('#ffff00'),
    deriveCustomPalette('#0000ff'),
    deriveCustomPalette('#050505'),
    deriveCustomPalette('#fafafa'),
    deriveCustomPalette('#18e299'),
  ];

  for (const pal of testPalettes) {
    assert.ok(pal);
    const skyMidRgb = hexToRgb(pal.bgMid);
    assert.ok(relativeLuminance(skyMidRgb) <= 0.016, `${pal.id} 夜空底色过亮`);

    const lumCore = relativeLuminance(pal.coreDark);
    const lumDeep = relativeLuminance(pal.foliageDeep);
    const lumMid = relativeLuminance(pal.foliageMid);
    const lumTip = relativeLuminance(pal.foliageTip);
    assert.ok(lumCore < lumDeep && lumDeep < lumMid && lumMid < lumTip);

    const mainRgb = hexToRgb(pal.textMain);
    const blessRgb = hexToRgb(pal.textBlessing);
    const uiRgb = hexToRgb(pal.uiAccent);
    assert.ok(contrastRatio(mainRgb, skyMidRgb) >= 4.5);
    assert.ok(contrastRatio(blessRgb, skyMidRgb) >= 4.5);
    assert.ok(contrastRatio(uiRgb, skyMidRgb) >= 4.5);

    // 真实渲染夜空 + 圣诞树（无遮罩），逐段采样横排文字底色对比度 >= 4.5:1
    const canvas = createCanvas(390, 844);
    const ctx = canvas.getContext('2d');
    const model = buildTreeModel({name:'TA', blessing:GREETINGS[3].full,
      palette:pal.id, font:HANDWRITE_FONTS[0].id, seed:'contrast'});
    showBackdrop(ctx, canvas, pal);
    const layer = createCanvas(390, 844);
    layer.getBoundingClientRect = () => ({ width: 390, height: 844 });
    const layout = renderTreeCanvas(layer, model);
    ctx.drawImage(layer, 0, 0);
    canvas.data = pixels(canvas);
    assert.ok(layout.glyphCells.length > 0);
    let minGlyphCR = Infinity;
    for (const cell of layout.glyphCells) {
      const fgRgb = cell.role === 'recipient' ? mainRgb : blessRgb;
      const bgRgb = sampleAvgRgb(canvas, cell.cx, cell.cy, 2);
      const cr = contrastRatio(fgRgb, bgRgb);
      if (cr < minGlyphCR) minGlyphCR = cr;
    }
    assert.ok(minGlyphCR >= 4.5, `${pal.id} 横排文字最低对比度 ${minGlyphCR.toFixed(2)}:1 < 4.5:1`);
  }
});

test('42 句分组点选交互（切组/翻页/点选/随机一句）覆盖全部 42 句', () => {
  const { scene, tap } = detailHost();
  selectGreeting(0);
  tap('blessing');
  const reached = new Set();
  for (const grp of BLESSING_GROUPS) {
    tap('group', grp.id);
    assert.equal(cardState.greetingGroup,grp.id);
    assert.equal(cardState.greetingPage,0);
    const pages = getGroupPageCount(grp.id);
    for (let pg=0; pg<pages; pg++) {
      const items = scene.layout().controls.filter(r=>r.id==='wish');
      assert.ok(items.length>=1 && items.length<=GREETING_PAGE_SIZE);
      for (const item of items) {
        tap('wish',item.value);
        reached.add(getSelection().greeting.id);
      }
      if (pg<pages-1) tap('pager','下一页');
    }
  }
  assert.equal(reached.size,42);
  tap('pager','上一页');
  assert.equal(cardState.greetingPage,1);
  const before = cardState.greetingIndex;
  tap('inspire');
  assert.notEqual(cardState.greetingIndex,before);
  scene.unmount();
});

test('蝴蝶结丝带信封随配色变化、参与开封动画及状态机复位断言（含合上信封）', async () => {
  const envRect = { x: 140, y: 520, w: 440, h: 286 };
  const renderEnv = async (palette, openProgress) => {
    const c = createCanvas(W,H);
    const selection = { name: NAMES[0], palette, font: HANDWRITE_FONTS[0] };
    await Promise.all(envelopeAssets(selection).map(img => img.decode()));
    showEnvelope(c.getContext('2d'), envRect, selection, openProgress);
    assert.ok(stats(c).nonEmptyRatio > 0.05);
    return hash(c);
  };
  const closedPink = await renderEnv(PALETTES[0], 0);
  const closedCyan = await renderEnv(PALETTES[1], 0);
  const untyingPink = await renderEnv(PALETTES[0], 0.25);
  const openingPink = await renderEnv(PALETTES[0], 0.60);
  assert.notEqual(closedPink, closedCyan);
  assert.equal(new Set([closedPink, untyingPink, openingPink]).size, 3);

  // 状态机闭环：select -> envelope -> opening -> tree -> closeEnvelope -> envelope -> resetToSelect -> regenerateCard
  selectName(2);
  setCustomColorHex('#28d8a2');
  selectGreeting(3); // Merry Christmas!
  selectFont(1); // 悠哉手写 + Kalam
  const spec = generateCard();
  assert.equal(cardState.phase, 'envelope');
  assert.equal(spec.card.seed, String(deriveSeed(NAMES[2].id, 'custom-28d8a2', GREETINGS[3].id)));

  assert.equal(startOpenEnvelope(), true);
  advanceOpenAnimation(0.35);
  assert.equal(cardState.phase, 'envelope');
  advanceOpenAnimation(OPEN_DURATION);
  assert.equal(cardState.phase, 'tree');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 1);

  // 合上信封：回到信封态可重新拆开
  closeEnvelope();
  assert.equal(cardState.phase, 'envelope');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);

  // 再生成一棵：状态完整复位
  regenerateCard(() => 0.1);
  assert.equal(cardState.phase, 'select');
  assert.equal('activeTab' in cardState, false);
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);
  assert.equal(cardState.useCustomColor, false);
  assert.equal(cardState.customColorOpen, false);

  // 修改预设：保留当前选中
  generateCard();
  const saved = { n: cardState.nameIndex, p: cardState.paletteIndex, g: cardState.greetingIndex };
  resetToSelect();
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.nameIndex, saved.n);
  assert.equal(cardState.paletteIndex, saved.p);
  assert.equal(cardState.greetingIndex, saved.g);
});

test('Feed 模式（仅独立单击）与 Detail 三阶段画布均非空且交互正确', () => {
  selectName(0);
  selectPalette(0);
  selectGreeting(0);
  selectFont(0);
  resetToSelect();

  const feedCanvas = createCanvas(390, 844);
  const feedApp = createTestHostApp(feedCanvas, FALLBACK_BOX);
  const feedScene = createFeedScene();
  feedScene.mount(feedApp);
  feedScene.update(0.016);
  feedScene.render(feedCanvas.getContext('2d'));
  const feedStats = stats(feedCanvas);
  const feedHashBefore = hash(feedCanvas);
  assert.ok(feedStats.nonEmptyRatio > 0.15);
  assert.ok(feedStats.uniqueQuantizedColors >= 6);

  // Feed 拖动不触发切换
  const ly = computeFeedLayout(FALLBACK_BOX);
  const tapCenter = { x: ly.tapZone.x + ly.tapZone.w / 2, y: ly.tapZone.y + ly.tapZone.h / 2 };
  const palBefore = cardState.paletteIndex;
  feedScene.onPointer('pointerdown', tapCenter, { pointerId: 1, clientX: 200, clientY: 400, timeStamp: 100 });
  feedScene.onPointer('pointermove', tapCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 140 });
  feedScene.onPointer('pointerup', tapCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 180 });
  assert.equal(cardState.paletteIndex, palBefore);

  // Feed 独立单击切换配色
  feedScene.onPointer('pointerdown', tapCenter, { pointerId: 2, clientX: 200, clientY: 400, timeStamp: 300 });
  feedScene.onPointer('pointerup', tapCenter, { pointerId: 2, clientX: 202, clientY: 401, timeStamp: 350 });
  assert.equal(cardState.paletteIndex, (palBefore + 1) % PALETTES.length);
  feedScene.render(feedCanvas.getContext('2d'));
  assert.notEqual(hash(feedCanvas), feedHashBefore);
  feedScene.unmount();

  // Detail 三阶段画面均非空且互异
  const detailScene = createDetailScene();
  const phaseHashes = {};
  for (const phase of ['select', 'envelope', 'tree']) {
    const c = createCanvas(390, 844);
    const app = createTestHostApp(c, FALLBACK_BOX);
    cardState.phase = phase;
    cardState.opening = false;
    cardState.openProgress = phase === 'tree' ? 1 : 0;
    detailScene.mount(app);
    detailScene.update(0.016);
    detailScene.render(c.getContext('2d'));
    assert.ok(stats(c).nonEmptyRatio > 0.15);
    phaseHashes[phase] = hash(c);
    detailScene.unmount();
  }
  assert.equal(new Set(Object.values(phaseHashes)).size, 3);
});

test('全部命中区 >= 88×88、互不重叠且严格位于安全区内（覆盖 5 套安全区、全部 5 祝福分组与分页、定制色展开态）', () => {
  const boxes = [
    { name: 'FALLBACK', box: FALLBACK_BOX },
    { name: 'TIGHT', box: TIGHT_BOX },
    { name: 'WIDE_DETAIL', box: WIDE_DETAIL_BOX },
    { name: 'SIM_DETAIL', box: SIM_DETAIL_BOX },
    { name: 'BROWSER_DETAIL', box: BROWSER_DETAIL_BOX },
  ];

  for (const { name, box } of boxes) {
    const feedLy = computeFeedLayout(box);
    for (const item of feedLy.hitRects) {
      assert.ok(item.rect.w >= MIN_HIT, `[${name}] Feed ${item.id} 宽 < 88`);
      assert.ok(item.rect.h >= MIN_HIT, `[${name}] Feed ${item.id} 高 < 88`);
      assert.ok(rectInsideBox(item.rect, box), `[${name}] Feed ${item.id} 超出安全区`);
    }

    const states = [{phase:'tree'}, {phase:'envelope'}, {phase:'select'},
      {phase:'select', customColorOpen:true}];
    for (const g of BLESSING_GROUPS) for (let page=0; page<getGroupPageCount(g.id); page++) {
      states.push({ phase:'select', blessingOpen:true, greetingGroup:g.id, greetingPage:page });
    }
    for (const st of states) {
      const full = computeDetailLayout(box,st.phase,st);
      const seen = new Set();
      for (let offset=0; offset<=full.maxScroll+70; offset+=70) {
        const ly = computeDetailLayout(box,st.phase,{ ...st, scroll:offset });
        for (const h of ly.hitRects) seen.add(h.item.id+'-'+h.item.value);
        assert.ok(ly.hitRects.length >= 2, `[${name}] Detail(${st.phase}) 应有可点击按钮`);
        for (let i = 0; i < ly.hitRects.length; i++) {
          const a = ly.hitRects[i];
          assert.ok(a.rect.w >= MIN_HIT, `[${name}] Detail(${st.phase}) ${a.id} 宽 < 88: ${a.rect.w}`);
          assert.ok(a.rect.h >= MIN_HIT, `[${name}] Detail(${st.phase}) ${a.id} 高 < 88: ${a.rect.h}`);
          assert.ok(rectInsideBox(a.rect, box), `[${name}] Detail(${st.phase}) ${a.id} 超出安全区`);
          for (let j = i + 1; j < ly.hitRects.length; j++) {
            const b = ly.hitRects[j];
            assert.equal(
              rectsOverlap(a.rect, b.rect),
              false,
              `[${name}] Detail(${st.phase}) ${a.id} 与 ${b.id} 重叠`
            );
          }
        }
      }
      assert.equal(seen.size, full.controls.length, '滚动后可访问所有按钮');
    }
  }
});

test('dev-only URL 入口：?scene=detail / #detail 直达详情页，无参数与容器一致', () => {
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '?scene=detail', hash: '' }), 'detail');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: 'feed' }, { search: '?foo=1&scene=detail&bar=2', hash: '' }), 'detail');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '#detail' }), 'detail');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '#/detail' }), 'detail');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '' }), 'feed');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: 'feed' }, { search: '', hash: '' }), 'feed');
  assert.equal(resolveSceneForLifecycle({ type: 'init', scene: 'detail' }, { search: '', hash: '' }), 'detail');
  assert.equal(resolveSceneForLifecycle({ type: 'scene', scene: 'feed' }, { search: '?scene=detail', hash: '' }), 'feed');
});

test('零外链资源校验（除平台 SDK 与字体 OFL 许可外无 http/https）', () => {
  const allowedFiles = new Set([
    path.join(DOUYIN_DIR, 'douyin-interact-bridge-sdk.js'),
    path.join(DOUYIN_DIR, 'fonts', 'OFL-NotoSansSC.txt'),
    path.join(DOUYIN_DIR, 'fonts', 'OFL-Handwrite-Fonts.txt'),
  ]);
  const violations = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.douyin-interact-bridge-cli' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(js|html|json|css|txt|md)$/.test(entry.name)) {
        if (allowedFiles.has(full)) continue;
        const content = fs.readFileSync(full, 'utf8');
        if (/https?:\/\//i.test(content)) {
          violations.push(path.relative(DOUYIN_DIR, full));
        }
      }
    }
  }

  walk(DOUYIN_DIR);
  assert.deepEqual(violations, [], `发现非允许外链文件: ${violations.join(', ')}`);
});

const PHONE = { left:0, top:0, right:780, bottom:1688 };
const SIM = { left:60, top:216, right:692, bottom:1648 };

test('三态画布共用安全区，重排后树占宽 94±3%、偏心 ≤1%，原像素合成', () => {
  const model = buildTreeModel({ name:'夏宁', blessing:GREETINGS[0].full, font:'serif', palette:'rose', seed:'audit' });
  for (const box of [PHONE, SIM, FALLBACK_BOX, TIGHT_BOX, WIDE_DETAIL_BOX, SIM_DETAIL_BOX, BROWSER_DETAIL_BOX]) {
    const [form, env, tree] = ['select','envelope','tree'].map(phase=>computeDetailLayout(box,phase));
    assert.deepEqual(form.area,env.area);
    assert.deepEqual(form.area,tree.area);
    const { x,y,w,h } = tree.area;
    assert.equal(env.envelope.x + env.envelope.w/2, w/2);
    assert.equal(form.panel.x + form.panel.w/2, w/2);
    const canvas = createCanvas(390,844);
    const ctx = canvas.getContext('2d');
    const ly = showCard(ctx,createTestHostApp(canvas,box),model,tree.area);
    assert.deepEqual([ly.width,ly.height],[w,h]);
    const r = ly.treeBox;
    assert.ok(Math.abs(r.width/w-.94) <= .03);
    assert.ok(Math.abs((r.left+r.right)/2-w/2) <= .01*w);
    const reference = createCanvas(1,1);
    const expected = renderCardLayer(reference,model,w,h,1);
    assert.equal(r.top,expected.treeBox.top);
    assert.equal(r.bottom,expected.treeBox.bottom);
    assert.deepEqual(ctx.getImageData(x,y,w,h).data,pixels(reference));
    const screenW = 390;
    assert.ok(Math.abs(x + (r.left + r.right) / 2 - screenW / 2) / screenW <= 0.01, '树中心必须对齐物理屏宽/2 (±1%)');
    if (box===PHONE) {
      assert.deepEqual(tree.area,{x:0,y:0,w:390,h:844});
      assert.equal(env.envelope.y,323);
    }
    if (box===SIM) assert.deepEqual(tree.area,{x:44,y:108,w:302,h:716});
  }
});

test('彻底移除「点字拼名字」入口、字表、控制条与相关死代码，旧拼名云档平滑回退至 TA', () => {
  // 1. 模块导出与状态不包含任何拼名字常量、函数或状态字段
  for (const sym of ['NAME_CHARS', 'SEPARATOR', 'validName', 'appendNameChar', 'selectComposedName']) {
    assert.equal(sym in cardData, false, `card-data.js 不应再导出 ${sym}`);
  }
  assert.equal('composedName' in cardState, false, 'cardState 不应再保留 composedName');

  // 2. 运行时源码 grep 检查：零拼名字入口/字表/控制条/≤3字限制文案残留
  const runtimeFiles = [
    'card-data.js',
    'detail-layout.js',
    'detail-paint.js',
    'fonts.js',
    'main.js',
    'stage.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
  ];
  const forbiddenPattern =
    /NAME_CHARS|SEPARATOR|validName|appendNameChar|selectComposedName|composedName|nameOpen|nameAction|点字拼名字|删一字|清空|完成|点选 1 至 3 字|中点后再选一字|请点选名字|≤3\s*字|['"]\/3['"]/;
  for (const rel of runtimeFiles) {
    const src = fs.readFileSync(path.join(DOUYIN_DIR, rel), 'utf8');
    assert.equal(forbiddenPattern.test(src), false, `${rel} 仍残留拼名字相关代码或文案`);
  }

  // 3. 布局与命中区中不存在拼名字入口/字表/控制条
  const ly = computeDetailLayout(PHONE, 'select');
  for (const bannedId of ['name', 'quick', 'letter', 'nameAction', 'titleRail']) {
    assert.equal(ly.controls.some((c) => c.id === bannedId), false, `controls 不应包含 ${bannedId}`);
    assert.equal(ly.hitRects.some((h) => h.id === bannedId), false, `hitRects 不应包含 ${bannedId}`);
  }

  // 4. 云档往返：有效称谓正常恢复，历史拼名/非法云档回退至默认 TA
  resetToSelect();
  selectName(NAMES.findIndex((n) => n.id === 'guimi'));
  const record = exportProgressSnapshot();
  assert.equal(record.nameId, 'guimi');
  selectName(DEFAULT_NAME_INDEX);
  restoreProgressSnapshot(record);
  assert.equal(getSelection().name.label, '闺蜜');
  assert.equal(generateCard().card.name, '闺蜜');
  resetToSelect();
  for (const legacyId of ['chars-夏·宁', 'chars-非法', 'xiaoman', 'unknown']) {
    restoreProgressSnapshot({ ...record, generatedCount: cardState.generatedCount, nameId: legacyId });
    assert.equal(getSelection().name.id, 'ta', `旧云档 ${legacyId} 应回退至 TA`);
    assert.equal(getSelection().name.label, 'TA');
  }
});

test('单页滚动经过控件不误触，字段顺序与网页相同，封存、开合、重做保留选择', () => {
  const { scene, pointer, tap, hit } = detailHost(PHONE);
  const ly = scene.layout();
  assert.deepEqual(Object.keys(ly.sections),['header','name','palette','font','blessing','generate']);
  assert.equal(ly.controls.filter(r=>r.id==='title').length,22);
  assert.equal(ly.controls.filter(r=>r.id==='palette').length,6);
  assert.equal(ly.controls.filter(r=>r.id==='font').length,9);
  assert.equal(ly.controls.filter(r=>r.id==='generate').length,1);
  assert.equal(ly.maxScroll,527.8125);
  const p = hit('font',1);
  const before = cardState.fontIndex;
  pointer('down',p);
  pointer('move',{...p,y:p.y-1200});
  pointer('up',{...p,y:p.y-1200});
  assert.equal(scene.layout().scroll,ly.maxScroll);
  assert.equal(before,cardState.fontIndex);
  tap('font',2);
  tap('inspire');
  const sel = getSelection();
  tap('generate');
  assert.equal(cardState.phase,'envelope');
  tap('open');
  scene.update(OPEN_DURATION);
  assert.equal(cardState.phase,'tree');
  tap('close');
  assert.equal(cardState.phase,'envelope');
  tap('edit');
  assert.equal(scene.layout().scroll,0);
  assert.deepEqual(getSelection(),sel);
  scene.unmount();
});

test('九种贺卡字体与三个英文搭档，随包 TTF 全集 ≤ 1 MB，所有称谓和祝福无缺字', () => {
  assert.deepEqual(CARD_FONTS.map(f=>f.id),['longcang','yozai','mashanzheng','wenkai','serif','sans','kuaile','zhimang','smiley']);
  const files = fs.readdirSync(path.join(DOUYIN_DIR,'fonts')).filter(f=>f.endsWith('.ttf'));
  assert.deepEqual(files.sort(),BUNDLED_FONTS.map(f=>path.basename(f.path)).sort());
  assert.equal(files.length,12);
  const bytes = files.reduce((n,f)=>n+fs.statSync(path.join(DOUYIN_DIR,'fonts',f)).size,0);
  assert.ok(bytes<=1000000, String(bytes));
  const chars = new Set([...NAMES.map(n=>n.label).join(''),
    ...GREETINGS.filter(g=>g.lang==='zh').map(g=>g.full).join('')]);
  for (const f of CARD_FONTS) {
    const { chars:cmap } = readTtfTablesAndCmap(path.join(DOUYIN_DIR,f.path));
    for (const c of chars) assert.ok(cmap.has(c.codePointAt(0)), f.id + ' 缺 ' + c);
  }
});

function enterTreePhase(box = PHONE) {
  selectName(0);
  selectPalette(0);
  selectGreeting(0);
  selectFont(CARD_FONTS.findIndex((f) => f.id === 'serif'));
  resetToSelect();
  toggleCustomColorOpen(false);
  const canvas = createCanvas(390, 844);
  const app = createTestHostApp(canvas, box);
  app.font = '"StarlightSans", sans-serif';
  const scene = createDetailScene();
  scene.mount(app);
  generateCard();
  startOpenEnvelope();
  advanceOpenAnimation(OPEN_DURATION);
  const pointer = (type, p) => scene.onPointer('pointer' + type, p, { pointerId: 1 });
  const tapPoint = (p) => {
    pointer('down', p);
    pointer('up', p);
  };
  const tapControl = (id) => {
    const hit = scene.layout().hitRects.find((h) => h.id === id);
    assert.ok(hit, `未找到控件 ${id}`);
    tapPoint({ x: hit.rect.x + hit.rect.w / 2, y: hit.rect.y + hit.rect.h / 2 });
  };
  return { scene, canvas, app, pointer, tapPoint, tapControl };
}

test('截屏友好态：按钮与树态说明不可见（命中测试为空），画面内轻提示与树态分享引导存在', () => {
  const { scene, canvas, tapControl } = enterTreePhase(PHONE);
  const ctx = canvas.getContext('2d');
  const normalLy = scene.layout();
  assert.equal(normalLy.cleanMode, false);
  assert.deepEqual(normalLy.controls.map((c) => c.id), ['edit', 'close', 'save']);
  assert.equal(normalLy.hitRects.length, 3);
  assert.equal(normalLy.shareHint.text, '右上角 ··· 可把作品分享给好友');
  assert.equal(normalLy.cleanHint.text, '截屏保存到相册 · 右上角可分享给好友');

  // 渲染纯卡片基准（无按钮、无提示），用于确认淡出后顶部与保存按钮区不留黑块或残影
  const refCanvas = createCanvas(390, 844);
  const refCtx = refCanvas.getContext('2d');
  const sel = getSelection();
  showBackdrop(refCtx, refCanvas, sel.palette);

  // 点击「保存贺卡图」进入截屏友好态
  tapControl('save');
  const cleanLy = scene.layout();
  assert.equal(cleanLy.cleanMode, true);
  assert.equal(cleanLy.controls.length, 0, '截屏友好态不应存在操作按钮控件');
  assert.equal(cleanLy.hitRects.length, 0, '截屏友好态命中测试必须为空');
  assert.ok(cleanLy.cleanHint, '截屏友好态画面内提示必须存在');
  assert.equal(cleanLy.cleanHint.text, '截屏保存到相册 · 右上角可分享给好友');

  // 淡出完成后渲染，检查：1) 顶部按钮区和保存按钮区无按钮残留；2) cleanHint 区域真实绘出可见文字
  scene.update(CLEAN_FADE_DURATION + 0.05);
  scene.render(ctx);

  const cleanData = pixels(canvas);
  const refData = pixels(refCanvas);
  // 检查顶部两个按钮原本位置：不应出现纯黑块，也不应出现按钮高亮边框（与夜空背景均色接近）
  for (const btn of [normalLy.editBtn, normalLy.closeEnvBtn, normalLy.saveBtn]) {
    let darkBlock = 0;
    let total = 0;
    const x0 = Math.floor(cleanLy.area.x + btn.x);
    const y0 = Math.floor(cleanLy.area.y + btn.y);
    const x1 = Math.ceil(cleanLy.area.x + btn.x + btn.w);
    const y1 = Math.ceil(cleanLy.area.y + btn.y + btn.h);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * 390 + x) * 4;
        total++;
        if (cleanData[i] === 0 && cleanData[i + 1] === 0 && cleanData[i + 2] === 0) darkBlock++;
      }
    }
    assert.equal(darkBlock, 0, `${btn.id} 区域淡出后不得留下纯黑块`);
    assert.ok(total > 0);
  }

  // 验证底部轻提示区域存在比夜空背景更亮的文字像素
  const hint = cleanLy.cleanHint;
  let brightHintPixels = 0;
  for (let y = Math.floor(cleanLy.area.y + hint.y); y < Math.ceil(cleanLy.area.y + hint.y + hint.h); y++) {
    for (let x = Math.floor(cleanLy.area.x + hint.x); x < Math.ceil(cleanLy.area.x + hint.x + hint.w); x++) {
      const i = (y * 390 + x) * 4;
      const diff =
        Math.abs(cleanData[i] - refData[i]) +
        Math.abs(cleanData[i + 1] - refData[i + 1]) +
        Math.abs(cleanData[i + 2] - refData[i + 2]);
      if (diff > 60) brightHintPixels++;
    }
  }
  assert.ok(brightHintPixels >= 40, `画面内轻提示可见像素不足: ${brightHintPixels}`);
  scene.unmount();
});

test('截屏友好态与正常树态同帧像素一致（同一画布快照比对，差异 <= 0.5%）', () => {
  for (const box of [PHONE, SIM, FALLBACK_BOX]) {
    const syncTime = CLEAN_FADE_DURATION + 0.08;
    const { scene: normalScene, canvas } = enterTreePhase(box);
    const ctx = canvas.getContext('2d');

    // 正常树态渲染到时刻 syncTime，获取同一画布快照
    normalScene.update(syncTime);
    normalScene.render(ctx);
    const normalLy = normalScene.layout();
    const normalShot = new Uint8ClampedArray(pixels(canvas));
    normalScene.unmount();

    // 同画布、同一时刻 syncTime 下渲染完成淡出的截屏友好态快照
    const cleanScene = createDetailScene();
    const cleanApp = createTestHostApp(canvas, box);
    cleanApp.font = '"StarlightSans", sans-serif';
    cleanScene.mount(cleanApp);
    const saveHit = cleanScene.layout().hitRects.find((h) => h.id === 'save');
    assert.ok(saveHit);
    const p = { x: saveHit.rect.x + saveHit.rect.w / 2, y: saveHit.rect.y + saveHit.rect.h / 2 };
    cleanScene.onPointer('pointerdown', p, { pointerId: 1 });
    cleanScene.onPointer('pointerup', p, { pointerId: 1 });
    cleanScene.update(syncTime);
    cleanScene.render(ctx);
    const cleanLy = cleanScene.layout();
    const cleanShot = new Uint8ClampedArray(pixels(canvas));

    // 获取树与文字几何，确认核心构图区域
    const sel = getSelection();
    const model = buildTreeModel({
      name: sel.name.label,
      blessing: sel.greeting.full,
      palette: sel.palette.id,
      font: sel.font.id,
      seed: String(sel.seed),
    });
    const cardLy = renderCardLayer(createCanvas(1, 1), model, normalLy.area.w, normalLy.area.h, 1);

    assert.equal(cleanLy.cleanMode, true);
    assert.deepEqual(cleanLy.area, normalLy.area, '截屏友好态必须与正常树态共用完全相同的构图区域');

    // 对比核心卡片区域（覆盖从顶部按钮下方到树底，包含全部 To 名字 + 祝福语 + 完整圣诞树 + 星空）
    const x0 = Math.max(0, Math.floor(cleanLy.area.x));
    const x1 = Math.min(canvas.width, Math.ceil(cleanLy.area.x + cleanLy.area.w));
    const y0 = Math.max(0, Math.floor(cleanLy.area.y + Math.min(cardLy.textBox.top, 66)));
    const y1 = Math.min(canvas.height, Math.ceil(cleanLy.area.y + cardLy.treeBox.bottom));
    let total = 0;
    let diffPixels = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * canvas.width + x) * 4;
        total++;
        const d = Math.max(
          Math.abs(normalShot[i] - cleanShot[i]),
          Math.abs(normalShot[i + 1] - cleanShot[i + 1]),
          Math.abs(normalShot[i + 2] - cleanShot[i + 2]),
        );
        if (d > 1) diffPixels++;
      }
    }
    const diffRatio = diffPixels / total;
    assert.ok(
      diffRatio <= 0.005,
      `截屏友好态与正常树态核心卡片同帧像素差异 ${(diffRatio * 100).toFixed(3)}% > 0.5%`,
    );

    // 验证 showCard 离屏缓存被原样复用（同帧零重新渲染，逐字节 0% 差异）
    const cleanCardCanvas = createCanvas(390, 844);
    const normalCardCanvas = createCanvas(390, 844);
    const appA = createTestHostApp(normalCardCanvas, box);
    const appB = createTestHostApp(cleanCardCanvas, box);
    showCard(normalCardCanvas.getContext('2d'), appA, model, normalLy.area, 1);
    showCard(cleanCardCanvas.getContext('2d'), appB, model, cleanLy.area, 1);
    assert.deepEqual(pixels(normalCardCanvas), pixels(cleanCardCanvas), '卡片层必须逐像素完全一致');
    cleanScene.unmount();
  }
});

test('截屏友好态恢复交互：点击画面任意处或提示条恢复按钮态，拖动不误恢复', () => {
  const { scene, canvas, pointer, tapPoint, tapControl } = enterTreePhase(PHONE);
  const ctx = canvas.getContext('2d');

  // 1. 点击保存入口进入截屏友好态
  tapControl('save');
  assert.equal(scene.layout().cleanMode, true);
  assert.equal(scene.layout().hitRects.length, 0);
  scene.update(CLEAN_FADE_DURATION + 0.05);

  // 2. 在截屏态下拖动超过阈值不误触发恢复
  const center = { x: 390, y: 844 };
  pointer('down', center);
  pointer('move', { x: center.x, y: center.y - 60 });
  pointer('up', { x: center.x, y: center.y - 60 });
  assert.equal(scene.layout().cleanMode, true, '滑动手势不应误退出截屏友好态');

  // 3. 点击画面中部任意处恢复按钮态
  tapPoint(center);
  assert.equal(scene.layout().cleanMode, false, '点击画面任意处应恢复按钮态');
  assert.deepEqual(scene.layout().hitRects.map((h) => h.id), ['edit', 'close', 'save']);
  scene.update(CLEAN_FADE_DURATION + 0.05);
  scene.render(ctx);

  // 4. 再次进入截屏友好态，点击底部提示条恢复按钮态
  tapControl('save');
  assert.equal(scene.layout().cleanMode, true);
  const hint = scene.layout().cleanHint;
  const area = scene.layout().area;
  tapPoint({ x: 2 * (area.x + hint.cx), y: 2 * (area.y + hint.cy) });
  assert.equal(scene.layout().cleanMode, false, '点击底部提示条应恢复按钮态');
  assert.equal(scene.layout().hitRects.length, 3);

  // 5. 恢复后原有按钮可正常工作
  tapControl('close');
  assert.equal(cardState.phase, 'envelope');
  scene.unmount();
});

test('树态保存入口与提示不落入右侧互动控件避让区且全部位于安全区内', () => {
  // 模拟与 main.js 一致的避让区扣除逻辑，覆盖含右侧互动列、底部导航、顶部栏的宿主快照
  function computeBoxFromSnapshot(snap, width = 390, height = 844) {
    const right = width * 2;
    const bottom = height * 2;
    let candidates = [{
      left: Math.max(0, snap.safeArea.left * 2),
      top: Math.max(0, snap.safeArea.top * 2),
      right: Math.min(right, snap.safeArea.right * 2),
      bottom: Math.min(bottom, snap.safeArea.bottom * 2),
    }];
    for (const raw of snap.avoidAreas || []) {
      const avoid = { left: raw.left * 2, top: raw.top * 2, right: raw.right * 2, bottom: raw.bottom * 2 };
      candidates = candidates.flatMap((r) => {
        const l = Math.max(r.left, avoid.left);
        const t = Math.max(r.top, avoid.top);
        const ri = Math.min(r.right, avoid.right);
        const b = Math.min(r.bottom, avoid.bottom);
        if (l >= ri || t >= b) return [r];
        return [
          { left: r.left, top: r.top, right: l, bottom: r.bottom },
          { left: ri, top: r.top, right: r.right, bottom: r.bottom },
          { left: r.left, top: r.top, right: r.right, bottom: t },
          { left: r.left, top: b, right: r.right, bottom: r.bottom },
        ];
      }).filter((r) => r.right - r.left >= MIN_HIT * 2 && r.bottom - r.top >= MIN_HIT * 3);
    }
    return candidates.reduce(
      (best, r) => (!best || (r.right - r.left) * (r.bottom - r.top) > (best.right - best.left) * (best.bottom - best.top) ? r : best),
      null,
    );
  }

  const hostSnapshots = [
    {
      name: '模拟器标准详情安全区',
      safeArea: { left: 30, top: 108, right: 346, bottom: 824 },
      avoidAreas: [
        { left: 0, top: 0, right: 390, bottom: 108 },
        { left: 346, top: 108, right: 390, bottom: 824 },
        { left: 0, top: 824, right: 390, bottom: 844 },
      ],
    },
    {
      name: '带右侧互动控件列与右下音乐开关避让区',
      safeArea: { left: 16, top: 96, right: 390, bottom: 816 },
      avoidAreas: [
        { left: 318, top: 260, right: 390, bottom: 780 }, // 右侧互动控件避让区（含点赞/分享/音乐）
        { left: 0, top: 780, right: 390, bottom: 844 },
      ],
    },
    {
      name: '宽右侧避让区（84pt）',
      safeArea: { left: 20, top: 112, right: 390, bottom: 810 },
      avoidAreas: [
        { left: 306, top: 112, right: 390, bottom: 810 },
      ],
    },
  ];

  for (const snap of hostSnapshots) {
    const box = computeBoxFromSnapshot(snap);
    assert.ok(box, `${snap.name} 应产生有效可用矩形`);

    const normalLy = computeDetailLayout(box, 'tree', { cleanMode: false });
    assert.equal(normalLy.hitRects.length, 3);
    for (const h of normalLy.hitRects) {
      assert.ok(h.rect.w >= MIN_HIT && h.rect.h >= MIN_HIT, `[${snap.name}] ${h.id} 命中区不足 88×88`);
      assert.ok(rectInsideBox(h.rect, box), `[${snap.name}] ${h.id} 越出安全区`);
      for (const avoid of snap.avoidAreas) {
        const avoidRect = {
          x: avoid.left * 2,
          y: avoid.top * 2,
          w: (avoid.right - avoid.left) * 2,
          h: (avoid.bottom - avoid.top) * 2,
        };
        assert.equal(
          rectsOverlap(h.rect, avoidRect),
          false,
          `[${snap.name}] ${h.id} 落入避让区 (${JSON.stringify(avoid)})`,
        );
      }
    }

    // 校验树态分享提示与截屏友好态提示同样严格位于安全区内且不落入避让区
    const cleanLy = computeDetailLayout(box, 'tree', { cleanMode: true });
    assert.equal(cleanLy.hitRects.length, 0);
    for (const [label, hint] of [['shareHint', normalLy.shareHint], ['cleanHint', cleanLy.cleanHint]]) {
      const hintRect = {
        x: 2 * (normalLy.area.x + hint.x),
        y: 2 * (normalLy.area.y + hint.y),
        w: hint.w * 2,
        h: hint.h * 2,
      };
      assert.ok(rectInsideBox(hintRect, box), `[${snap.name}] ${label} 越出安全区`);
      for (const avoid of snap.avoidAreas) {
        const avoidRect = {
          x: avoid.left * 2,
          y: avoid.top * 2,
          w: (avoid.right - avoid.left) * 2,
          h: (avoid.bottom - avoid.top) * 2,
        };
        assert.equal(rectsOverlap(hintRect, avoidRect), false, `[${snap.name}] ${label} 落入避让区`);
      }
    }
  }
});

test('称谓清单精确 22 个、5 分组顺序完全一致、通用栏仅 TA、默认名字为 TA', () => {
  assert.deepEqual(
    NAME_GROUPS.map((g) => g.id),
    ['partner', 'family', 'male_friend', 'female_friend', 'general'],
    '5 个称谓分组顺序必须为 伴侣/家人/男生朋友/女生朋友/通用',
  );
  const expectedLabels = [
    '老公', '老婆', '宝贝', '宝宝', '亲爱的', '小宝',
    '爸爸', '妈妈', '爷爷', '奶奶', '外公', '外婆', '儿子', '女儿',
    '兄弟', '哥们', '死党', '老铁',
    '闺蜜', '姐妹', '小姐妹',
    'TA',
  ];
  assert.equal(NAMES.length, 22, '称谓总数必须为 22');
  assert.deepEqual(NAMES.map((n) => n.label), expectedLabels, '称谓集合与顺序必须严格一致');
  assert.equal(new Set(NAMES.map((n) => n.id)).size, 22, '称谓 ID 必须唯一');

  const byGroup = Object.fromEntries(
    NAME_GROUPS.map((g) => [g.id, NAMES.filter((n) => n.group === g.id).map((n) => n.label)]),
  );
  assert.deepEqual(byGroup, {
    partner: ['老公', '老婆', '宝贝', '宝宝', '亲爱的', '小宝'],
    family: ['爸爸', '妈妈', '爷爷', '奶奶', '外公', '外婆', '儿子', '女儿'],
    male_friend: ['兄弟', '哥们', '死党', '老铁'],
    female_friend: ['闺蜜', '姐妹', '小姐妹'],
    general: ['TA'],
  });
  assert.deepEqual(byGroup.general, ['TA'], '通用栏必须只留 TA');

  assert.equal(DEFAULT_NAME_ID, 'ta');
  assert.equal(NAMES[DEFAULT_NAME_INDEX].label, 'TA');
  selectName(DEFAULT_NAME_INDEX);
  assert.equal(getSelection().name.label, 'TA', '默认名字必须为中性称谓 TA');
});

test('彻底删除 6 个预设人名（小满/阿星/林溪/知意/晚风/挚友），名字区与运行时代码零出现', () => {
  const banned = ['小满', '阿星', '林溪', '知意', '晚风', '挚友'];
  const allLabels = NAMES.map((n) => n.label);
  for (const oldName of banned) {
    assert.equal(allLabels.includes(oldName), false, `称谓清单不得包含旧人名 ${oldName}`);
  }
  const runtimeFiles = [
    'card-data.js',
    'detail-layout.js',
    'detail-paint.js',
    'fonts.js',
    'main.js',
    'stage.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
  ];
  for (const rel of runtimeFiles) {
    const src = fs.readFileSync(path.join(DOUYIN_DIR, rel), 'utf8');
    for (const oldName of banned) {
      assert.equal(src.includes(oldName), false, `${rel} 仍残留旧预设人名 ${oldName}`);
    }
  }
});

test('22 个称谓在默认视口内全部可见且可点：逐个点选同步名字框、计数与预览，无 ≤3 字拼名文案', () => {
  selectName(DEFAULT_NAME_INDEX);

  // 在默认手机视口（390×844）与模拟器标准安全区（316×716）下，scroll=0 时 22 个称谓全部可见可点
  for (const [label, box] of [['PHONE', PHONE], ['SIM', SIM]]) {
    const ly = computeDetailLayout(box, 'select', { scroll: 0 });
    const titleHits = ly.hitRects.filter((h) => h.id === 'title');
    assert.equal(titleHits.length, 22, `[${label}] 默认视口 scroll=0 下应有 22 个可点称谓`);
    for (const chip of ly.titleGrid.chips) {
      assert.ok(chip.y >= 0 && chip.y + chip.h <= ly.area.h, `[${label}] 称谓 ${chip.label} 未在默认视口内`);
    }
  }

  const { scene, pointer } = detailHost(PHONE);

  function capturePaintedStrings() {
    const texts = [];
    const realCtx = createCanvas(390, 844).getContext('2d');
    const origFillText = realCtx.fillText.bind(realCtx);
    realCtx.fillText = (str, ...rest) => {
      texts.push(String(str));
      return origFillText(str, ...rest);
    };
    paintForm(realCtx, scene.layout(), getSelection(), { blessingOpen: false }, 'sans-serif');
    return texts;
  }

  // 初始默认 TA，且零拼名限制文案
  const initPainted = capturePaintedStrings();
  assert.ok(initPainted.includes('TA'), '默认名字框应绘出 TA');
  assert.ok(initPainted.includes('已选 22/22'), '默认计数应为 已选 22/22');
  for (const t of initPainted) {
    assert.equal(/\/3|≤3|1\s*至\s*3|点字拼名字|删一字|清空|完成|请点选名字/.test(t), false, `不应出现拼名限制文案: ${t}`);
  }

  // 不滚动，直接在默认视口逐个点选全部 22 个称谓
  for (let i = 0; i < NAMES.length; i++) {
    const target = NAMES[i];
    const ly = scene.layout();
    assert.equal(ly.scroll, 0, '点选 22 个称谓全程无需滚动');
    const hit = ly.hitRects.find((h) => h.id === 'title' && h.item.value === i);
    assert.ok(hit, `称谓 ${target.label} 应在默认视口命中区中`);
    const p = { x: hit.rect.x + hit.rect.w / 2, y: hit.rect.y + hit.rect.h / 2 };
    pointer('down', p);
    pointer('up', p);

    const sel = getSelection();
    assert.equal(sel.name.id, target.id, `点选第 ${i + 1} 个称谓应命中 ${target.id}`);
    assert.equal(sel.name.label, target.label, `点选后名字应同步为 ${target.label}`);

    const expectedCount = `已选 ${i + 1}/22`;
    const groupLabel = NAME_GROUPS.find((g) => g.id === target.group).label;
    const painted = capturePaintedStrings();
    assert.ok(painted.includes(target.label), `画布名字框应绘出 ${target.label}`);
    assert.ok(painted.includes(expectedCount), `画布计数应为 ${expectedCount}（称谓 ${target.label}）`);
    assert.ok(painted.includes(groupLabel), `只读名字框应展示分组标签 ${groupLabel}`);
    assert.ok(
      painted.some((t) => t.startsWith('To ' + target.label + ' · ')),
      `字体预览应同步显示 To ${target.label}`,
    );
    for (const t of painted) {
      assert.equal(/\/3|≤3|1\s*至\s*3|点字拼名字|删一字|清空|完成/.test(t), false, `点选 ${target.label} 后不应出现拼名文案: ${t}`);
    }
  }
  scene.unmount();
});

test('多行栅格布局：无需横滑、5 组行列分布清晰、组间分隔与竖向滚动不误触', () => {
  selectName(DEFAULT_NAME_INDEX);
  const { scene, pointer } = detailHost(PHONE);
  const ly = scene.layout();
  assert.equal('titleRail' in ly, false, '不应存在横滑称谓条 titleRail');
  assert.equal('scrollChipsBy' in scene, false, '详情场景不应残留横滑方法 scrollChipsBy');

  const tg = ly.titleGrid;
  assert.ok(tg, '详情页默认态应直接存在多行称谓栅格 titleGrid');
  assert.equal(tg.rowCount, 5, '默认视口下应为 5 行栅格');
  assert.deepEqual(
    tg.rows.map((row) => row.length),
    [6, 4, 4, 4, 4],
    '5 行分布应为 伴侣6 / 家人4+4 / 男生4 / 女生3+通用1',
  );
  assert.equal(tg.dividers.length, 4, '5 个分组间应有 4 条分隔线（3 横 + 1 竖）');
  assert.equal(tg.dividers.filter((d) => d.orientation === 'h').length, 3);
  assert.equal(tg.dividers.filter((d) => d.orientation === 'v').length, 1);

  // 在称谓栅格上竖向拖动应滚动表单页面，且不误触点选称谓
  const firstHit = ly.hitRects.find((h) => h.id === 'title' && h.item.value === 0);
  const start = { x: firstHit.rect.x + firstHit.rect.w / 2, y: firstHit.rect.y + firstHit.rect.h / 2 };
  pointer('down', start);
  pointer('move', { x: start.x, y: start.y - 220 });
  pointer('up', { x: start.x, y: start.y - 220 });
  assert.ok(scene.layout().scroll > 0, '竖向拖动应滚动表单页面');
  assert.equal(getSelection().name.label, 'TA', '竖向拖动不得误触点选称谓');
  scene.unmount();
});

test('名字区新几何与以下各区新 y 坐标精确对齐及右侧避让区合规校验', () => {
  const ly = computeDetailLayout(PHONE, 'select');
  // 标题区与名字区起点 y、只读名字框 y/h 与网页版严格 0px 偏差
  assert.equal(ly.sections.header.y, 18);
  assert.equal(ly.sections.header.h, 197.625);
  assert.equal(ly.sections.name.y, 254.625, '名字区起点 y 与网页版保持 0px 偏差');
  assert.equal(ly.nameDisplay.y, 286.625, '只读名字框 y 与网页版 0px 偏差');
  assert.equal(ly.nameDisplay.h, 47.1875, '只读名字框高度与网页版 0px 偏差');
  // 名字区新高度 = 32(标题行) + 47.1875(只读框) + 8(间距) + 255(5行栅格) = 342.1875
  assert.equal(ly.sections.name.h, 342.1875);
  assert.equal(ly.titleGrid.y, 341.8125);
  assert.equal(ly.titleGrid.h, 255);
  // 下方各分区自身高度与网页版保持 0px 偏差，按原有间距(16/16/16/18)顺延不留空洞
  assert.equal(ly.sections.palette.y, 612.8125);
  assert.equal(ly.sections.palette.h, 186);
  assert.equal(ly.sections.font.y, 814.8125);
  assert.equal(ly.sections.font.h, 296);
  assert.equal(ly.sections.blessing.y, 1126.8125);
  assert.equal(ly.sections.blessing.h, 126);
  assert.equal(ly.sections.generate.y, 1270.8125);
  assert.equal(ly.sections.generate.h, 52);
  assert.equal(ly.sections.palette.y - (ly.sections.name.y + ly.sections.name.h), 16);
  assert.equal(ly.sections.font.y - (ly.sections.palette.y + ly.sections.palette.h), 16);
  assert.equal(ly.sections.blessing.y - (ly.sections.font.y + ly.sections.font.h), 16);
  assert.equal(ly.sections.generate.y - (ly.sections.blessing.y + ly.sections.blessing.h), 18);

  // 带右侧避让区（84pt）的安全区下，全部 22 个称谓命中区均在默认视口可见、>= 88x88 且不进入避让区
  const rightAvoidBox = { left: 40, top: 224, right: 612, bottom: 1620 };
  const simLy = computeDetailLayout(rightAvoidBox, 'select');
  const titleHits = simLy.hitRects.filter((h) => h.id === 'title');
  assert.equal(titleHits.length, 22, '右侧避让安全区内默认视口应完整包含全部 22 个称谓命中区');
  for (const h of titleHits) {
    assert.ok(h.rect.w >= MIN_HIT && h.rect.h >= MIN_HIT, `称谓 ${h.item.value} 命中区不足 88×88`);
    assert.ok(rectInsideBox(h.rect, rightAvoidBox), `称谓 ${h.item.value} 命中区不得进入右侧避让区`);
  }
});

test('名字框为纯只读展示：不可编辑、无命中区、点击不触发弹窗或状态变更', () => {
  selectName(DEFAULT_NAME_INDEX);
  const { scene, pointer } = detailHost(PHONE);
  const ly = scene.layout();
  const nd = ly.nameDisplay;
  assert.ok(nd, '应存在只读名字展示框 nameDisplay');
  assert.equal(ly.controls.some((c) => c.id === 'name'), false, '只读名字框不应作为可交互控件');

  const controlsBefore = ly.controls.length;
  const probePoints = [
    { x: 2 * (ly.area.x + nd.x + 24), y: 2 * (ly.area.y + nd.y + nd.h / 2) },
    { x: 2 * (ly.area.x + nd.x + nd.w / 2), y: 2 * (ly.area.y + nd.y + nd.h / 2) },
    { x: 2 * (ly.area.x + nd.x + nd.w - 24), y: 2 * (ly.area.y + nd.y + nd.h / 2) },
  ];
  for (const pt of probePoints) {
    assert.equal(
      ly.hitRects.some((h) => inside(pt, h.rect)),
      false,
      '只读名字框内部不得存在任何可点命中区',
    );
    pointer('down', pt);
    pointer('up', pt);
  }
  assert.equal(getSelection().name.label, 'TA', '点击只读名字框不应改变默认称谓 TA');
  assert.equal(scene.layout().controls.length, controlsBefore, '点击只读名字框不应展开任何面板或弹窗');
  scene.unmount();
});

test('Feed 与详情共用物理中轴居中（centerSafeBox）：Feed 信封/标题/名字标签/提示条中心偏差 ≤1% 且不入避让区', () => {
  // 验证 Feed 与详情页共用 ui-kit.js 的 centerSafeBox 居中规则
  const feedSrc = fs.readFileSync(path.join(DOUYIN_DIR, 'scenes', 'feed.js'), 'utf8');
  const detailLayoutSrc = fs.readFileSync(path.join(DOUYIN_DIR, 'detail-layout.js'), 'utf8');
  assert.match(feedSrc, /\bcenterSafeBox\b/, 'scenes/feed.js 必须调用共享 centerSafeBox');
  assert.match(detailLayoutSrc, /\bcenterSafeBox\b/, 'detail-layout.js 必须调用共享 centerSafeBox');

  const screenW = 390;
  const screenH = 844;
  const scale = Math.min(screenW / W, screenH / H);
  const ox = (screenW - W * scale) / 2;
  const toDesignX = (cssX) => (cssX - ox) / scale;
  const toScreenX = (designX) => ox + designX * scale;

  const feedCases = [
    {
      name: 'FALLBACK_BOX (右留边 20%)',
      box: FALLBACK_BOX,
      avoidAreasCss: [{ left: toScreenX(FALLBACK_BOX.right), top: 0, right: screenW, bottom: screenH }],
    },
    {
      name: '模拟器不对称安全区 (左30 / 右44)',
      box: { left: toDesignX(30), top: 196, right: toDesignX(346), bottom: 1320 },
      avoidAreasCss: [{ left: 346, top: 108, right: screenW, bottom: 824 }],
    },
    {
      name: 'Feed 推荐流右侧互动控件列 (左24 / 右74)',
      box: { left: toDesignX(24), top: 200, right: toDesignX(316), bottom: 1120 },
      avoidAreasCss: [{ left: 316, top: 310, right: screenW, bottom: 680 }],
    },
    {
      name: '宽右侧避让区 (左20 / 右84，触发副标题换行与缩尺寸)',
      box: { left: toDesignX(20), top: 200, right: toDesignX(306), bottom: 1120 },
      avoidAreasCss: [{ left: 306, top: 112, right: screenW, bottom: 810 }],
      expectWrappedSubTitle: true,
    },
    {
      name: 'TIGHT_BOX',
      box: TIGHT_BOX,
      avoidAreasCss: [{ left: toScreenX(TIGHT_BOX.right), top: 0, right: screenW, bottom: screenH }],
    },
  ];

  for (const tc of feedCases) {
    const ly = computeFeedLayout(tc.box, { canvasWidth: W });
    const treeScreenCx = toScreenX(ly.tree.x + ly.tree.w / 2);
    const tapScreenCx = toScreenX(ly.tapZone.x + ly.tapZone.w / 2);
    const titleScreenCx = toScreenX(ly.title.cx);
    const subScreenCx = toScreenX(ly.subTitle.cx);
    const badgeScreenCx = toScreenX(ly.badge.x + ly.badge.w / 2);

    for (const [elName, elCx] of [
      ['大圣诞树', treeScreenCx],
      ['单击热区', tapScreenCx],
      ['标题', titleScreenCx],
      ['副标题提示条', subScreenCx],
      ['配色指示标签', badgeScreenCx],
    ]) {
      const offsetRatio = Math.abs(elCx - screenW / 2) / screenW;
      assert.ok(
        offsetRatio <= 0.01,
        `[${tc.name}] Feed ${elName} 中心 x=${elCx.toFixed(2)} 相对屏宽/2(${screenW / 2}) 偏差 ${(offsetRatio * 100).toFixed(3)}% > 1%`,
      );
    }

    // 交互热区与文字右缘不越界，命中区不落入避让区且 >= 88x88
    assert.ok(ly.tapZone.x >= tc.box.left - 0.5 && ly.tapZone.x + ly.tapZone.w <= tc.box.right + 0.5, `[${tc.name}] 热区越界`);
    assert.ok(ly.badge.x >= tc.box.left - 0.5 && ly.badge.x + ly.badge.w <= tc.box.right + 0.5, `[${tc.name}] 配色标签越界`);
    assert.ok(ly.title.x + ly.title.w <= tc.box.right + 0.5, `[${tc.name}] 标题右缘越界`);
    for (const hit of ly.hitRects) {
      assert.ok(hit.rect.w >= MIN_HIT && hit.rect.h >= MIN_HIT, `[${tc.name}] ${hit.id} 命中区不足 88×88`);
      assert.ok(rectInsideBox(hit.rect, tc.box), `[${tc.name}] ${hit.id} 越出安全区`);
      const hitCss = {
        x: toScreenX(hit.rect.x),
        y: hit.rect.y * scale,
        w: hit.rect.w * scale,
        h: hit.rect.h * scale,
      };
      for (const av of tc.avoidAreasCss) {
        const avRect = { x: av.left, y: av.top, w: av.right - av.left, h: av.bottom - av.top };
        assert.equal(rectsOverlap(hitCss, avRect), false, `[${tc.name}] ${hit.id} 落入右侧避让区`);
      }
    }
    if (tc.expectWrappedSubTitle) {
      assert.equal(ly.subTitle.lines.length, 2, `[${tc.name}] 窄安全区下副标题应为两行居中`);
    }
  }
});

test('详情态（无宿主与模拟器左30/右44不对称安全区）树/To名字/祝福/提示条物理中轴偏差 ≤1% 且不入避让区', () => {
  const model = buildTreeModel({
    name: '闺蜜',
    blessing: GREETINGS[0].full,
    palette: 'custom-ff6b9d',
    font: 'longcang',
    seed: 'center-audit',
  });

  const detailCases = [
    {
      name: '无宿主 390×844 (PHONE)',
      screenW: 390,
      screenH: 844,
      box: PHONE,
      avoidAreas: [],
    },
    {
      name: '模拟器安全区 390×844 (左30 / 右44)',
      screenW: 390,
      screenH: 844,
      box: SIM,
      avoidAreas: [
        { left: 0, top: 0, right: 390, bottom: 108 },
        { left: 346, top: 108, right: 390, bottom: 824 },
        { left: 0, top: 824, right: 390, bottom: 844 },
      ],
    },
    {
      name: '带右侧互动控件列 390×844 (左16 / 右72)',
      screenW: 390,
      screenH: 844,
      box: { left: 32, top: 192, right: 636, bottom: 1560 },
      avoidAreas: [{ left: 318, top: 260, right: 390, bottom: 780 }],
    },
    {
      name: '宽右侧避让区 390×844 (左20 / 右84)',
      screenW: 390,
      screenH: 844,
      box: { left: 40, top: 224, right: 612, bottom: 1620 },
      avoidAreas: [{ left: 306, top: 112, right: 390, bottom: 810 }],
    },
    {
      name: '奇数屏宽 375×667 (左16 / 右44)',
      screenW: 375,
      screenH: 667,
      box: { left: 32, top: 128, right: 662, bottom: 1294, canvasWidth: 750 },
      avoidAreas: [{ left: 331, top: 64, right: 375, bottom: 647 }],
    },
  ];

  for (const tc of detailCases) {
    const designW = tc.screenW * 2;
    const screenCx = tc.screenW / 2;
    const treeLy = computeDetailLayout(tc.box, 'tree', { canvasWidth: designW });
    const envLy = computeDetailLayout(tc.box, 'envelope', { canvasWidth: designW });
    const formLy = computeDetailLayout(tc.box, 'select', { canvasWidth: designW });
    const { area } = treeLy;

    const cardLy = renderCardLayer(createCanvas(1, 1), model, area.w, area.h, 1);
    const treeScreenCx = area.x + (cardLy.treeBox.left + cardLy.treeBox.right) / 2;
    const textBoxScreenCx = area.x + (cardLy.textBox.left + cardLy.textBox.right) / 2;
    const recLine = cardLy.lines.find((l) => l.role === 'recipient');
    const blessLines = cardLy.lines.filter((l) => l.role === 'blessing');
    assert.ok(recLine && blessLines.length >= 1);

    const checks = [
      ['树主体', treeScreenCx],
      ['To 名字行', area.x + recLine.cx],
      ['文字总包围盒', textBoxScreenCx],
      ['分享提示条', area.x + treeLy.shareHint.cx],
      ['截屏提示条', area.x + treeLy.cleanHint.cx],
      ['保存按钮', area.x + treeLy.saveBtn.x + treeLy.saveBtn.w / 2],
      ['详情信封', envLy.area.x + envLy.envelope.x + envLy.envelope.w / 2],
      ['表单面板', formLy.area.x + formLy.panel.x + formLy.panel.w / 2],
      ...blessLines.map((b, idx) => [`祝福行${idx + 1}`, area.x + b.cx]),
    ];

    for (const [label, elCx] of checks) {
      const ratio = Math.abs(elCx - screenCx) / tc.screenW;
      assert.ok(
        ratio <= 0.01,
        `[${tc.name}] ${label} 中心 x=${elCx.toFixed(2)} 相对屏宽/2(${screenCx}) 偏差 ${(ratio * 100).toFixed(3)}% > 1%`,
      );
    }

    // 元素右缘不越出可用安全区右缘，所有命中区不落入 avoidAreas
    const maxSafeRightCss = tc.box.right / 2;
    assert.ok(area.x + cardLy.treeBox.right <= maxSafeRightCss + 0.5, `[${tc.name}] 树右缘越界`);
    assert.ok(area.x + cardLy.textBox.right <= maxSafeRightCss + 0.5, `[${tc.name}] 文字右缘越界`);
    for (const ly of [treeLy, envLy, formLy]) {
      for (const h of ly.hitRects) {
        assert.ok(rectInsideBox(h.rect, tc.box), `[${tc.name}] ${h.id} 超出安全区`);
        for (const av of tc.avoidAreas) {
          const avDesign = {
            x: av.left * 2,
            y: av.top * 2,
            w: (av.right - av.left) * 2,
            h: (av.bottom - av.top) * 2,
          };
          assert.equal(rectsOverlap(h.rect, avDesign), false, `[${tc.name}] ${h.id} 落入 avoidAreas`);
        }
      }
    }
  }
});

test('Feed 与详情页全屏背景铺满（四角像素非纯黑、非透明，不受安全区缩宽影响）', () => {
  function assertFourCornersFilled(canvas, label) {
    const data = pixels(canvas);
    const corners = [
      ['左上', 2, 2],
      ['右上', canvas.width - 3, 2],
      ['左下', 2, canvas.height - 3],
      ['右下', canvas.width - 3, canvas.height - 3],
    ];
    for (const [pos, x, y] of corners) {
      const idx = (y * canvas.width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      assert.equal(a, 255, `[${label}] ${pos}角(${x},${y}) 透明 alpha=${a}`);
      assert.ok(r + g + b > 0, `[${label}] ${pos}角(${x},${y}) 为纯黑 rgb(${r},${g},${b})`);
    }
  }

  selectName(DEFAULT_NAME_INDEX);
  selectPalette(0);
  selectGreeting(0);
  selectFont(0);

  // Feed 态在非对称安全区下背景铺满整屏
  for (const [label, box] of [['Feed-FALLBACK', FALLBACK_BOX], ['Feed-SIM', SIM]]) {
    const c = createCanvas(390, 844);
    const scene = createFeedScene();
    scene.mount(createTestHostApp(c, box));
    scene.update(0.016);
    scene.render(c.getContext('2d'));
    assertFourCornersFilled(c, label);
    scene.unmount();
  }

  // Detail 三态在无宿主与模拟器不对称安全区下背景均铺满整屏
  for (const [label, box] of [['Detail-PHONE', PHONE], ['Detail-SIM', SIM]]) {
    for (const phase of ['select', 'envelope', 'tree']) {
      const c = createCanvas(390, 844);
      const scene = createDetailScene();
      cardState.phase = phase;
      cardState.opening = false;
      cardState.openProgress = phase === 'tree' ? 1 : 0;
      scene.mount(createTestHostApp(c, box));
      scene.update(0.016);
      scene.render(c.getContext('2d'));
      assertFourCornersFilled(c, `${label}-${phase}`);
      scene.unmount();
    }
  }
});

test('Feed 首帧大圣诞树（无宿主、模拟器安全区与真机长屏）：树宽 ≥95%、中轴 ≤1%、树高 ≥65%、树底距屏底 ≤12%、胶囊与主按钮无交集 ≥8px、1s 内出画', () => {
  selectName(DEFAULT_NAME_INDEX);
  selectPalette(DEFAULT_PALETTE_INDEX);
  selectGreeting(0);
  selectFont(CARD_FONTS.findIndex((f) => f.id === 'serif'));

  const envs = [
    {
      name: '无宿主 390×844 (FALLBACK)',
      screenW: 390,
      screenH: 844,
      box: FALLBACK_BOX,
      avoidAreasCss: [{ left: 390 * 0.8, top: 0, right: 390, bottom: 844 }],
      // 按真机/模拟器底栏位置建模「进入详情」平台主按钮（80.0%–84.7% 屏高）
      primaryBtnCss: { x: 111, y: 844 * 0.80, w: 168, h: 40 },
    },
    {
      name: '无宿主 390×844 (全屏)',
      screenW: 390,
      screenH: 844,
      box: { left: 24, top: 180, right: W - 24, bottom: H - 180, canvasWidth: W },
      avoidAreasCss: [],
      primaryBtnCss: { x: 111, y: 844 * 0.80, w: 168, h: 40 },
    },
    {
      name: '模拟器安全区 390×761 (左12 / 右避让61)',
      screenW: 390,
      screenH: 761,
      box: (() => {
        const scale = Math.min(390 / W, 761 / H);
        const ox = (390 - W * scale) / 2;
        return {
          left: Math.max(0, (12 - ox) / scale),
          top: 116 / scale,
          right: Math.min(W, (329 - ox) / scale),
          bottom: 620 / scale,
          canvasWidth: W,
        };
      })(),
      avoidAreasCss: [{ left: 329, top: 356, right: 390, bottom: 658 }],
      // 模拟器实测平台「进入详情」按钮位置（y = 620.5..657.5 CSS px）
      primaryBtnCss: { x: 116, y: 620.5, w: 158, h: 37 },
    },
    {
      name: '真机长屏 390×859 (右互动列 65px / 主按钮悬停在 safeArea 内底缘)',
      screenW: 390,
      screenH: 859,
      box: (() => {
        const scale = Math.min(390 / W, 859 / H);
        const ox = (390 - W * scale) / 2;
        const oy = (859 - H * scale) / 2;
        return {
          left: Math.max(0, (12 - ox) / scale),
          top: (68 - oy) / scale,
          right: Math.min(W, (325 - ox) / scale),
          bottom: (750 - oy) / scale,
          canvasWidth: W,
        };
      })(),
      avoidAreasCss: [{ left: 325, top: 360, right: 390, bottom: 765 }],
      // 真机截图 douyin-feed-real-device.jpg 实测主按钮（80.0%–84.7% 屏高）
      primaryBtnCss: { x: 108, y: 859 * 0.80, w: 174, h: 40 },
    },
  ];

  for (const env of envs) {
    const scale = Math.min(env.screenW / W, env.screenH / H);
    const ox = (env.screenW - W * scale) / 2;
    const oy = (env.screenH - H * scale) / 2;
    const screenWidth = env.screenW / scale;
    const screenHeight = env.screenH / scale;
    const ly = computeFeedLayout(env.box, {
      canvasWidth: W,
      canvasHeight: H,
      screenWidth,
      screenHeight,
    });

    // 1. 树体包围盒宽 >= 95% 画布宽，水平中心偏差 <= 1%，树高 >= 65%，树底距屏底 <= 12%
    const screenTreeW = ly.tree.w * scale;
    const screenTreeH = ly.tree.h * scale;
    const screenWidthRatio = screenTreeW / env.screenW;
    const screenHeightRatio = screenTreeH / env.screenH;
    const screenTreeTop = oy + ly.tree.y * scale;
    const screenTreeBottom = oy + (ly.tree.y + ly.tree.h) * scale;
    const bottomGapRatio = (env.screenH - screenTreeBottom) / env.screenH;
    const screenTreeCx = ox + (ly.tree.x + ly.tree.w / 2) * scale;
    const centerOffsetRatio = Math.abs(screenTreeCx - env.screenW / 2) / env.screenW;

    assert.ok(screenWidthRatio >= 0.95, `[${env.name}] 画布像素树宽占比 ${(screenWidthRatio * 100).toFixed(2)}% < 95%`);
    assert.ok(centerOffsetRatio <= 0.01, `[${env.name}] 树水平中心偏差 ${(centerOffsetRatio * 100).toFixed(3)}% > 1%`);
    assert.ok(screenHeightRatio >= 0.65, `[${env.name}] 树高占屏 ${(screenHeightRatio * 100).toFixed(2)}% < 65%`);
    assert.ok(bottomGapRatio <= 0.12 && bottomGapRatio >= 0, `[${env.name}] 树底距屏底 ${(bottomGapRatio * 100).toFixed(2)}% > 12%`);
    assert.ok(screenTreeTop > 0, `[${env.name}] 树顶越出屏幕上沿: ${screenTreeTop}`);

    // 2. 胶囊与平台「进入详情」主按钮无交集且间距 >= 8 CSS px（含下方 6 色点）
    const badgeCss = {
      x: ox + ly.badge.x * scale,
      y: oy + ly.badge.y * scale,
      w: ly.badge.w * scale,
      h: ly.badge.h * scale,
    };
    const controlsClusterCss = {
      x: badgeCss.x,
      y: badgeCss.y,
      w: badgeCss.w,
      h: oy + ly.dotsBottom * scale - badgeCss.y,
    };
    assert.equal(
      rectsOverlap(badgeCss, env.primaryBtnCss),
      false,
      `[${env.name}] 配色胶囊与平台主按钮重叠: ${JSON.stringify({ badgeCss, primaryBtnCss: env.primaryBtnCss })}`
    );
    assert.equal(
      rectsOverlap(controlsClusterCss, env.primaryBtnCss),
      false,
      `[${env.name}] 配色胶囊+色点组与平台主按钮重叠`
    );
    const badgeGapCss = env.primaryBtnCss.y - (badgeCss.y + badgeCss.h);
    const dotsGapCss = env.primaryBtnCss.y - (controlsClusterCss.y + controlsClusterCss.h);
    assert.ok(badgeGapCss >= 8, `[${env.name}] 胶囊与主按钮间距 ${badgeGapCss.toFixed(2)}px < 8px`);
    assert.ok(dotsGapCss >= 8, `[${env.name}] 色点底缘与主按钮间距 ${dotsGapCss.toFixed(2)}px < 8px`);

    // 3. 命中区 >= 88×88 且不进入 avoidAreas
    for (const hit of ly.hitRects) {
      assert.ok(hit.rect.w >= MIN_HIT && hit.rect.h >= MIN_HIT, `[${env.name}] ${hit.id} 命中区不足 88×88`);
      assert.ok(rectInsideBox(hit.rect, env.box), `[${env.name}] ${hit.id} 越出安全区`);
      const hitCss = {
        x: ox + hit.rect.x * scale,
        y: oy + hit.rect.y * scale,
        w: hit.rect.w * scale,
        h: hit.rect.h * scale,
      };
      for (const av of env.avoidAreasCss) {
        const avRect = { x: av.left, y: av.top, w: av.right - av.left, h: av.bottom - av.top };
        assert.equal(rectsOverlap(hitCss, avRect), false, `[${env.name}] ${hit.id} 落入避让区`);
      }
    }

    // 4. 实际调用 shared/tree-renderer.js renderTreeCanvas 渲染透明树层并验证出画耗时 < 1s
    const c = createCanvas(env.screenW, env.screenH);
    const app = createTestHostApp(c, env.box);
    const scene = createFeedScene();
    scene.mount(app);
    const t0 = performance.now();
    scene.update(0.016);
    scene.render(c.getContext('2d'));
    const renderMs = performance.now() - t0;
    assert.ok(renderMs < 1000, `[${env.name}] Feed 首屏渲染耗时 ${renderMs.toFixed(1)}ms >= 1000ms`);
    assert.ok(stats(c).nonEmptyRatio > 0.25, `[${env.name}] Feed 首屏画面过空`);
    scene.unmount();
  }

  // 校验透明树层实渲染像素包围盒宽占比 >= 80% 且水平中心偏差 <= 1%
  const treeCanvas = createCanvas(FEED_TREE_STAGE.width, FEED_TREE_STAGE.height);
  const baked = bakeFeedTree(treeCanvas, cardData.getCurrentTreeSpec(), FEED_TREE_STAGE.width, FEED_TREE_STAGE.height);
  const data = pixels(treeCanvas);
  let minX = treeCanvas.width;
  let maxX = 0;
  for (let y = 0; y < treeCanvas.height; y++) {
    for (let x = 0; x < treeCanvas.width; x++) {
      if (data[(y * treeCanvas.width + x) * 4 + 3] > 6) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  const actualPixRatio = (maxX - minX + 1) / treeCanvas.width;
  const actualCxOffset = Math.abs((minX + maxX) / 2 - treeCanvas.width / 2) / treeCanvas.width;
  assert.ok(baked.layout.treeWidthRatio >= 0.80, `renderTreeCanvas treeWidthRatio=${baked.layout.treeWidthRatio} < 0.80`);
  assert.ok(actualPixRatio >= 0.80, `实渲染树体像素宽占比 ${(actualPixRatio * 100).toFixed(2)}% < 80%`);
  assert.ok(actualCxOffset <= 0.01, `实渲染树体像素中心偏差 ${(actualCxOffset * 100).toFixed(3)}% > 1%`);
});

test('Feed 默认配色为香槟鎏金（champagne），点按后可在 6 套预设间切换且像素 hash 变化', () => {
  assert.equal(DEFAULT_PALETTE_ID, 'champagne', '默认调色板 id 必须为 champagne');
  assert.equal(PALETTES[DEFAULT_PALETTE_INDEX].id, 'champagne');
  assert.equal(PALETTES[DEFAULT_PALETTE_INDEX].name, '香槟鎏金');

  // 确认 card-data.js 源码默认初始化为 DEFAULT_PALETTE_INDEX (香槟鎏金)
  const cardDataSrc = fs.readFileSync(path.join(DOUYIN_DIR, 'card-data.js'), 'utf8');
  assert.match(cardDataSrc, /DEFAULT_PALETTE_ID\s*=\s*['"]champagne['"]/);
  assert.match(cardDataSrc, /paletteIndex:\s*DEFAULT_PALETTE_INDEX/);

  selectName(DEFAULT_NAME_INDEX);
  selectPalette(DEFAULT_PALETTE_INDEX);
  assert.equal(getSelection().palette.id, 'champagne', 'Feed 初始配色必须为 champagne（香槟鎏金）');

  const c = createCanvas(390, 844);
  const app = createTestHostApp(c, FALLBACK_BOX);
  const scene = createFeedScene();
  scene.mount(app);
  scene.update(0.016);
  scene.render(c.getContext('2d'));
  const defaultHash = hash(c);

  const ly = scene.layout();
  const tapPt = { x: ly.tapZone.x + ly.tapZone.w / 2, y: ly.tapZone.y + ly.tapZone.h / 2 };

  // 点按切换至下一配色，校验 palette.id 与像素 hash 均发生变化
  const seenIds = [getSelection().palette.id];
  const seenHashes = [defaultHash];
  for (let i = 0; i < PALETTES.length; i++) {
    const ts = 500 + i * 300;
    scene.onPointer('pointerdown', tapPt, { pointerId: i + 1, clientX: 195, clientY: 420, timeStamp: ts });
    scene.onPointer('pointerup', tapPt, { pointerId: i + 1, clientX: 196, clientY: 421, timeStamp: ts + 60 });
    scene.render(c.getContext('2d'));
    seenIds.push(getSelection().palette.id);
    seenHashes.push(hash(c));
  }
  assert.equal(seenIds[0], 'champagne');
  assert.notEqual(seenIds[1], 'champagne', '点按一次后应离开默认香槟鎏金配色');
  assert.notEqual(seenHashes[1], defaultHash, '点按换色后画布像素 hash 必须变化');
  assert.equal(new Set(seenIds.slice(0, PALETTES.length)).size, PALETTES.length, '连续点按应遍历全部 6 套预设');
  assert.equal(seenIds[PALETTES.length], 'champagne', '循环一轮后应回到香槟鎏金');
  assert.ok(new Set(seenHashes.slice(0, PALETTES.length)).size === PALETTES.length, '6 套配色像素 hash 应互异');
  scene.unmount();
});

test('Feed 顶部文案与详情页一致：包含两句主标题与完整副标题，副标题最多两行，且不以信封为主视觉', () => {
  assert.deepEqual(FEED_TITLE_LINES, ['把一棵发光的圣诞树', '藏进信封送给 TA']);
  assert.equal(FEED_SUBTITLE_TEXT, '无需画画，点选名字与祝福，生成一棵独一无二的星光圣诞树');

  // 确认详情页头部文案一致
  const detailPaintSrc = fs.readFileSync(path.join(DOUYIN_DIR, 'detail-paint.js'), 'utf8');
  assert.ok(detailPaintSrc.includes('把一棵发光的圣诞树'));
  assert.ok(detailPaintSrc.includes('藏进信封送给 TA'));
  assert.ok(detailPaintSrc.includes('无需画画，点选名字与祝福，生成一棵独一无二的星光'));

  // 确认 Feed 场景不再使用 showEnvelope 作为主视觉
  const feedSrc = fs.readFileSync(path.join(DOUYIN_DIR, 'scenes', 'feed.js'), 'utf8');
  assert.equal(feedSrc.includes('showEnvelope'), false, 'Feed 不应再将信封作为主视觉渲染');

  const c = createCanvas(390, 844);
  const ctx = c.getContext('2d');
  const painted = [];
  const origFillText = ctx.fillText.bind(ctx);
  ctx.fillText = (str, ...rest) => {
    painted.push(String(str));
    return origFillText(str, ...rest);
  };

  const scene = createFeedScene();
  scene.mount(createTestHostApp(c, FALLBACK_BOX));
  scene.update(0.016);
  scene.render(ctx);

  assert.ok(painted.includes('把一棵发光的圣诞树'), 'Feed 渲染文本必须包含主标题第一行');
  assert.ok(painted.includes('藏进信封送给 TA'), 'Feed 渲染文本必须包含主标题第二行');
  const ly = scene.layout();
  assert.ok(ly.subTitle.lines.length >= 1 && ly.subTitle.lines.length <= 2, '副标题最多两行');
  assert.equal(ly.subTitle.lines.join(''), FEED_SUBTITLE_TEXT, '副标题拼合后必须与详情页完整一致');
  for (const line of ly.subTitle.lines) {
    assert.ok(painted.includes(line), `Feed 渲染文本必须包含副标题行: ${line}`);
  }
  assert.equal(painted.some((t) => t.includes('随机圣诞树贺卡') || t.includes('点信封切换配色')), false, 'Feed 不应残留旧版文案');
  scene.unmount();
});

test('Feed 始终为独立单击命中（无拖动/长按回调），热区 ≥88×88 且绝不进入 avoidAreas', () => {
  selectPalette(DEFAULT_PALETTE_INDEX);
  const screenW = 390;
  const screenH = 761;
  const scale = Math.min(screenW / W, screenH / H);
  const ox = (screenW - W * scale) / 2;
  const toDesignX = (cssX) => (cssX - ox) / scale;
  const toScreenX = (designX) => ox + designX * scale;

  const avoidRight = { left: 329, top: 280, right: 390, bottom: 720 };
  const simFeedBox = {
    left: Math.max(0, toDesignX(12)),
    top: 196,
    right: Math.min(W, toDesignX(avoidRight.left)),
    bottom: 1170,
    canvasWidth: W,
  };

  const c = createCanvas(screenW, screenH);
  const scene = createFeedScene();
  assert.equal('scrollBy' in scene, false, 'Feed 场景不应提供拖动/滚动回调 scrollBy');
  scene.mount(createTestHostApp(c, simFeedBox));
  const ly = scene.layout();

  // 热区校验：>= 88×88 且严格不进入 avoidAreas
  assert.equal(ly.hitRects.length, 1);
  const hit = ly.hitRects[0].rect;
  assert.ok(hit.w >= MIN_HIT && hit.h >= MIN_HIT);
  assert.ok(rectInsideBox(hit, simFeedBox));
  const hitCss = { x: toScreenX(hit.x), y: hit.y * scale, w: hit.w * scale, h: hit.h * scale };
  const avCss = { x: avoidRight.left, y: avoidRight.top, w: avoidRight.right - avoidRight.left, h: avoidRight.bottom - avoidRight.top };
  assert.equal(rectsOverlap(hitCss, avCss), false, 'Feed 命中区不得进入右侧互动控件 avoidAreas');

  const center = { x: hit.x + hit.w / 2, y: hit.y + hit.h / 2 };
  const palStart = cardState.paletteIndex;

  // 1. 拖动不触发切换
  scene.onPointer('pointerdown', center, { pointerId: 11, clientX: 195, clientY: 380, timeStamp: 100 });
  scene.onPointer('pointermove', center, { pointerId: 11, clientX: 195, clientY: 450, timeStamp: 160 });
  scene.onPointer('pointerup', center, { pointerId: 11, clientX: 195, clientY: 450, timeStamp: 220 });
  assert.equal(cardState.paletteIndex, palStart, 'Feed 拖动不得触发配色切换');

  // 2. 长按超时不触发切换
  scene.onPointer('pointerdown', center, { pointerId: 12, clientX: 195, clientY: 380, timeStamp: 500 });
  scene.onPointer('pointerup', center, { pointerId: 12, clientX: 195, clientY: 380, timeStamp: 1400 });
  assert.equal(cardState.paletteIndex, palStart, 'Feed 长按不得触发配色切换');

  // 3. 点击右侧避让区不触发切换
  const inAvoid = { x: toDesignX(355), y: center.y };
  scene.onPointer('pointerdown', inAvoid, { pointerId: 13, clientX: 355, clientY: 380, timeStamp: 2000 });
  scene.onPointer('pointerup', inAvoid, { pointerId: 13, clientX: 355, clientY: 380, timeStamp: 2060 });
  assert.equal(cardState.paletteIndex, palStart, '点击右侧避让区不得触发切换');

  // 4. 安全区内独立单击（点树/点空白）正常切换配色
  const blankInSafe = { x: hit.x + 20, y: hit.y + 30 };
  scene.onPointer('pointerdown', blankInSafe, { pointerId: 14, clientX: 120, clientY: 280, timeStamp: 2300 });
  scene.onPointer('pointerup', blankInSafe, { pointerId: 14, clientX: 121, clientY: 281, timeStamp: 2360 });
  assert.equal(cardState.paletteIndex, (palStart + 1) % PALETTES.length, '安全区内独立单击应正常切换配色');
  scene.unmount();
});
