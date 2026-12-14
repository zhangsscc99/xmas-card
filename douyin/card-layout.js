// 单源横排手写版式 + 原比例居中大树布局引擎（与网页版 web/assets/card-layout.js 保持同源规则）
//
// 核心约束：
//   1. 彻底移除竖排与列序逻辑：收件人（✦ To <name> ✦）与祝福语均采用自然从左到右横排，
//      居于圣诞树顶饰上方的深色夜空安全带内（无树体压暗蒙版）。
//   2. 圣诞树保持原比例居中大尺寸（占画布宽 94.0% >= 92%，水平居中偏移 0%），
//      垂直按安全区 box 自适应缩放，保证树顶星/树干中轴/底座礼盒三大禁区与底部操作按钮互不遮挡。
//   3. 零压树像素保障：提供 scanTreeTopContour / measureTreePixelsInBox 逐像素扫描工具，
//      同时布局引擎严格约束 textBox.bottom <= treeTopMostY - contourSafetyGap，
//      确保文字包围盒内树体发光像素数恒等于 0。
//   4. 英文祝福语自动命中 dy.loadFont 加载的英文手写搭档字体（Caveat / Kalam / Sacramento），
//      并按字形 x-height 做光学字号补偿。

import { drawStar4 } from './ui-kit.js';
import {
  isEnglishText,
  getHandwriteFontById,
  getPartnerForFont,
  getHandwriteFontStack,
  getHandwriteLatinStack,
  getBlessingFontStack,
} from './fonts.js';

export const MAX_BLESSING_CHARS = 16;

// 与网页版一致的发光像素判定阈值
export const TREE_CONTOUR_ALPHA_MIN = 6;
export const TREE_LUMINOUS_ALPHA_MIN = 12;
export const TREE_LUMINOUS_RGB_SUM_MIN = 30;

const PUNCT_BREAK_SET = new Set([
  '，', '。', '！', '？', '、', '；', '：', '～', ',', '.', '!', '?', ';', '·', ' ',
]);

export function clampBlessing(rawBlessing) {
  const clean = String(rawBlessing || '').trim() || '圣诞快乐，岁岁常安';
  const chars = Array.from(clean);
  if (chars.length <= MAX_BLESSING_CHARS) {
    return { text: clean, truncated: false, length: chars.length };
  }
  const sliced = chars.slice(0, MAX_BLESSING_CHARS).join('').trim();
  return { text: sliced || '圣诞快乐，岁岁常安', truncated: true, length: Array.from(sliced).length };
}

export function boxesOverlap(a, b, tolerance) {
  const tol = tolerance || 0;
  return (
    a.left < b.right - tol &&
    a.right > b.left + tol &&
    a.top < b.bottom - tol &&
    a.bottom > b.top + tol
  );
}

// 横排断行：纯英文严格按词边界均衡切分（不断单词）；中文优先在标点后均衡切分
export function splitBlessingLines(rawBlessing, targetLines) {
  const clean = clampBlessing(rawBlessing).text;
  if (!targetLines || targetLines <= 1) {
    return [clean];
  }

  if (isEnglishText(clean)) {
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length <= 1) return [clean];
    let bestIdx = 1;
    let bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const leftLen = words.slice(0, i).join(' ').length;
      const rightLen = words.slice(i).join(' ').length;
      const diff = Math.abs(leftLen - rightLen);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    const line1 = words.slice(0, bestIdx).join(' ');
    const line2 = words.slice(bestIdx).join(' ');
    return line2 ? [line1, line2] : [line1];
  }

  const chars = Array.from(clean);
  if (chars.length <= 7) return [clean];

  const minCut = Math.max(2, Math.floor(chars.length * 0.34));
  const maxCut = Math.min(chars.length - 2, Math.ceil(chars.length * 0.68));
  const target = chars.length * 0.5;

  let bestCut = -1;
  let bestDist = Infinity;
  for (let i = minCut; i <= maxCut && i < chars.length - 1; i++) {
    if (PUNCT_BREAK_SET.has(chars[i])) {
      const dist = Math.abs(i + 1 - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestCut = i + 1;
      }
    }
  }

  const cut = bestCut !== -1 ? bestCut : Math.ceil(chars.length / 2);
  const line1 = chars.slice(0, cut).join('').trim();
  const line2 = chars.slice(cut).join('').trim();
  return line2 ? [line1, line2] : [line1];
}

