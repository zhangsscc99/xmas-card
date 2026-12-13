/**
 * Single-source-of-truth vertical typography & asymmetric tree layout engine.
 *
 * Places the handwritten greeting vertically in the left blank space beside the
 * Christmas tree (Column 1: "To <name>", Column 2[+3]: blessing), while shifting
 * and proportioning the Christmas tree to the right with a guaranteed safety gap.
 *
 * Shared identically by:
 *   1. Live H5 tree screen (#tree-canvas + #tree-vertical-text DOM overlay)
 *   2. 1080x1920 high-resolution Canvas 2D PNG poster export
 *   3. Sample sheet generator & Playwright geometric assertions
 */

import { getFontById, getFontStack } from './fonts.js';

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

    // Skip spaces cleanly (add subtle spacer if between words)
    if (/^\s/.test(rest)) {
      if (tokens.length > 0 && !tokens[tokens.length - 1].isPrefix && tokens[tokens.length - 1].type !== 'space') {
        tokens.push({ type: 'space', text: ' ', display: ' ', isLatin: false });
      }
      idx += 1;
      continue;
    }

    // Match contiguous ASCII Latin / digit run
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

    // Read one full Unicode code point (handles surrogate pairs / emoji safely)
    const cp = src.codePointAt(idx);
    const ch = String.fromCodePoint(cp);
    idx += ch.length;

    // Normalize curly/straight quotes into vertical corner brackets visually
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

  // Trim trailing space token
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
 * Compute complete deterministic layout for both the left vertical text block
 * and the right-shifted Christmas tree.
 *
 * Guarantees:
 *   1. textBox is strictly inside textZone (with >= leftMargin from left edge)
 *   2. treeBox is strictly inside treeZone (with >= rightMargin from right edge)
 *   3. treeBox.left - textBox.right >= minGap (strictly non-overlapping AABBs)
 *   4. All columns fit inside [textZone.top, textZone.bottom] even for 16-char name + 40-char blessing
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

  // Horizontal & vertical zones
  let leftMargin;
  let rightMargin;
  let minGap;
  let textZone;
  let treeZone;

  if (isPoster) {
    // 1080x1920 poster with inner editorial frame at [60..1020, 60..1860]
    leftMargin = 82;
    rightMargin = 76;
    minGap = 44;
    textZone = {
      left: 82,
      right: 382,
      top: 210,
      bottom: 1690,
      width: 300,
      height: 1480,
    };
    treeZone = {
      left: 426,
      right: 1004,
      top: 215,
      bottom: 1715,
      width: 578,
      height: 1500,
    };
  } else {
    leftMargin = Math.max(16, Math.round(stageW * 0.044));
    rightMargin = Math.max(12, Math.round(stageW * 0.028));
    minGap = Math.max(16, Math.round(stageW * 0.041));

    const topSafe = Math.max(88, Math.round(stageH * 0.106));
    const bottomReserved = Math.max(108, Math.round(stageH * 0.13));
    const bottomSafe = stageH - bottomReserved;

    const textLeft = stageX + leftMargin;
    const textRight = stageX + Math.round(stageW * 0.346);
    textZone = {
      left: textLeft,
      right: textRight,
      top: topSafe,
      bottom: bottomSafe,
      width: textRight - textLeft,
      height: bottomSafe - topSafe,
    };

    const treeLeft = textRight + minGap;
    const treeRight = stageX + stageW - rightMargin;
    const treeTop = topSafe - Math.round(stageH * 0.01);
    const treeBottom = bottomSafe - Math.round(stageH * 0.004);
    treeZone = {
      left: treeLeft,
      right: treeRight,
      top: treeTop,
      bottom: treeBottom,
      width: treeRight - treeLeft,
      height: treeBottom - treeTop,
    };
  }

  // ---- Tree geometry strictly bounded inside treeZone ----
  const treeCx = (treeZone.left + treeZone.right) / 2;
  const treeHalfW = treeZone.width / 2;
  // Tree outer silhouette + stardust halo fits within 1.20 * maxW; keep slight headroom (1.22)
  const maxAllowedW = treeHalfW / 1.22;
  const normAspect = Math.max(0, Math.min(1, (modelAspect - 0.61) / 0.11));
  const maxW = maxAllowedW * (0.91 + 0.09 * normAspect);

  // Tall graceful pine tree using full vertical breathing room
  const usableTreeH = treeZone.height;
  const treeH = Math.min(usableTreeH / 1.23, maxW * 5.45);
  const topperPad = treeH * 0.125;
  const basePad = treeH * 0.105;
  const totalTreeSpan = treeH + topperPad + basePad;
  const apexY = treeZone.top + topperPad + Math.max(0, (usableTreeH - totalTreeSpan) * 0.44);

  const treeBox = {
    left: treeCx - maxW * 1.2,
    right: treeCx + maxW * 1.2,
    top: apexY - topperPad,
    bottom: apexY + treeH + basePad,
    width: maxW * 2.4,
    height: totalTreeSpan,
  };

  // ---- Vertical text columns inside textZone ----
  const blessingParts = splitBlessingColumns(safeBlessing);
  const numBlessCols = blessingParts.length;

  const recipientTokens = tokenizeVerticalText(safeName, { isRecipient: true });
  const blessingTokenLists = blessingParts.map((part, idx) => {
    const tks = tokenizeVerticalText(part, { isRecipient: false });
    // Frame the blessing gracefully with traditional vertical corner quotes
    if (idx === 0) {
      tks.unshift({ type: 'rotated-punct', text: '', display: '「', isLatin: false, isDecorQuote: true });
    }
    if (idx === blessingParts.length - 1) {
      tks.push({ type: 'rotated-punct', text: '', display: '」', isLatin: false, isDecorQuote: true });
    }
    return tks;
  });

  // Base font sizes scaled to stage width
  let recFontSize = (numBlessCols === 1 ? 24.5 : 22.5) * scale;
  let blessFontSize = (numBlessCols === 1 ? 19.0 : 16.8) * scale;

  const colTopMargin = 8 * scale;
  const colBottomMargin = 8 * scale;
  const maxColH = Math.max(180 * scale, textZone.height - colTopMargin - colBottomMargin);

  // Fit recipient column height cleanly inside maxColH
  let recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  if (recMeasure.total > maxColH) {
    recFontSize = recFontSize * (maxColH / recMeasure.total) * 0.96;
    recMeasure = measureColumnTokens(recipientTokens, recFontSize, measureLatinWidth);
  }

  // Fit all blessing columns cleanly inside maxColH (with gentle step-down room when short)
  const desiredBlessStepDown = 26 * scale;
  let blessStepDown = desiredBlessStepDown;
  let blessMeasures = blessingTokenLists.map((tks) =>
    measureColumnTokens(tks, blessFontSize, measureLatinWidth)
  );
  let maxBlessH = Math.max(...blessMeasures.map((m) => m.total));

  if (maxBlessH + blessStepDown > maxColH) {
    // First reduce step-down offset before shrinking font size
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

  // Compute column widths & horizontal spacing, shrinking gently if > textZone.width
  let recColW = Math.max(recFontSize * 1.24, 24 * scale);
  let blessColW = Math.max(blessFontSize * 1.22, 18 * scale);
  let mainGap = (numBlessCols === 1 ? 14 : 11) * scale;
  let subGap = 8.5 * scale;

  const computeTotalW = () =>
    recColW + mainGap + numBlessCols * blessColW + Math.max(0, numBlessCols - 1) * subGap;

  const maxAllowedGroupW = textZone.width - 4 * scale;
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

  // Vertically balance the calligraphy block beside the upper-middle tree boughs
  const blockContentH = Math.max(recMeasure.total, blessStepDown + maxBlessH);
  const extraV = Math.max(0, maxColH - blockContentH);
  // Slight top-weighted editorial balance (34% top, 66% bottom)
  const blockStartY = textZone.top + colTopMargin + extraV * 0.34;

  // Horizontally place column group inside textZone
  const extraH = Math.max(0, textZone.width - totalGroupW);
  // In RTL (To xx on right), nudge slightly toward the tree; in LTR, center cleanly
  const groupLeft =
    order === 'rtl'
      ? Math.min(textZone.right - totalGroupW - 2 * scale, textZone.left + extraH * 0.62)
      : textZone.left + extraH * 0.44;
  const clampedGroupLeft = Math.max(textZone.left, Math.min(textZone.right - totalGroupW, groupLeft));

  // Build ordered logical columns with exact pixel coordinates
  const columns = [];
  if (order === 'rtl') {
    // Traditional Chinese vertical order (Right -> Left):
    // Rightmost: Recipient ("To xx"), then Blessing Col 1 to its left, then Blessing Col 2 further left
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
    // Modern Left -> Right variant:
    // Leftmost: Recipient ("To xx"), then Blessing Col 1 to its right, then Blessing Col 2 further right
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

  // Exact bounding box of all rendered text columns
  const textBox = {
    left: Math.min(...columns.map((c) => c.x)),
    right: Math.max(...columns.map((c) => c.x + c.width)),
    top: Math.min(...columns.map((c) => c.y)),
    bottom: Math.max(...columns.map((c) => c.y + c.height)),
  };
  textBox.width = textBox.right - textBox.left;
  textBox.height = textBox.bottom - textBox.top;

  const horizontalGap = treeBox.left - textBox.right;

  return {
    mode,
    width,
    height,
    scale,
    order,
    stage: { x: stageX, y: stageY, width: stageW, height: stageH },
    leftMargin,
    rightMargin,
    minGap,
    textZone,
    treeZone,
    treeLayout: {
      cx: treeCx,
      apexY,
      treeH,
      maxW,
      maxHalfW: treeHalfW,
    },
    treeBox,
    textBox,
    horizontalGap,
    columns,
    recipientFontSize: recFontSize,
    blessingFontSize: blessFontSize,
    blessingColumnCount: numBlessCols,
  };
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

  // Delicate decorative hairline accent beside the recipient column (stationery cue)
  const recCol = layout.columns.find((c) => c.role === 'recipient');
  if (recCol) {
    ctx.save();
    const starY = recCol.y - 26 * layout.scale;
    ctx.fillStyle = palette.uiAccent;
    ctx.globalAlpha = 0.85;
    ctx.font = `400 ${Math.round(13 * layout.scale)}px "PingFang SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦', recCol.cx, starY);
    ctx.restore();
  }

  for (const col of layout.columns) {
    const isRec = col.role === 'recipient';
    const fontSize = col.fontSize;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isRec) {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = palette.aura;
      ctx.shadowBlur = 18 * layout.scale;
    } else {
      ctx.fillStyle = 'rgba(255, 250, 255, 0.94)';
      ctx.shadowColor = `rgba(${palette.foliageMid[0]}, ${palette.foliageMid[1]}, ${palette.foliageMid[2]}, 0.42)`;
      ctx.shadowBlur = 10 * layout.scale;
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
          ctx.fillStyle = palette.accent;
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
          ctx.globalAlpha = 0.72;
        }
        ctx.fillText(tk.display, 0, 0);
        ctx.restore();
      } else {
        ctx.font = `400 ${fontSize.toFixed(2)}px ${stack}`;
        ctx.fillText(tk.display, col.cx, cy);
      }
    }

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

  // Position container strictly around textBox (or stage) with absolute children
  containerEl.style.left = `${layout.textBox.left.toFixed(2)}px`;
  containerEl.style.top = `${layout.textBox.top.toFixed(2)}px`;
  containerEl.style.width = `${layout.textBox.width.toFixed(2)}px`;
  containerEl.style.height = `${layout.textBox.height.toFixed(2)}px`;

  const originX = layout.textBox.left;
  const originY = layout.textBox.top;

  // Create semantic wrapper for recipient column (#tree-recipient) and blessing columns (#tree-blessing)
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
    // Tiny star flourish above recipient column (sibling so #tree-recipient text & bounds stay pure)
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
