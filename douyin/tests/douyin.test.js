import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NAMES,
  PALETTES,
  GREETINGS,
  cardState,
  deriveSeed,
  buildTreeSpec,
  selectName,
  selectPalette,
  selectGreeting,
  setActiveTab,
  generateCard,
  startOpenEnvelope,
  advanceOpenAnimation,
  resetToSelect,
  regenerateCard,
  getSelection,
} from '../card-data.js';
import { rectsOverlap, rectInsideBox } from '../ui-kit.js';
import { drawNightSky, drawChristmasTree } from '../tree-renderer.js';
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

function renderTreePixelHash(nameId, paletteId, greetingId) {
  const canvas = createMockCanvas(180, 390);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(canvas.width / W, canvas.height / H);
  const ox = (canvas.width - W * scale) / 2;
  const oy = (canvas.height - H * scale) / 2;
  const applyTransform = (target) => target.setTransform(scale, 0, 0, scale, ox, oy);

  const spec = buildTreeSpec(nameId, paletteId, greetingId);
  drawNightSky(ctx, canvas, applyTransform, W, H, spec.palette, spec.skyStars, 1.25, H * 0.44);
  drawChristmasTree(ctx, 'sans-serif', { x: 60, y: 240, w: 500, h: 720 }, spec, 1.25, {
    reveal: 1,
    showWishTags: true,
  });
  return {
    seed: spec.seed,
    hash: canvas.getPixelHash(),
    stats: canvas.getStats(),
  };
}

test('预设数量满足抖音容器规范（三组各 6–8 项，无自由文本）', () => {
  assert.ok(NAMES.length >= 6 && NAMES.length <= 8, '名字预设数量应在 6-8 之间');
  assert.ok(PALETTES.length >= 6 && PALETTES.length <= 8, '配色预设数量应在 6-8 之间');
  assert.ok(GREETINGS.length >= 6 && GREETINGS.length <= 8, '祝福语预设数量应在 6-8 之间');
});

test('同一组预设两次生成产出完全一致的随机种子与画面像素 hash', () => {
  const first = renderTreePixelHash(NAMES[0].id, PALETTES[0].id, GREETINGS[0].id);
  const second = renderTreePixelHash(NAMES[0].id, PALETTES[0].id, GREETINGS[0].id);
  assert.equal(first.seed, second.seed);
  assert.equal(first.hash, second.hash);
  assert.ok(first.stats.nonEmptyRatio > 0.12, '圣诞树渲染像素应非空');
});

test('三组预设选择各自独立改变随机种子与画面像素 hash', () => {
  const base = renderTreePixelHash(NAMES[0].id, PALETTES[0].id, GREETINGS[0].id);
  const diffName = renderTreePixelHash(NAMES[1].id, PALETTES[0].id, GREETINGS[0].id);
  const diffPalette = renderTreePixelHash(NAMES[0].id, PALETTES[1].id, GREETINGS[0].id);
  const diffGreeting = renderTreePixelHash(NAMES[0].id, PALETTES[0].id, GREETINGS[1].id);

  assert.notEqual(base.seed, diffName.seed, '改变名字预设必须改变种子');
  assert.notEqual(base.hash, diffName.hash, '改变名字预设必须改变画面像素 hash');

  assert.notEqual(base.seed, diffPalette.seed, '改变配色预设必须改变种子');
  assert.notEqual(base.hash, diffPalette.hash, '改变配色预设必须改变画面像素 hash');

  assert.notEqual(base.seed, diffGreeting.seed, '改变祝福语预设必须改变种子');
  assert.notEqual(base.hash, diffGreeting.hash, '改变祝福语预设必须改变画面像素 hash');

  assert.equal(
    new Set([base.hash, diffName.hash, diffPalette.hash, diffGreeting.hash]).size,
    4,
    '四组不同配置应产出 4 个互异的像素 hash'
  );
});

