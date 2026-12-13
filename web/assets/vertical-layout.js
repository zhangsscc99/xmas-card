/**
 * Single-source-of-truth vertical typography & full-width centered tree layout engine.
 *
 * Guarantees:
 *   1. Full-width centered Christmas tree (>= 92% width, default 94% live / 93.5% poster,
 *      horizontally centered within ±0%).
 *   2. ZERO scrim / dimming mask over the tree — instead, scans the actual per-row leftmost
 *      luminous pixel contour of the rendered tree and places the entire vertical text bounding
 *      box strictly to the LEFT of the tree silhouette with explicit safety clearance.
 *   3. Tree luminous pixels inside textBox = 0 (for 390x844 live screen, 1080x1920 live,
 *      and 1080x1920 exported PNG poster, including 16-char name + 16-char blessing extremes).
 *   4. Aesthetic short-blessing vertical typography: 1-2 balanced columns, "To <name>" on the
 *      tree-adjacent column (RTL default) and blessing to its left, with automatic font scaling
 *      and column selection against the live pixel contour.
 *
 * Shared identically by:
 *   1. Live H5 tree screen (#tree-canvas + #tree-vertical-text DOM overlay)
 *   2. 1080x1920 high-resolution Canvas 2D PNG poster export
 *   3. Comparison sample generator & Playwright zero-overlap / contrast assertions
 */

import {
  getBlessingFontStack,
  getEnglishFontStack,
  getEnglishHandwritePartner,
  getFontById,
  getFontStack,
  isEnglishText,
} from './fonts.js';
import { DEFAULT_BLESSINGS } from './palettes.js';

export const COLUMN_ORDERS = [
  {
    id: 'rtl',
    name: '传统竖排（右→左）',
    shortName: '右→左',
    desc: '中文传统竖排次序：To 名字靠树在右，祝福语依次向左展开',
  },
  {
    id: 'ltr',
    name: '现代竖排（左→右）',
    shortName: '左→右',
    desc: '现代阅读次序变体：To 名字居左起笔，祝福语向右靠近圣诞树',
  },
];

export const DEFAULT_COLUMN_ORDER = 'rtl';

// Strict luminous-pixel thresholds used for both contour scanning and zero-overlap verification
export const TREE_CONTOUR_ALPHA_MIN = 6; // Ultra-conservative scan: treats any visible alpha > 6 as tree boundary
export const TREE_LUMINOUS_ALPHA_MIN = 12; // Verification threshold: any pixel with a > 12 && r+g+b > 30
export const TREE_LUMINOUS_RGB_SUM_MIN = 30;

export function normalizeColumnOrder(raw) {
  return raw === 'ltr' ? 'ltr' : 'rtl';
}

const CORNER_PUNCT_RE = /^[，。、；：,.;:]$/;
const ROTATED_PUNCT_RE = /^[—…～（）《》〈〉「」『』()~\-–]$/;
const LATIN_RUN_RE = /^[A-Za-z0-9&'._+]+/;

/**
 * Split a short blessing (<= 16 chars, or longer English up to 34 chars) into either 1 column
 * or 2 balanced columns:
 *   - For pure English phrases: never splits mid-word; keeps <= 16-char phrases in 1 flowing
 *     rotated handwritten line and splits longer phrases strictly at word boundaries.
 *   - For Chinese / mixed text: prefers natural breaks immediately after punctuation.
 */
export function splitBlessingColumns(rawBlessing, targetCols = 1) {
  const clean = (rawBlessing || '').trim() || DEFAULT_BLESSINGS[0];
  if (isEnglishText(clean)) {
    if (targetCols <= 1 || clean.length <= 16) {
      return [clean];
    }
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      return [clean];
    }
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
    const col1 = words.slice(0, bestIdx).join(' ');
    const col2 = words.slice(bestIdx).join(' ');
    return col2 ? [col1, col2] : [col1];
  }

  const chars = Array.from(clean);
  if (targetCols <= 1 || chars.length <= 6) {
    return [clean];
  }

  const punctSet = new Set(['，', '。', '！', '？', '、', '；', '：', '～', ',', '.', '!', '?', ';']);
  const minCut = Math.max(2, Math.floor(chars.length * 0.34));
  const maxCut = Math.min(chars.length - 2, Math.ceil(chars.length * 0.68));
  const target = chars.length * 0.5;

  let bestCut = -1;
  let bestDist = Infinity;
  for (let i = minCut; i <= maxCut && i < chars.length - 1; i++) {
    if (punctSet.has(chars[i])) {
      const dist = Math.abs(i + 1 - target);
      if (dist < bestDist) {
        bestDist = dist;
        bestCut = i + 1;
      }
    }
  }

  const cut = bestCut !== -1 ? bestCut : Math.ceil(chars.length / 2);
  const col1 = chars.slice(0, cut).join('').trim();
  const col2 = chars.slice(cut).join('').trim();
  return col2 ? [col1, col2] : [col1];
}

/**
 * Tokenize a vertical text string into positioned typographic tokens:
 *   - tcy: upright horizontal 2-char unit (e.g., "To", "25")
 *   - upright-latin: single Latin letter/digit upright
 *   - rotated-latin: 3+ char Latin/digit run rotated 90deg clockwise along vertical spine
 *   - corner-punct: CJK comma/period/pause shifted upper-right in cell
 *   - rotated-punct: vertical-axis dashes/ellipses/brackets rotated 90deg clockwise
 *   - upright: standard upright CJK / symbol glyph
 */
