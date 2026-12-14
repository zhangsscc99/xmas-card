/**
 * Single-source-of-truth horizontal typography & full-width centered tree layout engine.
 *
 * Layout design (Top Editorial Header + Centered Full-Width Luminous Tree):
 *   1. Centered horizontal greeting header sits in the crisp dark night sky ABOVE the tree:
 *        Line 1: "To <name>" (flanked by delicate ✦ accents on shorter names)
 *        Line 2: Short blessing (<= 16 chars, 1 balanced centered line or 2 lines if extreme width)
 *      Normal left-to-right horizontal Chinese/English/mixed typography with full support for
 *      all 9 bundled fonts (3 Chinese handwritten + paired English handwritten + 6 curated CJK).
 *   2. Full-width centered Christmas tree (>= 92% width, 94% live / 93.5% poster, ±0% center offset).
 *   3. ZERO dimming scrim over the tree: scans the actual per-column topmost luminous pixel contour
 *      of the rendered tree canvas and places the entire horizontal text bounding box strictly ABOVE
 *      the tree silhouette with explicit safety clearance.
 *   4. Guarantees tree luminous pixels inside textBox === 0 across 390x844 live screen,
 *      1080x1920 live viewport, and 1080x1920 exported PNG poster (including 16+16 extremes).
 *
 * Shared identically by:
 *   1. Live H5 tree screen (#tree-canvas + #tree-header-text DOM overlay)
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

// Strict luminous-pixel thresholds used for both contour scanning and zero-overlap verification
export const TREE_CONTOUR_ALPHA_MIN = 6; // Ultra-conservative scan: treats any visible alpha > 6 as tree boundary
export const TREE_LUMINOUS_ALPHA_MIN = 12; // Verification threshold: any pixel with a > 12 && r+g+b > 30
export const TREE_LUMINOUS_RGB_SUM_MIN = 30;

const PUNCT_BREAK_SET = new Set([
  '，', '。', '！', '？', '、', '；', '：', '～', ',', '.', '!', '?', ';', '·', ' ',
]);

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
 * Split a short blessing into 1 line or 2 balanced centered horizontal lines.
 * - Pure English: never breaks mid-word; splits strictly at the word boundary nearest midpoint.
 * - Chinese / mixed: prefers natural breaks immediately after punctuation near midpoint.
 */
export function splitBlessingLines(rawBlessing, targetLines = 1) {
  const clean = (rawBlessing || '').trim() || DEFAULT_BLESSINGS[0];
  if (targetLines <= 1) {
    return [clean];
  }

  if (isEnglishText(clean)) {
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
    const line1 = words.slice(0, bestIdx).join(' ');
    const line2 = words.slice(bestIdx).join(' ');
    return line2 ? [line1, line2] : [line1];
  }

  const chars = Array.from(clean);
  if (chars.length <= 7) {
    return [clean];
  }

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
  if (partnerId === 'sacramento') return 1.32;
  if (partnerId === 'caveat') return 1.22;
  if (partnerId === 'kalam') return 1.08;
  return 1.15;
}

/**
 * Compute ONLY the full-width centered Christmas tree geometry & forbidden subject zones.
 * Independent of text so the tree can be rendered first and its exact top pixel contour scanned.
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

  // Reserve clean dark-sky header band above the tree for horizontal "To <name>" + blessing,
  // and bottom safe band for the live action bar / poster footer caption.
  const topSafeTree = isPoster ? 448 : Math.max(168, Math.round(stageH * 0.20));
  const bottomSafeTree = isPoster
    ? 1784
    : stageH - Math.max(144, Math.round(stageH * 0.105));
  const usableTreeH = Math.max(220 * scale, bottomSafeTree - topSafeTree);

  const normAspect = Math.max(0, Math.min(1, (modelAspect - 0.61) / 0.11));
  const desiredTreeH = (isPoster ? stageW * 1.04 : stageW * 1.06) * (0.985 + 0.03 * (1 - normAspect));
  // topperPad = 0.176 covers the entire radial topper halo (0.056 * 3.02 = 0.169); basePad = 0.112 covers gift + rings
  const topperPadFactor = 0.176;
  const basePadFactor = 0.112;
  const totalSpanFactor = 1 + topperPadFactor + basePadFactor;

  const treeH = Math.min(usableTreeH / totalSpanFactor, desiredTreeH);
  const topperPad = treeH * topperPadFactor;
  const basePad = treeH * basePadFactor;
  const totalTreeSpan = treeH + topperPad + basePad;

  const apexY = topSafeTree + topperPad + Math.max(0, (usableTreeH - totalTreeSpan) * 0.5);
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
      top: topperCenterY - topperRadius * 1.45,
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
 * Scan every CSS column x in [0, cssW - 1] of a rendered transparent tree canvas
 * and return Float32Array `topContour` of length `cssW`, where `topContour[x]` is
 * the topmost CSS y-coordinate containing any tree pixel (alpha > TREE_CONTOUR_ALPHA_MIN).
 */
