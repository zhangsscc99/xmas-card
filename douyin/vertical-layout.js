// 单源竖排手写版式 + 原比例居中大树布局引擎（移植自 web/assets/vertical-layout.js 并适配抖音安全区）
//
// 核心约束：
//   1. 圣诞树回到原版大尺寸（占画布宽 94.0% >= 92%，水平居中偏移 0%），垂直按安全区 box 自适应，
//      树顶星/树干中轴/底座礼盒三大关键主体严格位于安全区内且不被文字遮挡。
//   2. 左侧竖排手写文字（第 1 列 `To 名字`，第 2/3 列祝福语）：
//      - 默认传统右→左（rtl），可选现代左→右（ltr）
//      - 中文角标点（，。、；：）右上角偏移；竖轴旋转标点（—…～「」『』（）《》）顺时针 90°；
//        弯引号自动转竖排直角引号；To 与双位数字/双字母采用纵中横；3+ 字符英文/数字顺时针 90° 沿竖轴排布
//      - 祝福语上限 16 字（超长安全截断至 16 字），自动按标点拆为 1–2 列并双维防溢出缩放，
//        绝不越出安全区、绝不进入右侧互动避让区
//   3. 树体左侧叠加区域采用 7 层羽化深色夜幕蒙版（无 CanvasGradient、无 clip），确保逐字对比度 >= 4.5:1。

import { roundRect, drawStar4 } from './ui-kit.js';
import { hexToRgb } from './palettes.js';
import { getHandwriteFontStack, getHandwriteLatinStack } from './fonts.js';

export const COLUMN_ORDERS = [
  { id: 'rtl', label: '右→左（默认）', short: '右→左' },
  { id: 'ltr', label: '左→右', short: '左→右' },
];

export const DEFAULT_COLUMN_ORDER = 'rtl';
export const MAX_BLESSING_CHARS = 16;

export function normalizeColumnOrder(raw) {
  return raw === 'ltr' ? 'ltr' : 'rtl';
}

export function clampBlessing(rawBlessing) {
  const clean = String(rawBlessing || '').trim() || '圣诞快乐，岁岁常安';
  const chars = Array.from(clean);
  if (chars.length <= MAX_BLESSING_CHARS) {
    return { text: clean, truncated: false, length: chars.length };
  }
  const sliced = chars.slice(0, MAX_BLESSING_CHARS).join('').trim();
  return { text: sliced || '圣诞快乐，岁岁常安', truncated: true, length: Array.from(sliced).length };
}

