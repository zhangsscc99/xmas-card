/// <reference path="./.dy/dy.d.ts" />
// 随机圣诞树贺卡：抖音小站双场景 Canvas 2D 入口
//   - Feed（scenes/feed.js）展示发光圣诞树封面，详情页（scenes/detail.js）负责预设/定制色/42句分组祝福/手写字体/横排树
//   - 生命周期只注册一个 dy.onLifecycleChange(fn) 入口
//   - 首屏同步初始化取得 dy.deferFeedReady() 回调，首帧绘制且输入就绪后调用
//   - 随包 TTF 字体（9 款中文含界面字体 + 3 款英文手写搭档）在 Ready 后经 dy.loadFont / FontFace 加载
//   - 坐标统一走模板 pointer-coordinates.js；安全区按 dy.getSafeArea() / dy.onSafeAreaChange() 动态重排
//   - 支持 dev-only URL 参数 ?scene=detail / #detail 直达详情页，不带参数时与容器行为一致

import { createCloudProgress } from './cloud-progress.js';
import { createLayerCache } from './layer-cache.js';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { createScene as createFeedScene } from './scenes/feed.js';
import {
  cardState,
  exportProgressSnapshot,
  restoreProgressSnapshot,
} from './card-data.js';
import { loadAllBundledFonts, getUiFontStack } from './fonts.js';
import { resolveSceneForLifecycle } from './url-entry.js';
import { centerSafeBox } from './ui-kit.js';

const ready = dy.deferFeedReady();

const TITLE = '随机圣诞树贺卡';
const W = 720;
const H = 1560;
const MIN_HIT = 88;
// 没有宿主快照时的保守留边（设计坐标，container.md「安全区」）
// Feed 留出右侧互动列与底栏；浏览器直开 ?scene=detail 无宿主快照时居中对称排布
const FALLBACK = { left: 56, top: 196, right: W * 0.8, bottom: H * 0.75 };


// ---------------- 画布和坐标 ----------------
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };

function applyCanvasSize() {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  return true;
}

applyCanvasSize();
const ctx = canvas.getContext('2d');
let snapshot = dy.getSafeArea();
let wanted = '';
let box = layoutBox();
let font = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

// 详情使用两个设计单位对应一个 CSS px，按实际视口布局，不先 contain 到 Feed 模板。
function toDesign(x, y) {
  if (wanted === 'detail') return { x: x * 2, y: y * 2 };
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e) {
  const point = pointerToCanvasUV(e, canvas);
  if (!point) return null;
  return toDesign(point.x * canvas.width / view.dpr, point.y * canvas.height / view.dpr);
}

function designRect(rect) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function usable(rect) {
  return rect.right - rect.left >= MIN_HIT * 2 && rect.bottom - rect.top >= MIN_HIT * 3;
}

function layoutBox() {
  const detail = wanted === 'detail';
  const right = detail ? 2 * window.innerWidth : W;
  const bottom = detail ? 2 * window.innerHeight : H;
  if (!snapshot) {
    return detail
      ? { left: 0, top: 0, right, bottom, canvasWidth: right, canvasHeight: bottom }
      : { ...FALLBACK, canvasWidth: right, canvasHeight: bottom };
  }
  const safe = designRect(snapshot.safeArea);
  let candidates = [{
    left: Math.max(0, safe.left),
    top: Math.max(0, safe.top),
    right: Math.min(right, safe.right),
    bottom: Math.min(bottom, safe.bottom),
  }];
  (snapshot.avoidAreas || []).forEach(function (raw) {
    const avoid = designRect(raw);
    candidates = candidates
      .flatMap(function (r) {
        const left = Math.max(r.left, avoid.left);
        const top = Math.max(r.top, avoid.top);
        const right = Math.min(r.right, avoid.right);
        const bottom = Math.min(r.bottom, avoid.bottom);
        if (left >= right || top >= bottom) return [r];
        return [
          { left: r.left, top: r.top, right: left, bottom: r.bottom },
          { left: right, top: r.top, right: r.right, bottom: r.bottom },
          { left: r.left, top: r.top, right: r.right, bottom: top },
          { left: r.left, top: bottom, right: r.right, bottom: r.bottom },
        ];
      })
      .filter(usable);
  });
  const best = candidates.reduce(function (acc, r) {
    return !acc || (r.right - r.left) * (r.bottom - r.top) > (acc.right - acc.left) * (acc.bottom - acc.top) ? r : acc;
  }, null);
  if (!best) return null;
  // 右侧互动栏并非通高，保留实际起点给 Feed 的非交互树冠层。
  const railY = Math.min(bottom, ...(snapshot.avoidAreas || []).map(designRect)
    .filter(r => r.left >= best.right && r.left < right).map(r => r.top));
  return { ...best, canvasWidth: right, canvasHeight: bottom, railY };
}

