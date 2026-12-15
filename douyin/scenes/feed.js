// Feed 封面场景（独立文件，遵循 container.md Feed 规范）：
//   - 首屏主体为程序渲染的发光大圣诞树（复用 shared/tree-renderer.js renderTreeCanvas，默认极光翡翠绿）
//   - 顶部展示详情页同款诱人两行主标题与副标题，全部元素对齐物理屏幕水平中轴（canvasWidth / 2）
//   - 仅支持独立单击：点圣诞树或安全区空白在 6 套预设配色间切换并触发星光波纹反馈，禁止双击/连击/拖动/滑动/长按
//   - 无业务弹窗、Toast、二级面板；不自绘与平台主按钮竞争的「进入详情」按钮
//   - 全部核心文字与可点热区位于 app.box 安全区内且不进入 avoidAreas，命中区 >= 88×88

import {
  PALETTES,
  cardState,
  getSelection,
  getCurrentTreeSpec,
  cyclePalette,
} from '../card-data.js';
import { getFontStack } from '../shared/fonts.js';
import { inside, roundRect, centerSafeBox } from '../ui-kit.js';
import { showSky, burst } from '../stage.js';
import { createFeedArt, titleAccents } from '../feed-art.js';

export const DEFAULT_COVER = 'c';
const DESIGN_W = 720;
const MIN_HIT = 88;
const TAP_SLOP = 22;
const TAP_TIME = 750;
const MAX_RIPPLES = 10;
const RIPPLE_DURATION = 0.55;

// 与详情页头部完全一致的宣传文案（主标题两行 + 副标题最多两行）
export const FEED_TITLE_LINES = [
  '把一棵发光的圣诞树',
  '藏进信封送给 TA',
];
export const FEED_SUBTITLE_TEXT = '无需画画，点选名字与祝福，生成一棵独一无二的星光圣诞树';
export const FEED_SUBTITLE_LINES = [
  '无需画画，点选名字与祝福，',
  '生成一棵独一无二的星光圣诞树',
];

// 与 FEED_TREE_STAGE(390×724) 中 renderTreeCanvas 的 treeBox 比例严格一致（412 / 366.6）
const TREE_BOX_ASPECT = 412 / 366.6;
const TREE_WIDTH_RATIO = 0.94;

