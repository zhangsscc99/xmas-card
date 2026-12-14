import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NAMES,
  PALETTES,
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
  buildTreeSpec,
  selectName,
  selectPalette,
  setCustomColorHsl,
  setCustomColorHex,
  toggleCustomColorOpen,
  getCustomHex,
  selectGreeting,
  selectGreetingGroup,
  nextGreetingPage,
  prevGreetingPage,
  pickRandomGreeting,
  selectFont,
  setActiveTab,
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
  EN_PARTNER_FONTS,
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
} from '../palettes.js';
import {
  clampBlessing,
  splitBlessingLines,
  boxesOverlap,
  scanTreeTopContour,
  measureTreePixelsInBox,
  computeTreeSceneLayout,
  drawHorizontalTextOnCanvas,
} from '../card-layout.js';
import { rectsOverlap, rectInsideBox } from '../ui-kit.js';
import { drawNightSky, drawChristmasTree, drawEnvelope } from '../tree-renderer.js';
import { createScene as createFeedScene, computeFeedLayout } from '../scenes/feed.js';
import { createScene as createDetailScene, computeDetailLayout } from '../scenes/detail.js';
import { resolveSceneForLifecycle } from '../url-entry.js';
import { createMockCanvas } from './mock-canvas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOUYIN_DIR = path.resolve(__dirname, '..');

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
  box = FALLBACK_BOX,
  blessingOverride = null,
  nameOverride = null,
}) {
  const canvas = createMockCanvas(180, 390);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  const applyTransform = (target) => target.setTransform(scale, 0, 0, scale, ox, oy);

  const spec = buildTreeSpec(nameId, paletteId, greetingId);
  const layout = computeTreeSceneLayout({
    W,
    H,
    box,
    name: nameOverride !== null ? nameOverride : spec.name.label,
    blessing: blessingOverride !== null ? blessingOverride : spec.greeting.full,
    fontId,
  });

  drawNightSky(ctx, canvas, applyTransform, W, H, spec.palette, spec.skyStars, 1.25, H * 0.44);
  drawChristmasTree(ctx, 'sans-serif', layout.treeLayout, spec, 1.25, { reveal: 1 });
  drawHorizontalTextOnCanvas(ctx, layout, fontId, spec.palette);

  return {
    seed: spec.seed,
    spec,
    layout,
    hash: canvas.getPixelHash(),
    stats: canvas.getStats(),
    canvas,
  };
}

function sampleAvgRgb(canvas, designX, designY, radiusPx) {
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  const cx = Math.round(designX * scale + ox);
  const cy = Math.round(designY * scale + oy);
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
  assert.ok(NAMES.length >= 6 && NAMES.length <= 8, '名字预设数量应在 6-8 之间');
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
  const allFontSpecs = [UI_FONT_SPEC, ...HANDWRITE_FONTS, ...EN_PARTNER_FONTS];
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

  // 校验界面 UI 文案与 42 句全部字符在 NotoSansSC-Subset.ttf 中 100% 覆盖（零方框）
  const uiCmap = cmapById.get(UI_FONT_SPEC.id);
  const runtimeFiles = [
    'card-data.js',
    'card-layout.js',
    'fonts.js',
    'main.js',
    'palettes.js',
    'tree-renderer.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
    path.join('detail', 'assets', 'card-config.json'),
  ];
  const missingUi = new Set();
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
  assert.deepEqual([...missingUi], [], `NotoSansSC-Subset.ttf 缺少界面字符: ${[...missingUi].join('')}`);

  // 校验 32 句中文祝福 + 6 名字 + 3 手写字体名在 3 款中文手写 TTF 中 100% 覆盖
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
    'card-layout.js',
    'fonts.js',
    'main.js',
    'palettes.js',
    'tree-renderer.js',
    'ui-kit.js',
    path.join('scenes', 'feed.js'),
    path.join('scenes', 'detail.js'),
  ];
  const hits = [];
  for (const rel of runtimeFiles) {
    const content = fs.readFileSync(path.join(DOUYIN_DIR, rel), 'utf8');
    if (/vertical-layout|columnOrder|COLUMN_ORDER|toggleColumnOrder|setColumnOrder|竖排列序/i.test(content)) {
      hits.push(rel);
    }
  }
  assert.deepEqual(hits, [], `仍存在竖排/列序残留: ${hits.join(', ')}`);

  // 导出快照不含 columnOrder，且兼容读取含旧 columnOrder/旧 greetingId 的云档
  const snap = exportProgressSnapshot();
  assert.equal('columnOrder' in snap, false, '云档导出快照不应包含 columnOrder');
  resetToSelect();
  cardState.generatedCount = 0;
  restoreProgressSnapshot({
    generatedCount: 3,
    nameId: 'linxi',
    paletteId: 'aurora_cyan',
    greetingId: 'peace',
    fontId: 'yozai',
    columnOrder: 'ltr',
  });
  const sel = getSelection();
  assert.equal(sel.name.id, 'linxi');
  assert.equal(sel.palette.id, 'aurora_cyan');
  assert.equal(sel.greeting.id, 'zh_concise_1');
  assert.equal(sel.font.id, 'yozai');
});

