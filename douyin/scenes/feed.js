// Feed 封面场景（独立文件，遵循 container.md Feed 规范）：
//   - 展示深色星空下的发光圣诞信封封面，一眼看懂「信封里藏着圣诞树」
//   - 仅支持独立单击：点信封切换预览配色并触发星光波纹反馈，禁止双击/连击/拖动/滑动/长按
//   - 无业务弹窗、Toast、二级面板；不自绘与平台主按钮竞争的「进入详情」按钮
//   - 全部核心文字与可点热区位于 app.box 安全区内，命中区 >= 88×88

import {
  PALETTES,
  cardState,
  getSelection,
  getCurrentTreeSpec,
  cyclePalette,
} from '../card-data.js';
import { inside, roundRect, drawStar4 } from '../ui-kit.js';
import { drawNightSky, drawEnvelope } from '../tree-renderer.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;
const MAX_RIPPLES = 10;
const RIPPLE_DURATION = 0.55;

// 纯函数布局：供渲染、命中检测和单元测试共用
export function computeFeedLayout(box) {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const cx = (box.left + box.right) / 2;
  const k = Math.min(1, w / 460, h / 760);

  const titleY = box.top + Math.max(40, h * 0.09);
  const subTitleY = titleY + Math.max(46, 52 * k);

  const envW = Math.max(220, Math.min(448, w * 0.90));
  const envH = Math.max(150, Math.min(292, Math.round(envW * 0.65), h * 0.38));
  const envY = box.top + Math.max(subTitleY - box.top + 36, (h - envH) * 0.50);

  const envelope = {
    x: cx - envW / 2,
    y: Math.min(envY, box.bottom - envH - Math.max(110, h * 0.16)),
    w: envW,
    h: envH,
  };

  const badgeY = Math.min(box.bottom - 72, envelope.y + envelope.h + Math.max(42, h * 0.065));
  const dotsY = Math.min(box.bottom - 24, badgeY + 46);

  return {
    box,
    cx,
    width: w,
    height: h,
    k,
    titleY,
    subTitleY,
    envelope,
    badgeY,
    dotsY,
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
    cachedLayout = computeFeedLayout(app.box);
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
      const spec = getCurrentTreeSpec();
      const ly = layout();
      const focalY = ly ? ly.envelope.y + ly.envelope.h * 0.45 : app.H * 0.44;

      // 全屏深色星空夜幕与主题光晕
      drawNightSky(
        ctx,
        app.canvas,
        app.applyDesignTransform,
        app.W,
        app.H,
        sel.palette,
        spec.skyStars,
        time,
        focalY
      );

      if (!ly) return;

      const font = app.font;
      const { cx, width, k, envelope, titleY, subTitleY, badgeY, dotsY } = ly;

      // 顶部标题与副标题（均在 app.box 内）
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 ' + Math.round(48 * k) + 'px ' + font;
      ctx.fillText(app.title, cx, titleY, width);

      ctx.fillStyle = sel.palette.secondary;
      ctx.font = Math.round(28 * k) + 'px ' + font;
      ctx.fillText('把发光圣诞树藏进信封里', cx, subTitleY, width);
      ctx.restore();

      // 信封背后隐约浮现的发光树尖星芒装饰（呼应「信封藏树」）
      const topStarX = envelope.x + envelope.w / 2;
      const topStarY = envelope.y - 26 + Math.sin(time * 2.2) * 5;
      drawStar4(ctx, topStarX, topStarY, 13, sel.palette.secondary, 0.72 + 0.25 * Math.sin(time * 3));
      drawStar4(ctx, topStarX - 58, envelope.y - 10, 7, '#ffffff', 0.55 + 0.3 * Math.cos(time * 2.6));
      drawStar4(ctx, topStarX + 62, envelope.y - 12, 8, sel.palette.primary, 0.6 + 0.3 * Math.sin(time * 2.4 + 1));

      // 单击切换配色时的星光波纹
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

      // 主视觉：发光圣诞信封封面
      const isPressed = Boolean(press && !press.moved);
      drawEnvelope(ctx, font, envelope, sel, time, {
        pressed: isPressed,
        pulse: cardState.feedPulse,
        caption: 'To: ' + sel.name.label,
        subCaption: '点信封预览配色 · 进详情定制贺卡',
      });

      // 当前预览配色铭牌（纯状态提示，不与平台主按钮冲突）
      const pillW = Math.min(width, 368);
      const pillH = 44;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      roundRect(ctx, cx - pillW / 2, badgeY - pillH / 2, pillW, pillH, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + sel.palette.auraRgb + ', 0.45)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, cx - pillW / 2, badgeY - pillH / 2, pillW, pillH, 22);
      ctx.stroke();

      ctx.fillStyle = sel.palette.primary;
      ctx.beginPath();
      ctx.arc(cx - pillW / 2 + 26, badgeY, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.font = Math.max(24, Math.round(26 * k)) + 'px ' + font;
      ctx.fillText('当前配色：' + sel.palette.label, cx + 10, badgeY, pillW - 56);
      ctx.restore();

      // 6 套配色预览圆点指示器
      const dotGap = 28;
      const startX = cx - ((PALETTES.length - 1) * dotGap) / 2;
      for (let i = 0; i < PALETTES.length; i++) {
        const pal = PALETTES[i];
        const active = i === cardState.paletteIndex;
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
