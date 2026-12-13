/**
 * Single-source-of-truth vertical typography & full-width centered tree layout engine.
 *
 * Restores the original generous centered Christmas tree proportion (~94% viewport width,
 * 367x541px @ 390x844, horizontally centered within ±0%), while overlaying the vertical
 * handwritten greeting ("To <name>" + blessing) on the upper-left side of the tree with:
 *   1. Strict non-overlap against the 3 tree subject forbidden zones:
 *      - topper (tree-top star / heart ornament)
 *      - trunkAxis (central luminous spine / trunk corridor)
 *      - giftBase (base gift box & focal light pool)
 *   2. Feathered nocturnal contrast scrim + soft dark ink shadow guaranteeing
 *      WCAG 2.1 per-glyph contrast >= 4.5:1 even where text overlaps bright left boughs.
 *
 * Shared identically by:
 *   1. Live H5 tree screen (#tree-canvas + #tree-vertical-text DOM overlay)
 *   2. 1080x1920 high-resolution Canvas 2D PNG poster export
 *   3. Comparison sample generator & Playwright geometric/contrast assertions
 */

import { getFontById, getFontStack } from './fonts.js';
import { hexToRgb } from './palettes.js';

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

export function normalizeColumnOrder(raw) {
  return raw === 'ltr' ? 'ltr' : 'rtl';
}