export function scanTreeTopContour(ctx, cssW, cssH) {
  const pxW = ctx.canvas.width;
  const pxH = ctx.canvas.height;
  const data = ctx.getImageData(0, 0, pxW, pxH).data;
  const scaleX = pxW / cssW;
  const scaleY = pxH / cssH;
  const contour = new Float32Array(cssW);
  contour.fill(cssH);

  for (let py = 0; py < pxH; py++) {
    const cssY = py / scaleY;
    const rowOffset = py * pxW * 4;
    for (let px = 0; px < pxW; px++) {
      const a = data[rowOffset + px * 4 + 3];
      if (a > TREE_CONTOUR_ALPHA_MIN) {
        const cssX = Math.min(cssW - 1, Math.floor(px / scaleX));
        if (cssY < contour[cssX]) {
          contour[cssX] = cssY;
        }
      }
    }
  }
  return contour;
}

/**
 * Measure exact tree pixel counts inside a CSS-coordinate bounding box on a transparent tree canvas,
 * along with the exact clearance gap between textBox.bottom and the topmost tree pixel below it.
 */
export function measureTreePixelsInBox(ctx, box, cssW, cssH, topContour = null) {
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
  if (topContour && topContour.length > 0) {
    const cx0 = Math.max(0, Math.floor(box.left));
    const cx1 = Math.min(topContour.length - 1, Math.ceil(box.right));
    for (let x = cx0; x <= cx1; x++) {
      const gap = topContour[x] - box.bottom;
      if (gap < minGapCss) minGapCss = gap;
    }
  }

  return {
    totalBoxPixels,
    luminousPixels,
    brightLuminousPixels,
    nonEmptyPixels,
    luminousRatioInBox: totalBoxPixels > 0 ? luminousPixels / totalBoxPixels : 0,
    minClearanceGapCss: Number.isFinite(minGapCss) ? Number(minGapCss.toFixed(2)) : null,
  };
}

/**
 * Build a conservative analytical fallback topContour when computeCardLayout is invoked
 * without a rendered canvas pixel scan.
 */
function buildAnalyticalTopContour(geo) {
  const { width, height, treeLayout } = geo;
  const { cx, apexY, treeH, maxW } = treeLayout;
  const contour = new Float32Array(width);
  contour.fill(height);

  const topperR = treeH * 0.056;
  const topperCy = apexY - topperR * 0.92;
  const topperHaloR = topperR * 2.25;

  for (let x = 0; x < width; x++) {
    let topY = height;
    const dxTopper = Math.abs(x - cx);
    if (dxTopper < topperHaloR) {
      const dy = Math.sqrt(Math.max(0, topperHaloR * topperHaloR - dxTopper * dxTopper));
      topY = Math.min(topY, topperCy - dy);
    }
    const normX = Math.abs(x - cx) / Math.max(1, maxW * 1.24);
    if (normX <= 1.0) {
      const approxV = Math.pow(Math.max(0, (normX - 0.025) / 0.975), 1 / 0.88);
      topY = Math.min(topY, apexY + approxV * treeH - 8 * geo.scale);
    }
    contour[x] = Math.max(0, topY);
  }
  return contour;
}

function queryMinTopContourInRange(contour, xLeft, xRight, fallbackMax) {
  const start = Math.max(0, Math.floor(xLeft));
  const end = Math.min(contour.length - 1, Math.ceil(xRight));
  let minY = fallbackMax;
  for (let x = start; x <= end; x++) {
    if (contour[x] < minY) {
      minY = contour[x];
    }
  }
  return minY;
}