export function tokenizeVerticalText(text, { isRecipient = false } = {}) {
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

  if (!isRecipient && isEnglishText(src)) {
    const phrase = src.trim();
    if (phrase) {
      return [
        {
          type: 'rotated-latin',
          text: phrase,
          display: phrase,
          isLatin: true,
          isEnglishSentence: true,
        },
      ];
    }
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
      return token.isPrefix ? fontSize * 1.46 : fontSize * 1.14;
    case 'upright-latin':
      return fontSize * 1.04;
    case 'rotated-latin': {
      const sizeMul = token.isEnglishSentence ? 1.0 : 0.94;
      const measured =
        typeof measureLatinWidth === 'function'
          ? measureLatinWidth(token.display, fontSize, sizeMul)
          : fontSize * (0.58 * token.display.length + 0.12);
      const pad = token.isEnglishSentence ? fontSize * 0.36 : fontSize * 0.22;
      return Math.max(fontSize * 1.1, measured + pad);
    }
    case 'corner-punct':
      return fontSize * 0.82;
    case 'rotated-punct':
      return fontSize * 1.02;
    case 'upright':
    default:
      return fontSize * 1.16;
  }
}

function measureColumnTokens(tokens, fontSize, measureLatinWidth) {
  let total = 0;
  const advances = [];
  for (const tk of tokens) {
    const adv = estimateTokenAdvance(tk, fontSize, measureLatinWidth);
    advances.push(adv);
    total += adv;
  }
  return { total, advances };
}

/**
 * Axis-aligned bounding box intersection check (returns true if strictly overlapping).
 */
export function rectsOverlap(a, b, tolerance = 0) {
  return (
    a.left < b.right - tolerance &&
    a.right > b.left + tolerance &&
    a.top < b.bottom - tolerance &&
    a.bottom > b.top + tolerance
  );
}

/**
 * Compute ONLY the full-width centered Christmas tree geometry & forbidden subject zones.
 * Independent of text so the tree can be rendered first and its exact pixel contour scanned.
 */
export function computeTreeGeometry({
  width,
  height,
  modelAspect = 0.66,
  mode = 'live',
}) {
  const isPoster = mode === 'poster';

  // Editorial stage box: full width on portrait (390x844, 1080x1920), centered 9:16 on desktop landscape
  let stageX = 0;
  let stageY = 0;
  let stageW = width;
  let stageH = height;

  if (!isPoster && width / height > 0.65) {
    stageW = Math.min(width, Math.round(height * 0.54));
    stageX = Math.round((width - stageW) / 2);
  }

  const scale = stageW / 390;

  // Centered full-scale tree geometry (94% live / 93.5% poster, >= 92%, ±0% center offset)
  const treeCx = stageX + stageW * 0.5;
  const targetWidthRatio = isPoster ? 0.935 : 0.94;
  const targetTreeBoxW = stageW * targetWidthRatio;
  const maxHalfW = stageW * 0.485;
  const maxW = targetTreeBoxW / 2.44;

  const topSafeTree = isPoster ? 220 : Math.max(82, Math.round(stageH * 0.10));
  const bottomSafeTree = isPoster ? 1715 : stageH - Math.max(114, Math.round(stageH * 0.135));
  const usableTreeH = bottomSafeTree - topSafeTree;

  const normAspect = Math.max(0, Math.min(1, (modelAspect - 0.61) / 0.11));
  const desiredTreeH = (isPoster ? stageW * 1.11 : stageW * 1.125) * (0.985 + 0.03 * (1 - normAspect));
  const treeH = Math.min(usableTreeH / 1.234, desiredTreeH);
  const topperPad = treeH * 0.128;
  const basePad = treeH * 0.106;
  const totalTreeSpan = treeH + topperPad + basePad;

  const apexY = topSafeTree + topperPad + Math.max(0, (usableTreeH - totalTreeSpan) * 0.42);
  const baseY = apexY + treeH;

  const treeBox = {
    left: treeCx - maxW * 1.22,
    right: treeCx + maxW * 1.22,
    top: apexY - topperPad,
    bottom: baseY + basePad,
    width: maxW * 2.44,
    height: totalTreeSpan,
  };

  const treeWidthRatio = treeBox.width / stageW;
  const treeCenterOffsetRatio = Math.abs(treeCx - (stageX + stageW * 0.5)) / stageW;

  const treeZone = {
    left: stageX + Math.round(stageW * (1 - targetWidthRatio) * 0.5),
    right: stageX + stageW - Math.round(stageW * (1 - targetWidthRatio) * 0.5),
    top: topSafeTree,
    bottom: bottomSafeTree,
    width: targetTreeBoxW,
    height: usableTreeH,
  };

  // Explicit tree key-subject forbidden zones
  const topperRadius = treeH * 0.056;
  const topperCenterY = apexY - topperRadius * 0.92;
  const forbiddenZones = {
    topper: {
      id: 'topper',
      label: '树顶星/顶饰禁区',
      left: treeCx - topperRadius * 1.45,
      right: treeCx + topperRadius * 1.45,
      top: topperCenterY - topperRadius * 1.35,
      bottom: apexY + topperRadius * 0.45,
    },
    trunkAxis: {
      id: 'trunkAxis',
      label: '树干中轴禁区',
      left: treeCx - maxW * 0.24,
      right: treeCx + maxW * 0.24,
      top: apexY,
      bottom: baseY,
    },
    giftBase: {
      id: 'giftBase',
      label: '底座礼物盒禁区',
      left: treeCx - maxW * 0.40,
      right: treeCx + maxW * 0.40,
      top: baseY - treeH * 0.05,
      bottom: baseY + basePad,
    },
  };

  return {
    mode,
    isPoster,
    width,
    height,
    scale,
    stage: { x: stageX, y: stageY, width: stageW, height: stageH },
    treeZone,
    treeLayout: {
      cx: treeCx,
      apexY,
      treeH,
      maxW,
      maxHalfW,
    },
    treeBox,
    treeWidthRatio,
    treeCenterOffsetRatio,
    forbiddenZones,
  };
}