test('横排文字包围盒内树像素 = 0（画布像素扫描断言）& 原比例居中大树 (>=92%) & 安全区零越界', () => {
  // 超长 40 字安全截断至 16 字
  const over40 = '星夜长明，愿你在2026漫长冬夜里被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途！';
  const clamped = clampBlessing(over40);
  assert.equal(clamped.truncated, true);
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
        const treeCanvas = createMockCanvas(360, 780);
        const tCtx = treeCanvas.getContext('2d');
        const scale = Math.min(treeCanvas.width / W, treeCanvas.height / H);
        const ox = (treeCanvas.width - W * scale) / 2;
        const oy = (treeCanvas.height - H * scale) / 2;

        const spec = buildTreeSpec(NAMES[0].id, PALETTES[0].id, GREETINGS[0].id);
        const preLayout = computeTreeSceneLayout({
          W,
          H,
          box,
          name: '小满',
          blessing,
          fontId: fontSpec.id,
        });

        tCtx.setTransform(scale, 0, 0, scale, ox, oy);
        drawChristmasTree(tCtx, 'sans-serif', preLayout.treeLayout, spec, 1.25, { reveal: 1 });

        const topContour = scanTreeTopContour(tCtx, W, H);
        const ly = computeTreeSceneLayout({
          W,
          H,
          box,
          name: '小满',
          blessing,
          fontId: fontSpec.id,
          treeTopContour: topContour,
        });

        // 1. 树占比 >= 92% 且严格居中（偏差 <= 1%）
        assert.equal(ly.orientation, 'horizontal');
        assert.ok(ly.treeWidthRatio >= 0.92, `[${label}] 树宽占比 ${ly.treeWidthRatio} < 0.92`);
        assert.ok(ly.treeCenterOffsetRatio <= 0.01, `[${label}] 树水平居中偏移过大: ${ly.treeCenterOffsetRatio}`);
        assert.ok(ly.treeBox.bottom <= ly.editBtn.y, `[${label}] 树底压住底部按钮`);
        assert.ok(ly.renderedBlessingLength <= MAX_BLESSING_CHARS);

        // 2. 横排文字顺序：收件人在祝福语上方，且整体严格位于安全区内
        const recLine = ly.lines.find((l) => l.role === 'recipient');
        const blessLine0 = ly.lines.find((l) => l.role === 'blessing');
        assert.ok(recLine && blessLine0, '应同时存在收件人与祝福语横排行');
        assert.ok(recLine.y + recLine.height <= blessLine0.y + 0.5, '横排版式中收件人应在祝福语上方');
        assert.ok(ly.textBox.left >= box.left, `[${label}] 文字越出安全区左边`);
        assert.ok(ly.textBox.right <= box.right, `[${label}] 文字越出安全区右边`);
        assert.ok(ly.textBox.top >= box.top + 24, `[${label}] 文字越出安全区顶边`);
        assert.ok(ly.textBox.bottom <= ly.editBtn.y - 8, `[${label}] 文字压到底部按钮`);

        // 3. 三大禁区零重叠
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.topper), false, `[${label}] 文字遮挡树顶星`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.trunkAxis), false, `[${label}] 文字遮挡树干中轴`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.giftBase), false, `[${label}] 文字遮挡底座礼盒`);

        // 4. 画布像素扫描核心硬断言：文字包围盒内树体像素数 === 0
        const pixelAudit = measureTreePixelsInBox(tCtx, ly.textBox, W, H, topContour);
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
          pixelAudit.minClearanceGapDesign !== null && pixelAudit.minClearanceGapDesign > 0,
          `[${label}] 文字底边与树顶轮廓净距应 > 0，实测 ${pixelAudit.minClearanceGapDesign}`
        );
      }
    }
  }
});