function fallbackEstimateTextWidth(text, fontSize) {
  let w = 0;
  for (const ch of Array.from(String(text || ''))) {
    if (/[\u4e00-\u9fff\u3400-\u4dbf\uff00-\uffef\u3000-\u303f]/.test(ch)) {
      w += fontSize * 1.02;
    } else if (/\s/.test(ch)) {
      w += fontSize * 0.34;
    } else {
      w += fontSize * 0.58;
    }
  }
  return w;
}

/**
 * Compute complete deterministic layout for:
 *   - Full-size centered Christmas tree (>= 92% width)
 *   - 3 explicit tree subject forbidden zones (topper, trunkAxis, giftBase)
 *   - Centered horizontal greeting header ("To <name>" + blessing) strictly ABOVE the
 *     scanned tree pixel contour (ZERO tree luminous pixels inside textBox, NO scrim)
 */
export function computeCardLayout({
  width,
  height,
  card,
  modelAspect = 0.66,
  mode = 'live',
  measureTextWidth = null,
  treeTopContour = null,
}) {
  const geo = computeTreeGeometry({ width, height, modelAspect, mode });
  const { isPoster, scale, stage, treeLayout, treeBox, treeZone, forbiddenZones } = geo;

  const safeName = (card?.name || '').trim() || '挚友';
  const safeBlessing = (card?.blessing || '').trim() || DEFAULT_BLESSINGS[0];
  const cardFont = getFontById(card?.font);
  const recStack = getFontStack(cardFont.id);
  const blessingIsEnglish = isEnglishText(safeBlessing);
  const blessStack = getBlessingFontStack(cardFont.id, safeBlessing);
  const enPartnerObj = blessingIsEnglish
    ? getEnglishHandwritePartner(cardFont.id)
    : cardFont.enPartner || null;
  const blessingEnPartner = enPartnerObj ? enPartnerObj.family : null;
  const prefixStack = cardFont.enPartner || blessingIsEnglish ? getEnglishFontStack(cardFont.id) : recStack;

  const contour =
    treeTopContour && treeTopContour.length === width
      ? treeTopContour
      : buildAnalyticalTopContour(geo);

  // Horizontal margins & safety gap above the tree topper contour
  const sideMargin = isPoster ? 84 : Math.max(16, Math.round(stage.width * 0.044));
  const contourSafetyGap = isPoster ? 32 : Math.max(11, Math.round(12 * scale));
  const minSubjectGap = isPoster ? 28 : Math.max(10, Math.round(11 * scale));

  const textLeftLimit = stage.x + sideMargin;
  const textRightLimit = stage.x + stage.width - sideMargin;
  const availW = Math.max(180, textRightLimit - textLeftLimit);
  const centerX = stage.x + stage.width * 0.5;

  // Header top bound clears top-nav buttons on live screens & satin bow + eyebrow on poster
  const textTopLimit = isPoster ? 214 : Math.max(70, Math.round(stage.height * 0.084));

  // Query exact topmost tree pixel across the full horizontal header span
  const minTopContourY = queryMinTopContourInRange(
    contour,
    textLeftLimit - 4,
    textRightLimit + 4,
    stage.height
  );

  const hardForbiddenBottom =
    Math.min(
      forbiddenZones.topper.top,
      forbiddenZones.trunkAxis.top,
      forbiddenZones.giftBase.top
    ) - minSubjectGap;

  const allowedBottom = Math.min(hardForbiddenBottom, minTopContourY - contourSafetyGap);
  const availH = Math.max(48 * scale, allowedBottom - textTopLimit);

  const measureLine = (text, fontSize, fontStack) => {
    if (typeof measureTextWidth === 'function') {
      const w = measureTextWidth(text, fontSize, fontStack);
      if (Number.isFinite(w) && w > 0) return w;
    }
    return fallbackEstimateTextWidth(text, fontSize);
  };

  const nameCharsLen = Array.from(safeName).length;
  const blessingCharsLen = Array.from(safeBlessing).length;
  const showStars = nameCharsLen <= 10;

  // Optical sizing calibrated for balanced editorial hierarchy
  const enBoost = blessingIsEnglish
    ? getEnglishOpticalBoost(enPartnerObj?.id)
    : 1.0;
  const isCursiveRec = Boolean(cardFont.isHandwrite || cardFont.id === 'zhimang');
  const isCursiveBless = Boolean(blessingIsEnglish || cardFont.isHandwrite || cardFont.id === 'zhimang');

  // Compare 1-line vs 2-line blessing candidates (preferring 1 crisp line unless 2 lines yields better legibility)
  const candidateLineCounts =
    blessingCharsLen <= 10 ? [1] : [1, 2];

  const solveCandidate = (targetBlessLines) => {
    const blessingParts = splitBlessingLines(safeBlessing, targetBlessLines);
    const numBlessLines = blessingParts.length;

    const baseRecFont = (numBlessLines === 1 ? 24.5 : 21.5) * scale;
    const baseBlessFont = (numBlessLines === 1 ? 20.5 : 17.5) * enBoost * scale;
    const baseRowGap = (numBlessLines === 1 ? 7.5 : 5.5) * scale;
    const baseSubGap = 3.5 * scale;

    const evalAtScale = (k) => {
      const recFontSize = baseRecFont * k;
      const blessFontSize = baseBlessFont * k;
      const rowGap = Math.max(3 * scale, baseRowGap * k);
      const subGap = Math.max(2 * scale, baseSubGap * k);

      // Measure recipient line ("To " + name + optional flanking ✦ ornaments)
      const prefixFontSize = recFontSize * 0.9;
      const prefixW = measureLine('To ', prefixFontSize, prefixStack);
      const nameW = measureLine(safeName, recFontSize, recStack);
      const starEachW = showStars ? recFontSize * 1.15 : 0;
      const recPadX = recFontSize * (isCursiveRec ? 0.42 : 0.28);
      const recContentW = prefixW + nameW + starEachW * 2;
      const recBoxW = recContentW + recPadX * 2;
      const recLineH = recFontSize * (isCursiveRec ? 1.32 : 1.26);

      if (recBoxW > availW) {
        return { feasible: false };
      }

      // Measure each blessing line
      const blessPadX = blessFontSize * (isCursiveBless ? 0.48 : 0.28);
      const blessLineH = blessFontSize * (blessingIsEnglish ? 1.36 : isCursiveBless ? 1.30 : 1.26);
      const blessWidths = [];
      for (const part of blessingParts) {
        const rawW = measureLine(part, blessFontSize, blessStack);
        const boxW = rawW + blessPadX * 2;
        if (boxW > availW) {
          return { feasible: false };
        }
        blessWidths.push({ rawW, boxW });
      }

      const totalH =
        recLineH +
        rowGap +
        numBlessLines * blessLineH +
        Math.max(0, numBlessLines - 1) * subGap;

      if (totalH > availH) {
        return { feasible: false };
      }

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
        recContentW,
        recBoxW,
        recLineH,
        prefixW,
        nameW,
        starEachW,
        blessLineH,
        blessWidths,
        totalH,
      };
    };

    // Binary search maximum feasible k in [0.32, 1.0]
    let lo = 0.32;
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

  const solved = candidateLineCounts
    .map((c) => solveCandidate(c))
    .filter((r) => r && r.feasible);

  // Prefer single crisp horizontal line unless 2 lines improves minimum font size by >= 1.5*scale px
  let chosen = solved[0];
  for (const cand of solved.slice(1)) {
    const minChosen = Math.min(chosen.recFontSize, chosen.blessFontSize / enBoost);
    const minCand = Math.min(cand.recFontSize, cand.blessFontSize / enBoost);
    if (minCand > minChosen + 1.5 * scale) {
      chosen = cand;
    }
  }
  if (!chosen) {
    chosen = solveCandidate(1);
  }

  // Gently center the header block within [textTopLimit, allowedBottom] with a slight upward bias
  // so there is always comfortable breathing room above the tree topper star.
  const extraH = Math.max(0, availH - chosen.totalH);
  const blockTop = textTopLimit + extraH * 0.42;

  const lines = [];
  let cursorY = blockTop;

  // Line 0: Recipient ("To <name>")
  const recW = Math.min(availW, chosen.recBoxW);
  const recX = centerX - recW * 0.5;
  lines.push({
    id: 'recipient',
    role: 'recipient',
    lineIndex: 0,
    text: `To ${safeName}`,
    rawText: safeName,
    prefixText: 'To',
    nameText: safeName,
    showStars,
    fontSize: chosen.recFontSize,
    prefixFontSize: chosen.prefixFontSize,
    fontFamily: recStack,
    prefixFontFamily: prefixStack,
    prefixW: chosen.prefixW,
    nameW: chosen.nameW,
    contentW: chosen.recContentW,
    x: recX,
    cx: centerX,
    y: cursorY,
    cy: cursorY + chosen.recLineH * 0.5,
    width: recW,
    height: chosen.recLineH,
  });
  cursorY += chosen.recLineH + chosen.rowGap;

  // Line 1..N: Blessing
  for (let i = 0; i < chosen.numBlessLines; i++) {
    const bW = Math.min(availW, chosen.blessWidths[i].boxW);
    const bX = centerX - bW * 0.5;
    lines.push({
      id: `blessing-${i}`,
      role: 'blessing',
      lineIndex: i + 1,
      text: chosen.blessingParts[i],
      rawText: chosen.blessingParts[i],
      fontSize: chosen.blessFontSize,
      fontFamily: blessStack,
      contentW: chosen.blessWidths[i].rawW,
      x: bX,
      cx: centerX,
      y: cursorY,
      cy: cursorY + chosen.blessLineH * 0.5,
      width: bW,
      height: chosen.blessLineH,
    });
    cursorY += chosen.blessLineH + (i < chosen.numBlessLines - 1 ? chosen.subGap : 0);
  }

  const textBox = {
    left: Math.min(...lines.map((l) => l.x)),
    right: Math.max(...lines.map((l) => l.x + l.width)),
    top: Math.min(...lines.map((l) => l.y)),
    bottom: Math.max(...lines.map((l) => l.y + l.height)),
  };
  textBox.width = textBox.right - textBox.left;
  textBox.height = textBox.bottom - textBox.top;

  const textZone = {
    left: textLeftLimit,
    right: textRightLimit,
    top: textTopLimit,
    bottom: Math.max(textBox.bottom, Math.floor(allowedBottom)),
    width: availW,
    height: Math.max(textBox.height, Math.floor(allowedBottom) - textTopLimit),
  };

  // Build exact per-glyph / per-segment cells for WCAG 2.1 contrast auditing
  const glyphCells = [];
  for (const line of lines) {
    const chars = Array.from(line.text).filter((ch) => !/\s/.test(ch));
    const segCount = Math.max(1, Math.min(chars.length, 18));
    const contentSpan = Math.min(line.width, Math.max(line.fontSize, line.contentW));
    const startX = line.cx - contentSpan * 0.5;
    const segW = contentSpan / segCount;
    for (let s = 0; s < segCount; s++) {
      const ch = chars[Math.min(chars.length - 1, Math.floor((s / segCount) * chars.length))] || line.text;
      const isPrefix = line.role === 'recipient' && s < 2 && (ch === 'T' || ch === 'o');
      glyphCells.push({
        char: ch,
        isPrefix,
        role: line.role,
        lineId: line.id,
        x: startX + s * segW,
        y: line.y,
        width: segW,
        height: line.height,
        cx: startX + (s + 0.5) * segW,
        cy: line.cy,
      });
    }
  }

  // Exact clearance from textBox.bottom to topmost tree pixel & forbidden subject zones
  const finalMinContourY = queryMinTopContourInRange(
    contour,
    textBox.left - 2,
    textBox.right + 2,
    stage.height
  );
  const contourClearancePx = Number((finalMinContourY - textBox.bottom).toFixed(2));
  const subjectClearance = {
    topperY: Number((forbiddenZones.topper.top - textBox.bottom).toFixed(2)),
    trunkAxisY: Number((forbiddenZones.trunkAxis.top - textBox.bottom).toFixed(2)),
    giftBaseY: Number((forbiddenZones.giftBase.top - textBox.bottom).toFixed(2)),
    treeContourY: contourClearancePx,
  };

  return {
    mode,
    orientation: 'horizontal',
    width,
    height,
    scale,
    stage,
    sideMargin,
    minSubjectGap,
    contourSafetyGap,
    contourClearancePx,
    treeContourMinYInTextSpan: Number(finalMinContourY.toFixed(2)),
    usedPixelContour: Boolean(treeTopContour && treeTopContour.length === width),
    textZone,
    treeZone,
    treeLayout,
    treeBox,
    treeWidthRatio: geo.treeWidthRatio,
    treeCenterOffsetRatio: geo.treeCenterOffsetRatio,
    forbiddenZones,
    subjectClearance,
    textBox,
    lines,
    glyphCells,
    recipientFontSize: chosen.recFontSize,
    blessingFontSize: chosen.blessFontSize,
    blessingLineCount: chosen.numBlessLines,
    blessingIsEnglish,
    blessingEnPartner,
  };
}

