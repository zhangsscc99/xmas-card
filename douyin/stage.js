// Canvas 容器只负责视口、缓存和安全区。保持与 H5 一样的 CSS 像素和 DPR。
import { renderTreeCanvas } from './shared/tree-renderer.js';
import { drawHorizontalTextOnCanvas } from './shared/card-layout.js';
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
  const layout = renderTreeCanvas(viewport, model, progress);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawHorizontalTextOnCanvas(ctx, layout, model.card, model.palette);
  return layout;
}

// 只在宿主遮挡文字或底部按钮压住树时移动/等比收纳整张透明图层。
export function fitCard(layout, safe, buttonTop) {
  const { textBox, treeBox, width } = layout;
  const scale = Math.min(1, (buttonTop - safe.top) / (treeBox.bottom - textBox.top),
    (safe.right - safe.left) / textBox.width);
  const x = Math.max(safe.left - textBox.left * scale,
    Math.min(safe.right - textBox.right * scale, width * (1 - scale) / 2));
  const y = Math.max(safe.top - textBox.top * scale, Math.min(0, buttonTop - treeBox.bottom * scale));
  return { x, y, scale };
}

let cached;
export function showCard(ctx, app, model, buttons, progress = 1) {
  const { canvas, dpr } = app;
  const width = Math.round(canvas.width / dpr);
  const height = Math.round(canvas.height / dpr);
  const font = model.card.font;
  const key = [width, height, dpr, getRegisteredFontFamily(font), app.fontVersion, progress].join('/');
  if (cached?.model !== model || cached.key !== key) {
    const layer = cached?.layer || document.createElement('canvas');
    const layout = renderCardLayer(layer, model, width, height, dpr, progress);
    cached = { key, layer, model, layout };
  }
  const { layer, layout } = cached;
  const { box } = app;
  const unit = Math.min(canvas.width / app.W, canvas.height / app.H) / dpr;
  const ox = (width - app.W * unit) / 2;
  const oy = (height - app.H * unit) / 2;
  const safe = { left: ox + box.left * unit, right: ox + box.right * unit, top: oy + box.top * unit };
  const { x, y, scale } = fitCard(layout, safe, oy + (buttons.y - 8) * unit);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, x * dpr, y * dpr);

  ctx.drawImage(layer, 0, 0);
  ctx.restore();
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

export function showSky(ctx, app, palette, time) {
  showBackdrop(ctx, app.canvas, palette);
  if (!sky) sky = new AmbientSky(document.createElement('canvas'));
  sky.setPalette(palette.id);
  sky._render(time, Math.min(0.05, Math.max(0, time - (lastTime || 0))));
  lastTime = time;
  ctx.drawImage(sky.canvas, 0, 0, app.canvas.width, app.canvas.height);
  app.applyDesignTransform(ctx);
}

export function burst(app, point) {
  if (!sky) return;
  const unit = Math.min(sky.width / app.W, sky.height / app.H);
  sky.triggerBurst(sky.width / 2 + (point.x - app.W / 2) * unit,
    sky.height / 2 + (point.y - app.H / 2) * unit);
}