/**
 * Scan every CSS row y in [0, cssH - 1] of a rendered transparent tree canvas
 * and return Float32Array `leftContour` of length `cssH`, where `leftContour[y]` is
 * the leftmost CSS x-coordinate containing any tree pixel (alpha > TREE_CONTOUR_ALPHA_MIN).
 */
export function scanTreeLeftContour(ctx, cssW, cssH) {
  const pxW = ctx.canvas.width;
  const pxH = ctx.canvas.height;
  const data = ctx.getImageData(0, 0, pxW, pxH).data;
  const scaleX = pxW / cssW;
  const scaleY = pxH / cssH;
  const contour = new Float32Array(cssH);
  contour.fill(cssW);

  for (let py = 0; py < pxH; py++) {
    const cssY = Math.min(cssH - 1, Math.floor(py / scaleY));
    const rowOffset = py * pxW * 4;
    for (let px = 0; px < pxW; px++) {
      const a = data[rowOffset + px * 4 + 3];
      if (a > TREE_CONTOUR_ALPHA_MIN) {
        const cssX = px / scaleX;
        if (cssX < contour[cssY]) {
          contour[cssY] = cssX;
        }
        break;
      }
    }
  }
  return contour;
}

/**
 * Measure exact tree pixel counts inside a CSS-coordinate bounding box on a transparent tree canvas.
 */
export function measureTreePixelsInBox(ctx, box, cssW, cssH, contour = null) {
  const pxW = ctx.canvas.width;
  const pxH = ctx.canvas.height;
  const scaleX = pxW / cssW;
  const scaleY = pxH / cssH;
  const data = ctx.getImageData(0, 0, pxW, pxH).data;

  const x0 = Math.max(0, Math.floor(box.left * scaleX));
  const x1 = Math.min(pxW - 1, Math.ceil(box.right * scaleX));
  const y0 = Math.max(0, Math.floor(box.top * scaleY));
  const y1 = Math.min(pxH - 1, Math.ceil(box.bottom * scaleY));

  let totalBoxPixels = 0;
  let luminousPixels = 0;
  let brightLuminousPixels = 0;
  let nonEmptyPixels = 0;

  for (let py = y0; py <= y1; py++) {
    const rowOffset = py * pxW * 4;
    for (let px = x0; px <= x1; px++) {
      totalBoxPixels += 1;
      const i = rowOffset + px * 4;
      const a = data[i + 3];
      if (a > 12) {
        nonEmptyPixels += 1;
        const rgbSum = data[i] + data[i + 1] + data[i + 2];
        if (a > TREE_LUMINOUS_ALPHA_MIN && rgbSum > TREE_LUMINOUS_RGB_SUM_MIN) {
          luminousPixels += 1;
        }
        if (a > 24 && rgbSum > 70) {
          brightLuminousPixels += 1;
        }
      }
    }
  }

  let minGapCss = Infinity;
  if (contour && contour.length > 0) {
    const cy0 = Math.max(0, Math.floor(box.top));
    const cy1 = Math.min(contour.length - 1, Math.ceil(box.bottom));
    for (let y = cy0; y <= cy1; y++) {
      const gap = contour[y] - box.right;
      if (gap < minGapCss) minGapCss = gap;
    }
  }

  return {
    totalBoxPixels,
    luminousPixels,
    brightLuminousPixels,
    nonEmptyPixels,
    luminousRatioInBox: totalBoxPixels > 0 ? luminousPixels / totalBoxPixels : 0,
    minHorizontalGapCss: Number.isFinite(minGapCss) ? Number(minGapCss.toFixed(2)) : null,
  };
}

/**
 * Build a conservative analytical fallback leftContour when computeCardLayout is invoked
 * without a rendered canvas pixel scan.
 */
function buildAnalyticalLeftContour(geo) {
  const { height, treeLayout } = geo;
  const { cx, apexY, treeH, maxW } = treeLayout;
  const contour = new Float32Array(height);
  contour.fill(geo.width);

  const topperR = treeH * 0.056;
  const topperCy = apexY - topperR * 0.92;
  const topperHaloR = topperR * 2.2;

  for (let y = 0; y < height; y++) {
    let leftX = geo.width;
    const dyTopper = Math.abs(y - topperCy);
    if (dyTopper < topperHaloR) {
      const dx = Math.sqrt(Math.max(0, topperHaloR * topperHaloR - dyTopper * dyTopper));
      leftX = Math.min(leftX, cx - dx);
    }

    if (y >= apexY - 8 && y <= apexY + treeH * 1.1) {
      const v = Math.max(0, Math.min(1, (y - apexY) / treeH));
      const base = 0.025 + 0.975 * Math.pow(v, 0.88);
      const maxEnvelope = base * 1.14 * (v > 0.86 ? 1 + (v - 0.86) * 0.45 : 1) * 1.24;
      leftX = Math.min(leftX, cx - maxEnvelope * maxW - 8 * geo.scale);
    }
    contour[y] = Math.max(0, leftX);
  }
  return contour;
}