function getEnglishOpticalBoost(partnerId) {
  if (partnerId === 'sacramento') return 1.28;
  if (partnerId === 'caveat') return 1.18;
  if (partnerId === 'kalam') return 1.08;
  return 1.14;
}

function estimateTextWidth(text, fontSize, isEn) {
  let w = 0;
  const chars = Array.from(String(text || ''));
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (/[\u4e00-\u9fff\u3400-\u4dbf\uff00-\uffef\u3000-\u303f]/.test(ch)) {
      w += fontSize * 1.02;
    } else if (/\s/.test(ch)) {
      w += fontSize * 0.34;
    } else {
      w += fontSize * (isEn ? 0.54 : 0.58);
    }
  }
  return w;
}

function readCanvasPixels(ctx) {
  const canvas = ctx && ctx.canvas ? ctx.canvas : null;
  if (canvas && canvas.data && canvas.data.length) {
    return { pxW: canvas.width, pxH: canvas.height, data: canvas.data };
  }
  if (ctx && typeof ctx.getImageData === 'function' && canvas) {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return { pxW: canvas.width, pxH: canvas.height, data: img.data };
  }
  return null;
}

// 逐列扫描透明树层画布，返回长度 designW 的 Float32Array，topContour[x] 为该列最上沿树像素的设计 Y 坐标
export function scanTreeTopContour(ctx, designW, designH) {
  const w = Math.max(1, Math.round(designW || 720));
  const h = Math.max(1, Math.round(designH || 1560));
  const contour = new Float32Array(w);
  contour.fill(h);

  const px = readCanvasPixels(ctx);
  if (!px) return contour;

  const scale = Math.min(px.pxW / w, px.pxH / h);
  const ox = (px.pxW - w * scale) / 2;
  const oy = (px.pxH - h * scale) / 2;

  for (let py = 0; py < px.pxH; py++) {
    const designY = (py - oy) / scale;
    const rowOff = py * px.pxW * 4;
    for (let x = 0; x < px.pxW; x++) {
      const a = px.data[rowOff + x * 4 + 3];
      if (a > TREE_CONTOUR_ALPHA_MIN) {
        const dx = Math.floor((x - ox) / scale);
        if (dx >= 0 && dx < w && designY < contour[dx]) {
          contour[dx] = designY;
        }
      }
    }
  }
  return contour;
}

