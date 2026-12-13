import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NAMES,
  PALETTES,
  GREETINGS,
  HANDWRITE_FONTS,
  MAX_BLESSING_CHARS,
  OPEN_DURATION,
  cardState,
  deriveSeed,
  buildTreeSpec,
  selectName,
  selectPalette,
  setCustomColorHsl,
  setCustomColorHex,
  toggleCustomColorOpen,
  getCustomHex,
  selectGreeting,
  selectFont,
  setColumnOrder,
  toggleColumnOrder,
  setActiveTab,
  generateCard,
  startOpenEnvelope,
  advanceOpenAnimation,
  resetToSelect,
  regenerateCard,
  getSelection,
} from '../card-data.js';
import {
  EN_PARTNER_FONTS,
  UI_FONT_SPEC,
} from '../fonts.js';
import {
  deriveCustomPalette,
  hexToRgb,
  relativeLuminance,
  contrastRatio,
} from '../palettes.js';
import {
  clampBlessing,
  splitBlessingColumns,
  tokenizeVerticalText,
  boxesOverlap,
  computeTreeSceneLayout,
  drawTextReadabilityScrim,
  drawVerticalTextOnCanvas,
} from '../vertical-layout.js';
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
  order = 'rtl',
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
    order,
  });

  drawNightSky(ctx, canvas, applyTransform, W, H, spec.palette, spec.skyStars, 1.25, H * 0.44);
  drawChristmasTree(ctx, 'sans-serif', layout.treeLayout, spec, 1.25, { reveal: 1 });
  drawTextReadabilityScrim(ctx, layout, spec.palette);
  drawVerticalTextOnCanvas(ctx, layout, fontId, spec.palette);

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