const CORNER_PUNCT_RE = /^[，。、；：,.;:]$/;
const ROTATED_PUNCT_RE = /^[—…～（）《》〈〉「」『』()~\-–]$/;
const LATIN_RUN_RE = /^[A-Za-z0-9&'._+]+/;

/**
 * Split blessing text into 1 column (<= 18 chars) or 2 balanced columns (19-40 chars),
 * preferring natural breaks immediately after punctuation.
 */
export function splitBlessingColumns(rawBlessing) {
  const clean = (rawBlessing || '').trim() || '圣诞快乐，岁岁常安';
  const chars = Array.from(clean);
  if (chars.length <= 18) {
    return [clean];
  }

  const punctSet = new Set(['，', '。', '！', '？', '、', '；', '：', '～', ',', '.', '!', '?', ';']);
  const minCut = Math.floor(chars.length * 0.36);
  const maxCut = Math.ceil(chars.length * 0.64);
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
      return token.isPrefix ? fontSize * 1.48 : fontSize * 1.16;
    case 'upright-latin':
      return fontSize * 1.05;
    case 'rotated-latin': {
      const measured =
        typeof measureLatinWidth === 'function'
          ? measureLatinWidth(token.display, fontSize)
          : fontSize * (0.58 * token.display.length + 0.12);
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
 * Compute complete deterministic layout for:
 *   - Full-size centered Christmas tree (>= 92% width, default 94% matching original 367x541 @ 390x844)
 *   - 3 explicit tree subject forbidden zones (topper, trunkAxis, giftBase)
 *   - Left-side overlaid vertical handwritten text columns strictly clear of all 3 forbidden zones
 *   - Per-glyph bounding cells for WCAG 2.1 contrast measurement & scrim placement
 */
export function computeCardLayout({
  width,
  height,
  card,
  modelAspect = 0.66,
  mode = 'live',
  measureLatinWidth = null,
}) {
  const isPoster = mode === 'poster';
  const safeName = (card?.name || '').trim() || '挚友';
  const safeBlessing = (card?.blessing || '').trim() || '圣诞快乐，岁岁常安';
  const order = normalizeColumnOrder(card?.order);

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

  // ---- 1. Centered Full-Scale Tree Geometry (restoring original 94% width / 367x541 @ 390x844) ----
  const treeCx = stageX + stageW * 0.5;
  const targetWidthRatio = isPoster ? 0.935 : 0.94; // >= 92%, original = 94% (367/390)
  const targetTreeBoxW = stageW * targetWidthRatio;
  // Tree outer silhouette + halo fits within ±1.22 * maxW (treeBox.width = 2.44 * maxW)
  const maxHalfW = stageW * 0.485;
  const maxW = targetTreeBoxW / 2.44;

  // Height follows original proportion (541 / 367 ≈ 1.474 total height-to-width; treeH ≈ 439 @ 390x844)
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

  // ---- 2. Explicit Tree Key-Subject Forbidden Zones (never occluded by vertical text) ----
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

  // ---- 3. Left-Overlay Vertical Text Zone (strictly clear of topper, trunkAxis, and giftBase) ----
  const leftMargin = isPoster ? 72 : Math.max(14, Math.round(stageW * 0.038));
  const rightMargin = isPoster ? 72 : Math.max(12, Math.round(stageW * 0.03));
  const minSubjectGap = isPoster ? 20 : Math.max(8, Math.round(stageW * 0.022));

  const hardRightLimit =
    Math.min(
      forbiddenZones.topper.left,
      forbiddenZones.trunkAxis.left,
      forbiddenZones.giftBase.left
    ) - minSubjectGap;

  const textLeft = stageX + leftMargin;
  const preferredTextRight = stageX + Math.round(stageW * 0.326);
  const textRight = Math.min(preferredTextRight, Math.floor(hardRightLimit));

  const textTop = isPoster ? 218 : Math.max(86, Math.round(stageH * 0.104));
  const textBottom = Math.min(
    Math.floor(forbiddenZones.giftBase.top - 10 * scale),
    isPoster ? 1500 : stageH - Math.max(122, Math.round(stageH * 0.145))
  );

  const textZone = {
    left: textLeft,
    right: textRight,
    top: textTop,
    bottom: textBottom,
    width: Math.max(80 * scale, textRight - textLeft),
    height: Math.max(240 * scale, textBottom - textTop),
  };

  // ---- 4. Vertical Text Columns Inside textZone ----
  const blessingParts = splitBlessingColumns(safeBlessing);
  const numBlessCols = blessingParts.length;

  const recipientTokens = tokenizeVerticalText(safeName, { isRecipient: true });
  const blessingTokenLists = blessingParts.map((part, idx) => {
    const tks = tokenizeVerticalText(part, { isRecipient: false });
    if (idx === 0) {
      tks.unshift({ type: 'rotated-punct', text: '', display: '「', isLatin: false, isDecorQuote: true });
    }
    if (idx === blessingParts.length - 1) {
      tks.push({ type: 'rotated-punct', text: '', display: '」', isLatin: false, isDecorQuote: true });
    }
    return tks;
  });

  let recFontSize = (numBlessCols === 1 ? 24.0 : 21.6) * scale;
  let blessFontSize = (numBlessCols === 1 ? 18.6 : 16.2) * scale;

  const colTopMargin = 10 * scale;
  const colBottomMargin = 8 * scale;
  const maxColH = Math.max(180 * scale, textZone.height - colTopMargin - colBottomMargin);

  let recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  if (recMeasure.total > maxColH) {
    recFontSize = recFontSize * (maxColH / recMeasure.total) * 0.96;
    recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  }

  const desiredBlessStepDown = 24 * scale;
  let blessStepDown = desiredBlessStepDown;
  let blessMeasures = blessingTokenLists.map((tks) =>
    measureColumnTokens(tks, blessFontSize, measureLatinWidth)
  );
  let maxBlessH = Math.max(...blessMeasures.map((m) => m.total));

  if (maxBlessH + blessStepDown > maxColH) {
    blessStepDown = Math.max(0, maxColH - maxBlessH);
  }
  if (maxBlessH > maxColH) {
    blessFontSize = blessFontSize * (maxColH / maxBlessH) * 0.96;
    blessMeasures = blessingTokenLists.map((tks) =>
      measureColumnTokens(tks, blessFontSize, measureLatinWidth)
    );
    maxBlessH = Math.max(...blessMeasures.map((m) => m.total));
    blessStepDown = Math.max(0, Math.min(desiredBlessStepDown, maxColH - maxBlessH));
  }

  let recColW = Math.max(recFontSize * 1.22, 23 * scale);
  let blessColW = Math.max(blessFontSize * 1.2, 17.5 * scale);
  let mainGap = (numBlessCols === 1 ? 13 : 9.5) * scale;
  let subGap = 7.5 * scale;

  const computeTotalW = () =>
    recColW + mainGap + numBlessCols * blessColW + Math.max(0, numBlessCols - 1) * subGap;

  const maxAllowedGroupW = textZone.width - 2 * scale;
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
    blessMeasures = blessingTokenLists.map((tks) =>
      measureColumnTokens(tks, blessFontSize, measureLatinWidth)
    );
    maxBlessH = Math.max(...blessMeasures.map((m) => m.total));
    totalGroupW = computeTotalW();
  }

  // Anchor slightly higher in the upper-left dark sky beside the tree spire (22% top weight)
  // so most glyphs rest over calm nocturnal sky and only the graceful tail meets outer left boughs.
  const blockContentH = Math.max(recMeasure.total, blessStepDown + maxBlessH);
  const extraV = Math.max(0, maxColH - blockContentH);
  const blockStartY = textZone.top + colTopMargin + extraV * 0.22;

  const extraH = Math.max(0, textZone.width - totalGroupW);
  const groupLeft =
    order === 'rtl'
      ? textZone.left + extraH * 0.36
      : textZone.left + extraH * 0.28;
  const clampedGroupLeft = Math.max(textZone.left, Math.min(textZone.right - totalGroupW, groupLeft));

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
      cursorY += adv;
    }
  }

  // Clearance from textBox to the nearest forbidden subject zone
  const subjectClearance = {
    topperX: forbiddenZones.topper.left - textBox.right,
    trunkAxisX: forbiddenZones.trunkAxis.left - textBox.right,
    giftBaseX: forbiddenZones.giftBase.left - textBox.right,
    giftBaseY: forbiddenZones.giftBase.top - textBox.bottom,
  };

  return {
    mode,
    width,
    height,
    scale,
    order,
    stage: { x: stageX, y: stageY, width: stageW, height: stageH },
    leftMargin,
    rightMargin,
    minSubjectGap,
    textZone,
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
    subjectClearance,
    textBox,
    columns,
    glyphCells,
    recipientFontSize: recFontSize,
    blessingFontSize: blessFontSize,
    blessingColumnCount: numBlessCols,
  };
}