// 实测透明树层画布上 textBox 包围盒内的树体像素统计（用于零压树自动化断言与样张标注）
export function measureTreePixelsInBox(ctx, textBox, designW, designH, topContour) {
  const w = designW || 720;
  const h = designH || 1560;
  const px = readCanvasPixels(ctx);
  if (!px) {
    return {
      totalBoxPixels: 0,
      nonEmptyPixels: 0,
      luminousPixels: 0,
      brightLuminousPixels: 0,
      luminousRatioInBox: 0,
      minClearanceGapDesign: null,
    };
  }

  const scale = Math.min(px.pxW / w, px.pxH / h);
  const ox = (px.pxW - w * scale) / 2;
  const oy = (px.pxH - h * scale) / 2;

  const x0 = Math.max(0, Math.floor(textBox.left * scale + ox));
  const x1 = Math.min(px.pxW - 1, Math.ceil(textBox.right * scale + ox));
  const y0 = Math.max(0, Math.floor(textBox.top * scale + oy));
  const y1 = Math.min(px.pxH - 1, Math.ceil(textBox.bottom * scale + oy));

  let totalBoxPixels = 0;
  let nonEmptyPixels = 0;
  let luminousPixels = 0;
  let brightLuminousPixels = 0;

  for (let py = y0; py <= y1; py++) {
    const rowOff = py * px.pxW * 4;
    for (let x = x0; x <= x1; x++) {
      totalBoxPixels += 1;
      const i = rowOff + x * 4;
      const a = px.data[i + 3];
      if (a > TREE_CONTOUR_ALPHA_MIN) {
        nonEmptyPixels += 1;
        const rgbSum = px.data[i] + px.data[i + 1] + px.data[i + 2];
        if (a > TREE_LUMINOUS_ALPHA_MIN && rgbSum > TREE_LUMINOUS_RGB_SUM_MIN) {
          luminousPixels += 1;
        }
        if (a > 24 && rgbSum > 70) {
          brightLuminousPixels += 1;
        }
      }
    }
  }

  let minGap = Infinity;
  if (topContour && topContour.length > 0) {
    const cx0 = Math.max(0, Math.floor(textBox.left));
    const cx1 = Math.min(topContour.length - 1, Math.ceil(textBox.right));
    for (let cx = cx0; cx <= cx1; cx++) {
      const gap = topContour[cx] - textBox.bottom;
      if (gap < minGap) minGap = gap;
    }
  }

  return {
    totalBoxPixels,
    nonEmptyPixels,
    luminousPixels,
    brightLuminousPixels,
    luminousRatioInBox: totalBoxPixels > 0 ? luminousPixels / totalBoxPixels : 0,
    minClearanceGapDesign: Number.isFinite(minGap) ? Number(minGap.toFixed(2)) : null,
  };
}

function queryMinTopContourInRange(contour, xLeft, xRight, fallbackMax) {
  if (!contour || !contour.length) return fallbackMax;
  const start = Math.max(0, Math.floor(xLeft));
  const end = Math.min(contour.length - 1, Math.ceil(xRight));
  let minY = fallbackMax;
  for (let x = start; x <= end; x++) {
    if (contour[x] < minY) minY = contour[x];
  }
  return minY;
}

// 计算给定 treeH 下树顶饰（含 2.0× 外发光光晕与描边留白）所需的精确上沿保留高度
export function computeTopperPadForTreeH(treeH) {
  const topSize = Math.max(22, Math.min(34, treeH * 0.056));
  // drawTreeTopper 在 topY - topSize*0.85 绘制最大半径 topSize*2.0 的光晕圆，
  // 最上沿像素为 topY - topSize*2.85，加 8px 抗锯齿余量确保绝对不越界。
  return Math.max(treeH * 0.16, topSize * 2.85 + 8);
}

function buildAnalyticalTopContour(W, H, treeLayout) {
  const w = Math.max(1, Math.round(W));
  const contour = new Float32Array(w);
  contour.fill(H);
  const { cx, apexY, treeH, maxW } = treeLayout;
  const topSize = Math.max(22, Math.min(34, treeH * 0.056));
  const topperCy = apexY - topSize * 0.85;
  const topperHaloR = topSize * 2.0 + 4;

  for (let x = 0; x < w; x++) {
    let topY = H;
    const dxTop = Math.abs(x - cx);
    if (dxTop < topperHaloR) {
      const dy = Math.sqrt(Math.max(0, topperHaloR * topperHaloR - dxTop * dxTop));
      topY = Math.min(topY, topperCy - dy);
    }
    const normX = Math.abs(x - cx) / Math.max(1, maxW * 1.24);
    if (normX <= 1.0) {
      const approxV = Math.pow(Math.max(0, (normX - 0.025) / 0.975), 1 / 0.88);
      topY = Math.min(topY, apexY + approxV * treeH - 8);
    }
    contour[x] = Math.max(0, topY);
  }
  return contour;
}