test('详情流程完整闭环与「再生成一棵」状态复位断言', () => {
  selectName(0);
  selectPalette(0);
  selectGreeting(0);
  resetToSelect();
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.activeTab, 0);

  // ① 选名字 → ② 选配色 → ③ 选祝福
  selectName(2);
  setActiveTab(1);
  selectPalette(3);
  setActiveTab(2);
  selectGreeting(4);
  const beforeGen = getSelection();
  assert.equal(beforeGen.name.id, NAMES[2].id);
  assert.equal(beforeGen.palette.id, PALETTES[3].id);
  assert.equal(beforeGen.greeting.id, GREETINGS[4].id);

  // ④ 生成：进入信封态（树藏在信封里）
  const spec = generateCard();
  assert.equal(cardState.phase, 'envelope');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);
  assert.equal(spec.seed, deriveSeed(NAMES[2].id, PALETTES[3].id, GREETINGS[4].id));

  // 点信封开封动画 → 树出现
  assert.equal(startOpenEnvelope(), true);
  assert.equal(cardState.opening, true);
  advanceOpenAnimation(0.3);
  assert.equal(cardState.phase, 'envelope');
  assert.ok(cardState.openProgress > 0 && cardState.openProgress < 1);
  advanceOpenAnimation(0.5);
  assert.equal(cardState.phase, 'tree');
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 1);

  // 点击「再生成一棵」：状态复位回选择态，开封进度清零，且随机切换至新预设组合
  const prevKey = `${cardState.nameIndex}-${cardState.paletteIndex}-${cardState.greetingIndex}`;
  regenerateCard(() => 0.1);
  assert.equal(cardState.phase, 'select');
  assert.equal(cardState.activeTab, 0);
  assert.equal(cardState.opening, false);
  assert.equal(cardState.openProgress, 0);
  const nextKey = `${cardState.nameIndex}-${cardState.paletteIndex}-${cardState.greetingIndex}`;
  assert.notEqual(nextKey, prevKey, '再生成一棵应切换至新的随机预设组合');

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
  resetToSelect();

  // Feed 渲染与单击交互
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

test('全部命中区 >= 88×88、互不重叠且严格位于安全区内（多种安全区尺寸）', () => {
  const boxes = [
    { name: 'FALLBACK', box: FALLBACK_BOX },
    { name: 'TIGHT', box: TIGHT_BOX },
    { name: 'WIDE_DETAIL', box: WIDE_DETAIL_BOX },
  ];

  for (const { name, box } of boxes) {
    // Feed 命中区检查
    const feedLy = computeFeedLayout(box);
    assert.ok(feedLy.hitRects.length >= 1);
    for (const item of feedLy.hitRects) {
      assert.ok(item.rect.w >= MIN_HIT, `[${name}] Feed ${item.id} 宽 < 88: ${item.rect.w}`);
      assert.ok(item.rect.h >= MIN_HIT, `[${name}] Feed ${item.id} 高 < 88: ${item.rect.h}`);
      assert.ok(rectInsideBox(item.rect, box), `[${name}] Feed ${item.id} 超出安全区`);
    }

    // Detail 各阶段与标签页命中区检查
    const states = [
      { phase: 'select', tab: 0 },
      { phase: 'select', tab: 1 },
      { phase: 'select', tab: 2 },
      { phase: 'envelope', tab: 0 },
      { phase: 'tree', tab: 0 },
    ];
    for (const st of states) {
      const ly = computeDetailLayout(box, st.phase, st.tab);
      assert.ok(ly.hitRects.length >= 2, `[${name}] Detail(${st.phase}/${st.tab}) 应有可点击按钮`);
      for (let i = 0; i < ly.hitRects.length; i++) {
        const a = ly.hitRects[i];
        assert.ok(a.rect.w >= MIN_HIT, `[${name}] Detail(${st.phase}/${st.tab}) ${a.id} 宽 < 88: ${a.rect.w}`);
        assert.ok(a.rect.h >= MIN_HIT, `[${name}] Detail(${st.phase}/${st.tab}) ${a.id} 高 < 88: ${a.rect.h}`);
        assert.ok(rectInsideBox(a.rect, box), `[${name}] Detail(${st.phase}/${st.tab}) ${a.id} 超出安全区`);
        for (let j = i + 1; j < ly.hitRects.length; j++) {
          const b = ly.hitRects[j];
          assert.equal(
            rectsOverlap(a.rect, b.rect),
            false,
            `[${name}] Detail(${st.phase}/${st.tab}) ${a.id} 与 ${b.id} 重叠`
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
  // 不带参数时与容器行为一致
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
  // 宿主显式切回 Feed 时永远尊重宿主事件，不影响 Feed ↔ Detail 往返
  assert.equal(
    resolveSceneForLifecycle({ type: 'scene', scene: 'feed' }, { search: '?scene=detail', hash: '' }),
    'feed'
  );
});

test('零外链资源校验（除平台 SDK 与字体 OFL 许可外无 http/https）', () => {
  const allowedFiles = new Set([
    path.join(DOUYIN_DIR, 'douyin-interact-bridge-sdk.js'),
    path.join(DOUYIN_DIR, 'fonts', 'OFL-NotoSansSC.txt'),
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