const CORNER_PUNCT_RE = /^[，。、；：,.;:]$/;
const ROTATED_PUNCT_RE = /^[—…～（）《》〈〉「」『』()~\-–]$/;
const LATIN_RUN_RE = /^[A-Za-z0-9&'._+]+/;

export function splitBlessingColumns(rawBlessing) {
  const clamped = clampBlessing(rawBlessing).text;
  const chars = Array.from(clamped);
  if (chars.length <= 10) return [clamped];

  const punctSet = new Set(['，', '。', '！', '？', '、', '；', '：', '～', ',', '.', '!', '?', ';']);
  const minCut = Math.max(2, Math.floor(chars.length * 0.25));
  const maxCut = Math.min(chars.length - 2, Math.ceil(chars.length * 0.75));
  const target = chars.length * 0.5;

  let bestCut = -1;
  let bestDist = Infinity;
  for (let i = minCut - 1; i < maxCut; i++) {
    if (punctSet.has(chars[i])) {
      const candidate = i + 1;
      const dist = Math.abs(candidate - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestCut = candidate;
      }
    }
  }

  let cut = bestCut !== -1 ? bestCut : Math.ceil(chars.length / 2);
  // 绝不在连续英文/数字词（如 2026）中间断开
  while (cut > 1 && /[A-Za-z0-9]/.test(chars[cut - 1]) && /[A-Za-z0-9]/.test(chars[cut])) {
    cut -= 1;
  }
  const col1 = chars.slice(0, cut).join('').trim();
  const col2 = chars.slice(cut).join('').trim();
  return col2 ? [col1, col2] : [col1];
}

export function tokenizeVerticalText(text, opts) {
  const isRecipient = Boolean(opts && opts.isRecipient);
  const tokens = [];
  const src = String(text || '');

  if (isRecipient) {
    tokens.push({
      type: 'tcy',
      text: 'To',
      display: 'To',
      isLatin: true,
      isPrefix: true,
    });
  }

  let idx = 0;
  let openDoubleQuote = true;
  let openSingleQuote = true;

  while (idx < src.length) {
    const rest = src.slice(idx);

    if (/^\s/.test(rest)) {
      if (tokens.length > 0 && !tokens[tokens.length - 1].isPrefix && tokens[tokens.length - 1].type !== 'space') {
        tokens.push({ type: 'space', text: ' ', display: ' ', isLatin: false });
      }
      idx += 1;
      continue;
    }

    const latinMatch = rest.match(LATIN_RUN_RE);
    if (latinMatch) {
      const run = latinMatch[0];
      if (run.length === 1) {
        tokens.push({ type: 'upright-latin', text: run, display: run, isLatin: true });
      } else if (run.length === 2 && (/^\d{2}$/.test(run) || /^[A-Za-z]{2}$/.test(run))) {
        tokens.push({ type: 'tcy', text: run, display: run, isLatin: true });
      } else {
        tokens.push({ type: 'rotated-latin', text: run, display: run, isLatin: true });
      }
      idx += run.length;
      continue;
    }

    const cp = src.codePointAt(idx);
    const ch = String.fromCodePoint(cp);
    idx += ch.length;

    if (ch === '“' || (ch === '"' && openDoubleQuote)) {
      openDoubleQuote = false;
      tokens.push({ type: 'rotated-punct', text: ch, display: '「', isLatin: false });
      continue;
    }
    if (ch === '”' || (ch === '"' && !openDoubleQuote)) {
      openDoubleQuote = true;
      tokens.push({ type: 'rotated-punct', text: ch, display: '」', isLatin: false });
      continue;
    }
    if (ch === '‘' || (ch === "'" && openSingleQuote)) {
      openSingleQuote = false;
      tokens.push({ type: 'rotated-punct', text: ch, display: '『', isLatin: false });
      continue;
    }
    if (ch === '’' || (ch === "'" && !openSingleQuote)) {
      openSingleQuote = true;
      tokens.push({ type: 'rotated-punct', text: ch, display: '』', isLatin: false });
      continue;
    }

    if (CORNER_PUNCT_RE.test(ch)) {
      tokens.push({ type: 'corner-punct', text: ch, display: ch, isLatin: false });
      continue;
    }

    if (ROTATED_PUNCT_RE.test(ch)) {
      tokens.push({ type: 'rotated-punct', text: ch, display: ch, isLatin: false });
      continue;
    }

    tokens.push({ type: 'upright', text: ch, display: ch, isLatin: false });
  }

  while (tokens.length > 0 && tokens[tokens.length - 1].type === 'space') {
    tokens.pop();
  }
  return tokens;
}

function estimateTokenAdvance(token, fontSize, measureLatinWidth) {
  switch (token.type) {
    case 'space':
      return fontSize * 0.42;
    case 'tcy':
      return token.isPrefix ? fontSize * 1.46 : fontSize * 1.16;
    case 'upright-latin':
      return fontSize * 1.05;
    case 'rotated-latin': {
      const measured =
        typeof measureLatinWidth === 'function'
          ? measureLatinWidth(token.display, fontSize)
          : fontSize * (0.58 * token.display.length + 0.14);
      return Math.max(fontSize * 1.1, measured + fontSize * 0.22);
    }
    case 'corner-punct':
      return fontSize * 0.84;
    case 'rotated-punct':
      return fontSize * 1.04;
    case 'upright':
    default:
      return fontSize * 1.18;
  }
}

function measureColumnTokens(tokens, fontSize, measureLatinWidth) {
  let total = 0;
  const advances = [];
  for (let i = 0; i < tokens.length; i++) {
    const adv = estimateTokenAdvance(tokens[i], fontSize, measureLatinWidth);
    advances.push(adv);
    total += adv;
  }
  return { total, advances };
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

// 计算抖音树展示态（原比例居中大树 + 左侧安全区内竖排手写文案 + 底部按钮）的完整几何布局
export function computeTreeSceneLayout({
  W = 720,
  H = 1560,
  box,
  name,
  blessing,
  order = DEFAULT_COLUMN_ORDER,
  measureLatinWidth = null,
}) {
  const bw = box.right - box.left;
  const safeName = String(name || '').trim() || '挚友';
  const clampedBlessing = clampBlessing(blessing);
  const safeBlessing = clampedBlessing.text;
  const normOrder = normalizeColumnOrder(order);
  const scale = W / 390; // 720 / 390 ≈ 1.846

  // 底部 3 颗操作按钮（修改预设 / 切换列序 / 再生成一棵），均 >= 88×88 且严格在 box 内
  const btnH = 88;
  const btnY = box.bottom - btnH;
  const btnGap = 10;
  const btnW = (bw - btnGap * 2) / 3;
  const editBtn = { id: 'btn-edit', x: box.left, y: btnY, w: btnW, h: btnH };
  const orderBtn = { id: 'btn-order', x: box.left + btnW + btnGap, y: btnY, w: btnW, h: btnH };
  const regenBtn = { id: 'btn-regen', x: box.left + (btnW + btnGap) * 2, y: btnY, w: btnW, h: btnH };

  // 顶部元信息条（严格在 box 内，居中）
  const metaY = box.top + 18;

  // ---- 1. 原比例居中大树（≥ 92% 画布宽，默认 94.0% = 676.8px @720 宽，水平居中于 W*0.5） ----
  const targetWidthRatio = 0.94;
  const targetTreeBoxW = W * targetWidthRatio; // 676.8px
  const maxW = targetTreeBoxW / 2.44; // ±1.22*maxW 含外星屑光晕 = 676.8px
  const treeCx = W * 0.5; // 360px 严格居中

  const topSafeTree = box.top + 42;
  const bottomSafeTree = btnY - 12;
  const usableTreeH = Math.max(280, bottomSafeTree - topSafeTree);

  // 原版高宽比 541 / 367 ≈ 1.474（treeH * 1.234 = totalTreeSpan）
  const desiredTreeH = W * 1.125; // 810px @720 宽
  const treeH = Math.min(usableTreeH / 1.234, desiredTreeH);
  const topperPad = treeH * 0.128;
  const basePad = treeH * 0.106;
  const totalTreeSpan = treeH + topperPad + basePad;

  const apexY = topSafeTree + topperPad + Math.max(0, (usableTreeH - totalTreeSpan) * 0.44);
  const baseY = apexY + treeH;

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

  // 供点按撒星屑交互使用的安全区内树区矩形（不越出 box）
  const treeTouchRect = {
    x: box.left,
    y: topSafeTree,
    w: bw,
    h: Math.max(120, bottomSafeTree - topSafeTree),
  };

  // ---- 2. 树体三大关键主体禁区（竖排文字严禁遮挡） ----
  const topperRadius = treeH * 0.056;
  const topperCenterY = apexY - topperRadius * 0.92;
  const forbiddenZones = {
    topper: {
      id: 'topper',
      left: treeCx - topperRadius * 1.45,
      right: treeCx + topperRadius * 1.45,
      top: topperCenterY - topperRadius * 1.35,
      bottom: apexY + topperRadius * 0.45,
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

  // ---- 3. 左侧竖排手写文字区（严格在 box 内、不压三大禁区、远离右侧避让区） ----
  const minSubjectGap = Math.round(8 * scale); // ~15px
  const hardRightLimit = Math.min(
    forbiddenZones.topper.left,
    forbiddenZones.trunkAxis.left,
    forbiddenZones.giftBase.left,
    box.right - 16
  ) - minSubjectGap;

  const textLeft = box.left + 8;
  const preferredTextRight = Math.min(box.left + Math.round(bw * 0.44), Math.round(W * 0.34));
  const textRight = Math.max(textLeft + 88, Math.min(preferredTextRight, Math.floor(hardRightLimit)));

  const textTop = box.top + 42;
  const textBottom = Math.max(
    textTop + 220,
    Math.min(Math.floor(forbiddenZones.giftBase.top - 10), btnY - 14)
  );

  const textZone = {
    left: textLeft,
    right: textRight,
    top: textTop,
    bottom: textBottom,
    width: textRight - textLeft,
    height: textBottom - textTop,
  };

  // ---- 4. 拆列与字号双维防溢出计算 ----
  const blessingParts = splitBlessingColumns(safeBlessing);
  const numBlessCols = blessingParts.length;

  const recipientTokens = tokenizeVerticalText(safeName, { isRecipient: true });
  const blessingTokenLists = blessingParts.map(function (part, idx) {
    const tks = tokenizeVerticalText(part, { isRecipient: false });
    if (idx === 0) {
      tks.unshift({ type: 'rotated-punct', text: '', display: '「', isLatin: false, isDecorQuote: true });
    }
    if (idx === blessingParts.length - 1) {
      tks.push({ type: 'rotated-punct', text: '', display: '」', isLatin: false, isDecorQuote: true });
    }
    return tks;
  });

  let recFontSize = (numBlessCols === 1 ? 22.5 : 20.0) * scale;
  let blessFontSize = (numBlessCols === 1 ? 17.6 : 15.6) * scale;

  const colTopMargin = 22; // 为收件人列顶部装饰星留呼吸
  const colBottomMargin = 8;
  const maxColH = Math.max(180, textZone.height - colTopMargin - colBottomMargin);

  let recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  if (recMeasure.total > maxColH) {
    recFontSize = recFontSize * (maxColH / recMeasure.total) * 0.96;
    recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  }

  const desiredBlessStepDown = 26;
  let blessStepDown = desiredBlessStepDown;
  let blessMeasures = blessingTokenLists.map(function (tks) {
    return measureColumnTokens(tks, blessFontSize, measureLatinWidth);
  });
  let maxBlessH = Math.max.apply(null, blessMeasures.map(function (m) { return m.total; }));

  if (maxBlessH + blessStepDown > maxColH) {
    blessStepDown = Math.max(0, maxColH - maxBlessH);
  }
  if (maxBlessH > maxColH) {
    blessFontSize = blessFontSize * (maxColH / maxBlessH) * 0.96;
    blessMeasures = blessingTokenLists.map(function (tks) {
      return measureColumnTokens(tks, blessFontSize, measureLatinWidth);
    });
    maxBlessH = Math.max.apply(null, blessMeasures.map(function (m) { return m.total; }));
    blessStepDown = Math.max(0, Math.min(desiredBlessStepDown, maxColH - maxBlessH));
  }

  let recColW = Math.max(recFontSize * 1.22, 36);
  let blessColW = Math.max(blessFontSize * 1.2, 28);
  let mainGap = numBlessCols === 1 ? 16 : 12;
  let subGap = 9;

  function computeTotalW() {
    return recColW + mainGap + numBlessCols * blessColW + Math.max(0, numBlessCols - 1) * subGap;
  }

  const maxAllowedGroupW = textZone.width - 4;
  let totalGroupW = computeTotalW();
  if (totalGroupW > maxAllowedGroupW) {
    const ratio = maxAllowedGroupW / totalGroupW;
    recFontSize *= ratio;
    blessFontSize *= ratio;
    recColW *= ratio;
    blessColW *= ratio;
    mainGap *= ratio;
    subGap *= ratio;
    recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
    blessMeasures = blessingTokenLists.map(function (tks) {
      return measureColumnTokens(tks, blessFontSize, measureLatinWidth);
    });
    maxBlessH = Math.max.apply(null, blessMeasures.map(function (m) { return m.total; }));
    totalGroupW = computeTotalW();
  }

  const blockContentH = Math.max(recMeasure.total, blessStepDown + maxBlessH);
  const extraV = Math.max(0, maxColH - blockContentH);
  const blockStartY = textZone.top + colTopMargin + extraV * 0.18;

  const extraH = Math.max(0, textZone.width - totalGroupW);
  const groupLeft = normOrder === 'rtl'
    ? textZone.left + extraH * 0.42
    : textZone.left + extraH * 0.25;
  const clampedGroupLeft = Math.max(textZone.left, Math.min(textZone.right - totalGroupW, groupLeft));

  const columns = [];
  if (normOrder === 'rtl') {
    let cursorRight = clampedGroupLeft + totalGroupW;
    const recLeft = cursorRight - recColW;
    columns.push({
      id: 'recipient',
      role: 'recipient',
      colIndex: 0,
      text: 'To ' + safeName,
      rawText: safeName,
      tokens: recipientTokens,
      advances: recMeasure.advances,
      fontSize: recFontSize,
      x: recLeft,
      cx: recLeft + recColW / 2,
      y: blockStartY,
      width: recColW,
      height: recMeasure.total,
    });
    cursorRight = recLeft - mainGap;

    for (let i = 0; i < numBlessCols; i++) {
      const colLeft = cursorRight - blessColW;
      columns.push({
        id: 'blessing-' + i,
        role: 'blessing',
        colIndex: i + 1,
        text: blessingParts[i],
        rawText: blessingParts[i],
        tokens: blessingTokenLists[i],
        advances: blessMeasures[i].advances,
        fontSize: blessFontSize,
        x: colLeft,
        cx: colLeft + blessColW / 2,
        y: blockStartY + blessStepDown,
        width: blessColW,
        height: blessMeasures[i].total,
      });
      cursorRight = colLeft - subGap;
    }
  } else {
    let cursorLeft = clampedGroupLeft;
    columns.push({
      id: 'recipient',
      role: 'recipient',
      colIndex: 0,
      text: 'To ' + safeName,
      rawText: safeName,
      tokens: recipientTokens,
      advances: recMeasure.advances,
      fontSize: recFontSize,
      x: cursorLeft,
      cx: cursorLeft + recColW / 2,
      y: blockStartY,
      width: recColW,
      height: recMeasure.total,
    });
    cursorLeft += recColW + mainGap;

    for (let i = 0; i < numBlessCols; i++) {
      columns.push({
        id: 'blessing-' + i,
        role: 'blessing',
        colIndex: i + 1,
        text: blessingParts[i],
        rawText: blessingParts[i],
        tokens: blessingTokenLists[i],
        advances: blessMeasures[i].advances,
        fontSize: blessFontSize,
        x: cursorLeft,
        cx: cursorLeft + blessColW / 2,
        y: blockStartY + blessStepDown,
        width: blessColW,
        height: blessMeasures[i].total,
      });
      cursorLeft += blessColW + subGap;
    }
  }

  const textBox = {
    left: Math.min.apply(null, columns.map(function (c) { return c.x; })),
    right: Math.max.apply(null, columns.map(function (c) { return c.x + c.width; })),
    top: Math.min.apply(null, columns.map(function (c) { return c.y; })),
    bottom: Math.max.apply(null, columns.map(function (c) { return c.y + c.height; })),
  };
  textBox.width = textBox.right - textBox.left;
  textBox.height = textBox.bottom - textBox.top;

  return {
    W,
    H,
    box,
    scale,
    order: normOrder,
    metaY,
    treeLayout: {
      cx: treeCx,
      apexY,
      baseY,
      treeH,
      maxW,
    },
    treeBox,
    treeWidthRatio,
    treeCenterOffsetRatio,
    treeTouchRect,
    forbiddenZones,
    textZone,
    textBox,
    columns,
    recipientFontSize: recFontSize,
    blessingFontSize: blessFontSize,
    blessingColumnCount: numBlessCols,
    renderedBlessing: safeBlessing,
    renderedBlessingLength: clampedBlessing.length,
    blessingTruncated: clampedBlessing.truncated,
    editBtn,
    orderBtn,
    regenBtn,
    hitRects: [
      { id: editBtn.id, rect: editBtn },
      { id: orderBtn.id, rect: orderBtn },
      { id: regenBtn.id, rect: regenBtn },
    ],
  };
}

// 7 层柔和深色夜幕蒙版（无 CanvasGradient、无 clip，兼容 Krypton/Skity）：
// 累计在文字底部的压暗系数约 82.5%，确保文字叠在左侧树冠之上仍达 WCAG 2.1 >= 4.5:1 对比度。
export function drawTextReadabilityScrim(ctx, layout, palette) {
  const textBox = layout.textBox;
  const scale = layout.scale;
  const forbiddenZones = layout.forbiddenZones;
  const bgRgb = hexToRgb(palette.bgBottom || palette.sky[0] || '#06040d') || [6, 4, 13];
  const maxFeatherRight = Math.min(
    forbiddenZones.trunkAxis.left - 4 * scale,
    forbiddenZones.topper.left - 4 * scale
  );

  const layers = [
    { padX: 20 * scale, padY: 22 * scale, alpha: 0.11 },
    { padX: 16 * scale, padY: 18 * scale, alpha: 0.14 },
    { padX: 12 * scale, padY: 14 * scale, alpha: 0.18 },
    { padX: 9 * scale, padY: 11 * scale, alpha: 0.22 },
    { padX: 6 * scale, padY: 8 * scale, alpha: 0.26 },
    { padX: 3.5 * scale, padY: 5 * scale, alpha: 0.30 },
    { padX: 1.5 * scale, padY: 3 * scale, alpha: 0.34 },
  ];

  ctx.save();
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const left = Math.max(0, textBox.left - layer.padX);
    const right = Math.min(maxFeatherRight, textBox.right + layer.padX);
    const top = Math.max(0, textBox.top - layer.padY - 10 * scale);
    const bottom = Math.min(layout.H, textBox.bottom + layer.padY);
    const w = Math.max(6, right - left);
    const h = Math.max(6, bottom - top);
    const radius = Math.min(w * 0.45, 22 * scale + layer.padX * 0.5);

    ctx.fillStyle = 'rgba(' + bgRgb[0] + ', ' + bgRgb[1] + ', ' + bgRgb[2] + ', ' + layer.alpha + ')';
    roundRect(ctx, left, top, w, h, radius);
    ctx.fill();
  }
  ctx.restore();
}

// 在主画布绘制树左侧竖排手写 `To 名字` + 祝福语
export function drawVerticalTextOnCanvas(ctx, layout, fontId, palette) {
  const zhStack = getHandwriteFontStack(fontId);
  const enStack = getHandwriteLatinStack(fontId);
  const mainColor = palette.textMain || '#ffffff';
  const blessColor = palette.textBlessing || '#fff6fb';
  const prefixColor = palette.accent || palette.secondary || '#ffd8f0';

  // 收件人列顶部的精致四角装饰星
  let recCol = null;
  for (let i = 0; i < layout.columns.length; i++) {
    if (layout.columns[i].role === 'recipient') {
      recCol = layout.columns[i];
      break;
    }
  }
  if (recCol) {
    drawStar4(ctx, recCol.cx, recCol.y - 16, 8, palette.uiAccent || palette.primary, 0.92);
  }

  for (let c = 0; c < layout.columns.length; c++) {
    const col = layout.columns[c];
    const isRec = col.role === 'recipient';
    const fontSize = col.fontSize;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 两遍绘制：先轻描暗底增强笔划分离度（不依赖 shadowBlur），再绘明亮手写正文
    for (let pass = 0; pass < 2; pass++) {
      const isShadowPass = pass === 0;
      const offsetX = isShadowPass ? 1.6 : 0;
      const offsetY = isShadowPass ? 2.0 : 0;
      const baseColor = isShadowPass ? 'rgba(4, 3, 10, 0.85)' : (isRec ? mainColor : blessColor);

      let cursorY = col.y;
      for (let i = 0; i < col.tokens.length; i++) {
        const tk = col.tokens[i];
        const adv = col.advances[i];
        const cy = cursorY + adv * 0.5;
        cursorY += adv;

        if (tk.type === 'space') continue;

        ctx.save();
        if (tk.type === 'tcy') {
          const tcySize = tk.isPrefix ? fontSize * 0.94 : fontSize * 0.86;
          ctx.font = tcySize.toFixed(1) + 'px ' + enStack;
          ctx.fillStyle = isShadowPass ? baseColor : (tk.isPrefix ? prefixColor : baseColor);
          ctx.fillText(tk.display, col.cx + offsetX, cy + offsetY);
        } else if (tk.type === 'upright-latin') {
          ctx.font = (fontSize * 0.96).toFixed(1) + 'px ' + enStack;
          ctx.fillStyle = baseColor;
          ctx.fillText(tk.display, col.cx + offsetX, cy + offsetY);
        } else if (tk.type === 'rotated-latin') {
          ctx.translate(col.cx + offsetX, cy + offsetY);
          ctx.rotate(Math.PI / 2);
          ctx.font = (fontSize * 0.94).toFixed(1) + 'px ' + enStack;
          ctx.fillStyle = baseColor;
          ctx.fillText(tk.display, 0, 0);
        } else if (tk.type === 'corner-punct') {
          ctx.font = fontSize.toFixed(1) + 'px ' + zhStack;
          ctx.fillStyle = baseColor;
          ctx.fillText(tk.display, col.cx + fontSize * 0.28 + offsetX, cy - fontSize * 0.24 + offsetY);
        } else if (tk.type === 'rotated-punct') {
          ctx.translate(col.cx + offsetX, cy + offsetY);
          ctx.rotate(Math.PI / 2);
          ctx.font = fontSize.toFixed(1) + 'px ' + zhStack;
          if (tk.isDecorQuote && !isShadowPass) {
            ctx.globalAlpha = 0.82;
          }
          ctx.fillStyle = baseColor;
          ctx.fillText(tk.display, 0, 0);
        } else {
          ctx.font = fontSize.toFixed(1) + 'px ' + zhStack;
          ctx.fillStyle = baseColor;
          ctx.fillText(tk.display, col.cx + offsetX, cy + offsetY);
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }
}