// 计算抖音树展示态（顶部横排手写信笺头 + 原比例居中发光大树 + 底部安全区 3 按钮）完整几何布局
export function computeTreeSceneLayout({
  W = 720,
  H = 1560,
  box,
  name,
  blessing,
  fontId = 'longcang',
  measureTextWidth = null,
  treeTopContour = null,
}) {
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const boxCx = (box.left + box.right) / 2;

  const safeName = String(name || '').trim() || '挚友';
  const clampedBlessing = clampBlessing(blessing);
  const safeBlessing = clampedBlessing.text;
  const blessingIsEnglish = isEnglishText(safeBlessing);

  const fontSpec = getHandwriteFontById(fontId);
  const partnerSpec = getPartnerForFont(fontSpec.id);
  const recFontStack = getHandwriteFontStack(fontSpec.id);
  const prefixFontStack = getHandwriteLatinStack(fontSpec.id);
  const blessFontStack = getBlessingFontStack(fontSpec.id, safeBlessing);

  // 底部 3 枚按钮：修改预设 / 合上信封 / 再生成一棵（均 >= 88×88 且严格位于 box 内）
  const btnH = 88;
  const btnY = box.bottom - btnH;
  const btnGap = 10;
  const btnW = (bw - btnGap * 2) / 3;
  const editBtn = { id: 'btn-edit', x: box.left, y: btnY, w: btnW, h: btnH };
  const closeEnvBtn = { id: 'btn-close-envelope', x: box.left + btnW + btnGap, y: btnY, w: btnW, h: btnH };
  const regenBtn = { id: 'btn-regen', x: box.left + (btnW + btnGap) * 2, y: btnY, w: btnW, h: btnH };

  // 顶部柔和元信息小字（严格在 box 内）
  const metaY = box.top + 16;

  // ---- 1. 顶部横排文字带高度预算 & 原比例居中大树（>= 92% 画布宽，居中偏差 0%） ----
  const textTopLimit = box.top + 36;
  const headerBandH = Math.round(Math.max(114, Math.min(156, bh * 0.135)));
  const contourSafetyGap = 20;

  const targetWidthRatio = 0.94;
  const targetTreeBoxW = W * targetWidthRatio; // 676.8px @720 宽
  const maxW = targetTreeBoxW / 2.44;
  const treeCx = W * 0.5; // 360px 严格居中

  const topSafeTree = textTopLimit + headerBandH + contourSafetyGap;
  const bottomSafeTree = btnY - 14;
  const usableTreeH = Math.max(240, bottomSafeTree - topSafeTree);

  const desiredTreeH = W * 1.06; // 763px @720 宽
  const basePadFactor = 0.106;

  // 二分求最大 treeH，使 treeH + computeTopperPadForTreeH(treeH) + treeH*basePadFactor <= usableTreeH
  let treeHLo = 140;
  let treeHHi = desiredTreeH;
  let treeH = treeHLo;
  if (desiredTreeH + computeTopperPadForTreeH(desiredTreeH) + desiredTreeH * basePadFactor <= usableTreeH) {
    treeH = desiredTreeH;
  } else {
    for (let iter = 0; iter < 20; iter++) {
      const mid = (treeHLo + treeHHi) * 0.5;
      const span = mid + computeTopperPadForTreeH(mid) + mid * basePadFactor;
      if (span <= usableTreeH) {
        treeH = mid;
        treeHLo = mid;
      } else {
        treeHHi = mid;
      }
    }
  }

  const topperPad = computeTopperPadForTreeH(treeH);
  const basePad = treeH * basePadFactor;
  const totalTreeSpan = treeH + topperPad + basePad;

  const apexY = topSafeTree + topperPad + Math.max(0, (usableTreeH - totalTreeSpan) * 0.45);
  const baseY = apexY + treeH;

  const treeLayout = {
    cx: treeCx,
    apexY,
    treeH,
    maxW,
  };

  const treeBox = {
    left: treeCx - maxW * 1.22,
    right: treeCx + maxW * 1.22,
    top: apexY - topperPad,
    bottom: baseY + basePad,
    width: maxW * 2.44,
    height: totalTreeSpan,
  };

  const treeWidthRatio = treeBox.width / W;
  const treeCenterOffsetRatio = Math.abs(treeCx - W * 0.5) / W;

  const treeTouchRect = {
    x: box.left,
    y: topSafeTree,
    w: bw,
    h: Math.max(120, bottomSafeTree - topSafeTree),
  };

  // ---- 2. 树体三大关键主体禁区（横排文字严禁遮挡） ----
  const topSize = Math.max(22, Math.min(34, treeH * 0.056));
  const topperCenterY = apexY - topSize * 0.85;
  const forbiddenZones = {
    topper: {
      id: 'topper',
      left: treeCx - topSize * 2.0,
      right: treeCx + topSize * 2.0,
      top: topperCenterY - topSize * 2.0,
      bottom: apexY + topSize * 0.45,
    },
    trunkAxis: {
      id: 'trunkAxis',
      left: treeCx - maxW * 0.24,
      right: treeCx + maxW * 0.24,
      top: apexY,
      bottom: baseY,
    },
    giftBase: {
      id: 'giftBase',
      left: treeCx - maxW * 0.40,
      right: treeCx + maxW * 0.40,
      top: baseY - treeH * 0.05,
      bottom: baseY + basePad,
    },
  };

  // ---- 3. 顶部居中横排手写信笺头（严格位于安全区内 + 树顶像素轮廓上方） ----
  const contour =
    treeTopContour && treeTopContour.length === Math.round(W)
      ? treeTopContour
      : buildAnalyticalTopContour(W, H, treeLayout);

  const sidePad = 8;
  const textLeftLimit = box.left + sidePad;
  const textRightLimit = box.right - sidePad;
  const availW = Math.max(200, textRightLimit - textLeftLimit);

  const minTopContourY = queryMinTopContourInRange(
    contour,
    textLeftLimit - 4,
    textRightLimit + 4,
    H
  );

  const hardForbiddenBottom =
    Math.min(
      forbiddenZones.topper.top,
      forbiddenZones.trunkAxis.top,
      forbiddenZones.giftBase.top,
      treeBox.top
    ) - contourSafetyGap;

  const allowedBottom = Math.min(hardForbiddenBottom, minTopContourY - contourSafetyGap);
  const availH = Math.max(76, allowedBottom - textTopLimit);

  const measureLine = function (text, fontSize, stack, isEn) {
    if (typeof measureTextWidth === 'function') {
      const measured = measureTextWidth(text, fontSize, stack);
      if (Number.isFinite(measured) && measured > 0) return measured;
    }
    return estimateTextWidth(text, fontSize, isEn);
  };

  const enBoost = blessingIsEnglish ? getEnglishOpticalBoost(partnerSpec.id) : 1.0;
  const blessingCharsLen = Array.from(safeBlessing).length;
  const showStars = Array.from(safeName).length <= 10;
  const candidateLineCounts = blessingCharsLen <= 10 ? [1] : [1, 2];

  const solveCandidate = function (targetBlessLines) {
    const blessingParts = splitBlessingLines(safeBlessing, targetBlessLines);
    const numBlessLines = blessingParts.length;

    const baseRecFont = numBlessLines === 1 ? 44 : 38;
    const baseBlessFont = (numBlessLines === 1 ? 36 : 31) * enBoost;
    const baseRowGap = numBlessLines === 1 ? 10 : 7;
    const baseSubGap = 5;

    const evalAtScale = function (k) {
      const recFontSize = baseRecFont * k;
      const blessFontSize = baseBlessFont * k;
      const rowGap = Math.max(4, baseRowGap * k);
      const subGap = Math.max(3, baseSubGap * k);

      const prefixFontSize = recFontSize * 0.96;
      const prefixW = measureLine('To ', prefixFontSize, prefixFontStack, true);
      const nameW = measureLine(safeName, recFontSize, recFontStack, false);
      const starSpan = showStars ? recFontSize * 0.95 : 0;
      const recPadX = recFontSize * 0.36;
      const recContentW = prefixW + nameW + starSpan * 2;
      const recBoxW = recContentW + recPadX * 2;
      const recLineH = recFontSize * 1.28;

      if (recBoxW > availW) return { feasible: false };

      const blessPadX = blessFontSize * (blessingIsEnglish ? 0.44 : 0.34);
      const blessLineH = blessFontSize * (blessingIsEnglish ? 1.32 : 1.26);
      const blessWidths = [];
      for (let i = 0; i < blessingParts.length; i++) {
        const rawW = measureLine(blessingParts[i], blessFontSize, blessFontStack, blessingIsEnglish);
        const boxW = rawW + blessPadX * 2;
        if (boxW > availW) return { feasible: false };
        blessWidths.push({ rawW, boxW });
      }

      const totalH =
        recLineH +
        rowGap +
        numBlessLines * blessLineH +
        Math.max(0, numBlessLines - 1) * subGap;

      if (totalH > availH) return { feasible: false };

      return {
        feasible: true,
        k,
        numBlessLines,
        blessingParts,
        recFontSize,
        prefixFontSize,
        blessFontSize,
        rowGap,
        subGap,
        prefixW,
        nameW,
        starSpan,
        recContentW,
        recBoxW,
        recLineH,
        blessLineH,
        blessWidths,
        totalH,
      };
    };

    let lo = 0.36;
    let hi = 1.0;
    let best = evalAtScale(lo);
    if (evalAtScale(hi).feasible) {
      best = evalAtScale(hi);
    } else {
      for (let iter = 0; iter < 22; iter++) {
        const mid = (lo + hi) * 0.5;
        const probe = evalAtScale(mid);
        if (probe.feasible) {
          best = probe;
          lo = mid;
        } else {
          hi = mid;
        }
      }
    }
    return best;
  };

  const solved = candidateLineCounts
    .map(solveCandidate)
    .filter(function (r) { return r && r.feasible; });

  let chosen = solved[0];
  for (let i = 1; i < solved.length; i++) {
    const cand = solved[i];
    const minChosen = Math.min(chosen.recFontSize, chosen.blessFontSize / enBoost);
    const minCand = Math.min(cand.recFontSize, cand.blessFontSize / enBoost);
    if (minCand > minChosen + 3.0) {
      chosen = cand;
    }
  }
  if (!chosen) {
    chosen = solveCandidate(1);
  }

  const extraH = Math.max(0, availH - chosen.totalH);
  const blockTop = textTopLimit + extraH * 0.42;

  const lines = [];
  let cursorY = blockTop;

  const recW = Math.min(availW, chosen.recBoxW);
  const recX = boxCx - recW * 0.5;
  lines.push({
    id: 'recipient',
    role: 'recipient',
    lineIndex: 0,
    text: 'To ' + safeName,
    prefixText: 'To ',
    nameText: safeName,
    showStars,
    fontSize: chosen.recFontSize,
    prefixFontSize: chosen.prefixFontSize,
    fontFamily: recFontStack,
    prefixFontFamily: prefixFontStack,
    prefixW: chosen.prefixW,
    nameW: chosen.nameW,
    contentW: chosen.recContentW,
    x: recX,
    cx: boxCx,
    y: cursorY,
    cy: cursorY + chosen.recLineH * 0.5,
    width: recW,
    height: chosen.recLineH,
  });
  cursorY += chosen.recLineH + chosen.rowGap;

  for (let i = 0; i < chosen.numBlessLines; i++) {
    const bW = Math.min(availW, chosen.blessWidths[i].boxW);
    const bX = boxCx - bW * 0.5;
    lines.push({
      id: 'blessing-' + i,
      role: 'blessing',
      lineIndex: i + 1,
      text: chosen.blessingParts[i],
      isEnglish: blessingIsEnglish,
      fontSize: chosen.blessFontSize,
      fontFamily: blessFontStack,
      contentW: chosen.blessWidths[i].rawW,
      x: bX,
      cx: boxCx,
      y: cursorY,
      cy: cursorY + chosen.blessLineH * 0.5,
      width: bW,
      height: chosen.blessLineH,
    });
    cursorY += chosen.blessLineH + (i < chosen.numBlessLines - 1 ? chosen.subGap : 0);
  }

  let tbLeft = Infinity;
  let tbRight = -Infinity;
  let tbTop = Infinity;
  let tbBottom = -Infinity;
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.x < tbLeft) tbLeft = ln.x;
    if (ln.x + ln.width > tbRight) tbRight = ln.x + ln.width;
    if (ln.y < tbTop) tbTop = ln.y;
    if (ln.y + ln.height > tbBottom) tbBottom = ln.y + ln.height;
  }
  const textBox = {
    left: tbLeft,
    right: tbRight,
    top: tbTop,
    bottom: tbBottom,
    width: tbRight - tbLeft,
    height: tbBottom - tbTop,
  };

  const textZone = {
    left: textLeftLimit,
    right: textRightLimit,
    top: textTopLimit,
    bottom: Math.max(textBox.bottom, Math.floor(allowedBottom)),
    width: availW,
    height: Math.max(textBox.height, Math.floor(allowedBottom) - textTopLimit),
  };

  const finalMinContourY = queryMinTopContourInRange(
    contour,
    textBox.left - 2,
    textBox.right + 2,
    H
  );
  const contourClearancePx = Number((finalMinContourY - textBox.bottom).toFixed(2));

  // 逐段采样格，用于 WCAG 2.1 对比度自动化校验
  const glyphCells = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const chars = Array.from(ln.text).filter(function (c) { return !/\s/.test(c); });
    const segCount = Math.max(1, Math.min(chars.length, 16));
    const span = Math.min(ln.width, Math.max(ln.fontSize, ln.contentW));
    const startX = ln.cx - span * 0.5;
    const segW = span / segCount;
    for (let s = 0; s < segCount; s++) {
      glyphCells.push({
        role: ln.role,
        lineId: ln.id,
        cx: startX + (s + 0.5) * segW,
        cy: ln.cy,
      });
    }
  }

  return {
    orientation: 'horizontal',
    W,
    H,
    box,
    metaY,
    treeLayout,
    treeBox,
    treeTouchRect,
    treeWidthRatio,
    treeCenterOffsetRatio,
    forbiddenZones,
    textZone,
    textBox,
    lines,
    glyphCells,
    contourSafetyGap,
    contourClearancePx,
    treeContourMinYInTextSpan: Number(finalMinContourY.toFixed(2)),
    usedPixelContour: Boolean(treeTopContour && treeTopContour.length === Math.round(W)),
    recipientFontSize: chosen.recFontSize,
    blessingFontSize: chosen.blessFontSize,
    blessingLineCount: chosen.numBlessLines,
    blessingIsEnglish,
    blessingEnPartnerId: partnerSpec.id,
    blessingEnPartnerFamily: partnerSpec.family,
    renderedBlessing: safeBlessing,
    renderedBlessingLength: clampedBlessing.length,
    blessingTruncated: clampedBlessing.truncated,
    editBtn,
    closeEnvBtn,
    regenBtn,
    hitRects: [
      { id: editBtn.id, rect: editBtn },
      { id: closeEnvBtn.id, rect: closeEnvBtn },
      { id: regenBtn.id, rect: regenBtn },
    ],
  };
}

