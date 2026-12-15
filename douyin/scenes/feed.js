// Feed 封面场景（独立文件，遵循 container.md Feed 规范）：
//   - 展示深色星空下的缎面蝴蝶结丝带圣诞信封封面，一眼看懂「信封里藏着圣诞树」
//   - 仅支持独立单击：点信封切换预览配色并触发星光波纹反馈，禁止双击/连击/拖动/滑动/长按
//   - 无业务弹窗、Toast、二级面板；不自绘与平台主按钮竞争的「进入详情」按钮
//   - 全部核心文字与可点热区位于 app.box 安全区内，命中区 >= 88×88

import {
  PALETTES,
  cardState,
  getSelection,
  cyclePalette,
} from '../card-data.js';
import { inside, roundRect, centerSafeBox } from '../ui-kit.js';
import { showSky } from '../stage.js';
import { showEnvelope } from '../envelope-frames.js';

const DESIGN_W = 720;
const TAP_SLOP = 22;
const TAP_TIME = 750;
const MAX_RIPPLES = 10;
const RIPPLE_DURATION = 0.55;

// 纯函数布局：供渲染、命中检测和单元测试共用。
// 通过共享 centerSafeBox 将构图基准锁死在物理屏幕中轴（canvasWidth / 2），
// 右侧避让区只通过对称留边/缩尺寸/换行避让，绝不移动中轴。
export function computeFeedLayout(box, opts = {}) {
  const canvasWidth = opts.canvasWidth ?? box.canvasWidth ?? DESIGN_W;
  const safeBox = centerSafeBox(box, canvasWidth);
  const w = safeBox.width;
  const h = safeBox.height;
  const cx = safeBox.cx;
  const k = Math.min(1, w / 460, h / 760);

  const titleY = safeBox.top + Math.max(40, h * 0.09);
  const subTitleY = titleY + Math.max(46, 52 * k);
  const subTitleLines = w < 420
    ? ['点信封切换配色', '进详情定制贺卡']
    : ['点信封切换配色 · 进详情定制贺卡'];
  const subTitleLineGap = Math.max(28, Math.round(34 * k));
  const subTitleBottomY = subTitleY + (subTitleLines.length - 1) * subTitleLineGap;

  const envW = Math.min(w, Math.max(Math.min(220, w), Math.min(448, Math.round(w * 0.94))));
  const envH = Math.max(
    Math.min(150, Math.round(h * 0.38)),
    Math.min(292, Math.round(envW * 0.65), Math.round(h * 0.38))
  );
  const minEnvY = subTitleBottomY + Math.max(28, Math.round(36 * k));
  const maxEnvY = safeBox.bottom - envH - Math.max(110, h * 0.16);
  const idealEnvY = safeBox.top + (h - envH) * 0.50;
  const envY = Math.min(maxEnvY, Math.max(minEnvY, idealEnvY));

  const envelope = {
    x: cx - envW / 2,
    y: envY,
    w: envW,
    h: envH,
  };

  const badgeW = Math.min(w, 384);
  const badgeH = 44;
  const badgeY = Math.min(safeBox.bottom - 72, envelope.y + envelope.h + Math.max(42, h * 0.065));
  const badge = {
    x: cx - badgeW / 2,
    y: badgeY - badgeH / 2,
    w: badgeW,
    h: badgeH,
    cx,
    cy: badgeY,
  };

  const dotsY = Math.min(safeBox.bottom - 24, badgeY + 46);
  const dotGap = Math.min(28, Math.max(16, Math.floor((w - 28) / Math.max(1, PALETTES.length - 1))));
  const titleH = Math.max(32, Math.round(52 * k));
  const title = {
    x: safeBox.left,
    y: titleY - titleH / 2,
    w,
    h: titleH,
    cx,
    cy: titleY,
  };
  const subH = subTitleLines.length > 1 ? subTitleLineGap + Math.round(30 * k) : Math.round(32 * k);
  const subTitle = {
    x: safeBox.left,
    y: subTitleY - Math.round(16 * k),
    w,
    h: subH,
    cx,
    cy: subTitleY,
    lines: subTitleLines,
    lineGap: subTitleLineGap,
  };

  return {
    box,
    safeBox,
    canvasWidth,
    cx,
    width: w,
    height: h,
    k,
    titleY,
    subTitleY,
    subTitleLines,
    title,
    subTitle,
    envelope,
    badgeY,
    badge,
    dotsY,
    dotGap,
    hitRects: [
      { id: 'feed-envelope', rect: envelope },
    ],
  };
}

