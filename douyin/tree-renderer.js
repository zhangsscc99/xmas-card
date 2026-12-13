// 程序化发光圣诞树、深色星空与豪华圣诞信封渲染器
// 采用分层半透明几何叠加替代跨帧缓存 CanvasGradient，兼顾画质与安卓 Krypton/Skity 兼容性。

import { roundRect, drawStar4, drawHeartPath, drawStar5Path } from './ui-kit.js';

export function easeOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

// 全屏夜空与确定性星尘背景（多段平滑过渡 + 柔和星云光晕）
function lerpHex(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

export function drawNightSky(ctx, canvas, applyDesignTransform, W, H, palette, skyStars, time, focalY) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cw = canvas.width;
  const ch = canvas.height;
  const bands = palette.sky;
  const segments = 16;
  const step = Math.ceil(ch / segments);
  for (let i = 0; i < segments; i++) {
    const pos = (i / (segments - 1)) * (bands.length - 1);
    const idx = Math.min(bands.length - 2, Math.floor(pos));
    const frac = pos - idx;
    ctx.fillStyle = lerpHex(bands[idx], bands[idx + 1], frac);
    ctx.fillRect(0, i * step, cw, step + 2);
  }

  applyDesignTransform(ctx);

  // 柔和同心星云光晕（9 层低透明度叠加，消除硬环边界）
  const cx = W * 0.5;
  const cy = focalY !== undefined ? focalY : H * 0.44;
  for (let i = 0; i < 9; i++) {
    const radius = 360 - i * 32;
    const alpha = 0.018 + i * 0.005;
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 确定性背景星点
  if (skyStars && skyStars.length) {
    for (let i = 0; i < skyStars.length; i++) {
      const s = skyStars[i];
      const twinkle = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase));
      const x = s.x * W;
      const y = s.y * H;
      ctx.fillStyle = s.bright
        ? 'rgba(' + palette.secondaryRgb + ', ' + (twinkle * 0.88).toFixed(2) + ')'
        : 'rgba(255, 255, 255, ' + (twinkle * 0.62).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// 发光底座 + 丝带礼盒
function drawTreeBase(ctx, cx, baseY, treeW, palette, time) {
  const pulse = 0.88 + 0.12 * Math.sin(time * 2.4);
  const rx = treeW * 0.56;
  const ry = Math.max(18, treeW * 0.11);

  // 3 层同心发光椭圆光环
  const ringScales = [1.06, 0.8, 0.54];
  const ringAlphas = [0.22, 0.42, 0.68];
  for (let i = 0; i < ringScales.length; i++) {
    ctx.save();
    ctx.strokeStyle = 'rgba(' + palette.auraRgb + ', ' + (ringAlphas[i] * pulse).toFixed(2) + ')';
    ctx.lineWidth = i === 2 ? 3.5 : 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 12, rx * ringScales[i], ry * ringScales[i], 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 底部暖光晕
  ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + (0.24 * pulse).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 6, rx * 0.46, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // 小礼盒（呼应参考图树底礼盒）
  const boxW = Math.max(28, treeW * 0.135);
  const boxH = boxW * 0.82;
  const bx = cx - boxW / 2;
  const by = baseY - boxH * 0.45;
  ctx.save();
  ctx.fillStyle = palette.envelopeFlap;
  roundRect(ctx, bx, by, boxW, boxH, 5);
  ctx.fill();
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 2;
  roundRect(ctx, bx, by, boxW, boxH, 5);
  ctx.stroke();
  // 十字丝带
  ctx.fillStyle = palette.secondary;
  ctx.fillRect(cx - 2.5, by, 5, boxH);
  ctx.fillRect(bx, by + boxH * 0.42, boxW, 4.5);
  // 顶部光亮小蝴蝶结
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(cx - 5, by - 2, 4.2, 0, Math.PI * 2);
  ctx.arc(cx + 5, by - 2, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 树顶心形 / 星形发光装饰
function drawTreeTopper(ctx, cx, topY, size, palette, topperKind, time) {
  const pulse = 0.9 + 0.1 * Math.sin(time * 3.1);
  const r = size * pulse;

  // 外层柔光圈
  ctx.save();
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.24)';
  ctx.beginPath();
  ctx.arc(cx, topY, r * 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', 0.34)';
  ctx.beginPath();
  ctx.arc(cx, topY, r * 1.25, 0, Math.PI * 2);
  ctx.fill();

  if (topperKind === 'heart') {
    drawHeartPath(ctx, cx, topY, r * 0.92);
    ctx.fillStyle = palette.primary;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawHeartPath(ctx, cx, topY, r * 0.54);
    ctx.fillStyle = palette.secondary;
    ctx.fill();
  } else {
    drawStar5Path(ctx, cx, topY, r * 1.05, r * 0.45);
    ctx.fillStyle = palette.primary;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawStar5Path(ctx, cx, topY, r * 0.62, r * 0.26);
    ctx.fillStyle = palette.accent;
    ctx.fill();
  }
  ctx.restore();

  drawStar4(ctx, cx, topY, r * 0.72, '#ffffff', 0.85 * pulse);
}

// 渲染完整程序化发光圣诞树
export function drawChristmasTree(ctx, font, bounds, treeSpec, time, opts) {
  const options = opts || {};
  const reveal = options.reveal !== undefined ? easeOutCubic(options.reveal) : 1;
  const cx = bounds.x + bounds.w * 0.5;
  const treeH = bounds.h * 0.84;
  const topY = bounds.y + bounds.h * 0.11 + (1 - reveal) * 28;
  const baseY = topY + treeH;
  const treeW = Math.min(bounds.w * 0.90, treeH * 0.88);
  const spreadX = Math.min(treeH, bounds.w * 0.96);
  const palette = treeSpec.palette;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, reveal));

  // 1. 树体柔光背晕
  const coneCenterY = topY + treeH * 0.58;
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.11)';
  ctx.beginPath();
  ctx.ellipse(cx, coneCenterY, treeW * 0.46, treeH * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', 0.08)';
  ctx.beginPath();
  ctx.ellipse(cx, coneCenterY + 12, treeW * 0.30, treeH * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 底座光环与礼盒
  drawTreeBase(ctx, cx, baseY, treeW, palette, time);

  // 3. 螺旋灯带背面段（depth < 0）
  const pts = treeSpec.ribbonPoints;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(' + palette.auraRgb + ', 0.26)';
  ctx.lineWidth = 7;
  let penDown = false;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const px = cx + p.xNorm * spreadX;
    const py = topY + p.yNorm * treeH;
    if (p.depth < 0) {
      if (!penDown) { ctx.moveTo(px, py); penDown = true; }
      else ctx.lineTo(px, py);
    } else {
      penDown = false;
    }
  }
  ctx.stroke();
  ctx.restore();

  // 4. 星屑松针树体粒子
  const foliage = treeSpec.foliage;
  for (let i = 0; i < foliage.length; i++) {
    const f = foliage[i];
    const px = cx + f.xNorm * spreadX;
    const py = topY + f.yNorm * treeH;
    const tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * f.speed + f.phase));
    if (f.tone < 0.46) {
      ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + (0.35 + tw * 0.6).toFixed(2) + ')';
    } else if (f.tone < 0.82) {
      ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + (0.4 + tw * 0.58).toFixed(2) + ')';
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + (0.48 + tw * 0.52).toFixed(2) + ')';
    }
    ctx.beginPath();
    ctx.arc(px, py, f.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 螺旋霓虹灯带正面段（3 遍发光叠加）
  const passes = [
    { width: 15, color: 'rgba(' + palette.auraRgb + ', 0.24)' },
    { width: 6.5, color: palette.primary },
    { width: 2.3, color: palette.accent },
  ];
  for (let pIdx = 0; pIdx < passes.length; pIdx++) {
    const pass = passes[pIdx];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    let active = false;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const px = cx + pt.xNorm * spreadX;
      const py = topY + pt.yNorm * treeH;
      if (pt.depth >= -0.15) {
        if (!active) { ctx.moveTo(px, py); active = true; }
        else ctx.lineTo(px, py);
      } else {
        active = false;
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // 沿正面灯带的发光珠点
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (!pt.bead || pt.depth < -0.1) continue;
    const px = cx + pt.xNorm * spreadX;
    const py = topY + pt.yNorm * treeH;
    const glow = 0.65 + 0.35 * Math.sin(time * 3.2 + pt.phase);
    ctx.fillStyle = 'rgba(255, 255, 255, ' + glow.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(px, py, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. 彩光挂球装饰
  for (let i = 0; i < treeSpec.ornaments.length; i++) {
    const o = treeSpec.ornaments[i];
    const ox = cx + o.xNorm * spreadX;
    const oy = topY + o.yNorm * treeH;
    const pulse = 0.78 + 0.22 * Math.sin(time * 2.5 + o.phase);
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.34)';
    ctx.beginPath();
    ctx.arc(ox, oy, o.size * 1.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.highlight ? palette.accent : palette.secondary;
    ctx.beginPath();
    ctx.arc(ox, oy, o.size * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. 呼吸闪烁四角星芒
  for (let i = 0; i < treeSpec.stars.length; i++) {
    const st = treeSpec.stars[i];
    const sx = cx + st.xNorm * spreadX;
    const sy = topY + st.yNorm * treeH;
    const alpha = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
    drawStar4(ctx, sx, sy, st.size, i % 2 === 0 ? '#ffffff' : palette.secondary, alpha);
  }

  // 8. 挂树许愿星词（可选，默认展示在详情树画面上）
  if (options.showWishTags !== false && treeSpec.wishNodes) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tagSize = Math.max(20, Math.min(24, Math.round(treeH * 0.044)));
    ctx.font = '600 ' + tagSize + 'px ' + font;
    for (let i = 0; i < treeSpec.wishNodes.length; i++) {
      const w = treeSpec.wishNodes[i];
      const wx = cx + w.xNorm * spreadX;
      const wy = topY + w.yNorm * treeH;
      const alpha = 0.76 + 0.24 * Math.sin(time * 2.0 + w.phase);
      ctx.fillStyle = 'rgba(10, 10, 20, 0.55)';
      roundRect(ctx, wx - 32, wy - 16, 64, 32, 16);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, ' + alpha.toFixed(2) + ')';
      ctx.fillText(w.text, wx, wy);
    }
    ctx.restore();
  }

  // 9. 树顶发光装饰
  const topSize = Math.max(18, Math.min(28, treeH * 0.052));
  drawTreeTopper(ctx, cx, topY - topSize * 0.42, topSize, palette, treeSpec.topperKind, time);

  ctx.restore();
}

// 渲染豪华圣诞信封（用于 Feed 封面与详情信封态/开封动画）
export function drawEnvelope(ctx, font, rect, selection, time, opts) {
  const options = opts || {};
  const palette = selection.palette;
  const openProgress = Math.max(0, Math.min(1, options.openProgress || 0));
  const openEase = easeOutCubic(openProgress);
  const floatY = Math.sin(time * 2.2) * (options.floatAmp !== undefined ? options.floatAmp : 6);
  const pressScale = options.pressed ? 0.96 : (1 + (options.pulse || 0) * 0.035);

  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2 + floatY + openEase * 56;
  const w = rect.w * pressScale;
  const h = rect.h * pressScale;
  const x = cx - w / 2;
  const y = cy - h / 2;

  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - Math.max(0, (openEase - 0.58) / 0.42));

  // 信封背后柔和霓虹光晕（暗示里面藏着发光圣诞树）
  const auraAlpha = 0.18 + openEase * 0.35 + (options.pulse || 0) * 0.14;
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + Math.min(0.65, auraAlpha).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.62, h * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();

  // 开封时从信封内升腾出的圣诞光柱与星尘
  if (openEase > 0.08) {
    const beamAlpha = Math.sin(Math.min(1, openEase) * Math.PI) * 0.72;
    const beamH = h * (0.6 + openEase * 1.5);
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + (beamAlpha * 0.45).toFixed(2) + ')';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.16, y + h * 0.08);
    ctx.lineTo(x + w * 0.84, y + h * 0.08);
    ctx.lineTo(cx + w * 0.52, y - beamH);
    ctx.lineTo(cx - w * 0.52, y - beamH);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + (beamAlpha * 0.55).toFixed(2) + ')';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.30, y + h * 0.06);
    ctx.lineTo(x + w * 0.70, y + h * 0.06);
    ctx.lineTo(cx + w * 0.24, y - beamH * 0.92);
    ctx.lineTo(cx - w * 0.24, y - beamH * 0.92);
    ctx.closePath();
    ctx.fill();

    // 升腾星屑
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const sx = x + w * (0.18 + t * 0.64) + Math.sin(i * 2.1 + openEase * 5) * 14;
      const sy = y - openEase * h * (0.35 + (i % 5) * 0.24);
      drawStar4(ctx, sx, sy, 5 + (i % 3) * 2.5, i % 2 === 0 ? '#ffffff' : palette.secondary, beamAlpha);
    }
  }

  // 信封内衬（开盖后可见）
  ctx.fillStyle = palette.envelopeLining;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();

  // 藏在信封里的微光圣诞树剪影（开盖渐显）
  if (openEase > 0.04) {
    const peekLift = openEase * h * 0.36;
    ctx.save();
    ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + Math.min(0.9, 0.3 + openEase * 0.7).toFixed(2) + ')';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.16 - peekLift);
    ctx.lineTo(cx + w * 0.22, y + h * 0.64 - peekLift * 0.5);
    ctx.lineTo(cx - w * 0.22, y + h * 0.64 - peekLift * 0.5);
    ctx.closePath();
    ctx.fill();
    drawStar4(ctx, cx, y + h * 0.14 - peekLift, 11, '#ffffff', Math.min(1, openEase * 1.4));
    ctx.restore();
  }

  // 信封主体口袋（左右与下折面）
  ctx.fillStyle = palette.envelopeBody;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();

  // 内部对角折痕线
  ctx.strokeStyle = 'rgba(' + palette.secondaryRgb + ', 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + 12, y + h - 10);
  ctx.lineTo(cx, cy + h * 0.02);
  ctx.lineTo(x + w - 12, y + h - 10);
  ctx.stroke();

  // 金/霓虹双层边框
  ctx.strokeStyle = palette.envelopeTrim;
  ctx.lineWidth = 3.2;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 15);
  ctx.stroke();

  // 顶部翻盖（随 openEase 从向下闭合翻转至向上打开）
  const flapPhase = Math.min(1, openEase * 1.5);
  const flapTipY = (y + h * 0.54) * (1 - flapPhase) + (y - h * 0.42) * flapPhase;
  ctx.fillStyle = flapPhase > 0.5 ? palette.envelopeLining : palette.envelopeFlap;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 8);
  ctx.lineTo(x + w - 6, y + 8);
  ctx.lineTo(cx, flapTipY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = palette.envelopeTrim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 8);
  ctx.lineTo(cx, flapTipY);
  ctx.lineTo(x + w - 8, y + 8);
  ctx.stroke();

  // 封口发光火漆印（闭合时在翻盖尖端，打开时渐隐）
  if (flapPhase < 0.72) {
    const sealAlpha = 1 - flapPhase / 0.72;
    const sealR = Math.min(34, h * 0.14);
    const sealPulse = 0.94 + 0.06 * Math.sin(time * 3.4);
    ctx.save();
    ctx.globalAlpha *= sealAlpha;
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.36)';
    ctx.beginPath();
    ctx.arc(cx, flapTipY, sealR * 1.48 * sealPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.sealColor;
    ctx.beginPath();
    ctx.arc(cx, flapTipY, sealR * sealPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (palette.topper === 'heart') {
      drawHeartPath(ctx, cx, flapTipY + 1, sealR * 0.46);
    } else {
      drawStar5Path(ctx, cx, flapTipY, sealR * 0.54, sealR * 0.24);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // 信封下部的收件人铭牌与主题色点
  const labelY = y + h * 0.78;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.accent;
  ctx.font = '600 ' + Math.max(28, Math.round(h * 0.125)) + 'px ' + font;
  const recipientLine = options.caption || ('To: ' + selection.name.label);
  ctx.fillText(recipientLine, cx, labelY, w - 44);

  if (options.subCaption) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = Math.max(22, Math.round(h * 0.085)) + 'px ' + font;
    ctx.fillText(options.subCaption, cx, y + h * 0.90, w - 44);
  }

  // 信封四角装饰小星芒
  const starAlpha = 0.55 + 0.45 * Math.sin(time * 2.8);
  drawStar4(ctx, x + 26, y + 26, 7, palette.secondary, starAlpha);
  drawStar4(ctx, x + w - 26, y + 26, 7, '#ffffff', 1 - starAlpha * 0.35);
  drawStar4(ctx, x + w - 28, y + h - 26, 6, palette.secondary, starAlpha);

  ctx.restore();
}
