// Canvas 容器只负责视口、缓存和安全区。保持与 H5 一样的 CSS 像素和 DPR。
import { renderTreeCanvas, renderTreeToContext } from './shared/tree-renderer.js';
import { computeTreeGeometry, computeCardLayout, scanTreeTopContour, drawHorizontalTextOnCanvas } from './shared/card-layout.js';
import { AmbientSky } from './shared/ambient-fx.js';
import { getRegisteredFontFamily } from './fonts.js';
import { createLayerCache } from './layer-cache.js';

// 离屏 canvas 没有 CSS 布局框。仅补充 live 入口读取的视口，不改写宿主画布。
export function renderCardLayer(canvas, model, width, height, dpr, progress = 1) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const viewport = {
    get width() { return canvas.width; },
    set width(value) { canvas.width = value; },
    get height() { return canvas.height; },
    set height(value) { canvas.height = value; },
    getBoundingClientRect: () => ({ width, height }),
    getContext: () => ctx,
  };
  let layout;
  if (width >= 300 && height >= 500) {
    layout = renderTreeCanvas(viewport, model, progress);
  } else {
    // 网站入口有 300×500 最小视口。更窄的安全区直接使用同一套底层入口。
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const options = { width, height, card: model.card, modelAspect: model.aspect };
    const { treeLayout } = computeTreeGeometry(options);
    renderTreeToContext(ctx, model, treeLayout, progress);
    layout = computeCardLayout({ ...options, treeTopContour: scanTreeTopContour(ctx, width, height) });
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawHorizontalTextOnCanvas(ctx, layout, model.card, model.palette);
  return layout;
}

// 可用矩形在绘制前确定。缓存的位图与该矩形等大，按原像素写入。
let cached;
export function showCard(ctx, app, model, area, progress = 1) {
  const { dpr } = app;
  const { x, y, w, h } = area;
  const key = [w, h, dpr, getRegisteredFontFamily(model.card.font), app.fontVersion, progress].join('/');
  if (cached?.model !== model || cached.key !== key) {
    const layer = cached?.layer || document.createElement('canvas');
    const layout = renderCardLayer(layer, model, w, h, dpr, progress);
    cached = { key, layer, model, layout };
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cached.layer, Math.round(x * dpr), Math.round(y * dpr));
  ctx.restore();
  return cached.layout;
}

// Feed 首屏大圣诞树：复用同一套 shared/tree-renderer.js renderTreeCanvas，
// 按配色/种子/视口/DPR 缓存透明树层，避免每帧重绘导致首屏与动画卡顿。
export const FEED_TREE_STAGE = { width: 390, height: 724 };
const feedTreeCache = new Map();

export function bakeFeedTree(canvas, model, width = FEED_TREE_STAGE.width, height = FEED_TREE_STAGE.height) {
  const w = Math.max(300, Math.round(width));
  const h = Math.max(500, Math.round(height));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const viewport = {
    get width() { return canvas.width; },
    set width(value) { canvas.width = value; },
    get height() { return canvas.height; },
    set height(value) { canvas.height = value; },
    getBoundingClientRect: () => ({ width: w, height: h }),
    getContext: () => ctx,
  };
  const layout = renderTreeCanvas(viewport, model, 1);
  return { layout, cssW: w, cssH: h };
}

export function measureFeedTree(app, model, destRect, opts = {}) {
  const cssW = Math.max(300, Math.round(opts.stageW || FEED_TREE_STAGE.width));
  const cssH = Math.max(500, Math.round(opts.stageH || FEED_TREE_STAGE.height));
  const dpr = Math.min(window.devicePixelRatio || app?.dpr || 1, 2);
  const key = [model.palette.id, model.card.seed, cssW, cssH, dpr].join('/');
  let entry = feedTreeCache.get(key);
  if (!entry || entry.model !== model) {
    const layer = entry?.layer || document.createElement('canvas');
    const baked = bakeFeedTree(layer, model, cssW, cssH);
    entry = { key, layer, model, ...baked };
    if (feedTreeCache.size >= 8 && !feedTreeCache.has(key)) {
      const oldest = feedTreeCache.keys().next().value;
      feedTreeCache.delete(oldest);
    }
    feedTreeCache.set(key, entry);
  }
  const tb = entry.layout.treeBox;
  const scale = Math.min(destRect.w / tb.width, destRect.h / tb.height);
  const renderedW = tb.width * scale;
  const renderedH = tb.height * scale;
  const destCx = destRect.x + destRect.w / 2;
  const destCy = destRect.y + destRect.h / 2;
  return {
    entry,
    scale,
    renderedBox: {
      x: destCx - renderedW / 2,
      y: destCy - renderedH / 2,
      w: renderedW,
      h: renderedH,
      cx: destCx,
      cy: destCy,
    },
  };
}