export function createScene() {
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

    // Feed 仅响应独立单击：按下只做视觉反馈，抬起且未滑动才切换预览配色，绝不拦截宿主上下滑翻页
    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const ly = layout();
      if (!ly) return;

      if (type === 'pointerdown') {
        if (!press || e.timeStamp - press.time > TAP_TIME) {
          if (inside(p, ly.envelope)) {
            press = {
              id: e.pointerId,
              x: e.clientX,
              y: e.clientY,
              time: e.timeStamp,
              moved: false,
              rect: ly.envelope,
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
        pushRipple(
          press.rect.x + press.rect.w / 2,
          press.rect.y + press.rect.h / 2,
          sel.palette.auraRgb
        );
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
      showSky(ctx, app, sel.palette, time);
      if (!ly) return;

      const font = app.font;
      const { cx, width, k, envelope, titleY, subTitle, badge, badgeY, dotsY, dotGap } = ly;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 ' + Math.round(48 * k) + 'px ' + font;
      ctx.fillText(app.title, cx, titleY, width);

      ctx.fillStyle = sel.palette.secondary;
      ctx.font = Math.round(28 * k) + 'px ' + font;
      for (let i = 0; i < subTitle.lines.length; i++) {
        ctx.fillText(subTitle.lines[i], cx, subTitle.cy + i * subTitle.lineGap, width);
      }
      ctx.restore();

      for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const prog = Math.min(1, rp.t / RIPPLE_DURATION);
        const alpha = (1 - prog) * 0.75;
        ctx.save();
        ctx.strokeStyle = 'rgba(' + rp.rgb + ', ' + alpha.toFixed(2) + ')';
        ctx.lineWidth = 5 * (1 - prog) + 1.5;
        roundRect(
          ctx,
          envelope.x - prog * 36,
          envelope.y - prog * 28,
          envelope.w + prog * 72,
          envelope.h + prog * 56,
          24 + prog * 14
        );
        ctx.stroke();
        ctx.restore();
      }

      const isPressed = Boolean(press && !press.moved);
      showEnvelope(ctx, envelope, sel, 0, isPressed);

      const pillW = badge.w;
      const pillH = badge.h;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      roundRect(ctx, badge.x, badge.y, pillW, pillH, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + sel.palette.auraRgb + ', 0.45)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, badge.x, badge.y, pillW, pillH, 22);
      ctx.stroke();

      const badgeText = 'To: ' + sel.name.label + ' · ' + sel.palette.label;
      ctx.font = Math.max(22, Math.round(26 * k)) + 'px ' + font;
      const dotR = 8;
      const dotGapPx = 12;
      const maxTextW = Math.max(40, pillW - 52);
      const measuredW = Math.min(maxTextW, ctx.measureText(badgeText).width);
      const groupW = dotR * 2 + dotGapPx + measuredW;
      const groupLeft = cx - groupW / 2;

      ctx.fillStyle = sel.palette.primary;
      ctx.beginPath();
      ctx.arc(groupLeft + dotR, badgeY, dotR, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillText(badgeText, groupLeft + dotR * 2 + dotGapPx + measuredW / 2, badgeY, maxTextW);
      ctx.restore();

      const startX = cx - ((PALETTES.length - 1) * dotGap) / 2;
      for (let i = 0; i < PALETTES.length; i++) {
        const pal = PALETTES[i];
        const active = !cardState.useCustomColor && i === cardState.paletteIndex;
        const dx = startX + i * dotGap;
        ctx.fillStyle = pal.primary;
        ctx.beginPath();
        ctx.arc(dx, dotsY, active ? 8.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        if (active) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(dx, dotsY, 12, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
  };
}