test('预设数量、随包 TTF 字体清单、TrueType 轮廓与 100% 字形覆盖校验', () => {
  assert.ok(NAMES.length >= 6 && NAMES.length <= 8, '名字预设数量应在 6-8 之间');
  assert.ok(PALETTES.length >= 6 && PALETTES.length <= 8, '配色预设数量应在 6-8 之间');
  assert.ok(GREETINGS.length >= 6 && GREETINGS.length <= 8, '祝福语预设数量应在 6-8 之间');
  assert.equal(MAX_BLESSING_CHARS, 16, '祝福语上限应为 16 字');

  // 所有祝福语预设均 <= 16 字，且包含精确 16 字边界项
  let hasExact16 = false;
  for (const g of GREETINGS) {
    const len = Array.from(g.full).length;
    assert.ok(len >= 4 && len <= MAX_BLESSING_CHARS, `祝福语 ${g.id} 长度 ${len} 超出 16 字上限`);
    if (len === MAX_BLESSING_CHARS) hasExact16 = true;
  }
  assert.equal(hasExact16, true, '预设中应包含精确 16 字边界祝福语');

  // 2–3 款中文手写 + 1–2 款英文搭档 + UI TTF 全部随包，真 TrueType(glyf) 且无 woff2
  assert.ok(HANDWRITE_FONTS.length >= 2 && HANDWRITE_FONTS.length <= 3, '中文手写字体应为 2-3 款');
  assert.ok(EN_PARTNER_FONTS.length >= 1 && EN_PARTNER_FONTS.length <= 2, '英文手写搭档应为 1-2 款');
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

  // 校验界面 UI 文案字形在 NotoSansSC-Subset.ttf 中 100% 覆盖（零方框）
  const uiCmap = cmapById.get(UI_FONT_SPEC.id);
  const runtimeFiles = [
    'card-data.js',
    'fonts.js',
    'main.js',
    'palettes.js',
    'tree-renderer.js',
    'ui-kit.js',
    'vertical-layout.js',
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

  // 校验全部收件人/祝福语/手写字体名与竖排标点在 3 款中文手写 TTF 中 100% 覆盖
  const hwChars = new Set(Array.from('「」『』—…～（）《》，。、；：！？圣诞快乐'));
  for (const n of NAMES) for (const c of Array.from(n.label)) hwChars.add(c);
  for (const g of GREETINGS) for (const c of Array.from(g.full)) hwChars.add(c);
  for (const f of HANDWRITE_FONTS) for (const c of Array.from(f.name)) hwChars.add(c);
  for (const spec of HANDWRITE_FONTS) {
    const cm = cmapById.get(spec.id);
    const miss = [...hwChars].filter((c) => c.codePointAt(0) > 127 && !cm.has(c.codePointAt(0)));
    assert.deepEqual(miss, [], `${spec.path} 缺少手写字符: ${miss.join('')}`);
  }
});

test('同参数确定性 & 名字/配色/祝福/字体/列序/定制色独立改变画面 hash', () => {
  const base = renderFullTreeScene({
    nameId: NAMES[0].id,
    paletteId: PALETTES[0].id,
    greetingId: GREETINGS[0].id,
    fontId: HANDWRITE_FONTS[0].id,
    order: 'rtl',
  });
  const repeat = renderFullTreeScene({
    nameId: NAMES[0].id,
    paletteId: PALETTES[0].id,
    greetingId: GREETINGS[0].id,
    fontId: HANDWRITE_FONTS[0].id,
    order: 'rtl',
  });
  assert.equal(base.seed, repeat.seed);
  assert.equal(base.hash, repeat.hash, '同参数两次生成画面像素 hash 必须完全一致');
  assert.ok(base.stats.nonEmptyRatio > 0.12, '圣诞树渲染像素应非空');

  // 预设各维度变化改变 hash
  const diffName = renderFullTreeScene({ nameId: NAMES[1].id });
  const diffPalette = renderFullTreeScene({ paletteId: PALETTES[1].id });
  const diffGreeting = renderFullTreeScene({ greetingId: GREETINGS[1].id });
  assert.notEqual(base.hash, diffName.hash, '改变名字预设必须改变画面 hash');
  assert.notEqual(base.hash, diffPalette.hash, '改变配色预设必须改变画面 hash');
  assert.notEqual(base.hash, diffGreeting.hash, '改变祝福语预设必须改变画面 hash');

  // 3 款手写字体切换两两改变画面 hash
  const fontHashes = HANDWRITE_FONTS.map((f) => renderFullTreeScene({ fontId: f.id }).hash);
  assert.equal(new Set(fontHashes).size, HANDWRITE_FONTS.length, '切换不同手写字体必须产出互异画面 hash');

  // 列序切换（右→左 vs 左→右）改变画面 hash
  const ltr = renderFullTreeScene({ order: 'ltr' });
  assert.notEqual(base.hash, ltr.hash, '切换列序（rtl vs ltr）必须改变画面 hash');

  // 定制色改变 H/S/L 各自产出不同 hash，且同一定制色两次生成 hash 完全一致
  const customA1 = renderFullTreeScene({ paletteId: 'custom-ff6b9d' });
  const customA2 = renderFullTreeScene({ paletteId: 'custom-ff6b9d' });
  const customDiffH = renderFullTreeScene({ paletteId: 'custom-38e5b8' });
  const customDiffS = renderFullTreeScene({ paletteId: 'custom-bf92a1' });
  const customDiffL = renderFullTreeScene({ paletteId: 'custom-ffd6e5' });
  assert.equal(customA1.seed, customA2.seed);
  assert.equal(customA1.hash, customA2.hash, '同一定制色两次生成 hash 必须完全一致');
  assert.notEqual(base.hash, customA1.hash, '定制色与预设应产出不同 hash');
  assert.equal(
    new Set([customA1.hash, customDiffH.hash, customDiffS.hash, customDiffL.hash]).size,
    4,
    '改变定制色 H/S/L 必须产出互异画面 hash'
  );
});

test('定制颜色内联展开/收起/再展开保色与拖动调色交互（无弹层）', () => {
  resetToSelect();
  selectPalette(0);
  setActiveTab(1);
  cardState.customColorOpen = false;

  const canvas = createMockCanvas(180, 390);
  const app = createTestHostApp(canvas, FALLBACK_BOX);
  const detailScene = createDetailScene();
  detailScene.mount(app);

  // 1. 初始未展开：无滑条，点击「定制颜色」内联展开
  const lyClosed = computeDetailLayout(FALLBACK_BOX, 'select', 1, { customColorOpen: false });
  assert.equal(lyClosed.sliders, null, '未展开时不应显示滑条');
  const btnCenter = {
    x: lyClosed.customColorBtn.x + lyClosed.customColorBtn.w / 2,
    y: lyClosed.customColorBtn.y + lyClosed.customColorBtn.h / 2,
  };
  detailScene.onPointer('pointerdown', btnCenter, { pointerId: 1 });
  detailScene.onPointer('pointerup', btnCenter, { pointerId: 1 });
  assert.equal(cardState.customColorOpen, true, '首次点击「定制颜色」应内联展开');
  assert.equal(cardState.useCustomColor, true, '展开时应激活定制颜色');

  // 2. 在画布内拖动色相、饱和度、亮度滑条实时更新 HEX
  const lyOpen = computeDetailLayout(FALLBACK_BOX, 'select', 1, { customColorOpen: true });
  assert.equal(lyOpen.sliders.length, 3, '展开后应内联显示 H/S/L 三条滑条');
  const hexBeforeDrag = getCustomHex();
  const hSlider = lyOpen.sliders[0];
  const sSlider = lyOpen.sliders[1];
  const lSlider = lyOpen.sliders[2];
  detailScene.onPointer('pointerdown', { x: hSlider.track.x + hSlider.track.w * 0.55, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });
  detailScene.onPointer('pointermove', { x: hSlider.track.x + hSlider.track.w * 0.62, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });
  detailScene.onPointer('pointerup', { x: hSlider.track.x + hSlider.track.w * 0.62, y: hSlider.y + hSlider.h / 2 }, { pointerId: 2 });

  detailScene.onPointer('pointerdown', { x: sSlider.track.x + sSlider.track.w * 0.85, y: sSlider.y + sSlider.h / 2 }, { pointerId: 3 });
  detailScene.onPointer('pointerup', { x: sSlider.track.x + sSlider.track.w * 0.85, y: sSlider.y + sSlider.h / 2 }, { pointerId: 3 });

  detailScene.onPointer('pointerdown', { x: lSlider.track.x + lSlider.track.w * 0.52, y: lSlider.y + lSlider.h / 2 }, { pointerId: 4 });
  detailScene.onPointer('pointerup', { x: lSlider.track.x + lSlider.track.w * 0.52, y: lSlider.y + lSlider.h / 2 }, { pointerId: 4 });

  const tunedHex = getCustomHex();
  assert.notEqual(tunedHex, hexBeforeDrag, '拖动 H/S/L 滑条必须实时更新 HEX');
  assert.match(tunedHex, /^#[0-9a-f]{6}$/, '定制颜色 HEX 格式必须有效');

  // 3. 再次点击「定制颜色」收起面板，保留已选颜色与 HEX（不回退预设、不留空白）
  const openBtnCenter = {
    x: lyOpen.customColorBtn.x + lyOpen.customColorBtn.w / 2,
    y: lyOpen.customColorBtn.y + lyOpen.customColorBtn.h / 2,
  };
  detailScene.onPointer('pointerdown', openBtnCenter, { pointerId: 5 });
  detailScene.onPointer('pointerup', openBtnCenter, { pointerId: 5 });
  assert.equal(cardState.customColorOpen, false, '再次点击「定制颜色」必须收起内联调色板');
  assert.equal(cardState.useCustomColor, true, '收起后已选定制颜色必须保留');
  assert.equal(getCustomHex(), tunedHex, '收起后已调 HEX 必须保留');

  // 4. 第三次点击重新展开，上次颜色仍在
  detailScene.onPointer('pointerdown', btnCenter, { pointerId: 6 });
  detailScene.onPointer('pointerup', btnCenter, { pointerId: 6 });
  assert.equal(cardState.customColorOpen, true, '再次点击应重新展开');
  assert.equal(getCustomHex(), tunedHex, '重新展开后上次调好的 HEX 必须不变');

  // 复位收起状态，避免污染后续测试
  toggleCustomColorOpen(false);
  detailScene.unmount();
});

test('定制色派生规则、深色夜空层次与逐字渲染对比度 >= 4.5:1（含极端色）', () => {
  const testPalettes = [
    ...PALETTES,
    deriveCustomPalette('#ffff00'), // 纯黄
    deriveCustomPalette('#0000ff'), // 纯蓝
    deriveCustomPalette('#050505'), // 近黑
    deriveCustomPalette('#fafafa'), // 近白
    deriveCustomPalette('#18e299'), // 翡翠青绿
  ];

  const blessing16 = GREETINGS[5].full;
  for (const pal of testPalettes) {
    assert.ok(pal, '派生配色不应为空');
    // 1. 深色夜空底色成立（luminance <= 0.016）
    const skyMidRgb = hexToRgb(pal.sky[2]);
    assert.ok(relativeLuminance(skyMidRgb) <= 0.016, `${pal.id} 夜空底色过亮`);

    // 2. 树体四层亮度严格递增（非平涂单色）
    const lumCore = relativeLuminance(pal.coreDark);
    const lumDeep = relativeLuminance(pal.foliageDeep);
    const lumMid = relativeLuminance(pal.foliageMid);
    const lumTip = relativeLuminance(pal.foliageTip);
    assert.ok(lumCore < lumDeep && lumDeep < lumMid && lumMid < lumTip, `${pal.id} 树体四层明度应严格递增`);

    // 3. 文本与强调色对深空对比度 >= 4.5:1
    const mainRgb = hexToRgb(pal.textMain);
    const blessRgb = hexToRgb(pal.textBlessing);
    const uiRgb = hexToRgb(pal.uiAccent);
    assert.ok(contrastRatio(mainRgb, skyMidRgb) >= 4.5, `${pal.id} textMain 对比度不足`);
    assert.ok(contrastRatio(blessRgb, skyMidRgb) >= 4.5, `${pal.id} textBlessing 对比度不足`);
    assert.ok(contrastRatio(uiRgb, skyMidRgb) >= 4.5, `${pal.id} uiAccent 对比度不足`);

    // 4. 在真实树体 + 7 层羽化蒙版画面上逐字采样背景像素，验证每一字对比度 >= 4.5:1
    const canvas = createMockCanvas(180, 390);
    const ctx = canvas.getContext('2d');
    const scale = Math.min(canvas.width / W, canvas.height / H);
    const ox = (canvas.width - W * scale) / 2;
    const oy = (canvas.height - H * scale) / 2;
    const applyTransform = (target) => target.setTransform(scale, 0, 0, scale, ox, oy);
    const spec = buildTreeSpec(NAMES[0].id, pal.id, GREETINGS[5].id);
    const layout = computeTreeSceneLayout({
      W,
      H,
      box: FALLBACK_BOX,
      name: spec.name.label,
      blessing: blessing16,
      order: 'rtl',
    });

    drawNightSky(ctx, canvas, applyTransform, W, H, pal, spec.skyStars, 1.25, H * 0.44);
    drawChristmasTree(ctx, 'sans-serif', layout.treeLayout, spec, 1.25, { reveal: 1 });
    drawTextReadabilityScrim(ctx, layout, pal);

    let minGlyphCR = Infinity;
    for (const col of layout.columns) {
      const fgRgb = col.role === 'recipient' ? mainRgb : blessRgb;
      let cy = col.y;
      for (let i = 0; i < col.tokens.length; i++) {
        const adv = col.advances[i];
        const midY = cy + adv * 0.5;
        cy += adv;
        if (col.tokens[i].type === 'space') continue;
        const bgRgb = sampleAvgRgb(canvas, col.cx, midY, 2);
        const cr = contrastRatio(fgRgb, bgRgb);
        if (cr < minGlyphCR) minGlyphCR = cr;
      }
    }
    assert.ok(
      minGlyphCR >= 4.5,
      `${pal.id} 树左侧竖排逐字最低对比度 ${minGlyphCR.toFixed(2)}:1 < 4.5:1`
    );
  }
});

test('16 字边界与超长截断、标点竖排形态、原比例大树(>=92%居中)及禁区/安全区零越界', () => {
  // 1. 标点竖排形态分词断言
  const punctTokens = tokenizeVerticalText('“星光”—2026，祝25岁快乐！', { isRecipient: false });
  assert.ok(punctTokens.some((t) => t.type === 'rotated-punct' && t.display === '「'), '左弯引号应转为竖排直角引号「');
  assert.ok(punctTokens.some((t) => t.type === 'rotated-punct' && t.display === '」'), '右弯引号应转为竖排直角引号」');
  assert.ok(punctTokens.some((t) => t.type === 'rotated-punct' && t.display === '—'), '破折号应顺时针旋转 90°');
  assert.ok(punctTokens.some((t) => t.type === 'corner-punct' && t.display === '，'), '中文逗号应为右上角偏移形态');
  assert.ok(punctTokens.some((t) => t.type === 'rotated-latin' && t.display === '2026'), '4 位数字应旋转沿竖轴排布');
  assert.ok(punctTokens.some((t) => t.type === 'tcy' && t.display === '25'), '2 位数字应采用纵中横');

  // 2. 16 字上限与超长安全截断
  const exact16 = '星夜长明，愿你2026所念如愿！';
  assert.equal(Array.from(exact16).length, 16);
  assert.equal(clampBlessing(exact16).truncated, false);
  assert.equal(clampBlessing(exact16).length, 16);
  const split16 = splitBlessingColumns(exact16);
  assert.equal(split16.length, 2, '16 字祝福应自动按标点拆为 2 列');
  assert.ok(split16.some((col) => col.includes('2026')), '拆列不得将连续年份数字 2026 截断');

  const over40 = '星夜长明，愿你在2026漫长冬夜里被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途！';
  const clamped = clampBlessing(over40);
  assert.equal(clamped.truncated, true, '超过 16 字必须安全截断');
  assert.equal(clamped.length, MAX_BLESSING_CHARS, '截断后必须精确等于 16 字');

  // 3. 在全部三种安全区下校验原比例大树（>=92% 画布宽居中）+ 左侧竖排零溢出/零压禁区/零入右侧避让区
  const cases = [
    { label: 'FALLBACK', box: FALLBACK_BOX },
    { label: 'TIGHT', box: TIGHT_BOX },
    { label: 'WIDE_DETAIL', box: WIDE_DETAIL_BOX },
  ];
  for (const { label, box } of cases) {
    for (const order of ['rtl', 'ltr']) {
      for (const blessing of [GREETINGS[1].full, exact16, over40]) {
        const ly = computeTreeSceneLayout({
          W,
          H,
          box,
          name: '小满',
          blessing,
          order,
        });
        assert.ok(ly.treeWidthRatio >= 0.92, `[${label}] 树宽占比 ${ly.treeWidthRatio} < 0.92`);
        assert.ok(ly.treeCenterOffsetRatio <= 0.01, `[${label}] 树水平居中偏移过大: ${ly.treeCenterOffsetRatio}`);
        assert.ok(ly.treeBox.top >= box.top, `[${label}] 树顶星越出安全区顶边`);
        assert.ok(ly.treeBox.bottom <= ly.editBtn.y, `[${label}] 树底压住底部按钮`);
        assert.ok(ly.renderedBlessingLength <= MAX_BLESSING_CHARS, `[${label}] 实际渲染祝福字数超过 16`);

        // 竖排文字严格位于安全区内，不压右侧避让区，不重叠树体三大禁区
        assert.ok(ly.textBox.left >= box.left, `[${label}/${order}] 文字越出安全区左边`);
        assert.ok(ly.textBox.right <= box.right - 16, `[${label}/${order}] 文字侵入右侧避让区`);
        assert.ok(ly.textBox.top >= box.top + 24, `[${label}/${order}] 文字越出安全区顶边`);
        assert.ok(ly.textBox.bottom <= ly.editBtn.y - 8, `[${label}/${order}] 文字压到底部按钮`);

        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.topper), false, `[${label}] 文字遮挡树顶星`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.trunkAxis), false, `[${label}] 文字遮挡树干中轴`);
        assert.equal(boxesOverlap(ly.textBox, ly.forbiddenZones.giftBase), false, `[${label}] 文字遮挡底座礼盒`);

        // 校验右→左 / 左→右列序几何关系
        const recCol = ly.columns.find((c) => c.role === 'recipient');
        const blessCol0 = ly.columns.find((c) => c.id === 'blessing-0');
        if (order === 'rtl') {
          assert.ok(recCol.cx > blessCol0.cx, '默认右→左列序中，To 名字应在祝福语右侧（靠树）');
        } else {
          assert.ok(recCol.cx < blessCol0.cx, '左→右列序中，To 名字应在祝福语左侧');
        }
      }
    }
  }
});