// 横排手写文字渲染（纯几何+双遍描影，零 shadowBlur / 零 CanvasGradient / 零 clip，兼容 Krypton/Skity）
export function drawHorizontalTextOnCanvas(ctx, layout, fontId, palette) {
  const mainColor = (palette && palette.textMain) || '#ffffff';
  const blessColor = (palette && palette.textBlessing) || '#fff8fc';
  const accentColor = (palette && (palette.uiAccent || palette.accent || palette.secondary)) || '#ffc2e2';

  const recStack = getHandwriteFontStack(fontId);
  const enStack = getHandwriteLatinStack(fontId);
  const blessStack = getBlessingFontStack(fontId, layout.renderedBlessing);

  ctx.save();
  ctx.textBaseline = 'middle';

  for (let i = 0; i < layout.lines.length; i++) {
    const line = layout.lines[i];
    if (line.role === 'recipient') {
      const prefixFont = Math.round(line.prefixFontSize) + 'px ' + enStack;
      const nameFont = Math.round(line.fontSize) + 'px ' + recStack;

      let pW = line.prefixW;
      let nW = line.nameW;
      if (typeof ctx.measureText === 'function') {
        ctx.font = prefixFont;
        const mp = ctx.measureText('To ').width;
        if (Number.isFinite(mp) && mp > 0) pW = mp;
        ctx.font = nameFont;
        const mn = ctx.measureText(line.nameText).width;
        if (Number.isFinite(mn) && mn > 0) nW = mn;
      }

      const starR = line.showStars ? Math.max(5.5, line.fontSize * 0.19) : 0;
      const starGap = line.showStars ? line.fontSize * 0.42 : 0;
      const coreW = pW + nW;
      const maxCoreW = Math.max(120, layout.textZone.width - (line.showStars ? (starR * 2 + starGap) * 2 + 12 : 12));
      const drawScale = coreW > maxCoreW ? maxCoreW / coreW : 1;
      const scaledPW = pW * drawScale;
      const scaledNW = nW * drawScale;
      const startX = line.cx - (scaledPW + scaledNW) * 0.5;

      if (line.showStars) {
        drawStar4(ctx, startX - starGap - starR, line.cy, starR, accentColor, 0.88);
        drawStar4(ctx, startX + scaledPW + scaledNW + starGap + starR, line.cy, starR, accentColor, 0.88);
      }

      ctx.textAlign = 'left';
      // 柔和暗底衬影（零 shadowBlur）
      ctx.fillStyle = 'rgba(4, 3, 10, 0.82)';
      ctx.font = prefixFont;
      ctx.fillText('To ', startX + 1.4, line.cy + 2.0, scaledPW + 4);
      ctx.font = nameFont;
      ctx.fillText(line.nameText, startX + scaledPW + 1.4, line.cy + 2.0, scaledNW + 4);

      // 主体亮字
      ctx.fillStyle = accentColor;
      ctx.font = prefixFont;
      ctx.fillText('To ', startX, line.cy, scaledPW + 4);
      ctx.fillStyle = mainColor;
      ctx.font = nameFont;
      ctx.fillText(line.nameText, startX + scaledPW, line.cy, scaledNW + 4);
    } else {
      const activeStack = line.isEnglish ? enStack : blessStack;
      const fontStr = Math.round(line.fontSize) + 'px ' + activeStack;
      const maxW = Math.max(160, layout.textZone.width - 8);
      ctx.textAlign = 'center';
      ctx.font = fontStr;
      ctx.fillStyle = 'rgba(4, 3, 10, 0.80)';
      ctx.fillText(line.text, line.cx + 1.3, line.cy + 1.8, maxW);
      ctx.fillStyle = blessColor;
      ctx.fillText(line.text, line.cx, line.cy, maxW);
    }
  }

  ctx.restore();
}