// 纯函数布局：供渲染、命中检测和单元测试共用。
// 通过共享 centerSafeBox 将构图基准锁死在物理屏幕中轴（canvasWidth / 2），
// 右侧避让区只通过对称留边/缩尺寸/换行避让，绝不移动中轴；
// 树体作为全屏主视觉居中铺展（宽 >= 80% 画布宽），可点热区与文字严格留在安全区内。
export function computeFeedLayout(box, opts = {}) {
  const canvasWidth = opts.canvasWidth ?? box.canvasWidth ?? DESIGN_W;
  const safeBox = centerSafeBox(box, canvasWidth);
  const w = safeBox.width;
  const h = safeBox.height;
  const cx = safeBox.cx;
  const k = Math.min(1, w / 460, h / 760);

  // 顶部两行主标题 + 最多两行副标题（按安全区对称宽自适应字号，绝不换行错乱）
  const titleFontSize = Math.round(Math.min(54, Math.max(32, w / 9.4)));
  const titleLineGap = Math.round(titleFontSize * 1.24);
  const titleY1 = safeBox.top + Math.max(22, Math.round(titleFontSize * 0.50));
  const titleY2 = titleY1 + titleLineGap;
  const titleTop = titleY1 - Math.round(titleFontSize * 0.56);
  const titleBottom = titleY2 + Math.round(titleFontSize * 0.56);

  const subFontSize = Math.round(Math.min(28, Math.max(18, w / 15.2)));
  const subLineGap = Math.round(subFontSize * 1.38);
  const subTitleY = titleBottom + Math.max(20, Math.round(subFontSize * 0.96));
  const subTitleLines = FEED_SUBTITLE_LINES.slice();
  const subTitleBottomY = subTitleY + (subTitleLines.length - 1) * subLineGap + Math.round(subFontSize * 0.65);

  const title = {
    x: safeBox.left,
    y: titleTop,
    w,
    h: titleBottom - titleTop,
    cx,
    cy: (titleY1 + titleY2) / 2,
    lines: FEED_TITLE_LINES.slice(),
    lineYs: [titleY1, titleY2],
    fontSize: titleFontSize,
    lineGap: titleLineGap,
  };

  const subTitle = {
    x: safeBox.left,
    y: subTitleY - Math.round(subFontSize * 0.65),
    w,
    h: subTitleBottomY - (subTitleY - Math.round(subFontSize * 0.65)),
    cx,
    cy: subTitleY,
    text: FEED_SUBTITLE_TEXT,
    lines: subTitleLines,
    fontSize: subFontSize,
    lineGap: subLineGap,
    bottom: subTitleBottomY,
  };

  // 底部紧凑配色指示（严格在安全区内，给大圣诞树留足垂直舞台并远离底部平台主按钮）
  const dotsY = safeBox.bottom - 24;
  const dotGap = Math.min(28, Math.max(16, Math.floor((w - 28) / Math.max(1, PALETTES.length - 1))));
  const badgeH = 40;
  const badgeW = Math.min(w - 6, 342);
  const badgeY = dotsY - 36;
  const badge = {
    x: cx - badgeW / 2,
    y: badgeY - badgeH / 2,
    w: badgeW,
    h: badgeH,
    cx,
    cy: badgeY,
  };

  // 主视觉大圣诞树包围盒：水平严格对齐物理中轴（canvasWidth / 2），宽 >= 80% 画布宽
  // 垂直留白使树顶星紧承副标题下方且底座礼盒完整露在配色胶囊之上、不被遮挡
  const treeW = Math.round(canvasWidth * TREE_WIDTH_RATIO);
  const treeY = subTitleBottomY + 2;
  const treeH = Math.max(1, Math.min(Math.round(treeW * TREE_BOX_ASPECT), badge.y - treeY - 10));
  const tree = {
    x: cx - treeW / 2,
    y: treeY,
    w: treeW,
    h: treeH,
    cx,
    cy: treeY + treeH / 2,
    widthRatio: treeW / canvasWidth,
    centerOffsetRatio: Math.abs(cx - canvasWidth / 2) / canvasWidth,
  };

  // 独立单击热区：覆盖树体与安全区空白（严格位于 safeBox 内并留 4du 避让边距，绝不触碰右侧避让区，>= 88×88）
  const tapInset = w > MIN_HIT + 12 ? 4 : 0;
  const tapTop = Math.max(safeBox.top, Math.min(safeBox.bottom - MIN_HIT, Math.round(subTitleBottomY)));
  const tapH = Math.max(MIN_HIT, safeBox.bottom - tapTop);
  const tapW = Math.max(MIN_HIT, Math.floor(w - tapInset * 2));
  const tapZone = {
    x: cx - tapW / 2,
    y: Math.min(safeBox.bottom - tapH, tapTop),
    w: tapW,
    h: tapH,
  };

  return {
    box,
    safeBox,
    railY: (box.railY ?? safeBox.bottom) - 6,
    canvasWidth,
    cx,
    width: w,
    height: h,
    k,
    titleY: titleY1,
    subTitleY,
    subTitleLines,
    title,
    subTitle,
    tree,
    tapZone,
    badgeY,
    badge,
    dotsY,
    dotGap,
    hitRects: [
      { id: 'feed-tree', rect: tapZone },
    ],
  };
}