test('蝴蝶结丝带信封随配色变化、参与开封动画及状态机复位断言', () => {
  // 1. 信封蝴蝶结配色与开封阶段像素递进变化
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
  assert.notEqual(closedPink, closedCyan, '蝴蝶结丝带信封应随配色改变');
  assert.equal(new Set([closedPink, untyingPink, openingPink]).size, 3, '丝带解开与翻盖开封各阶段画面应递进变化');

  // 2. 详情流程完整闭环 + 状态机复位
  selectName(0);
  selectPalette(0);
  selectGreeting(0);
  selectFont(0);
  setColumnOrder('rtl');
  resetToSelect();
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.activeTab, 0);

  selectName(2);
  setActiveTab(1);
  setCustomColorHex('#28d8a2');
  setActiveTab(2);
  selectGreeting(5);
  setActiveTab(3);
  selectFont(2);
  setColumnOrder('ltr');

  const beforeGen = getSelection();
  assert.equal(beforeGen.name.id, NAMES[2].id);
  assert.equal(beforeGen.palette.id, 'custom-28d8a2');
  assert.equal(beforeGen.greeting.id, GREETINGS[5].id);
  assert.equal(beforeGen.font.id, HANDWRITE_FONTS[2].id);
  assert.equal(beforeGen.columnOrder, 'ltr');

  // 生成：进入信封态（树藏在信封里）
  const spec = generateCard();
  assert.equal(cardState.phase, 'envelope');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);
  assert.equal(spec.seed, deriveSeed(NAMES[2].id, 'custom-28d8a2', GREETINGS[5].id));

  // 点信封开封动画 → OPEN_DURATION (0.85s) 后树出现
  assert.equal(startOpenEnvelope(), true);
  assert.equal(cardState.opening, true);
  advanceOpenAnimation(0.35);
  assert.equal(cardState.phase, 'envelope');
  assert.ok(cardState.openProgress > 0 && cardState.openProgress < 1);
  advanceOpenAnimation(OPEN_DURATION);
  assert.equal(cardState.phase, 'tree');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 1);

  // 点击「再生成一棵」：复位回选择态，开封进度清零，自定义色面板收起并切回新预设
  regenerateCard(() => 0.1);
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.activeTab, 0);
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);
  assert.equal(cardState.useCustomColor, false);
  assert.equal(cardState.customColorOpen, false);

  // 验证「修改预设」复位保留当前已选
  generateCard();
  assert.equal(cardState.phase, 'envelope');
  const savedIdx = { n: cardState.nameIndex, p: cardState.paletteIndex, g: cardState.greetingIndex };
  resetToSelect();
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.nameIndex, savedIdx.n);
  assert.equal(cardState.paletteIndex, savedIdx.p);
  assert.equal(cardState.greetingIndex, savedIdx.g);
});