/**
 * Draw a soft, multi-layered feathered twilight scrim strictly behind the vertical text region.
 *
 * - On live #tree-canvas (transparent backdrop): uses `source-atop` so transparent sky pixels
 *   remain untouched while any glowing tree boughs passing behind the text are smoothly dimmed
 *   by ~81% toward `palette.bgBottom`, guaranteeing per-glyph WCAG 2.1 contrast >= 4.5:1 even
 *   over peak neon highlights without leaving any hard rectangular cutout.
 * - On 1080x1920 opaque poster canvas: uses `source-over` to softly dim both boughs and stars
 *   behind the calligraphy identically.
 */
export function drawTextReadabilityScrim(ctx, layout, palette, { mode = 'live' } = {}) {
  const { textBox, scale, forbiddenZones } = layout;
  const bgRgb = hexToRgb(palette.bgBottom || '#050309') || [5, 3, 9];
  const [br, bg, bb] = bgRgb;

  // Never let the outer feather encroach into the central trunk axis
  const maxFeatherRight = Math.min(
    forbiddenZones.trunkAxis.left - 4 * scale,
    forbiddenZones.topper.left - 4 * scale
  );

  // 7 nested soft-feathered rounded capsules:
  // Cumulative opacity inside textBox = 1 - prod(1 - a_k) ≈ 0.825 (~82.5% dim),
  // tapering organically to 0% outward over ~28*scale px with zero visible edges.
  const layers = [
    { padX: 24 * scale, padY: 28 * scale, alpha: 0.11 },
    { padX: 19 * scale, padY: 22 * scale, alpha: 0.14 },
    { padX: 14 * scale, padY: 17 * scale, alpha: 0.18 },
    { padX: 10 * scale, padY: 13 * scale, alpha: 0.22 },
    { padX: 6.5 * scale, padY: 9 * scale, alpha: 0.26 },
    { padX: 3.5 * scale, padY: 5.5 * scale, alpha: 0.30 },
    { padX: 1.5 * scale, padY: 3 * scale, alpha: 0.34 },
  ];

  ctx.save();
  ctx.globalCompositeOperation = mode === 'live' ? 'source-atop' : 'source-over';

  for (const layer of layers) {
    const left = Math.max(0, textBox.left - layer.padX);
    const right = Math.min(maxFeatherRight, textBox.right + layer.padX);
    const top = Math.max(0, textBox.top - layer.padY - 12 * scale);
    const bottom = Math.min(layout.height, textBox.bottom + layer.padY);
    const w = Math.max(4, right - left);
    const h = Math.max(4, bottom - top);
    const radius = Math.min(w * 0.45, 22 * scale + layer.padX * 0.6);

    ctx.fillStyle = `rgba(${br}, ${bg}, ${bb}, ${layer.alpha})`;
    ctx.beginPath();
    ctx.roundRect(left, top, w, h, radius);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Render the vertical handwritten columns onto a Canvas 2D context (for 1080x1920 poster export).
 */
export function drawVerticalTextOnCanvas(ctx, layout, card, palette) {
  const font = getFontById(card.font);
  const stack = getFontStack(font.id);
  const enStack = font.enPartner
    ? `"${font.enPartner.family}", "${font.family}", ${font.fallback}`
    : stack;

  const mainColor = palette.textMain || '#ffffff';
  const blessColor = palette.textBlessing || '#fff9fc';
  const prefixColor = palette.accent || palette.uiAccent || '#ffd8f0';

  // Delicate decorative hairline star above recipient column
  const recCol = layout.columns.find((c) => c.role === 'recipient');
  if (recCol) {
    ctx.save();
    const starY = recCol.y - 24 * layout.scale;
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
          ctx.font = `400 ${(fontSize * 0.94).toFixed(2)}px ${enStack}`;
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

  containerEl.innerHTML = '';
  containerEl.dataset.order = layout.order;
  containerEl.dataset.blessingCols = String(layout.blessingColumnCount);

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
        inner.textContent = tk.display;
        inner.style.fontSize = `${(col.fontSize * 0.94).toFixed(2)}px`;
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
    star.style.top = `${(recipientCol.y - originY - 22 * layout.scale).toFixed(2)}px`;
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
    blessWrap.style.fontFamily = stack;

    for (const col of blessingCols) {
      const colEl = document.createElement('p');
      colEl.className = 'v-col v-col-blessing';
      colEl.dataset.colIndex = String(col.colIndex);
      colEl.style.left = `${(col.x - bLeft).toFixed(2)}px`;
      colEl.style.top = `${(col.y - bTop).toFixed(2)}px`;
      colEl.style.width = `${col.width.toFixed(2)}px`;
      colEl.style.height = `${col.height.toFixed(2)}px`;
      colEl.style.fontSize = `${col.fontSize.toFixed(2)}px`;
      colEl.style.fontFamily = stack;
      buildColTokens(colEl, col);
      blessWrap.appendChild(colEl);
    }

    containerEl.appendChild(blessWrap);
  }
}