// ---------------- 共享云存档与状态 ----------------
const cloud = createCloudProgress(
  exportProgressSnapshot,
  function (record) {
    restoreProgressSnapshot(record);
    scheduleFrame();
  }
);

const store = {
  get generatedCount() { return cardState.generatedCount; },
  syncSelection() {
    cloud.changed();
  },
};

let lastVibrateAt = 0;

const app = {
  fontVersion: 0,
  title: TITLE,
  W,
  H,
  canvas,
  store,
  createLayerCache,
  get dpr() { return view.dpr || 1; },
  get font() { return font; },
  get box() { return box; },
  invalidate: scheduleFrame,
  applyDesignTransform(target) {
    if (wanted === 'detail') return target.setTransform(view.dpr / 2, 0, 0, view.dpr / 2, 0, 0);
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  vibrate() {
    if (typeof dy.vibrateShort !== 'function') return;
    const now = performance.now();
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    dy.vibrateShort({});
  },
};

// ---------------- 场景按需加载和切换 ----------------
function loadDetailModule() {
  return import('./scenes/detail.js');
}

const loaded = { feed: createFeedScene };
let active = null;
let activeName = '';
let switching = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch(function (err) {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render() {
  if (paused) return;
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#080612';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  const centered = centerSafeBox(box, box.canvasWidth);
  app.applyDesignTransform(ctx);
  ctx.fillStyle = '#0d091c';
  ctx.fillRect(centered.left, centered.bottom - MIN_HIT, centered.width, MIN_HIT);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px ' + font;
  ctx.fillText(
    loadFailed ? '详情加载失败，点此重试' : '正在加载圣诞树贺卡…',
    centered.cx,
    centered.bottom - MIN_HIT / 2,
    centered.width - 16
  );
}

function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  setTimeout(function () {
    void cloud.start();
    prefetchDetailIfFeed();
    loadAllBundledFonts(function () {
      font = getUiFontStack();
      app.fontVersion++;
      scheduleFrame();
    }).catch(function (err) {
      console.warn('[font] 随包字体加载失败', err);
    });
  }, 0);
}

function switchScene(name) {
  if (name !== wanted) {
    active?.cancelPress?.();
    loadFailed = false;
    scheduleFrame();
  }
  wanted = name;
  const nextBox = layoutBox();
  if (nextBox !== box) {
    box = nextBox;
    if (active && typeof active.onLayout === 'function') active.onLayout(false);
  }
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    if (active) active.unmount();
    active = loaded[name]();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    scheduleFrame();
    return;
  }
  switching = loadDetailModule()
    .then(async function (mod) {
      if (mod.prepareScene) await mod.prepareScene();
      return mod.createScene;
    })
    .then(function (createScene) {
      loaded[name] = createScene;
    })
    .catch(function (err) {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        scheduleFrame();
      }
    })
    .then(function () {
      switching = null;
      switchScene(wanted);
    });
}

function relayout(sizeChanged) {
  const nextBox = layoutBox();
  const sameBox = nextBox === box || (nextBox && box &&
    nextBox.left === box.left && nextBox.top === box.top &&
    nextBox.right === box.right && nextBox.bottom === box.bottom &&
    nextBox.canvasWidth === box.canvasWidth && nextBox.canvasHeight === box.canvasHeight);
  if (!sizeChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout(sizeChanged);
  render();
  markReady();
}

function resize() {
  const sizeChanged = applyCanvasSize();
  snapshot = dy.getSafeArea();
  relayout(sizeChanged);
}

// ---------------- 输入：只交给当前场景 ----------------
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
  canvas.addEventListener(type, function (e) {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (loadFailed && wanted === 'detail' && box && type === 'pointerup' &&
        point.x >= box.left && point.x <= box.right && point.y >= box.bottom - MIN_HIT && point.y <= box.bottom) {
      loadFailed = false;
      switchScene(wanted);
      scheduleFrame();
    } else if (active && activeName === wanted) {
      active.onPointer(type, point, e);
      if (type !== 'pointermove') scheduleFrame();
    }
  });
});

canvas.addEventListener('wheel', e => {
  if (!paused && activeName === 'detail') active?.scrollBy?.(e.deltaY);
});
window.addEventListener('resize', resize);
dy.onSafeAreaChange(function (next) {
  snapshot = next;
  relayout(applyCanvasSize());
});

function scheduleFrame() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

// ---------------- 启动：单一生命周期入口 ----------------
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
dy.onLifecycleChange(function (state) {
  paused = !state.visible;
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show') void cloud.start();
  const targetScene = resolveSceneForLifecycle(state);
  switchScene(targetScene);
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  scheduleFrame();
});