test('Feed 模式与 Detail 模式（选择/信封/树）画布均非空且交互响应正确', () => {
  selectName(0);
  selectPalette(0);
  selectGreeting(0);
  selectFont(0);
  setColumnOrder('rtl');
  resetToSelect();

  const feedCanvas = createMockCanvas(180, 390);
  const feedApp = createTestHostApp(feedCanvas, FALLBACK_BOX);
  const feedScene = createFeedScene();
  feedScene.mount(feedApp);
  feedScene.update(0.016);
  feedScene.render(feedCanvas.getContext('2d'));
  const feedStats = feedCanvas.getStats();
  const feedHashBefore = feedCanvas.getPixelHash();
  assert.ok(feedStats.nonEmptyRatio > 0.15, `Feed 画布非空像素占比过低: ${feedStats.nonEmptyRatio}`);
  assert.ok(feedStats.uniqueQuantizedColors >= 6, 'Feed 画面应具备丰富层次色彩');

  // Feed 拖动超过阈值不应触发配色切换（遵守 Feed 仅独立单击）
  const ly = computeFeedLayout(FALLBACK_BOX);
  const envCenter = { x: ly.envelope.x + ly.envelope.w / 2, y: ly.envelope.y + ly.envelope.h / 2 };
  const paletteBeforeDrag = cardState.paletteIndex;
  feedScene.onPointer('pointerdown', envCenter, { pointerId: 1, clientX: 200, clientY: 400, timeStamp: 100 });
  feedScene.onPointer('pointermove', envCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 140 });
  feedScene.onPointer('pointerup', envCenter, { pointerId: 1, clientX: 200, clientY: 460, timeStamp: 180 });
  assert.equal(cardState.paletteIndex, paletteBeforeDrag, 'Feed 滑动手势不得触发业务切换');

  // Feed 独立单击信封切换预览配色并更新画面
  feedScene.onPointer('pointerdown', envCenter, { pointerId: 2, clientX: 200, clientY: 400, timeStamp: 300 });
  feedScene.onPointer('pointerup', envCenter, { pointerId: 2, clientX: 202, clientY: 401, timeStamp: 350 });
  assert.equal(cardState.paletteIndex, (paletteBeforeDrag + 1) % PALETTES.length);
  feedScene.render(feedCanvas.getContext('2d'));
  assert.notEqual(feedCanvas.getPixelHash(), feedHashBefore, 'Feed 单击信封后画面应即时变化');
  feedScene.unmount();

  // Detail 三阶段渲染均非空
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
    const stats = c.getStats();
    assert.ok(stats.nonEmptyRatio > 0.15, `Detail(${phase}) 画布非空像素占比过低: ${stats.nonEmptyRatio}`);
    phaseHashes[phase] = c.getPixelHash();
    detailScene.unmount();
  }
  assert.notEqual(phaseHashes.select, phaseHashes.envelope, '选择态与信封态画面应不同');
  assert.notEqual(phaseHashes.envelope, phaseHashes.tree, '信封态与树展示态画面应不同');
});