test('英文祝福语必须命中 dy.loadFont 加载的英文手写搭档字体（Caveat / Kalam / Sacramento）', async () => {
  const prevDy = globalThis.dy;
  const loadedPaths = [];
  const mockFamilyByPath = {
    'fonts/NotoSansSC-Subset.ttf': 'DyHostUiSans',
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
        const ly = computeTreeSceneLayout({
          W,
          H,
          box: FALLBACK_BOX,
          name: '小满',
          blessing: eg.full,
          fontId: fontSpec.id,
        });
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
        drawHorizontalTextOnCanvas(spyCtx, ly, fontSpec.id, PALETTES[0]);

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

test('定制颜色内联三段式（开→调色→关保色→再开保色）与无弹层交互', () => {
  resetToSelect();
  selectPalette(0);
  setActiveTab(1);
  cardState.customColorOpen = false;

  const canvas = createMockCanvas(180, 390);
  const app = createTestHostApp(canvas, FALLBACK_BOX);
  const detailScene = createDetailScene();
  detailScene.mount(app);

  // 1. 初始未展开：点击「定制颜色」内联展开
  const lyClosed = computeDetailLayout(FALLBACK_BOX, 'select', 1, { customColorOpen: false });
  assert.equal(lyClosed.sliders, null);
  const btnCenter = {
    x: lyClosed.customColorBtn.x + lyClosed.customColorBtn.w / 2,
    y: lyClosed.customColorBtn.y + lyClosed.customColorBtn.h / 2,
  };
  detailScene.onPointer('pointerdown', btnCenter, { pointerId: 1 });
  detailScene.onPointer('pointerup', btnCenter, { pointerId: 1 });
  assert.equal(cardState.customColorOpen, true);
  assert.equal(cardState.useCustomColor, true);

  // 2. 拖动 H/S/L 滑条实时更新 HEX
  const lyOpen = computeDetailLayout(FALLBACK_BOX, 'select', 1, { customColorOpen: true });
  assert.equal(lyOpen.sliders.length, 3);
  const hexBeforeDrag = getCustomHex();
  const [hSlider, sSlider, lSlider] = lyOpen.sliders;
  detailScene.onPointer('pointerdown', { x: hSlider.track.x + hSlider.track.w * 0.55, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });
  detailScene.onPointer('pointermove', { x: hSlider.track.x + hSlider.track.w * 0.62, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });
  detailScene.onPointer('pointerup', { x: hSlider.track.x + hSlider.track.w * 0.62, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });
  detailScene.onPointer('pointerdown', { x: sSlider.track.x + sSlider.track.w * 0.85, y: sSlider.y + sSlider.h / 2 }, { pointerId: 3 });
  detailScene.onPointer('pointerup', { x: sSlider.track.x + sSlider.track.w * 0.85, y: sSlider.y + sSlider.h / 2 }, { pointerId: 3 });
  detailScene.onPointer('pointerdown', { x: lSlider.track.x + lSlider.track.w * 0.52, y: lSlider.y + lSlider.h / 2 }, { pointerId: 4 });
  detailScene.onPointer('pointerup', { x: lSlider.track.x + lSlider.track.w * 0.52, y: lSlider.y + lSlider.h / 2 }, { pointerId: 4 });

  const tunedHex = getCustomHex();
  assert.notEqual(tunedHex, hexBeforeDrag);
  assert.match(tunedHex, /^#[0-9a-f]{6}$/);

  // 3. 再次点击收起，保留颜色与 HEX
  const openBtnCenter = {
    x: lyOpen.customColorBtn.x + lyOpen.customColorBtn.w / 2,
    y: lyOpen.customColorBtn.y + lyOpen.customColorBtn.h / 2,
  };
  detailScene.onPointer('pointerdown', openBtnCenter, { pointerId: 5 });
  detailScene.onPointer('pointerup', openBtnCenter, { pointerId: 5 });
  assert.equal(cardState.customColorOpen, false);
  assert.equal(cardState.useCustomColor, true);
  assert.equal(getCustomHex(), tunedHex);

  // 4. 第三次点击重新展开，上次颜色仍在
  detailScene.onPointer('pointerdown', btnCenter, { pointerId: 6 });
  detailScene.onPointer('pointerup', btnCenter, { pointerId: 6 });
  assert.equal(cardState.customColorOpen, true);
  assert.equal(getCustomHex(), tunedHex);

  toggleCustomColorOpen(false);
  detailScene.unmount();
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
    const skyMidRgb = hexToRgb(pal.sky[2]);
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
    const canvas = createMockCanvas(180, 390);
    const ctx = canvas.getContext('2d');
    const scale = Math.min(canvas.width / W, canvas.height / H);
    const ox = (canvas.width - W * scale) / 2;
    const oy = (canvas.height - H * scale) / 2;
    const applyTransform = (target) => target.setTransform(scale, 0, 0, scale, ox, oy);
    const spec = buildTreeSpec(NAMES[0].id, pal.id, GREETINGS[3].id);
    const layout = computeTreeSceneLayout({
      W,
      H,
      box: FALLBACK_BOX,
      name: spec.name.label,
      blessing: spec.greeting.full,
      fontId: HANDWRITE_FONTS[0].id,
    });

    drawNightSky(ctx, canvas, applyTransform, W, H, pal, spec.skyStars, 1.25, H * 0.44);
    drawChristmasTree(ctx, 'sans-serif', layout.treeLayout, spec, 1.25, { reveal: 1 });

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
  resetToSelect();
  setActiveTab(2);
  selectGreeting(0);

  const canvas = createMockCanvas(180, 390);
  const app = createTestHostApp(canvas, FALLBACK_BOX);
  const detailScene = createDetailScene();
  detailScene.mount(app);

  // 遍历 5 个分组与各自全部页，验证通过真实点击可达全部 42 句
  const reached = new Set();
  for (const grp of BLESSING_GROUPS) {
    const ly0 = computeDetailLayout(FALLBACK_BOX, 'select', 2, {
      greetingGroup: cardState.greetingGroup,
      greetingPage: cardState.greetingPage,
    });
    const grpBtn = ly0.groupButtons.find((b) => b.groupId === grp.id);
    assert.ok(grpBtn);
    detailScene.onPointer('pointerdown', { x: grpBtn.x + grpBtn.w / 2, y: grpBtn.y + grpBtn.h / 2 }, { pointerId: 1 });
    assert.equal(cardState.greetingGroup, grp.id);
    assert.equal(cardState.greetingPage, 0);

    const pages = getGroupPageCount(grp.id);
    for (let p = 0; p < pages; p++) {
      const lyP = computeDetailLayout(FALLBACK_BOX, 'select', 2, {
        greetingGroup: cardState.greetingGroup,
        greetingPage: cardState.greetingPage,
      });
      assert.ok(lyP.greetingItems.length >= 1 && lyP.greetingItems.length <= GREETING_PAGE_SIZE);
      for (const itemRect of lyP.greetingItems) {
        detailScene.onPointer('pointerdown', { x: itemRect.x + itemRect.w / 2, y: itemRect.y + itemRect.h / 2 }, { pointerId: 2 });
        reached.add(getSelection().greeting.id);
      }
      if (p < pages - 1) {
        const nextBtn = lyP.greetingPager.nextBtn;
        detailScene.onPointer('pointerdown', { x: nextBtn.x + nextBtn.w / 2, y: nextBtn.y + nextBtn.h / 2 }, { pointerId: 3 });
      }
    }
  }
  assert.equal(reached.size, 42, `分组点选应覆盖全部 42 句，实测 ${reached.size}`);

  // 上一页 & 随机一句交互
  const lyNow = computeDetailLayout(FALLBACK_BOX, 'select', 2, {
    greetingGroup: cardState.greetingGroup,
    greetingPage: cardState.greetingPage,
  });
  const beforeIdx = cardState.greetingIndex;
  detailScene.onPointer('pointerdown', {
    x: lyNow.greetingPager.randBtn.x + lyNow.greetingPager.randBtn.w / 2,
    y: lyNow.greetingPager.randBtn.y + lyNow.greetingPager.randBtn.h / 2,
  }, { pointerId: 4 });
  assert.notEqual(cardState.greetingIndex, beforeIdx, '点「随机一句」应切换到不同祝福语');

  prevGreetingPage();
  nextGreetingPage();
  pickRandomGreeting(() => 0.5);
  detailScene.unmount();
});

test('蝴蝶结丝带信封随配色变化、参与开封动画及状态机复位断言（含合上信封）', () => {
  const envRect = { x: 140, y: 520, w: 440, h: 286 };
  const renderEnv = (paletteId, openProgress) => {
    const c = createMockCanvas(180, 390);
    const ctx = c.getContext('2d');
    const scale = Math.min(c.width / W, c.height / H);
    const ox = (c.width - W * scale) / 2;
    const oy = (c.height - H * scale) / 2;
    const applyTransform = (target) => target.setTransform(scale, 0, 0, scale, ox, oy);
    const spec = buildTreeSpec(NAMES[0].id, paletteId, GREETINGS[0].id);
    drawNightSky(ctx, c, applyTransform, W, H, spec.palette, spec.skyStars, 1.0, H * 0.44);
    drawEnvelope(ctx, 'sans-serif', envRect, {
      name: spec.name,
      palette: spec.palette,
      font: HANDWRITE_FONTS[0],
    }, 1.0, { openProgress });
    return c.getPixelHash();
  };

  const closedPink = renderEnv(PALETTES[0].id, 0);
  const closedCyan = renderEnv(PALETTES[1].id, 0);
  const untyingPink = renderEnv(PALETTES[0].id, 0.25);
  const openingPink = renderEnv(PALETTES[0].id, 0.60);
  assert.notEqual(closedPink, closedCyan);
  assert.equal(new Set([closedPink, untyingPink, openingPink]).size, 3);

  // 状态机闭环：select -> envelope -> opening -> tree -> closeEnvelope -> envelope -> resetToSelect -> regenerateCard
  selectName(2);
  setCustomColorHex('#28d8a2');
  selectGreeting(3); // Merry Christmas!
  selectFont(1); // 悠哉手写 + Kalam
  const spec = generateCard();
  assert.equal(cardState.phase, 'envelope');
  assert.equal(spec.seed, deriveSeed(NAMES[2].id, 'custom-28d8a2', GREETINGS[3].id));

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
  assert.equal(cardState.activeTab, 0);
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

  const feedCanvas = createMockCanvas(180, 390);
  const feedApp = createTestHostApp(feedCanvas, FALLBACK_BOX);
  const feedScene = createFeedScene();
  feedScene.mount(feedApp);
  feedScene.update(0.016);
  feedScene.render(feedCanvas.getContext('2d'));
  const feedStats = feedCanvas.getStats();
  const feedHashBefore = feedCanvas.getPixelHash();
  assert.ok(feedStats.nonEmptyRatio > 0.15);
  assert.ok(feedStats.uniqueQuantizedColors >= 6);

  // Feed 拖动不触发切换
  const ly = computeFeedLayout(FALLBACK_BOX);
  const envCenter = { x: ly.envelope.x + ly.envelope.w / 2, y: ly.envelope.y + ly.envelope.h / 2 };
  const palBefore = cardState.paletteIndex;
  feedScene.onPointer('pointerdown', envCenter, { pointerId: 1, clientX: 200, clientY: 400, timeStamp: 100 });
  feedScene.onPointer('pointermove', envCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 140 });
  feedScene.onPointer('pointerup', envCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 180 });
  assert.equal(cardState.paletteIndex, palBefore);

  // Feed 独立单击切换配色
  feedScene.onPointer('pointerdown', envCenter, { pointerId: 2, clientX: 200, clientY: 400, timeStamp: 300 });
  feedScene.onPointer('pointerup', envCenter, { pointerId: 2, clientX: 202, clientY: 401, timeStamp: 350 });
  assert.equal(cardState.paletteIndex, (palBefore + 1) % PALETTES.length);
  feedScene.render(feedCanvas.getContext('2d'));
  assert.notEqual(feedCanvas.getPixelHash(), feedHashBefore);
  feedScene.unmount();

  // Detail 三阶段画面均非空且互异
  const detailScene = createDetailScene();
  const phaseHashes = {};
  for (const phase of ['select', 'envelope', 'tree']) {
    const c = createMockCanvas(180, 390);
    const app = createTestHostApp(c, FALLBACK_BOX);
    cardState.phase = phase;
    cardState.opening = false;
    cardState.openProgress = phase === 'tree' ? 1 : 0;
    detailScene.mount(app);
    detailScene.update(0.016);
    detailScene.render(c.getContext('2d'));
    assert.ok(c.getStats().nonEmptyRatio > 0.15);
    phaseHashes[phase] = c.getPixelHash();
    detailScene.unmount();
  }
  assert.equal(new Set(Object.values(phaseHashes)).size, 3);
});

test('全部命中区 >= 88×88、互不重叠且严格位于安全区内（覆盖 4 套安全区、全部 5 祝福分组与分页、定制色展开态）', () => {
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

    const states = [
      { label: 'select/tab0', phase: 'select', tab: 0, opts: {} },
      { label: 'select/tab1-closed', phase: 'select', tab: 1, opts: { customColorOpen: false } },
      { label: 'select/tab1-open', phase: 'select', tab: 1, opts: { customColorOpen: true } },
      { label: 'select/tab3', phase: 'select', tab: 3, opts: {} },
      { label: 'envelope', phase: 'envelope', tab: 0, opts: {} },
      { label: 'tree', phase: 'tree', tab: 0, opts: {} },
    ];
    for (const grp of BLESSING_GROUPS) {
      const pages = getGroupPageCount(grp.id);
      for (let pg = 0; pg < pages; pg++) {
        states.push({
          label: `select/tab2-${grp.id}-p${pg}`,
          phase: 'select',
          tab: 2,
          opts: { greetingGroup: grp.id, greetingPage: pg },
        });
      }
    }

    for (const st of states) {
      const ly = computeDetailLayout(box, st.phase, st.tab, st.opts);
      assert.ok(ly.hitRects.length >= 2, `[${name}] Detail(${st.label}) 应有可点击按钮`);
      for (let i = 0; i < ly.hitRects.length; i++) {
        const a = ly.hitRects[i];
        assert.ok(a.rect.w >= MIN_HIT, `[${name}] Detail(${st.label}) ${a.id} 宽 < 88: ${a.rect.w}`);
        assert.ok(a.rect.h >= MIN_HIT, `[${name}] Detail(${st.label}) ${a.id} 高 < 88: ${a.rect.h}`);
        assert.ok(rectInsideBox(a.rect, box), `[${name}] Detail(${st.label}) ${a.id} 超出安全区`);
        for (let j = i + 1; j < ly.hitRects.length; j++) {
          const b = ly.hitRects[j];
          assert.equal(
            rectsOverlap(a.rect, b.rect),
            false,
            `[${name}] Detail(${st.label}) ${a.id} 与 ${b.id} 重叠`
          );
        }
      }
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