export function createScene(variant = DEFAULT_COVER) {
  const paintArt = createFeedArt(variant);
  let app = null;
  let press = null;
  let time = 0;
  let ripples = [];
  let cachedBox = null;
  let cachedLayout = null;

  function layout() {
    if (!app || !app.box) return null;
    if (cachedBox === app.box && cachedLayout) return cachedLayout;
    cachedBox = app.box;
    cachedLayout = computeFeedLayout(app.box, { canvasWidth: app.W });
    return cachedLayout;
  }

  function pushRipple(cx, cy, rgb) {
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({ x: cx, y: cy, t: 0, rgb });
  }

  return {
    mount(hostApp) {
      app = hostApp;
      time = 0;
      press = null;
      ripples.length = 0;
      cachedBox = null;
      cachedLayout = null;
    },

    unmount() {
      press = null;
      ripples.length = 0;
      cachedBox = null;
      cachedLayout = null;
      app = null;
    },

    onLayout(sizeChanged) {
      if (sizeChanged) press = null;
      cachedBox = null;
      cachedLayout = null;
    },

    cancelPress() {
      press = null;
    },

    layout,

    update(dt) {
      time += dt;
      if (cardState.feedPulse > 0) {
        cardState.feedPulse = Math.max(0, cardState.feedPulse - dt * 3.2);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].t += dt;
        if (ripples[i].t >= RIPPLE_DURATION) ripples.splice(i, 1);
      }
      return true;
    },

    // Feed 仅响应独立单击：按下只做微缩反馈，抬起且未滑动、未超时才切换配色，绝不拦截宿主上下滑翻页
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const ly = layout();
      if (!ly) return;

      if (type === 'pointerdown') {
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          if (inside(p, ly.tapZone)) {
            press = {
              id: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              time: e.timeStamp,
              moved: false,
              rect: ly.tapZone,
            };
            app.invalidate();
          }
        }
        return;
      }

      if (!press || e.pointerId !== press.id) return;

      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) {
        press.moved = true;
        app.invalidate();
      }

      if (
        type === 'pointerup' &&
        !press.moved &&
        e.timeStamp - press.time <= TAP_TIME &&
        inside(p, press.rect)
      ) {
        cyclePalette();
        const sel = getSelection();
        pushRipple(p.x, p.y, sel.palette.auraRgb);
        burst(app, p);
        app.store.syncSelection();
        app.vibrate();
      }

      if (type === 'pointerup' || type === 'pointercancel') {
        press = null;
        app.invalidate();
      }
    },

    render(ctx) {
      if (!app) return;
      const sel = getSelection();
      const ly = layout();
      showSky(ctx, app, sel.palette, time, ly && { ...ly.tapZone, h: ly.badge.y - ly.tapZone.y });
      if (!ly) return;

      const font = app.font;
      const titleFont = getFontStack('serif');
      const { cx, width, k, title, subTitle, badge, badgeY, dotsY, dotGap } = ly;

      // 1. 顶部详情页同款诱人宣传文案（两行主标题 + 两行副标题，严格水平居中）
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      titleAccents(ctx, title);
      ctx.font = '400 ' + title.fontSize + 'px ' + titleFont;
      for (let i = 0; i < title.lines.length; i++) {
        ctx.fillStyle = i ? '#ffe09b' : '#fffdf3';
        ctx.fillText(title.lines[i], cx, title.lineYs[i], width);
      }

      ctx.fillStyle = '#ddf6ee';
      ctx.font = subTitle.fontSize + 'px ' + font;
      for (let i = 0; i < subTitle.lines.length; i++) {
        ctx.fillText(subTitle.lines[i], cx, subTitle.cy + i * subTitle.lineGap, width);
      }
      ctx.restore();

      // 2. 主视觉大圣诞树（复用 shared/tree-renderer.js renderTreeCanvas 缓存渲染，物理中轴居中）
      const isPressed = Boolean(press && !press.moved);
      paintArt(ctx, app, getCurrentTreeSpec(), ly, isPressed);

      // 3. 单击切色星光波纹反馈
      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const prog = Math.min(1, rp.t / RIPPLE_DURATION);
        const alpha = (1 - prog) * 0.72;
        const radius = 28 + prog * 156;
        ctx.save();
        ctx.strokeStyle = 'rgba(' + rp.rgb + ', ' + alpha.toFixed(2) + ')';
        ctx.lineWidth = 4.5 * (1 - prog) + 1.2;
        ctx.beginPath();
        const edge = Math.acos(Math.min(1, (ly.tapZone.x + ly.tapZone.w - rp.x) / radius));
        ctx.arc(rp.x, rp.y, radius, edge, Math.PI * 2 - edge);
        ctx.stroke();
        ctx.restore();
      }

      // 4. 底部紧凑配色指示胶囊 + 6 色点（严格在安全区内居中）
      const pillW = badge.w;
      const pillH = badge.h;
      ctx.save();
      ctx.fillStyle = 'rgba(10, 12, 22, 0.56)';
      roundRect(ctx, badge.x, badge.y, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + sel.palette.auraRgb + ', 0.48)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, badge.x, badge.y, pillW, pillH, pillH / 2);
      ctx.stroke();

      const paletteName = sel.palette.name || sel.palette.label;
      const badgeText = paletteName + ' · 轻触切换配色';
      ctx.font = Math.max(20, Math.round(23 * k)) + 'px ' + font;
      const dotR = 7;
      const dotGapPx = 11;
      const maxTextW = Math.max(40, pillW - 48);
      const measuredW = Math.min(maxTextW, ctx.measureText(badgeText).width);
      const groupW = dotR * 2 + dotGapPx + measuredW;
      const groupLeft = cx - groupW / 2;

      ctx.fillStyle = sel.palette.primary;
      ctx.beginPath();
      ctx.arc(groupLeft + dotR, badgeY, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(badgeText, groupLeft + dotR * 2 + dotGapPx + measuredW / 2, badgeY, maxTextW);
      ctx.restore();

      const startX = cx - ((PALETTES.length - 1) * dotGap) / 2;
      for (let i = 0; i < PALETTES.length; i++) {
        const pal = PALETTES[i];
        const active = !cardState.useCustomColor && i === cardState.paletteIndex;
        const dx = startX + i * dotGap;
        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(dx, dotsY, active ? 7.5 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        if (active) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(dx, dotsY, 11, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
  };
}