test('全部命中区 >= 88×88、互不重叠且严格位于安全区内（含定制色展开态与字体页）', () => {
  const boxes = [
    { name: 'FALLBACK', box: FALLBACK_BOX },
    { name: 'TIGHT', box: TIGHT_BOX },
    { name: 'WIDE_DETAIL', box: WIDE_DETAIL_BOX },
  ];

  for (const { name, box } of boxes) {
    const feedLy = computeFeedLayout(box);
    assert.ok(feedLy.hitRects.length >= 1);
    for (const item of feedLy.hitRects) {
      assert.ok(item.rect.w >= MIN_HIT, `[${name}] Feed ${item.id} 宽 < 88: ${item.rect.w}`);
      assert.ok(item.rect.h >= MIN_HIT, `[${name}] Feed ${item.id} 高 < 88: ${item.rect.h}`);
      assert.ok(rectInsideBox(item.rect, box), `[${name}] Feed ${item.id} 超出安全区`);
    }

    const states = [
      { label: 'select/tab0', phase: 'select', tab: 0, opts: {} },
      { label: 'select/tab1-closed', phase: 'select', tab: 1, opts: { customColorOpen: false } },
      { label: 'select/tab1-open', phase: 'select', tab: 1, opts: { customColorOpen: true } },
      { label: 'select/tab2', phase: 'select', tab: 2, opts: {} },
      { label: 'select/tab3', phase: 'select', tab: 3, opts: {} },
      { label: 'envelope', phase: 'envelope', tab: 0, opts: {} },
      { label: 'tree', phase: 'tree', tab: 0, opts: {} },
    ];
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
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '?scene=detail', hash: '' }),
    'detail'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: 'feed' }, { search: '?foo=1&scene=detail&bar=2', hash: '' }),
    'detail'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '#detail' }),
    'detail'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '#/detail' }),
    'detail'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: null }, { search: '', hash: '' }),
    'feed'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: 'feed' }, { search: '', hash: '' }),
    'feed'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'init', scene: 'detail' }, { search: '', hash: '' }),
    'detail'
  );
  assert.equal(
    resolveSceneForLifecycle({ type: 'scene', scene: 'feed' }, { search: '?scene=detail', hash: '' }),
    'feed'
  );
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