function queryMinContourInRange(contour, yTop, yBottom, fallbackMax) {
  const start = Math.max(0, Math.floor(yTop));
  const end = Math.min(contour.length - 1, Math.ceil(yBottom));
  let minX = fallbackMax;
  for (let y = start; y <= end; y++) {
    if (contour[y] < minX) {
      minX = contour[y];
    }
  }
  return minX;
}

/**
 * Compute complete deterministic layout for:
 *   - Full-size centered Christmas tree (>= 92% width)
 *   - 3 explicit tree subject forbidden zones (topper, trunkAxis, giftBase)
 *   - Left-side vertical handwritten text columns strictly OUTSIDE the scanned tree pixel contour
 *     (ZERO tree luminous pixels inside textBox, NO dimming scrim over the tree)
 */
export function computeCardLayout({
  width,
  height,
  card,
  modelAspect = 0.66,
  mode = 'live',
  measureLatinWidth = null,
  treeLeftContour = null,
}) {
  const geo = computeTreeGeometry({ width, height, modelAspect, mode });
  const { isPoster, scale, stage, treeLayout, treeBox, treeZone, forbiddenZones } = geo;

  const safeName = (card?.name || '').trim() || '挚友';
  const safeBlessing = (card?.blessing || '').trim() || DEFAULT_BLESSINGS[0];
  const order = normalizeColumnOrder(card?.order);
  const blessingIsEnglish = isEnglishText(safeBlessing);
  const blessingEnPartner = blessingIsEnglish
    ? getEnglishHandwritePartner(card?.font).family
    : getFontById(card?.font).enPartner?.family || null;

  const contour =
    treeLeftContour && treeLeftContour.length === height
      ? treeLeftContour
      : buildAnalyticalLeftContour(geo);

  // Outer left margin & tree contour clearance
  const leftMargin = isPoster ? 72 : Math.max(12, Math.round(stage.width * 0.034));
  const rightMargin = isPoster ? 72 : Math.max(12, Math.round(stage.width * 0.03));
  const contourSafetyGap = isPoster ? 22 : Math.max(8, Math.round(8.5 * scale));
  const minSubjectGap = isPoster ? 20 : Math.max(8, Math.round(stage.width * 0.022));

  const hardForbiddenRight =
    Math.min(
      forbiddenZones.topper.left,
      forbiddenZones.trunkAxis.left,
      forbiddenZones.giftBase.left
    ) - minSubjectGap;

  const textLeft = stage.x + leftMargin;
  const textTop = isPoster ? 224 : Math.max(84, Math.round(stage.height * 0.10));
  const textBottomLimit = Math.min(
    Math.floor(forbiddenZones.giftBase.top - 12 * scale),
    isPoster ? 1480 : stage.height - Math.max(122, Math.round(stage.height * 0.145))
  );

  const recipientTokens = tokenizeVerticalText(safeName, { isRecipient: true });
  const blessingCharsLen = Array.from(safeBlessing).length;
  const nameCharsLen = Array.from(safeName).length;

  // Candidate column configurations:
  //   - English <= 16 chars: single continuous rotated handwritten column (sleek & unbroken)
  //   - English > 16 chars: compare 1-col vs word-boundary 2-col against the exact tree contour
  //   - Chinese <= 10 chars: single poetic column (2-col total couplet with "To <name>")
  //   - Chinese 11-16 chars: compare 1-col vs 2-col balanced couplet against the exact tree contour
  const candidateColCounts = blessingIsEnglish
    ? blessingCharsLen <= 16
      ? [1]
      : [1, 2]
    : blessingCharsLen <= 10
      ? [1]
      : [1, 2];

  const solveCandidate = (targetBlessCols) => {
    const blessingParts = splitBlessingColumns(safeBlessing, targetBlessCols);
    const numBlessCols = blessingParts.length;
    const blessingTokenLists = blessingParts.map((part, idx) => {
      const tks = tokenizeVerticalText(part, { isRecipient: false });
      if (!blessingIsEnglish) {
        if (idx === 0) {
          tks.unshift({ type: 'rotated-punct', text: '', display: '「', isLatin: false, isDecorQuote: true });
        }
        if (idx === blessingParts.length - 1) {
          tks.push({ type: 'rotated-punct', text: '', display: '」', isLatin: false, isDecorQuote: true });
        }
      }
      return tks;
    });

    // Base generous typography sizes at k = 1.0
    const baseRecFont = (numBlessCols === 1 ? 24.0 : 22.0) * scale;
    const baseBlessFont = blessingIsEnglish
      ? (numBlessCols === 1 ? 22.0 : 19.5) * scale
      : (numBlessCols === 1 ? 19.2 : 17.8) * scale;
    const baseMainGap = (numBlessCols === 1 ? 12.0 : 10.0) * scale;
    const baseSubGap = 6.5 * scale;
    const baseStepDown = (nameCharsLen >= 11 ? 10 : numBlessCols === 1 ? 24 : 20) * scale;

    const evalAtScale = (k) => {
      const recFontSize = baseRecFont * k;
      const blessFontSize = baseBlessFont * k;
      const recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
      const blessMeasures = blessingTokenLists.map((tks) =>
        measureColumnTokens(tks, blessFontSize, measureLatinWidth)
      );
      const maxBlessH = Math.max(...blessMeasures.map((m) => m.total));

      const recColW = recFontSize * 1.22;
      const blessColW = blessingIsEnglish ? blessFontSize * 1.32 : blessFontSize * 1.20;
      const mainGap = Math.max(5 * scale, baseMainGap * k);
      const subGap = Math.max(3.5 * scale, baseSubGap * k);
      const blessStepDown = baseStepDown * k;

      const totalGroupW =
        recColW + mainGap + numBlessCols * blessColW + Math.max(0, numBlessCols - 1) * subGap;
      const totalGroupH = Math.max(recMeasure.total, blessStepDown + maxBlessH);

      const y0 = textTop;
      const y1 = y0 + totalGroupH;
      if (y1 > textBottomLimit) {
        return { feasible: false };
      }

      // Check contour from decorative ✦ above recipient col through full textBox bottom + safety pad
      const starHeadroom = 22 * scale;
      const scanTop = Math.max(0, y0 - starHeadroom);
      const scanBottom = Math.min(height - 1, y1 + 4 * scale);
      const minContourX = queryMinContourInRange(contour, scanTop, scanBottom, stage.x + stage.width);
      const allowedRight = Math.min(hardForbiddenRight, minContourX - contourSafetyGap);
      const availW = allowedRight - textLeft;

      if (totalGroupW > availW) {
        return { feasible: false };
      }

      return {
        feasible: true,
        k,
        numBlessCols,
        blessingParts,
        blessingTokenLists,
        recFontSize,
        blessFontSize,
        recMeasure,
        blessMeasures,
        maxBlessH,
        recColW,
        blessColW,
        mainGap,
        subGap,
        blessStepDown,
        totalGroupW,
        totalGroupH,
        allowedRight,
        minContourX,
      };
    };

    // Binary search for exact maximum k in [0.28, 1.0] that clears the scanned tree contour
    let lo = 0.28;
    let hi = 1.0;
    let best = evalAtScale(lo);

    if (evalAtScale(hi).feasible) {
      best = evalAtScale(hi);
    } else {
      for (let iter = 0; iter < 24; iter++) {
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

  const solvedCandidates = candidateColCounts
    .map((c) => solveCandidate(c))
    .filter((res) => res && res.feasible);

  // Pick the layout with highest legibility; give slight tie-break preference to 2 balanced
  // columns on 11-16 char blessings when its font size is close to or larger than 1 column.
  let chosen = solvedCandidates[0];
  for (const cand of solvedCandidates.slice(1)) {
    const scoreChosen =
      Math.min(chosen.recFontSize, chosen.blessFontSize) +
      0.2 * chosen.blessFontSize +
      (chosen.numBlessCols === 2 && blessingCharsLen >= 11 ? 0.6 * scale : 0);
    const scoreCand =
      Math.min(cand.recFontSize, cand.blessFontSize) +
      0.2 * cand.blessFontSize +
      (cand.numBlessCols === 2 && blessingCharsLen >= 11 ? 0.6 * scale : 0);
    if (scoreCand > scoreChosen) {
      chosen = cand;
    }
  }

  // Fallback safeguard (should never trigger, but keeps types airtight)
  if (!chosen) {
    chosen = solveCandidate(1);
  }

  const {
    numBlessCols,
    blessingParts,
    blessingTokenLists,
    recFontSize,
    blessFontSize,
    recMeasure,
    blessMeasures,
    recColW,
    blessColW,
    mainGap,
    subGap,
    blessStepDown,
    totalGroupW,
    totalGroupH,
  } = chosen;

  // Gently lower very short cards (e.g. 2-char name + 9-char blessing) by up to 26*scale px
  // ONLY while the scanned tree contour still allows full width + extra visual breathing room!
  const starHeadroom = 22 * scale;
  let blockStartY = textTop;
  const maxGentleDrop = Math.min(28 * scale, Math.max(0, textBottomLimit - (textTop + totalGroupH)));
  if (maxGentleDrop > 2 * scale) {
    const desiredDrop = Math.min(maxGentleDrop, Math.max(0, (310 * scale - totalGroupH) * 0.22));
    if (desiredDrop > 1 * scale) {
      // Check if dropping still leaves full width + contourSafetyGap
      let tryY = textTop + desiredDrop;
      for (let step = 0; step < 8; step++) {
        const minCX = queryMinContourInRange(
          contour,
          Math.max(0, tryY - starHeadroom),
          Math.min(height - 1, tryY + totalGroupH + 4 * scale),
          stage.x + stage.width
        );
        const allowR = Math.min(hardForbiddenRight, minCX - contourSafetyGap);
        if (textLeft + totalGroupW <= allowR) {
          blockStartY = tryY;
          break;
        }
        tryY = textTop + (tryY - textTop) * 0.6;
      }
    }
  }

  // Final authoritative contour check at blockStartY
  const finalMinContourX = queryMinContourInRange(
    contour,
    Math.max(0, blockStartY - starHeadroom),
    Math.min(height - 1, blockStartY + totalGroupH + 4 * scale),
    stage.x + stage.width
  );
  const finalAllowedRight = Math.min(hardForbiddenRight, finalMinContourX - contourSafetyGap);

  const textZone = {
    left: textLeft,
    right: Math.max(textLeft + totalGroupW, Math.floor(finalAllowedRight)),
    top: textTop,
    bottom: Math.max(textTop + totalGroupH, Math.min(textBottomLimit, Math.ceil(blockStartY + totalGroupH + 6 * scale))),
    width: Math.max(totalGroupW, Math.floor(finalAllowedRight) - textLeft),
    height: Math.max(totalGroupH, textBottomLimit - textTop),
  };

  // Position horizontally with balanced margin from both left screen edge and tree silhouette
  const extraH = Math.max(0, finalAllowedRight - textLeft - totalGroupW);
  const preferredShift = order === 'rtl' ? 0.34 : 0.28;
  const groupLeft = textLeft + extraH * preferredShift;
  const clampedGroupLeft = Math.max(
    textLeft,
    Math.min(finalAllowedRight - totalGroupW, groupLeft)
  );

  const columns = [];
  if (order === 'rtl') {
    let cursorRight = clampedGroupLeft + totalGroupW;

    const recLeft = cursorRight - recColW;
    columns.push({
      id: 'recipient',
      role: 'recipient',
      colIndex: 0,
      text: `To ${safeName}`,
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
        id: `blessing-${i}`,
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
      text: `To ${safeName}`,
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
        id: `blessing-${i}`,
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
    left: Math.min(...columns.map((c) => c.x)),
    right: Math.max(...columns.map((c) => c.x + c.width)),
    top: Math.min(...columns.map((c) => c.y)),
    bottom: Math.max(...columns.map((c) => c.y + c.height)),
  };
  textBox.width = textBox.right - textBox.left;
  textBox.height = textBox.bottom - textBox.top;

  // Build exact per-glyph bounding cells for WCAG 2.1 per-character contrast verification
  const glyphCells = [];
  for (const col of columns) {
    let cursorY = col.y;
    for (let i = 0; i < col.tokens.length; i++) {
      const tk = col.tokens[i];
      const adv = col.advances[i];
      if (tk.type !== 'space') {
        if (tk.isEnglishSentence) {
          const segments = Math.max(4, Math.min(8, Math.ceil(adv / Math.max(12, col.fontSize * 1.35))));
          const segH = adv / segments;
          for (let s = 0; s < segments; s++) {
            const sy = cursorY + s * segH;
            glyphCells.push({
              char: `${tk.display}[${s + 1}/${segments}]`,
              tokenType: tk.type,
              isPrefix: false,
              isDecorQuote: false,
              role: col.role,
              colId: col.id,
              x: col.x,
              y: sy,
              width: col.width,
              height: segH,
              cx: col.cx,
              cy: sy + segH * 0.5,
            });
          }
        } else {
          glyphCells.push({
            char: tk.display,
            tokenType: tk.type,
            isPrefix: Boolean(tk.isPrefix),
            isDecorQuote: Boolean(tk.isDecorQuote),
            role: col.role,
            colId: col.id,
            x: col.x,
            y: cursorY,
            width: col.width,
            height: adv,
            cx: col.cx,
            cy: cursorY + adv * 0.5,
          });
        }
      }
      cursorY += adv;
    }
  }

  // Clearance from textBox to the nearest forbidden subject zone & scanned tree contour
  const contourClearancePx = Number((finalMinContourX - textBox.right).toFixed(2));
  const subjectClearance = {
    topperX: forbiddenZones.topper.left - textBox.right,
    trunkAxisX: forbiddenZones.trunkAxis.left - textBox.right,
    giftBaseX: forbiddenZones.giftBase.left - textBox.right,
    giftBaseY: forbiddenZones.giftBase.top - textBox.bottom,
    treeContourX: contourClearancePx,
  };

  return {
    mode,
    width,
    height,
    scale,
    order,
    stage,
    leftMargin,
    rightMargin,
    minSubjectGap,
    contourSafetyGap,
    contourClearancePx,
    treeContourMinXInTextRows: Number(finalMinContourX.toFixed(2)),
    usedPixelContour: Boolean(treeLeftContour && treeLeftContour.length === height),
    textZone,
    treeZone,
    treeLayout,
    treeBox,
    treeWidthRatio: geo.treeWidthRatio,
    treeCenterOffsetRatio: geo.treeCenterOffsetRatio,
    forbiddenZones,
    subjectClearance,
    textBox,
    columns,
    glyphCells,
    recipientFontSize: recFontSize,
    blessingFontSize: blessFontSize,
    blessingColumnCount: numBlessCols,
    blessingIsEnglish,
    blessingEnPartner,
  };
}

/**
 * Render the vertical handwritten columns onto a Canvas 2D context (for 1080x1920 poster export).
 */
export function drawVerticalTextOnCanvas(ctx, layout, card, palette) {
  const font = getFontById(card.font);
  const stack = getFontStack(font.id);
  const blessingIsEnglish = isEnglishText(card?.blessing);
  const enStack = font.enPartner || blessingIsEnglish ? getEnglishFontStack(font.id) : stack;

  const mainColor = palette.textMain || '#ffffff';
  const blessColor = palette.textBlessing || '#fff9fc';
  const prefixColor = palette.accent || palette.uiAccent || '#ffd8f0';

  // Delicate decorative hairline star above recipient column
  const recCol = layout.columns.find((c) => c.role === 'recipient');
  if (recCol) {
    ctx.save();
    const starY = recCol.y - 20 * layout.scale;
    ctx.fillStyle = palette.uiAccent;
    ctx.globalAlpha = 0.9;
    ctx.font = `400 ${Math.round(13 * layout.scale)}px "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 8 * layout.scale;
    ctx.fillText('✦', recCol.cx, starY);
    ctx.restore();
  }

  for (const col of layout.columns) {
    const isRec = col.role === 'recipient';
    const fontSize = col.fontSize;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Two-pass painting: crisp dark drop shadow first for ink separation, then luminous glyph fill
    const drawGlyphs = (shadowPass) => {
      ctx.save();
      if (shadowPass) {
        ctx.fillStyle = isRec ? mainColor : blessColor;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
        ctx.shadowBlur = 10 * layout.scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1.5 * layout.scale;
      } else {
        ctx.fillStyle = isRec ? mainColor : blessColor;
        ctx.shadowColor = isRec
          ? palette.aura
          : `rgba(${palette.foliageMid[0]}, ${palette.foliageMid[1]}, ${palette.foliageMid[2]}, 0.38)`;
        ctx.shadowBlur = (isRec ? 16 : 9) * layout.scale;
      }

      let cursorY = col.y;
      for (let i = 0; i < col.tokens.length; i++) {
        const tk = col.tokens[i];
        const adv = col.advances[i];
        const cy = cursorY + adv * 0.5;
        cursorY += adv;

        if (tk.type === 'space') continue;

        if (tk.type === 'tcy') {
          const tcySize = tk.isPrefix ? fontSize * 0.92 : fontSize * 0.84;
          ctx.save();
          ctx.font = `400 ${tcySize.toFixed(2)}px ${enStack}`;
          if (tk.isPrefix) {
            ctx.fillStyle = prefixColor;
          }
          ctx.fillText(tk.display, col.cx, cy);
          ctx.restore();
        } else if (tk.type === 'upright-latin') {
          ctx.font = `400 ${(fontSize * 0.96).toFixed(2)}px ${enStack}`;
          ctx.fillText(tk.display, col.cx, cy);
        } else if (tk.type === 'rotated-latin') {
          ctx.save();
          ctx.translate(col.cx, cy);
          ctx.rotate(Math.PI / 2);
          const sizeMul = tk.isEnglishSentence ? 1.0 : 0.94;
          ctx.font = `400 ${(fontSize * sizeMul).toFixed(2)}px ${enStack}`;
          ctx.fillText(tk.display, 0, 0);
          ctx.restore();
        } else if (tk.type === 'corner-punct') {
          ctx.font = `400 ${fontSize.toFixed(2)}px ${stack}`;
          ctx.fillText(tk.display, col.cx + fontSize * 0.28, cy - fontSize * 0.24);
        } else if (tk.type === 'rotated-punct') {
          ctx.save();
          ctx.translate(col.cx, cy);
          ctx.rotate(Math.PI / 2);
          ctx.font = `400 ${fontSize.toFixed(2)}px ${stack}`;
          if (tk.isDecorQuote) {
            ctx.globalAlpha = 0.85;
          }
          ctx.fillText(tk.display, 0, 0);
          ctx.restore();
        } else {
          ctx.font = `400 ${fontSize.toFixed(2)}px ${stack}`;
          ctx.fillText(tk.display, col.cx, cy);
        }
      }
      ctx.restore();
    };

    drawGlyphs(true);
    drawGlyphs(false);
    ctx.restore();
  }
}

/**
 * Render the exact same vertical handwritten columns into the live DOM container
 * (#tree-vertical-text), preserving semantic #tree-recipient and #tree-blessing elements
 * so screen readers, computed font checks, text assertions, and real DOM getBoundingClientRect()
 * match the layout engine pixel-for-pixel.
 */
export function renderVerticalTextToDom(containerEl, layout, card) {
  if (!containerEl) return;
  const font = getFontById(card.font);
  const stack = getFontStack(font.id);
  const blessingIsEnglish = isEnglishText(card?.blessing);
  const blessStack = getBlessingFontStack(font.id, card?.blessing);
  const enStack = font.enPartner || blessingIsEnglish ? getEnglishFontStack(font.id) : stack;

  containerEl.innerHTML = '';
  containerEl.dataset.order = layout.order;
  containerEl.dataset.blessingCols = String(layout.blessingColumnCount);
  containerEl.dataset.blessingLang = blessingIsEnglish ? 'en' : 'zh';

  containerEl.style.left = `${layout.textBox.left.toFixed(2)}px`;
  containerEl.style.top = `${layout.textBox.top.toFixed(2)}px`;
  containerEl.style.width = `${layout.textBox.width.toFixed(2)}px`;
  containerEl.style.height = `${layout.textBox.height.toFixed(2)}px`;

  const originX = layout.textBox.left;
  const originY = layout.textBox.top;

  const recipientCol = layout.columns.find((c) => c.role === 'recipient');
  const blessingCols = layout.columns.filter((c) => c.role === 'blessing');

  const buildColTokens = (colEl, col) => {
    let cursorY = 0;
    for (let i = 0; i < col.tokens.length; i++) {
      const tk = col.tokens[i];
      const adv = col.advances[i];
      const cell = document.createElement('span');
      cell.className = `v-token v-token-${tk.type}`;
      if (tk.isPrefix) cell.classList.add('v-token-prefix');
      if (tk.isDecorQuote) cell.classList.add('v-token-quote');
      cell.style.top = `${cursorY.toFixed(2)}px`;
      cell.style.height = `${adv.toFixed(2)}px`;
      cell.style.width = `${col.width.toFixed(2)}px`;

      if (tk.type === 'space') {
        cell.textContent = ' ';
      } else if (tk.type === 'tcy') {
        cell.textContent = tk.display;
        cell.style.fontSize = `${(col.fontSize * (tk.isPrefix ? 0.92 : 0.84)).toFixed(2)}px`;
      } else if (tk.type === 'upright-latin') {
        cell.textContent = tk.display;
        cell.style.fontSize = `${(col.fontSize * 0.96).toFixed(2)}px`;
      } else if (tk.type === 'rotated-latin') {
        const inner = document.createElement('span');
        inner.className = 'v-rotated-inner';
        if (tk.isEnglishSentence) {
          inner.classList.add('v-rotated-en-sentence');
          inner.style.fontFamily = enStack;
        }
        inner.textContent = tk.display;
        const sizeMul = tk.isEnglishSentence ? 1.0 : 0.94;
        inner.style.fontSize = `${(col.fontSize * sizeMul).toFixed(2)}px`;
        cell.appendChild(inner);
      } else if (tk.type === 'corner-punct') {
        const inner = document.createElement('span');
        inner.className = 'v-corner-inner';
        inner.textContent = tk.display;
        inner.style.transform = `translate(${(col.fontSize * 0.28).toFixed(2)}px, ${(-col.fontSize * 0.24).toFixed(2)}px)`;
        cell.appendChild(inner);
      } else if (tk.type === 'rotated-punct') {
        const inner = document.createElement('span');
        inner.className = 'v-rotated-inner';
        inner.textContent = tk.display;
        cell.appendChild(inner);
      } else {
        cell.textContent = tk.display;
      }

      colEl.appendChild(cell);
      cursorY += adv;
    }
  };

  if (recipientCol) {
    const star = document.createElement('span');
    star.className = 'v-star-mark';
    star.setAttribute('aria-hidden', 'true');
    star.textContent = '✦';
    star.style.left = `${(recipientCol.cx - originX).toFixed(2)}px`;
    star.style.top = `${(recipientCol.y - originY - 20 * layout.scale).toFixed(2)}px`;
    star.style.fontSize = `${Math.max(10, Math.round(12 * layout.scale))}px`;
    containerEl.appendChild(star);

    const recEl = document.createElement('h2');
    recEl.id = 'tree-recipient';
    recEl.className = 'v-col v-col-recipient';
    recEl.style.left = `${(recipientCol.x - originX).toFixed(2)}px`;
    recEl.style.top = `${(recipientCol.y - originY).toFixed(2)}px`;
    recEl.style.width = `${recipientCol.width.toFixed(2)}px`;
    recEl.style.height = `${recipientCol.height.toFixed(2)}px`;
    recEl.style.fontSize = `${recipientCol.fontSize.toFixed(2)}px`;
    recEl.style.fontFamily = stack;

    buildColTokens(recEl, recipientCol);
    containerEl.appendChild(recEl);
  }

  if (blessingCols.length > 0) {
    const bLeft = Math.min(...blessingCols.map((c) => c.x));
    const bRight = Math.max(...blessingCols.map((c) => c.x + c.width));
    const bTop = Math.min(...blessingCols.map((c) => c.y));
    const bBottom = Math.max(...blessingCols.map((c) => c.y + c.height));

    const blessWrap = document.createElement('div');
    blessWrap.id = 'tree-blessing';
    blessWrap.className = 'v-blessing-group';
    blessWrap.style.left = `${(bLeft - originX).toFixed(2)}px`;
    blessWrap.style.top = `${(bTop - originY).toFixed(2)}px`;
    blessWrap.style.width = `${(bRight - bLeft).toFixed(2)}px`;
    blessWrap.style.height = `${(bBottom - bTop).toFixed(2)}px`;
    blessWrap.style.fontFamily = blessStack;

    for (const col of blessingCols) {
      const colEl = document.createElement('p');
      colEl.className = 'v-col v-col-blessing';
      colEl.dataset.colIndex = String(col.colIndex);
      colEl.style.left = `${(col.x - bLeft).toFixed(2)}px`;
      colEl.style.top = `${(col.y - bTop).toFixed(2)}px`;
      colEl.style.width = `${col.width.toFixed(2)}px`;
      colEl.style.height = `${col.height.toFixed(2)}px`;
      colEl.style.fontSize = `${col.fontSize.toFixed(2)}px`;
      colEl.style.fontFamily = blessStack;
      buildColTokens(colEl, col);
      blessWrap.appendChild(colEl);
    }

    containerEl.appendChild(blessWrap);
  }
}