/**
 * Render the centered horizontal greeting header onto a Canvas 2D context (for 1080x1920 poster export).
 */
export function drawHorizontalTextOnCanvas(ctx, layout, card, palette) {
  const mainColor = palette.textMain || '#ffffff';
  const blessColor = palette.textBlessing || '#fff9fc';
  const prefixColor = palette.accent || palette.uiAccent || '#ffd8f0';

  for (const line of layout.lines) {
    const isRec = line.role === 'recipient';

    const paintLine = (shadowPass) => {
      ctx.save();
      ctx.textBaseline = 'middle';

      if (shadowPass) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
        ctx.shadowBlur = 10 * layout.scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 1.6 * layout.scale;
      } else {
        ctx.shadowColor = isRec
          ? palette.aura
          : `rgba(${palette.foliageMid[0]}, ${palette.foliageMid[1]}, ${palette.foliageMid[2]}, 0.42)`;
        ctx.shadowBlur = (isRec ? 18 : 10) * layout.scale;
      }

      if (isRec) {
        // Measure exact segments to paint "✦  To <name>  ✦" centered on line.cx
        const prefixStr = 'To ';
        ctx.font = `400 ${line.prefixFontSize.toFixed(2)}px ${line.prefixFontFamily}`;
        const pW = ctx.measureText(prefixStr).width;
        ctx.font = `400 ${line.fontSize.toFixed(2)}px ${line.fontFamily}`;
        const nW = ctx.measureText(line.nameText).width;

        const starSize = Math.round(line.fontSize * 0.44);
        const starGap = line.showStars ? line.fontSize * 0.48 : 0;
        const starGlyphW = line.showStars ? starSize : 0;
        const totalDrawW = pW + nW + (line.showStars ? (starGlyphW + starGap) * 2 : 0);
        let drawX = line.cx - totalDrawW * 0.5;

        ctx.textAlign = 'left';

        if (line.showStars) {
          ctx.save();
          ctx.fillStyle = palette.uiAccent || prefixColor;
          ctx.globalAlpha = 0.85;
          ctx.font = `400 ${starSize}px "PingFang SC", sans-serif`;
          ctx.fillText('✦', drawX, line.cy);
          ctx.restore();
          drawX += starGlyphW + starGap;
        }

        // "To " prefix in accent color
        ctx.fillStyle = prefixColor;
        ctx.font = `400 ${line.prefixFontSize.toFixed(2)}px ${line.prefixFontFamily}`;
        ctx.fillText(prefixStr, drawX, line.cy);
        drawX += pW;

        // Recipient name in luminous main color
        ctx.fillStyle = mainColor;
        ctx.font = `400 ${line.fontSize.toFixed(2)}px ${line.fontFamily}`;
        ctx.fillText(line.nameText, drawX, line.cy);
        drawX += nW;

        if (line.showStars) {
          drawX += starGap;
          ctx.save();
          ctx.fillStyle = palette.uiAccent || prefixColor;
          ctx.globalAlpha = 0.85;
          ctx.font = `400 ${starSize}px "PingFang SC", sans-serif`;
          ctx.fillText('✦', drawX, line.cy);
          ctx.restore();
        }
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = blessColor;
        ctx.font = `400 ${line.fontSize.toFixed(2)}px ${line.fontFamily}`;
        ctx.fillText(line.text, line.cx, line.cy);
      }

      ctx.restore();
    };

    paintLine(true);
    paintLine(false);
  }
}