export function showFeedTree(ctx, app, model, destRect, opts = {}) {
  const { entry, scale, renderedBox } = measureFeedTree(app, model, destRect, opts);
  const tb = entry.layout.treeBox;
  const drawW = entry.cssW * scale;
  const drawH = entry.cssH * scale;
  const destCx = renderedBox.cx;
  const destCy = renderedBox.cy;
  const tbCx = (tb.left + tb.right) / 2;
  const tbCy = (tb.top + tb.bottom) / 2;
  const drawX = destCx - tbCx * scale;
  const drawY = destCy - tbCy * scale;
  const pressScale = opts.pressed ? 0.985 : 1;

  ctx.save();
  if (pressScale !== 1) {
    ctx.translate(destCx, destCy);
    ctx.scale(pressScale, pressScale);
    ctx.translate(-destCx, -destCy);
  }
  ctx.drawImage(
    entry.layer,
    0,
    0,
    entry.layer.width,
    entry.layer.height,
    drawX,
    drawY,
    drawW,
    drawH
  );
  ctx.restore();

  return {
    layout: entry.layout,
    renderedBox,
  };
}

// web/assets/styles.css .sky-backdrop 的两个背景层，按视口和主题缓存。
let backdrop, theme, sky, lastTime;
export function showBackdrop(ctx, canvas, palette) {
  if (!backdrop) backdrop = createLayerCache();
  const { width, height } = canvas;
  backdrop.resize(width, height, 1);
  if (theme !== palette.id) {
    theme = palette.id;
    backdrop.invalidate();
  }
  if (!backdrop.dirty) return backdrop.restore(ctx);
  backdrop.render(ctx, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, palette.bgTop);
    base.addColorStop(0.52, palette.bgMid);
    base.addColorStop(1, palette.bgBottom);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w * 0.5, h * 0.42);
    g.scale(w * 0.85, h * 0.58);
    const light = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, palette.uiAccentSoft);
    // CSS 渐变按预乘 alpha 插值。Canvas 的透明端也要保留原 RGB。
    light.addColorStop(0.66, palette.uiAccentSoft.replace(/,[^,]+\)$/, ', 0)'));
    g.fillStyle = light;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  });
}

export function showSky(ctx, app, palette, time, bounds) {
  showBackdrop(ctx, app.canvas, palette);
  if (!sky) sky = new AmbientSky(document.createElement('canvas'));
  sky.setPalette(palette.id);
  sky._render(time, Math.min(0.05, Math.max(0, time - (lastTime || 0))));
  lastTime = time;
  if (bounds) {
    const { width, height } = app.canvas;
    const scale = Math.min(width / app.W, height / app.H);
    const x = (width - app.W * scale) / 2 + bounds.x * scale;
    const y = (height - app.H * scale) / 2 + bounds.y * scale;
    const w = bounds.w * scale, h = bounds.h * scale;
    const sx = sky.canvas.width / width, sy = sky.canvas.height / height;
    ctx.save();
    // 静态封面完全由卡片种子决定，漂浮粒子在首帧后淡入。
    ctx.globalAlpha = Math.min(.55, Math.max(0, time - .05));
    ctx.drawImage(sky.canvas, x * sx, y * sy, w * sx, h * sy, x, y, w, h);
    ctx.restore();
  } else {
    ctx.drawImage(sky.canvas, 0, 0, app.canvas.width, app.canvas.height);
  }
  app.applyDesignTransform(ctx);
}

export function burst(app, point) {
  if (!sky) return;
  const unit = Math.min(sky.width / app.W, sky.height / app.H);
  sky.triggerBurst(sky.width / 2 + (point.x - app.W / 2) * unit,
    sky.height / 2 + (point.y - app.H / 2) * unit);
}
