// 程序化发光圣诞树、深色星空与缎面蝴蝶结丝带信封渲染器
// 全程采用分层几何叠加（零 CanvasGradient、零 clip、零 shadowBlur），兼顾高画质与安卓 Krypton/Skity 兼容性。

import { roundRect, drawStar4, drawHeartPath, drawStar5Path } from './ui-kit.js';
import { getHandwriteFontStack } from './fonts.js';

export function easeOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeInOutCubic(t) {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function rgbStr(rgb, alpha) {
  return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + alpha.toFixed(3) + ')';
}

function lerpHex(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

// 全屏夜空与确定性星尘背景（16 段平滑深色夜空 + 9 层柔光星云 + 确定性闪烁星点）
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

  const cx = W * 0.5;
  const cy = focalY !== undefined ? focalY : H * 0.44;
  for (let i = 0; i < 9; i++) {
    const radius = 380 - i * 34;
    const alpha = 0.016 + i * 0.0045;
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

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
function drawTreeBase(ctx, cx, baseY, maxW, palette, time) {
  const pulse = 0.88 + 0.12 * Math.sin(time * 2.4);
  const rx = maxW * 0.96;
  const ry = Math.max(18, maxW * 0.18);

  const ringScales = [1.08, 0.82, 0.56];
  const ringAlphas = [0.22, 0.42, 0.68];
  for (let i = 0; i < ringScales.length; i++) {
    ctx.save();
    ctx.strokeStyle = 'rgba(' + palette.auraRgb + ', ' + (ringAlphas[i] * pulse).toFixed(2) + ')';
    ctx.lineWidth = i === 2 ? 3.6 : 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 12, rx * ringScales[i], ry * ringScales[i], 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + (0.24 * pulse).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 6, rx * 0.48, ry * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // 小礼盒（配色跟随主色/丝带色）
  const boxW = Math.max(36, maxW * 0.24);
  const boxH = boxW * 0.80;
  const bx = cx - boxW / 2;
  const by = baseY - boxH * 0.44;
  ctx.save();
  ctx.fillStyle = palette.ribbonDeep || palette.envelopeFlap;
  roundRect(ctx, bx, by, boxW, boxH, 6);
  ctx.fill();
  ctx.fillStyle = palette.ribbonMain || palette.envelopeBody;
  roundRect(ctx, bx + 2, by + 2, boxW - 4, boxH * 0.42, 5);
  ctx.fill();
  ctx.strokeStyle = palette.ribbonLight || palette.primary;
  ctx.lineWidth = 2;
  roundRect(ctx, bx, by, boxW, boxH, 6);
  ctx.stroke();

  ctx.fillStyle = palette.ribbonLight || palette.secondary;
  ctx.fillRect(cx - 3, by, 6, boxH);
  ctx.fillRect(bx, by + boxH * 0.42, boxW, 5);

  ctx.fillStyle = palette.ribbonSheen || palette.accent;
  ctx.beginPath();
  ctx.ellipse(cx - 7, by - 3, 6.5, 4.2, -0.35, 0, Math.PI * 2);
  ctx.ellipse(cx + 7, by - 3, 6.5, 4.2, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 树顶心形 / 星形发光装饰
function drawTreeTopper(ctx, cx, topY, size, palette, topperKind, time) {
  const pulse = 0.92 + 0.08 * Math.sin(time * 3.1);
  const r = size * pulse;

  ctx.save();
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.22)';
  ctx.beginPath();
  ctx.arc(cx, topY, r * 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', 0.34)';
  ctx.beginPath();
  ctx.arc(cx, topY, r * 1.28, 0, Math.PI * 2);
  ctx.fill();

  if (topperKind === 'heart') {
    drawHeartPath(ctx, cx, topY, r * 0.94);
    ctx.fillStyle = palette.primary;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    drawHeartPath(ctx, cx, topY, r * 0.56);
    ctx.fillStyle = palette.secondary;
    ctx.fill();
  } else {
    drawStar5Path(ctx, cx, topY, r * 1.08, r * 0.46);
    ctx.fillStyle = palette.primary;
    ctx.fill();
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawStar5Path(ctx, cx, topY, r * 0.64, r * 0.28);
    ctx.fillStyle = palette.accent;
    ctx.fill();
  }
  ctx.restore();

  drawStar4(ctx, cx, topY, r * 0.78, '#ffffff', 0.88 * pulse);
}

// 渲染完整原比例大尺寸程序化发光圣诞树
// 支持传入 treeLayout（{ cx, apexY, treeH, maxW }）或旧式 bounds（{ x, y, w, h }）
export function drawChristmasTree(ctx, font, layoutOrBounds, treeSpec, time, opts) {
  const options = opts || {};
  const reveal = options.reveal !== undefined ? easeOutCubic(options.reveal) : 1;

  let cx;
  let topY;
  let treeH;
  let maxW;
  if (layoutOrBounds && layoutOrBounds.cx !== undefined && layoutOrBounds.maxW !== undefined) {
    cx = layoutOrBounds.cx;
    treeH = layoutOrBounds.treeH;
    topY = layoutOrBounds.apexY + (1 - reveal) * 28;
    maxW = layoutOrBounds.maxW;
  } else {
    cx = layoutOrBounds.x + layoutOrBounds.w * 0.5;
    treeH = layoutOrBounds.h * 0.82;
    topY = layoutOrBounds.y + layoutOrBounds.h * 0.11 + (1 - reveal) * 28;
    maxW = Math.min(layoutOrBounds.w * 0.42, treeH * 0.38);
  }
  const baseY = topY + treeH;
  const palette = treeSpec.palette;
  const coreDark = palette.coreDark || [34, 18, 42];
  const foliageDeep = palette.foliageDeep || [156, 62, 132];
  const foliageMid = palette.foliageMid || [255, 118, 190];
  const foliageTip = palette.foliageTip || [255, 224, 244];

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, reveal));

  // 1. 树体多层次柔光背晕 + 深暗树心体积轮廓（避免平面单色）
  const coneCenterY = topY + treeH * 0.58;
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.11)';
  ctx.beginPath();
  ctx.ellipse(cx, coneCenterY, maxW * 1.12, treeH * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = rgbStr(foliageDeep, 0.14);
  ctx.beginPath();
  ctx.ellipse(cx, coneCenterY + 14, maxW * 0.78, treeH * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // 深色树体内核（形成立体层次与前景高光反差）
  ctx.fillStyle = rgbStr(coreDark, 0.42);
  ctx.beginPath();
  ctx.moveTo(cx, topY + treeH * 0.04);
  ctx.lineTo(cx + maxW * 0.84, baseY);
  ctx.lineTo(cx - maxW * 0.84, baseY);
  ctx.closePath();
  ctx.fill();

  // 2. 底座光环与礼盒
  drawTreeBase(ctx, cx, baseY, maxW, palette, time);

  // 3. 螺旋灯带背面段（depth < 0）
  const pts = treeSpec.ribbonPoints;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgbStr(foliageDeep, 0.36);
  ctx.lineWidth = 8.5;
  let penDown = false;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const px = cx + p.xNorm * maxW;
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

  // 4. 外圈星尘光晕粒子（收敛于 ±1.20 * maxW 内）
  if (treeSpec.haloDots) {
    for (let i = 0; i < treeSpec.haloDots.length; i++) {
      const h = treeSpec.haloDots[i];
      const hx = cx + h.xNorm * maxW;
      const hy = topY + h.yNorm * treeH;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * h.speed + h.phase));
      ctx.fillStyle = rgbStr(foliageTip, tw * 0.48);
      ctx.beginPath();
      ctx.arc(hx, hy, h.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. 四层星屑松针树体粒子（coreDark / foliageDeep / foliageMid / foliageTip / white）
  const foliage = treeSpec.foliage;
  for (let i = 0; i < foliage.length; i++) {
    const f = foliage[i];
    const px = cx + f.xNorm * maxW;
    const py = topY + f.yNorm * treeH;
    const tw = 0.44 + 0.56 * (0.5 + 0.5 * Math.sin(time * f.speed + f.phase));
    const depthFade = f.depth > -0.15 ? 1 : 0.52;
    if (f.layer === 'core') {
      ctx.fillStyle = rgbStr(coreDark, (0.55 + tw * 0.35) * depthFade);
    } else if (f.layer === 'deep') {
      ctx.fillStyle = rgbStr(foliageDeep, (0.45 + tw * 0.50) * depthFade);
    } else if (f.layer === 'mid') {
      ctx.fillStyle = rgbStr(foliageMid, (0.44 + tw * 0.54) * depthFade);
    } else if (f.layer === 'tip') {
      ctx.fillStyle = rgbStr(foliageTip, (0.48 + tw * 0.50) * depthFade);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + ((0.52 + tw * 0.46) * depthFade).toFixed(2) + ')';
    }
    ctx.beginPath();
    ctx.arc(px, py, f.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. 螺旋霓虹灯带正面段（3 遍发光叠加）
  const passes = [
    { width: 17, color: 'rgba(' + palette.auraRgb + ', 0.24)' },
    { width: 7.2, color: palette.primary },
    { width: 2.6, color: palette.accent },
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
      const px = cx + pt.xNorm * maxW;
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
    const px = cx + pt.xNorm * maxW;
    const py = topY + pt.yNorm * treeH;
    const glow = 0.65 + 0.35 * Math.sin(time * 3.2 + pt.phase);
    ctx.fillStyle = 'rgba(255, 255, 255, ' + glow.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(px, py, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 7. 彩光挂球装饰
  for (let i = 0; i < treeSpec.ornaments.length; i++) {
    const o = treeSpec.ornaments[i];
    const ox = cx + o.xNorm * maxW;
    const oy = topY + o.yNorm * treeH;
    const pulse = 0.78 + 0.22 * Math.sin(time * 2.5 + o.phase);
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.32)';
    ctx.beginPath();
    ctx.arc(ox, oy, o.size * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = o.highlight ? palette.accent : palette.secondary;
    ctx.beginPath();
    ctx.arc(ox, oy, o.size * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. 呼吸闪烁四角星芒
  for (let i = 0; i < treeSpec.stars.length; i++) {
    const st = treeSpec.stars[i];
    const sx = cx + st.xNorm * maxW;
    const sy = topY + st.yNorm * treeH;
    const alpha = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(time * st.speed + st.phase));
    drawStar4(ctx, sx, sy, st.size, i % 2 === 0 ? '#ffffff' : palette.secondary, alpha);
  }

  // 9. 树顶发光装饰
  const topSize = Math.max(22, Math.min(34, treeH * 0.056));
  drawTreeTopper(ctx, cx, topY - topSize * 0.85, topSize, palette, treeSpec.topperKind, time);

  ctx.restore();
}

// 缎面蝴蝶结丝带（双环 + 两尾 + 结心 + 缎面高光），颜色自动跟随配色，支持开封解开动画 untie ∈ [0, 1]
export function drawSatinBow(ctx, cx, cy, scale, palette, untie, time) {
  const u = easeInOutCubic(Math.max(0, Math.min(1, untie || 0)));
  if (u >= 0.99) return;

  const main = palette.ribbonMain || palette.primary || '#e8569c';
  const light = palette.ribbonLight || palette.secondary || '#ffb3da';
  const deep = palette.ribbonDeep || palette.envelopeLining || '#8c2159';
  const sheen = palette.ribbonSheen || '#fff4fa';
  const breath = 1 + 0.018 * Math.sin((time || 0) * 2.6);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale * breath, scale * breath);
  ctx.globalAlpha *= Math.max(0, 1 - Math.max(0, (u - 0.35) / 0.65));

  // 柔和星光底晕
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, 74 * (1 - u * 0.25), 0, Math.PI * 2);
  ctx.fill();

  // 两根燕尾丝带（开封时向外侧垂落舒展）
  const drawTail = function (dir) {
    ctx.save();
    ctx.translate(dir * u * 36, u * 26);
    ctx.rotate(dir * (0.04 + u * 0.42));
    ctx.scale(dir, 1);

    // 丝带深色暗影底边
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(4, 6);
    ctx.bezierCurveTo(24, 18, 42, 36, 62, 59);
    ctx.lineTo(43, 53);
    ctx.lineTo(36, 70);
    ctx.bezierCurveTo(22, 48, 11, 29, -2, 12);
    ctx.closePath();
    ctx.fill();

    // 丝带主体缎面
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.bezierCurveTo(22, 16, 40, 34, 58, 56);
    ctx.lineTo(41, 51);
    ctx.lineTo(35, 66);
    ctx.bezierCurveTo(21, 45, 11, 27, -2, 10);
    ctx.closePath();
    ctx.fill();

    // 丝带中段亮缎面
    ctx.fillStyle = light;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.moveTo(7, 8);
    ctx.bezierCurveTo(22, 20, 36, 35, 50, 52);
    ctx.lineTo(41, 50);
    ctx.bezierCurveTo(29, 36, 17, 23, 3, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 丝带高光细线
    ctx.save();
    ctx.translate(dir * u * 36, u * 26);
    ctx.rotate(dir * (0.04 + u * 0.42));
    ctx.scale(dir, 1);
    ctx.strokeStyle = sheen;
    ctx.globalAlpha *= 0.72;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 10);
    ctx.bezierCurveTo(22, 24, 34, 38, 45, 50);
    ctx.stroke();
    ctx.restore();
  };

  drawTail(-1);
  drawTail(1);

  // 左右双环缎面蝴蝶结（外瓣 + 浅缎反光 + 内褶暗影 + 顶脊丝光）
  const drawLoop = function (dir) {
    ctx.save();
    ctx.translate(dir * u * 44, -u * 14);
    ctx.rotate(dir * (-u * 0.45));
    ctx.scale(dir * (1 - u * 0.14), 1 - u * 0.18);

    // 外瓣深色衬影
    ctx.fillStyle = deep;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.bezierCurveTo(30, -37, 81, -33, 77, 0);
    ctx.bezierCurveTo(75, 27, 30, 29, 4, 8);
    ctx.closePath();
    ctx.fill();

    // 外瓣主体色
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.bezierCurveTo(28, -35, 76, -31, 73, -2);
    ctx.bezierCurveTo(71, 23, 29, 25, 4, 6);
    ctx.closePath();
    ctx.fill();

    // 缎面中上高光区
    ctx.fillStyle = light;
    ctx.globalAlpha *= 0.56;
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.bezierCurveTo(29, -29, 64, -26, 65, -7);
    ctx.bezierCurveTo(50, -13, 28, -12, 10, -2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha /= 0.56;

    // 环内褶皱深影
    ctx.fillStyle = deep;
    ctx.globalAlpha *= 0.72;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.bezierCurveTo(26, -14, 54, -11, 53, 1);
    ctx.bezierCurveTo(51, 11, 26, 11, 10, 3);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha /= 0.72;

    // 顶脊缎面高光丝线
    ctx.strokeStyle = sheen;
    ctx.globalAlpha *= 0.85;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -10);
    ctx.bezierCurveTo(32, -25, 58, -22, 65, -8);
    ctx.stroke();

    // 外缘星光细边
    ctx.strokeStyle = light;
    ctx.globalAlpha *= 0.58;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.bezierCurveTo(28, -35, 76, -31, 73, -2);
    ctx.bezierCurveTo(71, 23, 29, 25, 4, 6);
    ctx.stroke();

    ctx.restore();
  };

  drawLoop(-1);
  drawLoop(1);

  // 饱满缎面结心
  const knotScale = 1 - u * 0.45;
  ctx.save();
  ctx.scale(knotScale, knotScale);
  ctx.fillStyle = deep;
  roundRect(ctx, -16, -12, 32, 28, 11);
  ctx.fill();

  ctx.fillStyle = main;
  roundRect(ctx, -15, -13, 30, 26, 10);
  ctx.fill();

  ctx.strokeStyle = light;
  ctx.lineWidth = 1.6;
  roundRect(ctx, -15, -13, 30, 26, 10);
  ctx.stroke();

  // 结心缎面高光椭圆
  ctx.fillStyle = sheen;
  ctx.globalAlpha *= 0.76;
  ctx.beginPath();
  ctx.ellipse(-2, -6, 9, 3.2, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 结心星芒闪光
  drawStar4(ctx, 0, -2, 13 * knotScale, sheen, 0.88 * (1 - u));

  ctx.restore();
}

// 渲染带缎面蝴蝶结丝带的豪华圣诞信封（Feed 封面 & 详情信封态/开封动画共用）
export function drawEnvelope(ctx, uiFont, rect, selection, time, opts) {
  const options = opts || {};
  const palette = selection.palette;
  const openProgress = Math.max(0, Math.min(1, options.openProgress || 0));
  const openEase = easeOutCubic(openProgress);
  // 开封三段编排：0~0.38 解丝带与蝴蝶结 → 0.16~0.68 翻盖开封与光柱涌出 → 0.56~1.0 信封淡退
  const ribbonUntie = Math.max(0, Math.min(1, openProgress / 0.38));
  const flapPhase = Math.max(0, Math.min(1, (openProgress - 0.14) / 0.52));
  const flapEase = easeOutCubic(flapPhase);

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

  // 信封背后柔和霓虹光晕
  const auraAlpha = 0.18 + openEase * 0.35 + (options.pulse || 0) * 0.14;
  ctx.fillStyle = 'rgba(' + palette.auraRgb + ', ' + Math.min(0.65, auraAlpha).toFixed(2) + ')';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.62, h * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();

  // 开封升腾光柱与星尘
  if (flapEase > 0.08) {
    const beamAlpha = Math.sin(Math.min(1, flapEase) * Math.PI) * 0.74;
    const beamH = h * (0.65 + flapEase * 1.55);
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

    for (let i = 0; i < 14; i++) {
      const t = (i + 0.5) / 14;
      const sx = x + w * (0.18 + t * 0.64) + Math.sin(i * 2.1 + flapEase * 5) * 14;
      const sy = y - flapEase * h * (0.35 + (i % 5) * 0.24);
      drawStar4(ctx, sx, sy, 5 + (i % 3) * 2.5, i % 2 === 0 ? '#ffffff' : palette.secondary, beamAlpha);
    }
  }

  // 信封内衬
  ctx.fillStyle = palette.envelopeLining;
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();

  // 藏在信封里的微光圣诞树剪影（翻盖渐显）
  if (flapEase > 0.04) {
    const peekLift = flapEase * h * 0.38;
    ctx.save();
    ctx.fillStyle = 'rgba(' + palette.secondaryRgb + ', ' + Math.min(0.9, 0.3 + flapEase * 0.7).toFixed(2) + ')';
    ctx.beginPath();
    ctx.moveTo(cx, y + h * 0.16 - peekLift);
    ctx.lineTo(cx + w * 0.22, y + h * 0.64 - peekLift * 0.5);
    ctx.lineTo(cx - w * 0.22, y + h * 0.64 - peekLift * 0.5);
    ctx.closePath();
    ctx.fill();
    drawStar4(ctx, cx, y + h * 0.14 - peekLift, 11, '#ffffff', Math.min(1, flapEase * 1.4));
    ctx.restore();
  }

  // 信封主体口袋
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

  // 竖向与横向环绕丝带（随 ribbonUntie 向两侧/上下回缩解开）
  const bandAlpha = Math.max(0, 1 - ribbonUntie * 1.15);
  if (bandAlpha > 0.02) {
    const bandMain = palette.ribbonMain || palette.primary;
    const bandDeep = palette.ribbonDeep || palette.envelopeLining;
    const bandSheen = palette.ribbonSheen || '#ffffff';
    const bandH = Math.max(14, h * 0.068);
    const bandY = y + h * 0.52 - bandH / 2;
    const retractX = w * 0.46 * easeInOutCubic(ribbonUntie);
    const halfSpan = Math.max(0, w / 2 - retractX);

    ctx.save();
    ctx.globalAlpha *= bandAlpha;
    // 横向双侧缎带（解开时向左右收退）
    const drawBandSegment = function (bx, bw) {
      if (bw <= 2) return;
      ctx.fillStyle = bandDeep;
      ctx.fillRect(bx, bandY - 1.5, bw, bandH + 3);
      ctx.fillStyle = bandMain;
      ctx.fillRect(bx, bandY, bw, bandH);
      ctx.fillStyle = bandSheen;
      ctx.globalAlpha *= 0.45;
      ctx.fillRect(bx, bandY + 2.5, bw, 2.4);
      ctx.globalAlpha /= 0.45;
    };
    drawBandSegment(x + 3, halfSpan);
    drawBandSegment(x + w - 3 - halfSpan, halfSpan);

    // 竖向中轴丝带
    const vBandW = Math.max(12, w * 0.036);
    const retractY = h * 0.42 * easeInOutCubic(ribbonUntie);
    const vSpan = Math.max(0, h / 2 - retractY);
    ctx.fillStyle = bandDeep;
    ctx.fillRect(cx - vBandW / 2 - 1.5, y + 3, vBandW + 3, vSpan);
    ctx.fillRect(cx - vBandW / 2 - 1.5, y + h - 3 - vSpan, vBandW + 3, vSpan);
    ctx.fillStyle = bandMain;
    ctx.fillRect(cx - vBandW / 2, y + 3, vBandW, vSpan);
    ctx.fillRect(cx - vBandW / 2, y + h - 3 - vSpan, vBandW, vSpan);
    ctx.restore();
  }

  // 金/霓虹双层边框
  ctx.strokeStyle = palette.envelopeTrim;
  ctx.lineWidth = 3.2;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 15);
  ctx.stroke();

  // 顶部翻盖
  const flapTipY = (y + h * 0.54) * (1 - flapEase) + (y - h * 0.42) * flapEase;
  ctx.fillStyle = flapEase > 0.5 ? palette.envelopeLining : palette.envelopeFlap;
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

  // 封口发光火漆印（闭合时位于丝带结心之下，随翻盖渐隐）
  if (flapEase < 0.72) {
    const sealAlpha = 1 - flapEase / 0.72;
    const sealR = Math.min(28, h * 0.115);
    const sealPulse = 0.94 + 0.06 * Math.sin(time * 3.4);
    ctx.save();
    ctx.globalAlpha *= sealAlpha;
    ctx.fillStyle = 'rgba(' + palette.auraRgb + ', 0.34)';
    ctx.beginPath();
    ctx.arc(cx, flapTipY, sealR * 1.48 * sealPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.sealColor;
    ctx.beginPath();
    ctx.arc(cx, flapTipY, sealR * sealPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (palette.topper === 'heart') {
      drawHeartPath(ctx, cx, flapTipY + 1, sealR * 0.44);
    } else {
      drawStar5Path(ctx, cx, flapTipY, sealR * 0.52, sealR * 0.23);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  // 缎面蝴蝶结（坐落于翻盖尖端丝带交汇处，随 ribbonUntie 解开飘散）
  const bowScale = Math.max(0.54, Math.min(0.94, w / 445));
  drawSatinBow(ctx, cx, flapTipY - 6, bowScale, palette, ribbonUntie, time);

  // 信封下部的收件人手写铭牌（带柔和深底衬托，确保在竖向丝带与蝴蝶结燕尾下方依然清晰高对比）
  const labelY = y + h * 0.805;
  const hwFont = selection.font ? getHandwriteFontStack(selection.font.id) : uiFont;
  const recipientLine = options.caption || ('To: ' + selection.name.label);
  const plateW = Math.min(w - 32, Math.max(180, w * 0.72));
  const plateH = options.subCaption ? h * 0.27 : h * 0.19;
  const plateY = labelY - (options.subCaption ? h * 0.085 : plateH / 2);
  ctx.save();
  ctx.fillStyle = 'rgba(8, 6, 16, 0.56)';
  roundRect(ctx, cx - plateW / 2, plateY, plateW, plateH, 14);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nameFontPx = Math.max(30, Math.round(h * 0.135));
  ctx.font = nameFontPx + 'px ' + hwFont;
  ctx.fillStyle = 'rgba(4, 3, 10, 0.82)';
  ctx.fillText(recipientLine, cx + 1.4, labelY + 1.8, w - 44);
  ctx.fillStyle = palette.textMain || palette.accent;
  ctx.fillText(recipientLine, cx, labelY, w - 44);

  if (options.subCaption) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.font = Math.max(21, Math.round(h * 0.080)) + 'px ' + uiFont;
    ctx.fillText(options.subCaption, cx, y + h * 0.915, w - 44);
  }

  // 四角星芒装饰
  const starAlpha = 0.55 + 0.45 * Math.sin(time * 2.8);
  drawStar4(ctx, x + 26, y + 26, 7, palette.secondary, starAlpha);
  drawStar4(ctx, x + w - 26, y + 26, 7, '#ffffff', 1 - starAlpha * 0.35);
  drawStar4(ctx, x + w - 28, y + h - 26, 6, palette.secondary, starAlpha);

  ctx.restore();
}