/**
 * Render the exact same centered horizontal greeting header into the live DOM container
 * (#tree-header-text), preserving semantic #tree-recipient and #tree-blessing elements
 * so screen readers, computed font checks, text assertions, and real DOM getBoundingClientRect()
 * match the layout engine pixel-for-pixel.
 */
export function renderHorizontalTextToDom(containerEl, layout, card) {
  if (!containerEl) return;
  const font = getFontById(card.font);
  const blessingIsEnglish = isEnglishText(card?.blessing);
  const blessStack = getBlessingFontStack(font.id, card?.blessing);

  containerEl.innerHTML = '';
  containerEl.dataset.blessingLines = String(layout.blessingLineCount);
  containerEl.dataset.blessingLang = blessingIsEnglish ? 'en' : 'zh';

  containerEl.style.left = `${layout.textBox.left.toFixed(2)}px`;
  containerEl.style.top = `${layout.textBox.top.toFixed(2)}px`;
  containerEl.style.width = `${layout.textBox.width.toFixed(2)}px`;
  containerEl.style.height = `${layout.textBox.height.toFixed(2)}px`;

  const originX = layout.textBox.left;
  const originY = layout.textBox.top;

  const recipientLine = layout.lines.find((l) => l.role === 'recipient');
  const blessingLines = layout.lines.filter((l) => l.role === 'blessing');

  if (recipientLine) {
    const recEl = document.createElement('h2');
    recEl.id = 'tree-recipient';
    recEl.className = 'h-line h-line-recipient';
    recEl.style.left = `${(recipientLine.x - originX).toFixed(2)}px`;
    recEl.style.top = `${(recipientLine.y - originY).toFixed(2)}px`;
    recEl.style.width = `${recipientLine.width.toFixed(2)}px`;
    recEl.style.height = `${recipientLine.height.toFixed(2)}px`;
    recEl.style.fontSize = `${recipientLine.fontSize.toFixed(2)}px`;
    recEl.style.fontFamily = recipientLine.fontFamily;

    if (recipientLine.showStars) {
      const starL = document.createElement('span');
      starL.className = 'h-star';
      starL.setAttribute('aria-hidden', 'true');
      starL.textContent = '✦';
      starL.style.fontSize = `${Math.max(10, Math.round(recipientLine.fontSize * 0.44))}px`;
      recEl.appendChild(starL);
    }

    const prefixSpan = document.createElement('span');
    prefixSpan.className = 'h-prefix';
    prefixSpan.textContent = 'To';
    prefixSpan.style.fontSize = `${recipientLine.prefixFontSize.toFixed(2)}px`;
    prefixSpan.style.fontFamily = recipientLine.prefixFontFamily;
    recEl.appendChild(prefixSpan);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'h-name';
    nameSpan.textContent = recipientLine.nameText;
    recEl.appendChild(nameSpan);

    if (recipientLine.showStars) {
      const starR = document.createElement('span');
      starR.className = 'h-star';
      starR.setAttribute('aria-hidden', 'true');
      starR.textContent = '✦';
      starR.style.fontSize = `${Math.max(10, Math.round(recipientLine.fontSize * 0.44))}px`;
      recEl.appendChild(starR);
    }

    containerEl.appendChild(recEl);
  }

  if (blessingLines.length > 0) {
    const bLeft = Math.min(...blessingLines.map((l) => l.x));
    const bRight = Math.max(...blessingLines.map((l) => l.x + l.width));
    const bTop = Math.min(...blessingLines.map((l) => l.y));
    const bBottom = Math.max(...blessingLines.map((l) => l.y + l.height));

    const blessWrap = document.createElement('div');
    blessWrap.id = 'tree-blessing';
    blessWrap.className = 'h-blessing-group';
    blessWrap.style.left = `${(bLeft - originX).toFixed(2)}px`;
    blessWrap.style.top = `${(bTop - originY).toFixed(2)}px`;
    blessWrap.style.width = `${(bRight - bLeft).toFixed(2)}px`;
    blessWrap.style.height = `${(bBottom - bTop).toFixed(2)}px`;
    blessWrap.style.fontFamily = blessStack;

    for (const line of blessingLines) {
      const lineEl = document.createElement('p');
      lineEl.className = 'h-line h-line-blessing';
      if (blessingIsEnglish) {
        lineEl.classList.add('h-line-en');
      }
      lineEl.dataset.lineIndex = String(line.lineIndex);
      lineEl.style.left = `${(line.x - bLeft).toFixed(2)}px`;
      lineEl.style.top = `${(line.y - bTop).toFixed(2)}px`;
      lineEl.style.width = `${line.width.toFixed(2)}px`;
      lineEl.style.height = `${line.height.toFixed(2)}px`;
      lineEl.style.fontSize = `${line.fontSize.toFixed(2)}px`;
      lineEl.style.fontFamily = line.fontFamily;
      lineEl.textContent = line.text;
      blessWrap.appendChild(lineEl);
    }

    containerEl.appendChild(blessWrap);
  }
}
