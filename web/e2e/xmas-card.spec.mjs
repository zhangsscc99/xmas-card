import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  FONTS,
  HANDWRITE_FONTS,
  getEnglishHandwritePartner,
  getExpectedFontFiles,
} from '../assets/fonts.js';
import { DEFAULT_BLESSINGS, EN_BLESSINGS, PALETTES, ZH_BLESSINGS } from '../assets/palettes.js';
import { MAX_BLESSING_LEN, MAX_NAME_LEN } from '../assets/url-state.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOTS_DIR = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS_DIR, { recursive: true });

// Concrete acceptance thresholds
const MIN_CANVAS_NON_EMPTY_RATIO = 0.20;
const MIN_CANVAS_LUMINOUS_RATIO = 0.12;
const MIN_TREE_WIDTH_RATIO = 0.92; // >= 92% restored full-width tree
const MAX_TREE_CENTER_OFFSET = 0.02; // <= ±2% horizontal centering tolerance
const MIN_PER_GLYPH_CONTRAST = 4.5; // WCAG 2.1 AA >= 4.5:1 per character
const MAX_FIRST_LOAD_BYTES = 1_200_000; // < 1.2 MB
const MIN_PNG_BYTES = 80_000; // > 80 KB
const MAX_FONT_BUDGET_BYTES = 350 * 1024; // <= 350 KB

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function uniqueTmpPath(prefix) {
  return path.join(
    SHOTS_DIR,
    `${prefix}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`
  );
}

function parsePngDimensions(buf) {
  const isPng =
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  if (!isPng) return null;
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function rectsOverlap(a, b, tolerance = 0.5) {
  return (
    a.left < b.right - tolerance &&
    a.right > b.left + tolerance &&
    a.top < b.bottom - tolerance &&
    a.bottom > b.top + tolerance
  );
}

async function getTreeCanvasMetrics(page) {
  return page.evaluate(async () => {
    const { contrastRatio, getPaletteById, hexToRgb } = await import('/assets/palettes.js');
    const canvas = document.getElementById('tree-canvas');
    if (!canvas) throw new Error('tree-canvas missing');
    const layout = window.__XMAS_LAYOUT__;
    if (!layout) throw new Error('__XMAS_LAYOUT__ missing');

    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? width / rect.width : 1;
    const scaleY = rect.height > 0 ? height / rect.height : 1;
    const data = ctx.getImageData(0, 0, width, height).data;
    const totalPixels = width * height;

    let nonEmpty = 0;
    let luminous = 0;
    let minLuminousPx = width;
    let maxLuminousPx = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a > 12) nonEmpty += 1;
        if (a > 24 && r + g + b > 70) {
          luminous += 1;
          if (x < minLuminousPx) minLuminousPx = x;
          if (x > maxLuminousPx) maxLuminousPx = x;
        }
      }
    }

    // Per-glyph real pixel background sampling for WCAG 2.1 contrast (>= 4.5:1 for EVERY character)
    const palette = getPaletteById(document.body.dataset.palette || 'rose');
    const skyRgb = hexToRgb(palette.bgMid) || [18, 8, 27];
    const mainFg = hexToRgb(palette.textMain || '#ffffff') || [255, 255, 255];
    const blessFg = hexToRgb(palette.textBlessing || '#fff9fc') || [255, 249, 252];
    const prefixFg = hexToRgb(palette.accent || palette.uiAccent) || [255, 216, 240];

    let minGlyphMeanContrast = Infinity;
    let minGlyphP90Contrast = Infinity;
    let worstGlyph = null;

    for (const cell of layout.glyphCells) {
      const fgRgb = cell.isPrefix ? prefixFg : cell.role === 'recipient' ? mainFg : blessFg;
      const x0 = Math.max(0, Math.floor(cell.x * scaleX));
      const x1 = Math.min(width - 1, Math.ceil((cell.x + cell.width) * scaleX));
      const y0 = Math.max(0, Math.floor(cell.y * scaleY));
      const y1 = Math.min(height - 1, Math.ceil((cell.y + cell.height) * scaleY));

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const samples = [];
      for (let py = y0; py <= y1; py += 2) {
        for (let px = x0; px <= x1; px += 2) {
          const idx = (py * width + px) * 4;
          const a = data[idx + 3] / 255;
          const r = data[idx] * a + skyRgb[0] * (1 - a);
          const g = data[idx + 1] * a + skyRgb[1] * (1 - a);
          const b = data[idx + 2] * a + skyRgb[2] * (1 - a);
          rSum += r;
          gSum += g;
          bSum += b;
          samples.push({ r, g, b, lum: 0.2126 * r + 0.7152 * g + 0.0722 * b });
        }
      }

      const cnt = samples.length || 1;
      const meanBg = [rSum / cnt, gSum / cnt, bSum / cnt];
      const meanCr = contrastRatio(fgRgb, meanBg);

      samples.sort((u, v) => u.lum - v.lum);
      const p90 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.9))] || {
        r: skyRgb[0],
        g: skyRgb[1],
        b: skyRgb[2],
      };
      const p90Cr = contrastRatio(fgRgb, [p90.r, p90.g, p90.b]);

      if (meanCr < minGlyphMeanContrast) {
        minGlyphMeanContrast = meanCr;
      }
      if (p90Cr < minGlyphP90Contrast) {
        minGlyphP90Contrast = p90Cr;
        worstGlyph = {
          char: cell.char,
          meanContrast: Number(meanCr.toFixed(2)),
          p90Contrast: Number(p90Cr.toFixed(2)),
        };
      }
    }

    // Strict pixel-by-pixel overlap scan: count tree luminous pixels INSIDE textBox & domContainer
    const domContainer = document.getElementById('tree-header-text');
    const domRect = domContainer ? domContainer.getBoundingClientRect() : null;
    const scanBox = (box) => {
      const bx0 = Math.max(0, Math.floor(box.left * scaleX));
      const bx1 = Math.min(width - 1, Math.ceil(box.right * scaleX));
      const by0 = Math.max(0, Math.floor(box.top * scaleY));
      const by1 = Math.min(height - 1, Math.ceil(box.bottom * scaleY));
      let total = 0;
      let nonEmptyInBox = 0;
      let luminousInBox = 0; // strict: a > 12 && r+g+b > 30
      let brightInBox = 0; // a > 24 && r+g+b > 70
      for (let py = by0; py <= by1; py++) {
        const rowOff = py * width * 4;
        for (let px = bx0; px <= bx1; px++) {
          total += 1;
          const idx = rowOff + px * 4;
          const a = data[idx + 3];
          if (a > 12) {
            nonEmptyInBox += 1;
            const sum = data[idx] + data[idx + 1] + data[idx + 2];
            if (sum > 30) luminousInBox += 1;
            if (a > 24 && sum > 70) brightInBox += 1;
          }
        }
      }
      return { total, nonEmptyInBox, luminousInBox, brightInBox };
    };

    const textBoxOverlap = scanBox(layout.textBox);
    const domBoxOverlap = domRect ? scanBox(domRect) : textBoxOverlap;

    // Real minimum clearance gap from textBox.bottom to topmost luminous tree pixel across textBox columns
    const gx0 = Math.max(0, Math.floor(layout.textBox.left * scaleX));
    const gx1 = Math.min(width - 1, Math.ceil(layout.textBox.right * scaleX));
    let minTreePyInTextSpan = height;
    for (let py = 0; py < height; py++) {
      const rowOff = py * width * 4;
      for (let px = gx0; px <= gx1; px++) {
        const idx = rowOff + px * 4;
        if (data[idx + 3] > 12 && data[idx] + data[idx + 1] + data[idx + 2] > 30) {
          minTreePyInTextSpan = py;
          break;
        }
      }
      if (minTreePyInTextSpan < height) break;
    }
    const minClearanceGapCss = Number(
      (minTreePyInTextSpan / scaleY - layout.textBox.bottom).toFixed(2)
    );

    const dataUrl = canvas.toDataURL('image/png');
    return {
      width,
      height,
      nonEmptyRatio: nonEmpty / totalPixels,
      luminousRatio: luminous / totalPixels,
      textBoxAreaRatio: (layout.textBox.width * layout.textBox.height) / (rect.width * rect.height),
      textBoxTreeLuminousPixels: textBoxOverlap.luminousInBox,
      textBoxTreeBrightPixels: textBoxOverlap.brightInBox,
      textBoxTreeNonEmptyPixels: textBoxOverlap.nonEmptyInBox,
      textBoxTotalPixels: textBoxOverlap.total,
      domBoxTreeLuminousPixels: domBoxOverlap.luminousInBox,
      minClearanceGapCss,
      actualTreeMinX: minLuminousPx / scaleX,
      actualTreeMaxX: maxLuminousPx / scaleX,
      actualTreeSpanRatio: (maxLuminousPx - minLuminousPx) / scaleX / layout.stage.width,
      glyphCount: layout.glyphCells.length,
      minGlyphMeanContrast: Number(minGlyphMeanContrast.toFixed(2)),
      minGlyphP90Contrast: Number(minGlyphP90Contrast.toFixed(2)),
      worstGlyph,
      dataUrl,
    };
  });
}

async function getHorizontalGeometryReport(page) {
  return page.evaluate(() => {
    const layout = window.__XMAS_LAYOUT__;
    if (!layout) throw new Error('__XMAS_LAYOUT__ missing');
    const container = document.getElementById('tree-header-text');
    const recEl = document.getElementById('tree-recipient');
    const blessEl = document.getElementById('tree-blessing');
    if (!container || !recEl || !blessEl) {
      throw new Error('Horizontal header text DOM elements missing');
    }

    const cRect = container.getBoundingClientRect();
    const rRect = recEl.getBoundingClientRect();
    const bRect = blessEl.getBoundingClientRect();
    const lineEls = Array.from(container.querySelectorAll('.h-line'));
    const lineRects = lineEls.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.id || el.dataset.lineIndex || 'line',
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      };
    });

    const buttonIds = [
      'btn-tree-remake',
      'btn-tree-envelope',
      'btn-save-png',
      'btn-share-link',
      'btn-preview-save',
    ];
    const buttonRects = buttonIds
      .map((id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          id,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      })
      .filter(Boolean);

    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollWidth: document.documentElement.scrollWidth,
      orientation: layout.orientation,
      stage: layout.stage,
      sideMargin: layout.sideMargin,
      minSubjectGap: layout.minSubjectGap,
      contourClearancePx: layout.contourClearancePx,
      textZone: layout.textZone,
      treeZone: layout.treeZone,
      textBox: layout.textBox,
      treeBox: layout.treeBox,
      treeWidthRatio: layout.treeWidthRatio,
      treeCenterOffsetRatio: layout.treeCenterOffsetRatio,
      forbiddenZones: layout.forbiddenZones,
      subjectClearance: layout.subjectClearance,
      blessingLineCount: layout.blessingLineCount,
      recipientFontSize: layout.recipientFontSize,
      blessingFontSize: layout.blessingFontSize,
      domContainer: {
        left: cRect.left,
        right: cRect.right,
        top: cRect.top,
        bottom: cRect.bottom,
        width: cRect.width,
        height: cRect.height,
      },
      domRecipient: {
        left: rRect.left,
        right: rRect.right,
        top: rRect.top,
        bottom: rRect.bottom,
        width: rRect.width,
        height: rRect.height,
      },
      domBlessing: {
        left: bRect.left,
        right: bRect.right,
        top: bRect.top,
        bottom: bRect.bottom,
        width: bRect.width,
        height: bRect.height,
      },
      lineRects,
      buttonRects,
    };
  });
}

/**
 * Strengthened geometry & readability assertion for the horizontal header + centered full-width tree:
 *   1. Tree occupies >= 92% width & is horizontally centered within ±2%
 *   2. Horizontal text stays cleanly inside viewport & upper textZone (no horizontal overflow)
 *   3. Horizontal text NEVER overlaps any of the 3 forbidden tree subject rectangles (topper, trunkAxis, giftBase)
 *      and NEVER overlaps any top-nav or bottom-footer interactive button
 *   4. Per-glyph WCAG 2.1 contrast >= 4.5:1 (both mean and 90th-percentile peak background)
 *      AND tree luminous pixels inside textBox & domContainer MUST === 0 with positive clearance gap
 *   5. Horizontal flow: recipient line sits strictly ABOVE blessing line, both horizontally centered
 */
function assertHorizontalLayoutClean(geo, metrics = null) {
  expect(geo.scrollWidth).toBeLessThanOrEqual(geo.viewport.width + 1);
  expect(geo.orientation).toBe('horizontal');

  // 1. Restored full-width centered tree proportion
  expect(geo.treeWidthRatio).toBeGreaterThanOrEqual(MIN_TREE_WIDTH_RATIO);
  expect(geo.treeCenterOffsetRatio).toBeLessThanOrEqual(MAX_TREE_CENTER_OFFSET);
  expect(geo.treeBox.left).toBeGreaterThanOrEqual(-1);
  expect(geo.treeBox.right).toBeLessThanOrEqual(geo.viewport.width + 1);
  expect(geo.treeBox.top).toBeGreaterThanOrEqual(0);
  expect(geo.treeBox.bottom).toBeLessThanOrEqual(geo.viewport.height + 1);

  // 2. Text box strictly inside viewport & upper horizontal textZone
  expect(geo.domContainer.left).toBeGreaterThanOrEqual(geo.stage.x + geo.sideMargin - 1);
  expect(geo.domContainer.right).toBeLessThanOrEqual(geo.stage.x + geo.stage.width - geo.sideMargin + 1);
  expect(geo.domContainer.top).toBeGreaterThanOrEqual(geo.textZone.top - 1);
  expect(geo.domContainer.bottom).toBeLessThanOrEqual(geo.textZone.bottom + 1);
  expect(geo.domContainer.left).toBeGreaterThanOrEqual(0);
  expect(geo.domContainer.right).toBeLessThanOrEqual(geo.viewport.width + 1);
  expect(geo.domContainer.top).toBeGreaterThanOrEqual(0);
  expect(geo.domContainer.bottom).toBeLessThanOrEqual(geo.viewport.height + 1);

  // 3. Strict non-overlap against ALL 3 tree key-subject forbidden zones & ALL UI buttons
  const zones = [
    geo.forbiddenZones.topper,
    geo.forbiddenZones.trunkAxis,
    geo.forbiddenZones.giftBase,
  ];
  for (const z of zones) {
    expect(
      rectsOverlap(geo.domContainer, z),
      `text container must not overlap ${z.label}`
    ).toBe(false);
    expect(
      rectsOverlap(geo.textBox, z),
      `layout textBox must not overlap ${z.label}`
    ).toBe(false);
    for (const line of geo.lineRects) {
      expect(line.left).toBeGreaterThanOrEqual(geo.textZone.left - 1);
      expect(line.right).toBeLessThanOrEqual(geo.textZone.right + 1);
      expect(line.top).toBeGreaterThanOrEqual(geo.textZone.top - 1);
      expect(line.bottom).toBeLessThanOrEqual(geo.textZone.bottom + 1);
      expect(
        rectsOverlap(line, z),
        `line ${line.id} must not overlap ${z.label}`
      ).toBe(false);
    }
  }

  for (const btn of geo.buttonRects) {
    expect(
      rectsOverlap(geo.domContainer, btn),
      `text container must not overlap button ${btn.id}`
    ).toBe(false);
    expect(
      rectsOverlap(geo.textBox, btn),
      `layout textBox must not overlap button ${btn.id}`
    ).toBe(false);
  }

  // 4. Per-glyph WCAG 2.1 contrast >= 4.5:1 (when canvas metrics are provided)
  if (metrics) {
    expect(metrics.glyphCount).toBeGreaterThanOrEqual(3);
    expect(
      metrics.minGlyphMeanContrast,
      `per-glyph mean contrast >= 4.5 (worst=${JSON.stringify(metrics.worstGlyph)})`
    ).toBeGreaterThanOrEqual(MIN_PER_GLYPH_CONTRAST);
    expect(
      metrics.minGlyphP90Contrast,
      `per-glyph p90 peak-bg contrast >= 4.5 (worst=${JSON.stringify(metrics.worstGlyph)})`
    ).toBeGreaterThanOrEqual(MIN_PER_GLYPH_CONTRAST);

    // 4b. CORE ZERO-OVERLAP ASSERTION: tree luminous pixels inside textBox & domContainer MUST === 0
    expect(
      metrics.textBoxTreeLuminousPixels,
      `tree luminous pixels inside textBox must be 0 (got ${metrics.textBoxTreeLuminousPixels}/${metrics.textBoxTotalPixels}, gap=${metrics.minClearanceGapCss}px)`
    ).toBe(0);
    expect(
      metrics.textBoxTreeBrightPixels,
      `tree bright pixels inside textBox must be 0`
    ).toBe(0);
    expect(
      metrics.domBoxTreeLuminousPixels,
      `tree luminous pixels inside DOM text container must be 0`
    ).toBe(0);
    expect(
      metrics.minClearanceGapCss,
      `clearance gap from textBox.bottom to topmost tree pixel must be > 0`
    ).toBeGreaterThan(0);
  }

  // 5. Horizontal layout flow: recipient strictly above blessing, both centered on stage
  expect(geo.domRecipient.bottom).toBeLessThanOrEqual(geo.domBlessing.top + 0.5);
  expect(geo.domRecipient.width).toBeGreaterThan(geo.domRecipient.height);
  expect(geo.domBlessing.width).toBeGreaterThan(geo.domBlessing.height);
  const stageCx = geo.stage.x + geo.stage.width * 0.5;
  const recCx = (geo.domRecipient.left + geo.domRecipient.right) * 0.5;
  const blessCx = (geo.domBlessing.left + geo.domBlessing.right) * 0.5;
  expect(Math.abs(recCx - stageCx)).toBeLessThanOrEqual(2);
  expect(Math.abs(blessCx - stageCx)).toBeLessThanOrEqual(2);
}

async function verifyPosterTreeZeroOverlap(page) {
  return page.evaluate(async () => {
    const { buildTreeModel, renderTreeToContext } = await import('/assets/tree-renderer.js');
    const { parseCardFromSearch } = await import('/assets/url-state.js');
    const layout = window.__XMAS_POSTER_LAYOUT__;
    if (!layout) throw new Error('__XMAS_POSTER_LAYOUT__ missing');
    const card = parseCardFromSearch(window.location.search);
    if (!card) throw new Error('card missing in URL for poster audit');

    const W = 1080;
    const H = 1920;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const model = buildTreeModel(card);
    renderTreeToContext(ctx, model, layout.treeLayout, 1);

    const data = ctx.getImageData(0, 0, W, H).data;
    let totalTreeLuminous = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 24 && data[i] + data[i + 1] + data[i + 2] > 70) {
        totalTreeLuminous += 1;
      }
    }

    const box = layout.textBox;
    const x0 = Math.max(0, Math.floor(box.left));
    const x1 = Math.min(W - 1, Math.ceil(box.right));
    const y0 = Math.max(0, Math.floor(box.top));
    const y1 = Math.min(H - 1, Math.ceil(box.bottom));

    let totalBoxPixels = 0;
    let luminousInBox = 0;
    let brightInBox = 0;
    let nonEmptyInBox = 0;
    for (let py = y0; py <= y1; py++) {
      const rowOff = py * W * 4;
      for (let px = x0; px <= x1; px++) {
        totalBoxPixels += 1;
        const idx = rowOff + px * 4;
        const a = data[idx + 3];
        if (a > 12) {
          nonEmptyInBox += 1;
          const sum = data[idx] + data[idx + 1] + data[idx + 2];
          if (sum > 30) luminousInBox += 1;
          if (a > 24 && sum > 70) brightInBox += 1;
        }
      }
    }

    let minTreeY = H;
    for (let py = 0; py < H; py++) {
      const rowOff = py * W * 4;
      for (let px = x0; px <= x1; px++) {
        const idx = rowOff + px * 4;
        if (data[idx + 3] > 12 && data[idx] + data[idx + 1] + data[idx + 2] > 30) {
          minTreeY = py;
          break;
        }
      }
      if (minTreeY < H) break;
    }

    return {
      totalBoxPixels,
      luminousInBox,
      brightInBox,
      nonEmptyInBox,
      treeLuminousRatio: Number((totalTreeLuminous / (W * H)).toFixed(4)),
      textBoxAreaRatio: Number(((box.width * box.height) / (W * H)).toFixed(4)),
      minClearanceGapPx: Number((minTreeY - box.bottom).toFixed(2)),
    };
  });
}

async function verifyPosterRibbonRendered(page, posterPngBuf) {
  const posterBase64 = posterPngBuf.toString('base64');
  return page.evaluate(async (b64) => {
    const layout = window.__XMAS_POSTER_LAYOUT__;
    if (!layout || !layout.posterRibbonBox) {
      return { ok: false, reason: 'posterRibbonBox missing' };
    }
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const box = layout.posterRibbonBox;
    const x0 = Math.max(0, Math.floor(box.left));
    const y0 = Math.max(0, Math.floor(box.top));
    const w = Math.min(c.width - x0, Math.ceil(box.width));
    const h = Math.min(c.height - y0, Math.ceil(box.height));
    const data = ctx.getImageData(x0, y0, w, h).data;

    let litRibbonPixels = 0;
    const total = w * h;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      if (lum > 55) litRibbonPixels += 1;
    }

    return {
      ok: litRibbonPixels / total > 0.14,
      litRatio: Number((litRibbonPixels / total).toFixed(4)),
      box,
    };
  }, posterBase64);
}

async function checkNoTofuRendered(page, family, sampleText) {
  return page.evaluate(
    ({ fam, txt }) => {
      const checkOk = document.fonts.check(`400 28px "${fam}"`, txt);
      const renderHash = (str) => {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#fff';
        ctx.font = `400 32px "${fam}"`;
        ctx.textBaseline = 'middle';
        ctx.fillText(str, 8, 32);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let lit = 0;
        let sig = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 20) {
            lit += 1;
            sig = (sig * 31 + (i >> 2) + data[i]) >>> 0;
          }
        }
        return { lit, sig };
      };

      const tofuSample = renderHash('\uFFFE');
      const results = [];
      for (const ch of Array.from(txt)) {
        if (/\s/.test(ch)) continue;
        const r = renderHash(ch);
        results.push({
          ch,
          lit: r.lit,
          matchesTofu: r.sig === tofuSample.sig && r.lit === tofuSample.lit,
        });
      }
      const anyBlank = results.some((r) => r.lit < 8);
      const anyTofu = results.some((r) => r.matchesTofu);
      return { checkOk, anyBlank, anyTofu, checkedChars: results.length };
    },
    { fam: family, txt: sampleText }
  );
}

async function exportPosterViaUi(page, outPath) {
  const isDesktop = await page.evaluate(() => {
    const hasFineHover =
      window.matchMedia('(hover: hover)').matches &&
      window.matchMedia('(pointer: fine)').matches;
    const hasCoarse = window.matchMedia('(pointer: coarse)').matches;
    return hasFineHover && !hasCoarse && (navigator.maxTouchPoints || 0) === 0;
  });

  if (isDesktop) {
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#btn-save-png').click();
    const download = await downloadPromise;
    await download.saveAs(outPath);
    return fs.readFileSync(outPath);
  }

  // On touch/mobile contexts where headless Chrome's native navigator.share hangs without UI,
  // capture the real PNG File passed into navigator.share({ files: [pngFile] }) as base64.
  await page.evaluate(() => {
    window.__CAPTURED_SHARE_B64__ = null;
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data) => Boolean(data && Array.isArray(data.files) && data.files.length > 0),
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data) => {
        const file = data?.files?.[0];
        if (!file) throw new Error('Expected PNG file in navigator.share');
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('FileReader failed'));
          reader.readAsDataURL(file);
        });
        window.__CAPTURED_SHARE_B64__ = dataUrl.split(',')[1] || '';
      },
    });
  });
  await page.locator('#btn-save-png').click();
  await page.waitForFunction(() => typeof window.__CAPTURED_SHARE_B64__ === 'string', {
    timeout: 15_000,
  });
  const b64 = await page.evaluate(() => window.__CAPTURED_SHARE_B64__);
  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync(outPath, buf);
  return buf;
}

async function openShareUrlAndCollectHashes(
  browser,
  baseURL,
  sharePath,
  {
    exportPoster = false,
    fontFamily = null,
    enPartnerFamily = null,
    viewport = { width: 390, height: 844 },
    deviceScaleFactor = 2,
    isMobile = true,
    hasTouch = true,
  } = {}
) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    isMobile,
    hasTouch,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const fetchedFonts = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('response', (res) => {
    if (res.url().includes('/assets/fonts/') && res.status() === 200) {
      fetchedFonts.push(path.basename(new URL(res.url()).pathname));
    }
  });

  await page.goto(`${baseURL}${sharePath}`, { waitUntil: 'networkidle' });
  await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
  await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
  await expect(page.locator('#envelope-card')).toBeVisible();
  await expect(page.locator('#envelope-bow')).toBeVisible();

  const envelopeState = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      palette: document.body.dataset.palette,
      ribbonMain: style.getPropertyValue('--ribbon-main').trim(),
      recipientFont: getComputedStyle(document.getElementById('envelope-recipient')).fontFamily,
      hasBowLoops:
        Boolean(document.querySelector('.bow-loop-left')) &&
        Boolean(document.querySelector('.bow-loop-right')),
      hasBowTails:
        Boolean(document.querySelector('.bow-tail-left')) &&
        Boolean(document.querySelector('.bow-tail-right')),
      hasBowKnot: Boolean(document.querySelector('.bow-knot')),
    };
  });

  const openStart = Date.now();
  await page.locator('#envelope-card').click();
  await page.waitForFunction(
    () =>
      document.body.dataset.state === 'tree' &&
      document.body.dataset.treeReady === 'true',
    { timeout: 2500 }
  );
  const openDurationMs = Date.now() - openStart;

  const treeFontInfo = await page.evaluate(
    ({ expectedFamily, expectedEnFamily }) => {
      const recipientFamily = getComputedStyle(document.getElementById('tree-recipient')).fontFamily;
      const blessingFamily = getComputedStyle(document.getElementById('tree-blessing')).fontFamily;
      const checkOk = expectedFamily
        ? document.fonts.check(`400 24px "${expectedFamily}"`, '林晚圣诞快乐')
        : true;
      const enCheckOk = expectedEnFamily
        ? document.fonts.check(`400 24px "${expectedEnFamily}"`, 'ToAlice2026')
        : true;
      return { recipientFamily, blessingFamily, checkOk, enCheckOk };
    },
    { expectedFamily: fontFamily, expectedEnFamily: enPartnerFamily }
  );

  const geometry = await getHorizontalGeometryReport(page);
  const metrics = await getTreeCanvasMetrics(page);
  const treePngBytes = Buffer.from(metrics.dataUrl.split(',')[1], 'base64');
  const hash = sha256Buffer(treePngBytes);

  let posterHash = null;
  let posterBytes = 0;
  let posterDims = null;
  let posterLayout = null;
  let posterRibbonCheck = null;
  let posterOverlapAudit = null;
  if (exportPoster) {
    const tmpPoster = uniqueTmpPath('tmp-poster');
    const posterBuf = await exportPosterViaUi(page, tmpPoster);
    posterHash = sha256Buffer(posterBuf);
    posterBytes = posterBuf.length;
    posterDims = parsePngDimensions(posterBuf);
    posterLayout = await page.evaluate(() => window.__XMAS_POSTER_LAYOUT__ || null);
    posterRibbonCheck = await verifyPosterRibbonRendered(page, posterBuf);
    posterOverlapAudit = await verifyPosterTreeZeroOverlap(page);
    fs.rmSync(tmpPoster, { force: true });
  }

  await context.close();
  return {
    hash,
    posterHash,
    posterBytes,
    posterDims,
    posterLayout,
    posterRibbonCheck,
    posterOverlapAudit,
    geometry,
    metrics,
    openDurationMs,
    consoleErrors,
    fetchedFonts,
    envelopeState,
    envelopeFontFamily: envelopeState.recipientFont,
    treeFontInfo,
  };
}

test.describe('H5 随机圣诞树贺卡 · 机器验收（横排版式 + 自定取色板 + 蝴蝶结丝带信封 + 原比例居中树）', () => {
  test('1. 首屏排版、懒加载(<1.2MB)、蝴蝶结信封拆信(<=2.5s)、横排零压树与逐字对比度、1080x1920成图丝带', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const responseSizes = [];
    const externalRequests = [];
    const fetchedFontFiles = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });
    page.on('response', async (res) => {
      try {
        const url = res.url();
        if (url.startsWith('http://127.0.0.1:')) {
          if (url.includes('/assets/fonts/') && res.status() === 200) {
            fetchedFontFiles.push(path.basename(new URL(url).pathname));
          }
          const body = await res.body();
          responseSizes.push({ url, bytes: body.length, status: res.status() });
        }
      } catch {
        // Ignore streaming/aborted responses
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');

    const firstLoadBytes = responseSizes.reduce((acc, r) => acc + r.bytes, 0);
    expect(externalRequests).toEqual([]);
    expect(firstLoadBytes).toBeLessThan(MAX_FIRST_LOAD_BYTES);
    expect(fetchedFontFiles).toEqual(['noto-serif-sc.woff2']);

    await expect(page.locator('#compose-form')).toBeVisible();
    await expect(page.locator('#palette-grid')).toBeVisible();
    await expect(page.locator('#btn-custom-color')).toBeVisible();
    await expect(page.locator('#custom-color-panel')).toBeHidden();
    // All 5 presets + 1 random preserved intact in #palette-grid, plus custom toggle below
    expect(await page.locator('#palette-grid .palette-btn').count()).toBe(PALETTES.length + 1);
    expect(await page.locator('#font-grid .font-btn').count()).toBe(FONTS.length + 1);
    // Column-order picker UI completely removed
    expect(await page.locator('#order-grid').count()).toBe(0);

    // Check touch heights >= 44px both with custom panel collapsed and expanded
    const checkTouchTargets = async () =>
      page.evaluate(() => {
        const scrollWidth = document.documentElement.scrollWidth;
        const innerWidth = window.innerWidth;
        const interactive = Array.from(
          document.querySelectorAll('#view-compose button, #view-compose input, #view-compose textarea, #view-compose a')
        ).filter((el) => {
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
        });
        const heights = interactive.map((el) => {
          const rect = el.getBoundingClientRect();
          return {
            id: el.id || el.dataset.paletteChoice || el.dataset.fontChoice || el.tagName,
            height: Math.round(rect.height * 100) / 100,
          };
        });
        return { scrollWidth, innerWidth, heights };
      });

    const layoutCollapsed = await checkTouchTargets();
    expect(layoutCollapsed.scrollWidth).toBeLessThanOrEqual(layoutCollapsed.innerWidth + 1);
    for (const item of layoutCollapsed.heights) {
      expect(item.height, `clickable ${item.id} height >= 44px`).toBeGreaterThanOrEqual(44);
    }

    // Expand custom color picker and verify sliders also satisfy >= 44px & live preview
    await page.locator('#btn-custom-color').click();
    await expect(page.locator('#custom-color-panel')).toBeVisible();
    const layoutExpanded = await checkTouchTargets();
    expect(layoutExpanded.scrollWidth).toBeLessThanOrEqual(layoutExpanded.innerWidth + 1);
    for (const item of layoutExpanded.heights) {
      expect(item.height, `expanded clickable ${item.id} height >= 44px`).toBeGreaterThanOrEqual(44);
    }

    // Select a preset back to verify presets still collapse custom panel & follow original path
    await page.locator('[data-palette-choice="rose"]').click();
    await expect(page.locator('#custom-color-panel')).toBeHidden();
    await expect(page.locator('body')).toHaveAttribute('data-palette', 'rose');

    // Lazy-load check for handwritten font pair
    await page.locator('[data-font-choice="longcang"]').click();
    await expect(page.locator('body')).toHaveAttribute('data-font', 'longcang');
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    expect([...fetchedFontFiles].sort()).toEqual(
      ['noto-serif-sc.woff2', 'long-cang.woff2', 'caveat-latin.woff2'].sort()
    );

    // Verify 16-char blessing limit & presets (<= 16 chars)
    expect(MAX_NAME_LEN).toBe(16);
    expect(MAX_BLESSING_LEN).toBe(16);
    await expect(page.locator('#input-blessing')).toHaveAttribute('maxlength', '16');
    await expect(page.locator('#blessing-count')).toHaveText('0/16');
    for (const preset of DEFAULT_BLESSINGS) {
      expect(Array.from(preset).length, `preset "${preset}" <= 16 chars`).toBeLessThanOrEqual(
        MAX_BLESSING_LEN
      );
    }
    await page.locator('#btn-inspire').click();
    const inspiredVal = await page.locator('#input-blessing').inputValue();
    expect(Array.from(inspiredVal).length).toBeGreaterThan(0);
    expect(Array.from(inspiredVal).length).toBeLessThanOrEqual(MAX_BLESSING_LEN);

    // Fill card & enter envelope
    await page.locator('#input-name').fill('小星');
    await page.locator('#input-blessing').fill('圣诞快乐，岁岁常安');
    await page.locator('#btn-generate').click();

    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    expect(new URL(page.url()).searchParams.has('d')).toBe(false);
    await expect(page.locator('#envelope-card')).toBeVisible();
    await expect(page.locator('#envelope-bow')).toBeVisible();
    await expect(page.locator('#envelope-recipient')).toHaveText('小星');

    const envBox = await page.locator('#envelope-card').boundingBox();
    expect(envBox).not.toBeNull();
    expect(envBox.x).toBeGreaterThanOrEqual(0);
    expect(envBox.y).toBeGreaterThanOrEqual(0);
    expect(envBox.x + envBox.width).toBeLessThanOrEqual(391);
    expect(envBox.y + envBox.height).toBeLessThanOrEqual(845);

    // Click envelope -> ribbon unties, seal dissolves, tree opens <= 2.5s
    const clickStart = Date.now();
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const openDurationMs = Date.now() - clickStart;
    expect(openDurationMs).toBeLessThanOrEqual(2500);

    await expect(page.locator('#view-envelope')).toBeHidden();
    await expect(page.locator('#tree-canvas')).toBeVisible();
    await expect(page.locator('#tree-header-text')).toBeVisible();

    const metrics = await getTreeCanvasMetrics(page);
    expect(metrics.nonEmptyRatio).toBeGreaterThanOrEqual(MIN_CANVAS_NON_EMPTY_RATIO);
    expect(metrics.luminousRatio).toBeGreaterThanOrEqual(MIN_CANVAS_LUMINOUS_RATIO);

    const geo = await getHorizontalGeometryReport(page);
    assertHorizontalLayoutClean(geo, metrics);

    // Export 1080x1920 PNG poster & verify dimensions, size, satin bow ribbon, AND zero tree pixel overlap
    const tmpPoster = uniqueTmpPath('poster-main');
    const pngBuf = await exportPosterViaUi(page, tmpPoster);
    const dims = parsePngDimensions(pngBuf);
    expect(dims).toEqual({ width: 1080, height: 1920 });
    expect(pngBuf.length).toBeGreaterThan(MIN_PNG_BYTES);
    const ribbonCheck = await verifyPosterRibbonRendered(page, pngBuf);
    expect(ribbonCheck.ok, `poster satin bow rendered (litRatio=${ribbonCheck.litRatio})`).toBe(true);
    const posterOverlap = await verifyPosterTreeZeroOverlap(page);
    expect(posterOverlap.luminousInBox, '1080x1920 poster tree luminous pixels in textBox === 0').toBe(0);
    expect(posterOverlap.brightInBox).toBe(0);
    expect(posterOverlap.minClearanceGapPx).toBeGreaterThan(0);
    fs.rmSync(tmpPoster, { force: true });

    // Reversible navigation (Tree -> Envelope -> Compose)
    await page.locator('#btn-tree-envelope').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await page.locator('#btn-env-edit').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'compose');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    console.log(
      `[METRICS-MAIN] firstLoadBytes=${firstLoadBytes} openDurationMs=${openDurationMs} ` +
        `treeBox=${Math.round(geo.treeBox.width)}x${Math.round(geo.treeBox.height)} ` +
        `treeWidthRatio=${(geo.treeWidthRatio * 100).toFixed(1)}% centerOffset=${(geo.treeCenterOffsetRatio * 100).toFixed(2)}% ` +
        `liveOverlapPx=${metrics.textBoxTreeLuminousPixels} liveGapPx=${metrics.minClearanceGapCss} ` +
        `liveTreeLit=${(metrics.luminousRatio * 100).toFixed(1)}% liveTextArea=${(metrics.textBoxAreaRatio * 100).toFixed(1)}% ` +
        `posterOverlapPx=${posterOverlap.luminousInBox} posterGapPx=${posterOverlap.minClearanceGapPx} ` +
        `posterTreeLit=${(posterOverlap.treeLuminousRatio * 100).toFixed(1)}% posterTextArea=${(posterOverlap.textBoxAreaRatio * 100).toFixed(1)}% ` +
        `minGlyphContrast=${metrics.minGlyphMeanContrast}:1(p90=${metrics.minGlyphP90Contrast}:1) ` +
        `posterBytes=${pngBuf.length} posterRibbonLit=${(ribbonCheck.litRatio * 100).toFixed(1)}% consoleErrors=0`
    );
  });

  test('2. 定制调色板：三段式开→关→再开保色、HSL/HEX实时预览、同链接同hash、改H/S/L异hash、极端色对比度与非法值回退', async ({
    browser,
    baseURL,
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // 2a. Interactive custom RGB/HSL picker flow + 3-stage toggle (open -> close -> reopen preserves color)
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.locator('#input-name').fill('清浅');
    await page.locator('#input-blessing').fill('星光常伴，万事胜意');
    await page.locator('[data-font-choice="longcang"]').click();

    const fontGridTopBefore = await page.locator('#font-grid').evaluate((el) => el.getBoundingClientRect().top);

    // Stage 1: Click to expand
    await page.locator('#btn-custom-color').click();
    await expect(page.locator('#custom-color-panel')).toBeVisible();
    await expect(page.locator('#btn-custom-color')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#btn-custom-color')).toHaveAttribute('aria-checked', 'true');
    const fontGridTopExpanded = await page.locator('#font-grid').evaluate((el) => el.getBoundingClientRect().top);
    expect(fontGridTopExpanded).toBeGreaterThan(fontGridTopBefore + 100);

    const setHsl = async (h, s, l) => {
      await page.locator('#slider-hue').fill(String(h));
      await page.locator('#slider-hue').dispatchEvent('input');
      await page.locator('#slider-sat').fill(String(s));
      await page.locator('#slider-sat').dispatchEvent('input');
      await page.locator('#slider-light').fill(String(l));
      await page.locator('#slider-light').dispatchEvent('input');
    };

    // Set H=188, S=86, L=58 -> verify HEX/RGB readout & live CSS update
    await setHsl(188, 86, 58);
    const liveCustom = await page.evaluate(() => ({
      hex: document.getElementById('custom-hex-value').textContent.trim(),
      toggleHex: document.getElementById('custom-toggle-hex').textContent.trim(),
      rgb: document.getElementById('custom-rgb-value').textContent.trim(),
      paletteAttr: document.body.dataset.palette,
      accentCss: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
      ribbonCss: getComputedStyle(document.documentElement).getPropertyValue('--ribbon-main').trim(),
    }));
    expect(liveCustom.hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(liveCustom.toggleHex).toBe(liveCustom.hex);
    expect(liveCustom.rgb).toMatch(/^RGB\(\d+, \d+, \d+\)$/);
    expect(liveCustom.paletteAttr).toBe(`custom-${liveCustom.hex.slice(1).toLowerCase()}`);

    // Stage 2: Click AGAIN to collapse -> hidden, aria-expanded=false, selected color & HEX kept, NO empty layout gap
    await page.locator('#btn-custom-color').click();
    await expect(page.locator('#custom-color-panel')).toBeHidden();
    await expect(page.locator('#custom-color-panel')).toHaveAttribute('hidden', '');
    await expect(page.locator('#btn-custom-color')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#btn-custom-color')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#custom-toggle-hex')).toHaveText(liveCustom.hex);
    await expect(page.locator('body')).toHaveAttribute('data-palette', liveCustom.paletteAttr);
    const fontGridTopCollapsed = await page.locator('#font-grid').evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(fontGridTopCollapsed - fontGridTopBefore)).toBeLessThanOrEqual(1);

    // Stage 3: Click a THIRD time to re-expand -> visible again AND exact tuned HEX/RGB/HSL preserved
    await page.locator('#btn-custom-color').click();
    await expect(page.locator('#custom-color-panel')).toBeVisible();
    await expect(page.locator('#btn-custom-color')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#custom-hex-value')).toHaveText(liveCustom.hex);
    await expect(page.locator('#custom-toggle-hex')).toHaveText(liveCustom.hex);
    await expect(page.locator('#custom-rgb-value')).toHaveText(liveCustom.rgb);
    await expect(page.locator('#slider-hue')).toHaveValue('188');
    await expect(page.locator('#slider-sat')).toHaveValue('86');
    await expect(page.locator('#slider-light')).toHaveValue('58');

    // Collapse cleanly before submitting to verify collapsed custom color still submits as custom
    await page.locator('#btn-custom-color').click();
    await expect(page.locator('#custom-color-panel')).toBeHidden();

    await page.locator('#btn-generate').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    const generatedUrl = new URL(page.url());
    const customParam = generatedUrl.searchParams.get('c');
    expect(customParam).toBe(liveCustom.paletteAttr);
    expect(generatedUrl.searchParams.get('f')).toBe('longcang');
    expect(generatedUrl.searchParams.has('d')).toBe(false);

    // Verify envelope satin ribbon follows the custom color
    const envRibbonColor = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--ribbon-main').trim()
    );
    expect(envRibbonColor).toBe(liveCustom.ribbonCss);

    // 2b. Same custom share URL in 2 brand-new contexts -> identical pixel hash & poster hash
    const sharePath = `${generatedUrl.pathname}${generatedUrl.search}`;
    const c1 = await openShareUrlAndCollectHashes(browser, baseURL, sharePath, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    const c2 = await openShareUrlAndCollectHashes(browser, baseURL, sharePath, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(c1.consoleErrors).toEqual([]);
    expect(c2.consoleErrors).toEqual([]);
    expect(c1.hash).toBe(c2.hash);
    expect(c1.posterHash).toBe(c2.posterHash);
    expect(c1.posterRibbonCheck.ok).toBe(true);
    expect(c1.posterOverlapAudit.luminousInBox).toBe(0);
    assertHorizontalLayoutClean(c1.geometry, c1.metrics);

    // 2c. Mutate Hue / Saturation / Lightness independently -> all must produce distinct pixel hashes!
    const seedFixed = 'hsl2026';
    const mkCustomPath = (hex) =>
      `/?n=${encodeURIComponent('清浅')}&m=${encodeURIComponent('星光常伴，万事胜意')}` +
      `&c=custom-${hex}&f=longcang&s=${seedFixed}`;

    // Base: H=188, S=86, L=58 -> #38cddf; Diff H (H=28, S=86, L=58 -> #df8338);
    // Diff S (H=188, S=30, L=58 -> #74a9b1); Diff L (H=188, S=86, L=28 -> #0a7485)
    const runBase = await openShareUrlAndCollectHashes(browser, baseURL, mkCustomPath('38cddf'));
    const runDiffH = await openShareUrlAndCollectHashes(browser, baseURL, mkCustomPath('df8338'));
    const runDiffS = await openShareUrlAndCollectHashes(browser, baseURL, mkCustomPath('74a9b1'));
    const runDiffL = await openShareUrlAndCollectHashes(browser, baseURL, mkCustomPath('0a7485'));
    expect(runDiffH.hash).not.toBe(runBase.hash);
    expect(runDiffS.hash).not.toBe(runBase.hash);
    expect(runDiffL.hash).not.toBe(runBase.hash);
    expect(new Set([runBase.hash, runDiffH.hash, runDiffS.hash, runDiffL.hash]).size).toBe(4);

    // 2d. Extreme custom colors contrast & layering check (Pure Yellow, Pure Blue, Near Black, Near White)
    const extremeCases = [
      { label: '纯黄#ffff00', hex: 'ffff00' },
      { label: '纯蓝#0000ff', hex: '0000ff' },
      { label: '近黑#050505', hex: '050505' },
      { label: '近白#fafafa', hex: 'fafafa' },
    ];
    const extremeReport = [];
    for (const ex of extremeCases) {
      const exPath =
        `/?n=${encodeURIComponent('星晚')}&m=${encodeURIComponent('愿你在漫长冬夜里始终被温暖与爱意温柔围绕，所念皆如愿，圣诞快乐！')}` +
        `&c=custom-${ex.hex}&f=longcang&s=ext2026`;
      const exRes = await openShareUrlAndCollectHashes(browser, baseURL, exPath);
      expect(exRes.consoleErrors).toEqual([]);
      assertHorizontalLayoutClean(exRes.geometry, exRes.metrics);

      // Verify derived palette maintains dark nocturnal bg + multi-tier depth + >= 4.5:1 WCAG contrast
      const paletteAudit = await page.evaluate(async (hexCode) => {
        const { contrastRatio, deriveCustomPalette, hexToRgb, relativeLuminance } = await import(
          '/assets/palettes.js'
        );
        const p = deriveCustomPalette(`#${hexCode}`);
        const bgMid = hexToRgb(p.bgMid);
        const textMain = hexToRgb(p.textMain);
        const textBless = hexToRgb(p.textBlessing);
        const uiAccent = hexToRgb(p.uiAccent);
        return {
          bgLum: Number(relativeLuminance(bgMid).toFixed(4)),
          coreLum: Number(relativeLuminance(p.coreDark).toFixed(4)),
          deepLum: Number(relativeLuminance(p.foliageDeep).toFixed(4)),
          midLum: Number(relativeLuminance(p.foliageMid).toFixed(4)),
          tipLum: Number(relativeLuminance(p.foliageTip).toFixed(4)),
          crTextMain: Number(contrastRatio(textMain, bgMid).toFixed(2)),
          crTextBless: Number(contrastRatio(textBless, bgMid).toFixed(2)),
          crAccent: Number(contrastRatio(uiAccent, bgMid).toFixed(2)),
        };
      }, ex.hex);

      expect(paletteAudit.bgLum, `${ex.label} dark sky`).toBeLessThan(0.025);
      expect(paletteAudit.tipLum, `${ex.label} layered highlight > shadow`).toBeGreaterThan(
        paletteAudit.deepLum
      );
      expect(paletteAudit.deepLum, `${ex.label} deep > coreDark`).toBeGreaterThan(paletteAudit.coreLum);
      expect(paletteAudit.crTextMain, `${ex.label} textMain >= 4.5`).toBeGreaterThanOrEqual(4.5);
      expect(paletteAudit.crTextBless, `${ex.label} textBless >= 4.5`).toBeGreaterThanOrEqual(4.5);
      expect(paletteAudit.crAccent, `${ex.label} uiAccent >= 4.5`).toBeGreaterThanOrEqual(4.5);

      extremeReport.push(
        `${ex.label}(bgLum=${paletteAudit.bgLum},textCR=${paletteAudit.crTextBless},accentCR=${paletteAudit.crAccent},glyphMin=${exRes.metrics.minGlyphMeanContrast}/${exRes.metrics.minGlyphP90Contrast})`
      );
    }

    // 2e. Invalid / out-of-range palette params must safely fall back to curated preset with 0 errors
    const invalidParams = ['custom-zzzzzz', 'custom-123', 'custom-1234567', 'custom-', 'custom', 'not-a-color'];
    for (const bad of invalidParams) {
      const badPath = `/?n=${encodeURIComponent('小满')}&m=${encodeURIComponent('圣诞快乐')}&c=${encodeURIComponent(bad)}&f=serif&s=bad01`;
      const badRes = await openShareUrlAndCollectHashes(browser, baseURL, badPath);
      expect(badRes.consoleErrors).toEqual([]);
      expect(badRes.envelopeState.palette, `fallback preset for ${bad}`).toBe('rose');
      assertHorizontalLayoutClean(badRes.geometry, badRes.metrics);
    }

    expect(consoleErrors).toEqual([]);
    console.log(
      `[METRICS-CUSTOM] sameHash=${c1.hash.slice(0, 12)}==${c2.hash.slice(0, 12)} ` +
        `hslDistinct=4/4 extremes=[${extremeReport.join('; ')}] invalidFallback=6/6->rose`
    );
  });

  test('3. 分享链接无状态确定性与差异性（6 个现有配色完整保留 + 名字/颜色/祝福异 hash + 旧链 d=rtl|ltr 兼容忽略且同 hash）', async ({
    browser,
    baseURL,
  }) => {
    // Verify all 5 curated presets still work cleanly & produce distinct hashes
    const presetHashes = new Set();
    for (const p of PALETTES) {
      const q =
        '/?n=' +
        encodeURIComponent('林晚') +
        '&m=' +
        encodeURIComponent('圣诞快乐，愿你万事胜意') +
        `&c=${p.id}&f=longcang&s=preset2026`;
      const r = await openShareUrlAndCollectHashes(browser, baseURL, q);
      expect(r.consoleErrors).toEqual([]);
      expect(r.envelopeState.palette).toBe(p.id);
      assertHorizontalLayoutClean(r.geometry, r.metrics);
      presetHashes.add(r.hash);
    }
    expect(presetHashes.size).toBe(PALETTES.length);

    const baseQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&s=seed2026';

    const diffNameQuery =
      '/?n=' +
      encodeURIComponent('陈安') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&s=seed2026';

    const diffBlessingQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('平安夜快乐，愿好运常伴') +
      '&c=rose&f=longcang&s=seed2026';

    // Legacy share URLs carrying deprecated `d=rtl` or `d=ltr` must open cleanly, ignore `d`,
    // and render the EXACT same deterministic tree & poster hash as the clean URL without `d`.
    const legacyRtlQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&d=rtl&s=seed2026';

    const legacyLtrQuery =
      '/?n=' +
      encodeURIComponent('林晚') +
      '&m=' +
      encodeURIComponent('圣诞快乐，愿你万事胜意') +
      '&c=rose&f=longcang&d=ltr&s=seed2026';

    const runA1 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    const runA2 = await openShareUrlAndCollectHashes(browser, baseURL, baseQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(runA1.hash).toBe(runA2.hash);
    expect(runA1.posterHash).toBe(runA2.posterHash);

    const runDiffName = await openShareUrlAndCollectHashes(browser, baseURL, diffNameQuery);
    const runDiffBlessing = await openShareUrlAndCollectHashes(browser, baseURL, diffBlessingQuery);
    expect(runDiffName.hash).not.toBe(runA1.hash);
    expect(runDiffBlessing.hash).not.toBe(runA1.hash);

    const runLegacyRtl = await openShareUrlAndCollectHashes(browser, baseURL, legacyRtlQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    const runLegacyLtr = await openShareUrlAndCollectHashes(browser, baseURL, legacyLtrQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(runLegacyRtl.consoleErrors).toEqual([]);
    expect(runLegacyLtr.consoleErrors).toEqual([]);
    assertHorizontalLayoutClean(runLegacyRtl.geometry, runLegacyRtl.metrics);
    assertHorizontalLayoutClean(runLegacyLtr.geometry, runLegacyLtr.metrics);
    expect(runLegacyRtl.hash).toBe(runA1.hash);
    expect(runLegacyLtr.hash).toBe(runA1.hash);
    expect(runLegacyRtl.posterHash).toBe(runA1.posterHash);
    expect(runLegacyLtr.posterHash).toBe(runA1.posterHash);

    console.log(
      `[METRICS-HASH] presetsUnique=${presetHashes.size}/${PALETTES.length} ` +
        `base=${runA1.hash.slice(0, 12)} legacyRtl==base(${runLegacyRtl.posterHash.slice(0, 12)}) legacyLtr==base(${runLegacyLtr.posterHash.slice(0, 12)})`
    );
  });

  test('4. 手写与全套字体验收: 9 款字体横排全部加载生效无 tofu、成图像素 hash 两两不同', async ({
    browser,
    baseURL,
  }) => {
    const posterHashes = new Map();
    const fontMetrics = [];

    for (const font of FONTS) {
      const query =
        '/?n=' +
        encodeURIComponent('Alice·林晚') +
        '&m=' +
        encodeURIComponent('圣诞快乐，愿你万事胜意，岁岁常安') +
        `&c=rose&f=${font.id}&s=fontseed2026`;

      const res = await openShareUrlAndCollectHashes(browser, baseURL, query, {
        exportPoster: true,
        fontFamily: font.family,
        enPartnerFamily: font.enPartner ? font.enPartner.family : null,
      });

      expect(res.consoleErrors).toEqual([]);
      expect([...res.fetchedFonts].sort()).toEqual([...getExpectedFontFiles(font.id)].sort());
      expect(res.treeFontInfo.checkOk, `document.fonts.check for ${font.id}`).toBe(true);
      expect(res.treeFontInfo.enCheckOk, `enPartner document.fonts.check for ${font.id}`).toBe(true);
      expect(res.envelopeFontFamily).toContain(font.family);
      expect(res.treeFontInfo.recipientFamily).toContain(font.family);
      expect(res.treeFontInfo.blessingFamily).toContain(font.family);
      assertHorizontalLayoutClean(res.geometry, res.metrics);
      expect(res.posterDims).toEqual({ width: 1080, height: 1920 });
      expect(res.posterBytes).toBeGreaterThan(MIN_PNG_BYTES);
      expect(res.posterRibbonCheck.ok).toBe(true);
      expect(res.posterOverlapAudit.luminousInBox).toBe(0);
      expect(res.posterOverlapAudit.minClearanceGapPx).toBeGreaterThan(0);

      posterHashes.set(font.id, res.posterHash);
      fontMetrics.push(`${font.id}:${res.posterHash.slice(0, 10)}`);
    }

    expect(new Set(posterHashes.values()).size).toBe(FONTS.length);

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    for (const hw of HANDWRITE_FONTS) {
      await page.goto(
        `${baseURL}/?n=${encodeURIComponent('林晚')}&m=${encodeURIComponent('圣诞快乐，岁岁常安')}&c=rose&f=${hw.id}&s=tofu1`,
        { waitUntil: 'networkidle' }
      );
      await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
      const zhTofu = await checkNoTofuRendered(page, hw.family, '林晚圣诞快乐，愿你万事胜意，岁岁常安「」');
      expect(zhTofu.checkOk).toBe(true);
      expect(zhTofu.anyBlank).toBe(false);
      expect(zhTofu.anyTofu).toBe(false);

      const enTofu = await checkNoTofuRendered(page, hw.enPartner.family, 'ToAlice2026');
      expect(enTofu.checkOk).toBe(true);
      expect(enTofu.anyBlank).toBe(false);
      expect(enTofu.anyTofu).toBe(false);
    }
    await context.close();

    console.log(`[METRICS-FONTS] unique=${FONTS.length}/${FONTS.length} ${fontMetrics.join(' ')}`);
  });

  test('5. 16字名字+16字祝福极限零重叠 + 41字截断与旧长链降级 + 390x844与1080x1920实屏/成图及 /xmas/ 子路径验收', async ({
    browser,
    baseURL,
    request,
    page,
  }) => {
    // 5a. 41-char blessing input -> truncated to 16 chars, inline hint visible (no dialog), share-link roundtrip exact
    let dialogTriggered = false;
    page.on('dialog', async (d) => {
      dialogTriggered = true;
      await d.dismiss();
    });
    const overlong41 = '愿你在漫长冬夜里始终被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途，圣诞快乐常安哟！';
    expect(Array.from(overlong41).length).toBe(41);
    const expectedTruncated16 = Array.from(overlong41).slice(0, 16).join('');
    expect(Array.from(expectedTruncated16).length).toBe(16);

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.locator('#input-name').fill('林晚');
    await page.locator('#input-blessing').fill(overlong41);
    expect(await page.locator('#input-blessing').inputValue()).toBe(expectedTruncated16);
    await expect(page.locator('#blessing-count')).toHaveText('16/16');
    await expect(page.locator('#blessing-hint')).toBeVisible();
    expect(dialogTriggered).toBe(false);

    await page.locator('#btn-generate').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    const truncatedShareUrl = new URL(page.url());
    expect(truncatedShareUrl.searchParams.get('m')).toBe(expectedTruncated16);

    const roundtripRes = await openShareUrlAndCollectHashes(
      browser,
      baseURL,
      `${truncatedShareUrl.pathname}${truncatedShareUrl.search}`,
      { exportPoster: true }
    );
    expect(roundtripRes.consoleErrors).toEqual([]);
    assertHorizontalLayoutClean(roundtripRes.geometry, roundtripRes.metrics);
    expect(roundtripRes.posterOverlapAudit.luminousInBox).toBe(0);
    const renderedBlessingText = await (async () => {
      const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      const p2 = await ctx2.newPage();
      await p2.goto(`${baseURL}${truncatedShareUrl.pathname}${truncatedShareUrl.search}`, { waitUntil: 'networkidle' });
      await p2.locator('#envelope-card').click();
      await p2.waitForFunction(
        () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
        { timeout: 2500 }
      );
      const rawBless = await p2.evaluate(() =>
        window.__XMAS_LAYOUT__.lines
          .filter((l) => l.role === 'blessing')
          .map((l) => l.rawText)
          .join('')
      );
      await ctx2.close();
      return rawBless;
    })();
    expect(renderedBlessingText).toBe(expectedTruncated16);

    // 5b. Legacy 40-char share link (with deprecated d=rtl) safe degradation (no crash, truncates to 16 chars, 0 overlap)
    const legacy40 = '愿你在漫长冬夜里始终被温暖与爱意温柔围绕，所念皆如愿，所行皆坦途，圣诞快乐常安！';
    expect(Array.from(legacy40).length).toBe(40);
    const legacyPath =
      `/?n=${encodeURIComponent('旧友')}&m=${encodeURIComponent(legacy40)}&c=emerald&f=longcang&d=rtl&s=legacy2025`;
    const legacyRes = await openShareUrlAndCollectHashes(browser, baseURL, legacyPath, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(legacyRes.consoleErrors).toEqual([]);
    assertHorizontalLayoutClean(legacyRes.geometry, legacyRes.metrics);
    expect(legacyRes.posterOverlapAudit.luminousInBox).toBe(0);

    // 5c. Extreme stress test: 16-char name + 16-char blessing (390x844 live, 1080x1920 poster, 1080x1920 live)
    //     + mixed Chinese & English extreme stress test
    const longName16 = '慕容星晚欧阳清浅冬日星光使者25';
    const longBlessing16 = '愿你在漫长冬夜里被温暖与爱意围绕';
    expect(Array.from(longName16).length).toBe(16);
    expect(Array.from(longBlessing16).length).toBe(16);

    const stressQuery =
      '/?n=' +
      encodeURIComponent(longName16) +
      '&m=' +
      encodeURIComponent(longBlessing16) +
      '&c=champagne&f=yozai&s=stress2026';

    // 390x844 live + 1080x1920 poster
    const mobExtreme = await openShareUrlAndCollectHashes(browser, baseURL, stressQuery, {
      exportPoster: true,
      fontFamily: 'XmasYozai',
      enPartnerFamily: 'XmasKalam',
    });
    expect(mobExtreme.consoleErrors).toEqual([]);
    assertHorizontalLayoutClean(mobExtreme.geometry, mobExtreme.metrics);
    expect(mobExtreme.posterRibbonCheck.ok).toBe(true);
    expect(mobExtreme.posterOverlapAudit.luminousInBox).toBe(0);
    expect(mobExtreme.posterOverlapAudit.brightInBox).toBe(0);
    expect(mobExtreme.posterOverlapAudit.minClearanceGapPx).toBeGreaterThan(0);

    // Mixed Chinese + English horizontal greeting check
    const mixedQuery =
      '/?n=' +
      encodeURIComponent('Alice·星晚2026') +
      '&m=' +
      encodeURIComponent('Merry 圣诞快乐 2026!') +
      '&c=rose&f=longcang&s=mixed2026';
    const mobMixed = await openShareUrlAndCollectHashes(browser, baseURL, mixedQuery, {
      exportPoster: true,
      fontFamily: 'XmasLongCang',
      enPartnerFamily: 'XmasCaveat',
    });
    expect(mobMixed.consoleErrors).toEqual([]);
    assertHorizontalLayoutClean(mobMixed.geometry, mobMixed.metrics);
    expect(mobMixed.posterOverlapAudit.luminousInBox).toBe(0);
    expect(mobMixed.posterOverlapAudit.minClearanceGapPx).toBeGreaterThan(0);

    // 1080x1920 poster layout checks
    const pLayout = mobExtreme.posterLayout;
    expect(pLayout).not.toBeNull();
    expect(pLayout.orientation).toBe('horizontal');
    expect(pLayout.treeWidthRatio).toBeGreaterThanOrEqual(MIN_TREE_WIDTH_RATIO);
    expect(pLayout.treeCenterOffsetRatio).toBeLessThanOrEqual(MAX_TREE_CENTER_OFFSET);
    expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.topper)).toBe(false);
    expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.trunkAxis)).toBe(false);
    expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.giftBase)).toBe(false);

    // 1080x1920 live viewport check (including envelope bow visibility & zero overlap at 1080x1920)
    const hdExtreme = await openShareUrlAndCollectHashes(browser, baseURL, stressQuery, {
      exportPoster: false,
      fontFamily: 'XmasYozai',
      enPartnerFamily: 'XmasKalam',
      viewport: { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    });
    expect(hdExtreme.consoleErrors).toEqual([]);
    expect(hdExtreme.envelopeState.hasBowLoops).toBe(true);
    expect(hdExtreme.envelopeState.hasBowTails).toBe(true);
    expect(hdExtreme.envelopeState.hasBowKnot).toBe(true);
    assertHorizontalLayoutClean(hdExtreme.geometry, hdExtreme.metrics);

    // Subpath /xmas/, MIME types, font size budgets, and strict 404
    const indexRes = await request.get('/xmas/');
    expect(indexRes.status()).toBe(200);
    expect(await indexRes.text()).toContain('<title>圣诞星光信封 · 随机圣诞树贺卡</title>');

    const jsRes = await request.get('/xmas/assets/app.js');
    expect(jsRes.status()).toBe(200);
    expect(jsRes.headers()['content-type']).toContain('text/javascript');

    for (const font of FONTS) {
      const fRes = await request.get(`/xmas/assets/fonts/${font.file}`);
      expect(fRes.status()).toBe(200);
      expect(fRes.headers()['content-type']).toContain('font/woff2');
      const fBody = await fRes.body();
      expect(fBody.length).toBeLessThanOrEqual(MAX_FONT_BUDGET_BYTES);
      if (font.enPartner) {
        const eRes = await request.get(`/xmas/assets/fonts/${font.enPartner.file}`);
        expect(eRes.status()).toBe(200);
        expect(fBody.length + (await eRes.body()).length).toBeLessThanOrEqual(MAX_FONT_BUDGET_BYTES);
      }
    }

    const notFoundRes = await request.get('/xmas/does-not-exist-xyz');
    expect(notFoundRes.status()).toBe(404);

    // Subpath live check with custom color + legacy ignored d=ltr param
    await page.goto(
      `/xmas/?n=${encodeURIComponent('极光')}&m=${encodeURIComponent('愿冬日极光点亮新年')}&c=custom-38efab&f=mashanzheng&d=ltr&s=aurora88`,
      { waitUntil: 'networkidle' }
    );
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');
    await expect(page.locator('#envelope-bow')).toBeVisible();
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const subGeo = await getHorizontalGeometryReport(page);
    const subMetrics = await getTreeCanvasMetrics(page);
    assertHorizontalLayoutClean(subGeo, subMetrics);

    console.log(
      `[METRICS-STRESS] 16+16_390x844(tree=${Math.round(mobExtreme.geometry.treeBox.width)}x${Math.round(mobExtreme.geometry.treeBox.height)},` +
        `ratio=${(mobExtreme.geometry.treeWidthRatio * 100).toFixed(1)}%,overlapPx=${mobExtreme.metrics.textBoxTreeLuminousPixels},gapPx=${mobExtreme.metrics.minClearanceGapCss},` +
        `recFont=${mobExtreme.geometry.recipientFontSize.toFixed(1)}px,blessFont=${mobExtreme.geometry.blessingFontSize.toFixed(1)}px,lines=${mobExtreme.geometry.blessingLineCount},` +
        `minCR=${mobExtreme.metrics.minGlyphMeanContrast}/${mobExtreme.metrics.minGlyphP90Contrast}) ` +
        `16+16_1080x1920_poster(tree=${Math.round(pLayout.treeBox.width)}x${Math.round(pLayout.treeBox.height)},ratio=${(pLayout.treeWidthRatio * 100).toFixed(1)}%,` +
        `overlapPx=${mobExtreme.posterOverlapAudit.luminousInBox},gapPx=${mobExtreme.posterOverlapAudit.minClearanceGapPx},` +
        `recFont=${pLayout.recipientFontSize.toFixed(1)}px,blessFont=${pLayout.blessingFontSize.toFixed(1)}px) ` +
        `16+16_1080x1920_live(overlapPx=${hdExtreme.metrics.textBoxTreeLuminousPixels},gapPx=${hdExtreme.metrics.minClearanceGapCss}) ` +
        `trunc41->16=PASS legacy40->16=PASS mixed=PASS`
    );
  });

  test('6. iOS 保存三档策略（Web Share 传 image/png、canShare=false 全屏预览长按层、桌面直接下载）+ 树态双按钮不互斥', async ({
    browser,
    baseURL,
    page,
  }) => {
    const IOS_UA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const cardQuery =
      `/?n=${encodeURIComponent('小星')}&m=${encodeURIComponent('圣诞快乐，岁岁常安')}` +
      '&c=custom-3acedf&f=longcang&s=iossave2026';

    const openTreeInContext = async (ctxOpts, initScript = null) => {
      const ctx = await browser.newContext(ctxOpts);
      const p = await ctx.newPage();
      const errs = [];
      p.on('console', (msg) => {
        if (msg.type() === 'error') errs.push(msg.text());
      });
      p.on('pageerror', (err) => errs.push(String(err)));
      if (initScript) {
        await p.addInitScript(initScript);
      }
      await p.goto(`${baseURL}${cardQuery}`, { waitUntil: 'networkidle' });
      await expect(p.locator('body')).toHaveAttribute('data-state', 'envelope');
      await expect(p.locator('body')).toHaveAttribute('data-font-ready', 'true');
      await p.locator('#envelope-card').click();
      await p.waitForFunction(
        () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
        { timeout: 2500 }
      );
      return { ctx, p, errs };
    };

    // 6a. iOS simulated context (hasTouch + iOS UA) with mocked navigator.share -> receives 1 image/png File
    const iosShare = await openTreeInContext(
      {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: IOS_UA,
      },
      () => {
        window.__SHARE_CALLS__ = [];
        Object.defineProperty(navigator, 'canShare', {
          configurable: true,
          value: (data) => Boolean(data && Array.isArray(data.files) && data.files.length > 0),
        });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => {
            const filesMeta = [];
            for (const f of data?.files || []) {
              const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(new Error('FileReader failed'));
                reader.readAsDataURL(f);
              });
              filesMeta.push({
                name: f.name,
                type: f.type,
                size: f.size,
                b64: dataUrl.split(',')[1] || '',
              });
            }
            window.__SHARE_CALLS__.push({
              title: data?.title || '',
              text: data?.text || '',
              files: filesMeta,
            });
          },
        });
      }
    );

    await iosShare.p.locator('#btn-save-png').click();
    await iosShare.p.waitForFunction(() => window.__SHARE_CALLS__.length === 1, { timeout: 15_000 });
    await expect(iosShare.p.locator('#toast')).toBeVisible();
    await expect(iosShare.p.locator('#toast')).toContainText('已调用分享');
    await expect(iosShare.p.locator('#save-preview-modal')).toBeHidden();
    const shareCalls = await iosShare.p.evaluate(() => window.__SHARE_CALLS__);
    expect(shareCalls).toHaveLength(1);
    expect(shareCalls[0].files).toHaveLength(1);
    expect(shareCalls[0].files[0].type).toBe('image/png');
    expect(shareCalls[0].files[0].name).toMatch(/\.png$/);
    const sharedBuf = Buffer.from(shareCalls[0].files[0].b64, 'base64');
    expect(sharedBuf.length).toBeGreaterThan(MIN_PNG_BYTES);
    expect(parsePngDimensions(sharedBuf)).toEqual({ width: 1080, height: 1920 });
    expect(iosShare.errs).toEqual([]);
    await iosShare.ctx.close();

    // 6b. iOS simulated context with navigator.canShare returning false -> full-screen preview <img> 1080x1920 + "长按" hint + backdrop dismiss
    const iosFallback = await openTreeInContext(
      {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: IOS_UA,
      },
      () => {
        Object.defineProperty(navigator, 'canShare', {
          configurable: true,
          value: () => false,
        });
      }
    );

    await iosFallback.p.locator('#btn-save-png').click();
    await expect(iosFallback.p.locator('#save-preview-modal')).toBeVisible();
    await expect(iosFallback.p.locator('#save-preview-img')).toBeVisible();
    const previewInfo = await iosFallback.p.evaluate(() => {
      const img = document.getElementById('save-preview-img');
      const hint = document.getElementById('save-preview-hint');
      return {
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        hintText: hint ? hint.textContent.trim() : '',
      };
    });
    expect(previewInfo.complete).toBe(true);
    expect(previewInfo.naturalWidth).toBe(1080);
    expect(previewInfo.naturalHeight).toBe(1920);
    expect(previewInfo.hintText).toContain('长按');
    await expect(iosFallback.p.locator('#toast')).toBeVisible();
    await expect(iosFallback.p.locator('#toast')).toContainText('请长按图片保存');

    // Click outer backdrop area -> closes preview overlay
    await iosFallback.p.locator('#save-preview-backdrop').click({ position: { x: 8, y: 8 } });
    await expect(iosFallback.p.locator('#save-preview-modal')).toBeHidden();
    expect(iosFallback.errs).toEqual([]);
    await iosFallback.ctx.close();

    // 6c. iOS simulated context where navigator.share rejects (NotAllowedError) -> degrades cleanly to Tier 2 preview
    const iosDegrade = await openTreeInContext(
      {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: IOS_UA,
      },
      () => {
        Object.defineProperty(navigator, 'canShare', {
          configurable: true,
          value: () => true,
        });
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async () => {
            throw new DOMException('Gesture expired', 'NotAllowedError');
          },
        });
      }
    );

    await iosDegrade.p.locator('#btn-save-png').click();
    await expect(iosDegrade.p.locator('#save-preview-modal')).toBeVisible();
    const degradeDims = await iosDegrade.p.evaluate(() => {
      const img = document.getElementById('save-preview-img');
      return { w: img.naturalWidth, h: img.naturalHeight };
    });
    expect(degradeDims).toEqual({ w: 1080, h: 1920 });
    await iosDegrade.p.locator('#save-preview-backdrop').click({ position: { x: 8, y: 8 } });
    await expect(iosDegrade.p.locator('#save-preview-modal')).toBeHidden();
    expect(iosDegrade.errs).toEqual([]);
    await iosDegrade.ctx.close();

    // 6d. Desktop context (no mocks) -> direct <a download> event with 1080x1920, >80KB PNG
    const desktopCtx = await openTreeInContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
    });
    const desktopTmp = uniqueTmpPath('poster-desktop');
    const dlPromise = desktopCtx.p.waitForEvent('download');
    await desktopCtx.p.locator('#btn-save-png').click();
    const dl = await dlPromise;
    await dl.saveAs(desktopTmp);
    const desktopBuf = fs.readFileSync(desktopTmp);
    fs.rmSync(desktopTmp, { force: true });
    expect(parsePngDimensions(desktopBuf)).toEqual({ width: 1080, height: 1920 });
    expect(desktopBuf.length).toBeGreaterThan(MIN_PNG_BYTES);
    await expect(desktopCtx.p.locator('#save-preview-modal')).toBeHidden();
    await expect(desktopCtx.p.locator('#toast')).toBeVisible();
    expect(desktopCtx.errs).toEqual([]);
    await desktopCtx.ctx.close();

    // 6e. Section 1.5: Tree-state "重新制作" & "合上信封" simultaneously clickable in 390x844 safe area
    const treeErrs = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') treeErrs.push(msg.text());
    });
    page.on('pageerror', (err) => treeErrs.push(String(err)));

    await page.goto(cardQuery, { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );

    const btnRemake = page.locator('#btn-tree-remake');
    const btnEnvelope = page.locator('#btn-tree-envelope');
    await expect(btnRemake).toBeVisible();
    await expect(btnRemake).toBeEnabled();
    await expect(btnRemake).toContainText('重新制作');
    await expect(btnEnvelope).toBeVisible();
    await expect(btnEnvelope).toBeEnabled();
    await expect(btnEnvelope).toContainText('合上信封');

    const remakeBox = await btnRemake.boundingBox();
    const envelopeBox = await btnEnvelope.boundingBox();
    expect(remakeBox).not.toBeNull();
    expect(envelopeBox).not.toBeNull();
    for (const [label, box] of [
      ['btn-tree-remake', remakeBox],
      ['btn-tree-envelope', envelopeBox],
    ]) {
      expect(box.height, `${label} height >= 44px`).toBeGreaterThanOrEqual(44);
      expect(box.x, `${label} left >= 0`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${label} top >= 0`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${label} right <= 390`).toBeLessThanOrEqual(390.5);
      expect(box.y + box.height, `${label} bottom <= 844`).toBeLessThanOrEqual(844.5);
    }
    expect(
      rectsOverlap(
        {
          left: remakeBox.x,
          right: remakeBox.x + remakeBox.width,
          top: remakeBox.y,
          bottom: remakeBox.y + remakeBox.height,
        },
        {
          left: envelopeBox.x,
          right: envelopeBox.x + envelopeBox.width,
          top: envelopeBox.y,
          bottom: envelopeBox.y + envelopeBox.height,
        }
      ),
      'btn-tree-remake and btn-tree-envelope must not overlap'
    ).toBe(false);

    // Click "重新制作" DIRECTLY from tree state (no need to close envelope first)
    await btnRemake.click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'compose');
    const remakeFormState = {
      name: await page.locator('#input-name').inputValue(),
      blessing: await page.locator('#input-blessing').inputValue(),
      palette: await page.locator('body').getAttribute('data-palette'),
      font: await page.locator('body').getAttribute('data-font'),
    };
    expect(remakeFormState).toEqual({
      name: '小星',
      blessing: '圣诞快乐，岁岁常安',
      palette: 'custom-3acedf',
      font: 'longcang',
    });

    // Re-generate -> open envelope -> click "合上信封" still returns to envelope state,
    // and clicking envelope's "重新制作" produces identical compose state semantics
    await page.locator('#btn-generate').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await page.locator('#envelope-card').click();
    await page.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    await btnEnvelope.click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'envelope');
    await page.locator('#btn-env-edit').click();
    await expect(page.locator('body')).toHaveAttribute('data-state', 'compose');
    expect({
      name: await page.locator('#input-name').inputValue(),
      blessing: await page.locator('#input-blessing').inputValue(),
      palette: await page.locator('body').getAttribute('data-palette'),
      font: await page.locator('body').getAttribute('data-font'),
    }).toEqual(remakeFormState);

    expect(treeErrs).toEqual([]);

    console.log(
      `[METRICS-IOS-SAVE] iosShareFile=${shareCalls[0].files[0].type}(${sharedBuf.length}B,1080x1920) ` +
        `iosPreviewFallback=${previewInfo.naturalWidth}x${previewInfo.naturalHeight}(hint="${previewInfo.hintText}") ` +
        `iosShareRejectDegrade=${degradeDims.w}x${degradeDims.h} ` +
        `desktopDownload=${desktopBuf.length}B(1080x1920) ` +
        `treeButtons(remake=${Math.round(remakeBox.width)}x${Math.round(remakeBox.height)}@${Math.round(remakeBox.x)},` +
        `env=${Math.round(envelopeBox.width)}x${Math.round(envelopeBox.height)}@${Math.round(envelopeBox.x)},gap=${Math.round(envelopeBox.x - (remakeBox.x + remakeBox.width))}px)`
    );
  });

  test('7. 保存链路加固：share() 永不 resolve 超时 2.5s 内降级预览、AbortError 不弹预览恢复按钮、正常 resolve 后仍可点预览/长按保存', async ({
    browser,
    baseURL,
  }) => {
    const IOS_UA =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
    const cardQuery =
      `/?n=${encodeURIComponent('小星')}&m=${encodeURIComponent('圣诞快乐，岁岁常安')}` +
      '&c=custom-3acedf&f=longcang&s=saveharden2026';

    const openTreeWithMock = async (initScript) => {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
        userAgent: IOS_UA,
      });
      const p = await ctx.newPage();
      const errs = [];
      p.on('console', (msg) => {
        if (msg.type() === 'error') errs.push(msg.text());
      });
      p.on('pageerror', (err) => errs.push(String(err)));
      await p.addInitScript(initScript);
      await p.goto(`${baseURL}${cardQuery}`, { waitUntil: 'networkidle' });
      await expect(p.locator('body')).toHaveAttribute('data-state', 'envelope');
      await expect(p.locator('body')).toHaveAttribute('data-font-ready', 'true');
      await p.locator('#envelope-card').click();
      await p.waitForFunction(
        () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
        { timeout: 2500 }
      );
      return { ctx, p, errs };
    };

    // 7a. navigator.share returns a never-resolving Promise -> within 2.5s #save-preview-modal (1080x1920) appears & button restores
    const hung = await openTreeWithMock(() => {
      window.__HUNG_SHARE_CALLED__ = 0;
      Object.defineProperty(navigator, 'canShare', {
        configurable: true,
        value: (data) => Boolean(data && Array.isArray(data.files) && data.files.length > 0),
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: () => {
          window.__HUNG_SHARE_CALLED__ += 1;
          return new Promise(() => {});
        },
      });
    });

    const hungStart = Date.now();
    await hung.p.locator('#btn-save-png').click();
    await expect(hung.p.locator('#save-preview-modal')).toBeVisible({ timeout: 2500 });
    await hung.p.waitForFunction(
      () => {
        const img = document.getElementById('save-preview-img');
        const btn = document.getElementById('btn-save-png');
        const label = btn?.querySelector('span')?.textContent?.trim();
        return (
          Boolean(img && img.complete && img.naturalWidth === 1080 && img.naturalHeight === 1920) &&
          Boolean(btn && !btn.disabled && label === '保存贺卡图')
        );
      },
      { timeout: 2500 }
    );
    const hungFallbackMs = Date.now() - hungStart;
    expect(hungFallbackMs).toBeLessThanOrEqual(2500);
    expect(await hung.p.evaluate(() => window.__HUNG_SHARE_CALLED__)).toBe(1);
    await expect(hung.p.locator('#btn-save-png')).toBeEnabled();
    await expect(hung.p.locator('#btn-save-png')).toContainText('保存贺卡图');
    await expect(hung.p.locator('#btn-preview-save')).toBeEnabled();
    await expect(hung.p.locator('#btn-preview-save')).toContainText('预览 / 长按保存');
    await expect(hung.p.locator('#toast')).toBeVisible();
    await expect(hung.p.locator('#toast')).toContainText('请长按图片保存');
    await hung.p.locator('#save-preview-backdrop').click({ position: { x: 8, y: 8 } });
    await expect(hung.p.locator('#save-preview-modal')).toBeHidden();
    expect(hung.errs).toEqual([]);
    await hung.ctx.close();

    // 7b. navigator.share throws AbortError -> no preview modal, button restores, toast indicates cancellation
    const aborted = await openTreeWithMock(() => {
      window.__ABORT_SHARE_CALLED__ = 0;
      Object.defineProperty(navigator, 'canShare', {
        configurable: true,
        value: (data) => Boolean(data && Array.isArray(data.files) && data.files.length > 0),
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async () => {
          window.__ABORT_SHARE_CALLED__ += 1;
          throw new DOMException('Share canceled by user', 'AbortError');
        },
      });
    });

    await aborted.p.locator('#btn-save-png').click();
    await expect(aborted.p.locator('#toast')).toBeVisible();
    await expect(aborted.p.locator('#toast')).toContainText('取消');
    await expect(aborted.p.locator('#toast')).toContainText('可再次点击');
    await expect(aborted.p.locator('#btn-save-png')).toBeEnabled();
    await expect(aborted.p.locator('#btn-save-png')).toContainText('保存贺卡图');
    await expect(aborted.p.locator('#btn-preview-save')).toBeEnabled();
    await aborted.p.waitForTimeout(200);
    await expect(aborted.p.locator('#save-preview-modal')).toBeHidden();
    expect(await aborted.p.evaluate(() => window.__ABORT_SHARE_CALLED__)).toBe(1);
    expect(aborted.errs).toEqual([]);
    await aborted.ctx.close();

    // 7c. navigator.share resolves normally -> success toast + button restores + persistent "预览 / 长按保存" entry still works
    const resolved = await openTreeWithMock(() => {
      window.__OK_SHARE_CALLS__ = 0;
      Object.defineProperty(navigator, 'canShare', {
        configurable: true,
        value: (data) => Boolean(data && Array.isArray(data.files) && data.files.length > 0),
      });
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async (data) => {
          if (!data?.files?.length || data.files[0].type !== 'image/png') {
            throw new Error('Expected image/png file');
          }
          window.__OK_SHARE_CALLS__ += 1;
        },
      });
    });

    // Verify always-present save area buttons: distinct labels, >= 44px height, inside 390x844, non-overlapping
    const saveBtn = resolved.p.locator('#btn-save-png');
    const shareBtn = resolved.p.locator('#btn-share-link');
    const previewBtn = resolved.p.locator('#btn-preview-save');
    await expect(saveBtn).toBeVisible();
    await expect(shareBtn).toBeVisible();
    await expect(previewBtn).toBeVisible();
    const saveText = (await saveBtn.innerText()).trim();
    const shareText = (await shareBtn.innerText()).trim();
    const previewText = (await previewBtn.innerText()).trim();
    expect(saveText).toBe('保存贺卡图');
    expect(shareText).toBe('分享链接');
    expect(previewText).toBe('预览 / 长按保存');
    expect(new Set([saveText, shareText, previewText]).size).toBe(3);

    const saveBox = await saveBtn.boundingBox();
    const shareBox = await shareBtn.boundingBox();
    const previewBox = await previewBtn.boundingBox();
    for (const [name, box] of [
      ['btn-save-png', saveBox],
      ['btn-share-link', shareBox],
      ['btn-preview-save', previewBox],
    ]) {
      expect(box, `${name} box exists`).not.toBeNull();
      expect(box.height, `${name} height >= 44px`).toBeGreaterThanOrEqual(44);
      expect(box.x, `${name} left >= 0`).toBeGreaterThanOrEqual(0);
      expect(box.y, `${name} top >= 0`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${name} right <= 390`).toBeLessThanOrEqual(390.5);
      expect(box.y + box.height, `${name} bottom <= 844`).toBeLessThanOrEqual(844.5);
    }
    const toRect = (b) => ({ left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height });
    expect(rectsOverlap(toRect(saveBox), toRect(previewBox))).toBe(false);
    expect(rectsOverlap(toRect(shareBox), toRect(previewBox))).toBe(false);

    // Step 1: Normal share resolve -> success toast, no modal, button restored
    await saveBtn.click();
    await resolved.p.waitForFunction(() => window.__OK_SHARE_CALLS__ === 1, { timeout: 10_000 });
    await expect(resolved.p.locator('#toast')).toBeVisible();
    await expect(resolved.p.locator('#toast')).toContainText('已调用分享');
    await expect(resolved.p.locator('#save-preview-modal')).toBeHidden();
    await expect(saveBtn).toBeEnabled();
    await expect(saveBtn).toContainText('保存贺卡图');
    await expect(previewBtn).toBeEnabled();

    // Step 2: Even after share succeeded, clicking persistent "预览 / 长按保存" opens 1080x1920 preview
    await previewBtn.click();
    await expect(resolved.p.locator('#save-preview-modal')).toBeVisible();
    const postSharePreview = await resolved.p.evaluate(() => {
      const img = document.getElementById('save-preview-img');
      return {
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      };
    });
    expect(postSharePreview).toEqual({ complete: true, naturalWidth: 1080, naturalHeight: 1920 });
    await expect(previewBtn).toBeEnabled();
    await expect(previewBtn).toContainText('预览 / 长按保存');
    expect(await resolved.p.evaluate(() => window.__OK_SHARE_CALLS__)).toBe(1);
    await resolved.p.locator('#save-preview-backdrop').click({ position: { x: 8, y: 8 } });
    await expect(resolved.p.locator('#save-preview-modal')).toBeHidden();
    expect(resolved.errs).toEqual([]);
    await resolved.ctx.close();

    console.log(
      `[METRICS-SAVE-HARDENING] hungFallbackMs=${hungFallbackMs}ms(<=2500ms,1080x1920) ` +
        `abortModalHidden=true resolveOkCalls=1 postSharePreview=${postSharePreview.naturalWidth}x${postSharePreview.naturalHeight} ` +
        `previewBtn=${Math.round(previewBox.width)}x${Math.round(previewBox.height)}@y${Math.round(previewBox.y)}`
    );
  });

  test('8. 祝福语库扩容（≥30中+≥8英≤16字）：换一句全轮换、随机3句英文横排命中手写体异hash零压树、390x844与1080x1920不溢出', async ({
    browser,
    baseURL,
    page,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    // 7a. Pool size & length assertions
    expect(ZH_BLESSINGS.length).toBeGreaterThanOrEqual(30);
    expect(EN_BLESSINGS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(DEFAULT_BLESSINGS).size).toBe(DEFAULT_BLESSINGS.length);
    for (const s of DEFAULT_BLESSINGS) {
      expect(Array.from(s).length, `blessing "${s}" <= 16`).toBeLessThanOrEqual(MAX_BLESSING_LEN);
    }
    for (const s of EN_BLESSINGS) {
      expect(s.length, `English blessing "${s}" <= 34`).toBeLessThanOrEqual(34);
    }

    // 7b. Click "换一句" (poolSize + 2) times -> never sticks/repeats consecutively, visits entire pool
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toHaveAttribute('data-font-ready', 'true');

    const clicks = DEFAULT_BLESSINGS.length + 2;
    const collected = [];
    for (let i = 0; i < clicks; i++) {
      await page.locator('#btn-inspire').click();
      const val = await page.locator('#input-blessing').inputValue();
      expect(val.length).toBeGreaterThan(0);
      expect(Array.from(val).length).toBeLessThanOrEqual(MAX_BLESSING_LEN);
      if (i > 0) {
        expect(val, `click #${i + 1} must not repeat previous sentence "${collected[i - 1]}"`).not.toBe(
          collected[i - 1]
        );
      }
      collected.push(val);
    }
    const uniqueCollected = new Set(collected);
    expect(uniqueCollected.size).toBe(DEFAULT_BLESSINGS.length);
    for (const item of DEFAULT_BLESSINGS) {
      expect(uniqueCollected.has(item), `pool item "${item}" must be reached by 换一句`).toBe(true);
    }

    // Empty blessing default must come from DEFAULT_BLESSINGS
    const emptyCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const emptyPage = await emptyCtx.newPage();
    await emptyPage.goto(`${baseURL}/?n=${encodeURIComponent('小星')}&c=rose&f=longcang&s=emptydef2026`, {
      waitUntil: 'networkidle',
    });
    await emptyPage.locator('#envelope-card').click();
    await emptyPage.waitForFunction(
      () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
      { timeout: 2500 }
    );
    const fallbackBlessing = await emptyPage.evaluate(() =>
      window.__XMAS_LAYOUT__.lines
        .filter((l) => l.role === 'blessing')
        .map((l) => l.rawText)
        .join('')
    );
    expect(DEFAULT_BLESSINGS.includes(fallbackBlessing)).toBe(true);
    await emptyCtx.close();

    // 7c. Randomly sample 3 distinct English blessings -> verify handwritten English font hit,
    // pairwise distinct poster hashes, zero tree luminous pixel intersection, and zero overflow
    const shuffledEn = [...EN_BLESSINGS];
    for (let i = shuffledEn.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [shuffledEn[i], shuffledEn[j]] = [shuffledEn[j], shuffledEn[i]];
    }
    const sampled3 = shuffledEn.slice(0, 3);
    const sameFontPosterHashes = new Set();
    const sampledReports = [];

    // First verify all 3 sampled English blessings with the SAME font/seed/palette -> pairwise distinct poster hashes
    const baseFontId = 'longcang';
    const basePartner = getEnglishHandwritePartner(baseFontId);
    for (const enText of sampled3) {
      const q =
        `/?n=${encodeURIComponent('林晚')}&m=${encodeURIComponent(enText)}` +
        `&c=rose&f=${baseFontId}&s=enbless2026`;
      const res = await openShareUrlAndCollectHashes(browser, baseURL, q, {
        exportPoster: true,
        fontFamily: 'XmasLongCang',
        enPartnerFamily: basePartner.family,
      });

      expect(res.consoleErrors).toEqual([]);
      expect(res.treeFontInfo.enCheckOk, `document.fonts.check for ${basePartner.family}`).toBe(true);
      expect(res.treeFontInfo.blessingFamily).toContain(basePartner.family);
      assertHorizontalLayoutClean(res.geometry, res.metrics);
      expect(res.posterDims).toEqual({ width: 1080, height: 1920 });
      expect(res.posterBytes).toBeGreaterThan(MIN_PNG_BYTES);
      expect(res.posterOverlapAudit.luminousInBox).toBe(0);
      expect(res.posterOverlapAudit.brightInBox).toBe(0);
      expect(res.posterOverlapAudit.minClearanceGapPx).toBeGreaterThan(0);

      // Poster textBox strictly inside 1080x1920 and clear of forbidden zones
      const pLayout = res.posterLayout;
      expect(pLayout.blessingIsEnglish).toBe(true);
      expect(pLayout.blessingEnPartner).toBe(basePartner.family);
      expect(pLayout.textBox.left).toBeGreaterThanOrEqual(0);
      expect(pLayout.textBox.top).toBeGreaterThanOrEqual(0);
      expect(pLayout.textBox.right).toBeLessThanOrEqual(pLayout.textZone.right + 1);
      expect(pLayout.textBox.bottom).toBeLessThanOrEqual(pLayout.textZone.bottom + 1);
      expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.topper)).toBe(false);
      expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.trunkAxis)).toBe(false);
      expect(rectsOverlap(pLayout.textBox, pLayout.forbiddenZones.giftBase)).toBe(false);

      sameFontPosterHashes.add(res.posterHash);
      sampledReports.push(
        `"${enText}"(${enText.length}c,hash=${res.posterHash.slice(0, 10)},liveBox=${Math.round(res.geometry.textBox.width)}x${Math.round(res.geometry.textBox.height)},posterBox=${Math.round(pLayout.textBox.width)}x${Math.round(pLayout.textBox.height)})`
      );
    }
    expect(sameFontPosterHashes.size).toBe(3);

    // 8d. Verify all 3 English handwritten partners (Caveat / Kalam / Sacramento) across both
    // handwritten & non-handwrite (default serif) Chinese fonts, plus real DOM horizontal-line non-overflow
    // on BOTH 390x844 and 1080x1920 viewports!
    const partnerMatrix = [
      { fontId: 'longcang', enText: sampled3[0], expectedPartner: 'XmasCaveat' },
      { fontId: 'yozai', enText: sampled3[1], expectedPartner: 'XmasKalam' },
      { fontId: 'serif', enText: sampled3[2], expectedPartner: 'XmasSacramento' },
    ];
    const partnerAuditSummary = [];

    for (const item of partnerMatrix) {
      for (const vp of [
        { label: '390x844', width: 390, height: 844, dpr: 2, isMobile: true, hasTouch: true },
        { label: '1080x1920', width: 1080, height: 1920, dpr: 1, isMobile: false, hasTouch: false },
      ]) {
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch,
        });
        const p = await ctx.newPage();
        const errs = [];
        p.on('console', (m) => {
          if (m.type() === 'error') errs.push(m.text());
        });
        p.on('pageerror', (e) => errs.push(String(e)));

        const q =
          `${baseURL}/?n=${encodeURIComponent('小星')}&m=${encodeURIComponent(item.enText)}` +
          `&c=champagne&f=${item.fontId}&s=enmat2026`;
        await p.goto(q, { waitUntil: 'networkidle' });
        await expect(p.locator('body')).toHaveAttribute('data-font-ready', 'true');
        await p.locator('#envelope-card').click();
        await p.waitForFunction(
          () => document.body.dataset.state === 'tree' && document.body.dataset.treeReady === 'true',
          { timeout: 2500 }
        );

        // Verify document.fonts.check + zero tofu for actual English blessing in its paired handwritten font
        const tofuCheck = await checkNoTofuRendered(p, item.expectedPartner, item.enText);
        expect(tofuCheck.checkOk, `${item.fontId}->${item.expectedPartner} fonts.check`).toBe(true);
        expect(tofuCheck.anyBlank).toBe(false);
        expect(tofuCheck.anyTofu).toBe(false);

        const domEnAudit = await p.evaluate(() => {
          const layout = window.__XMAS_LAYOUT__;
          const blessEl = document.getElementById('tree-blessing');
          const lineEl = blessEl.querySelector('.h-line-en');
          const bRect = blessEl.getBoundingClientRect();
          const lRect = lineEl ? lineEl.getBoundingClientRect() : null;
          return {
            blessingFontFamily: getComputedStyle(blessEl).fontFamily,
            lineFontFamily: lineEl ? getComputedStyle(lineEl).fontFamily : '',
            bRect: {
              left: bRect.left,
              right: bRect.right,
              top: bRect.top,
              bottom: bRect.bottom,
              width: bRect.width,
              height: bRect.height,
            },
            lRect: lRect
              ? {
                  left: lRect.left,
                  right: lRect.right,
                  top: lRect.top,
                  bottom: lRect.bottom,
                  width: lRect.width,
                  height: lRect.height,
                }
              : null,
            textZone: layout.textZone,
            treeContourMinY: layout.treeContourMinYInTextSpan,
          };
        });

        expect(domEnAudit.blessingFontFamily).toContain(item.expectedPartner);
        expect(domEnAudit.lineFontFamily).toContain(item.expectedPartner);
        expect(domEnAudit.lRect).not.toBeNull();
        // Horizontal English text real DOM rect must NOT overflow viewport or cross into tree contour
        expect(domEnAudit.lRect.left).toBeGreaterThanOrEqual(0);
        expect(domEnAudit.lRect.top).toBeGreaterThanOrEqual(0);
        expect(domEnAudit.lRect.right).toBeLessThanOrEqual(vp.width);
        expect(domEnAudit.lRect.bottom).toBeLessThanOrEqual(vp.height);
        expect(domEnAudit.lRect.bottom).toBeLessThan(domEnAudit.treeContourMinY);

        const geo = await getHorizontalGeometryReport(p);
        const metrics = await getTreeCanvasMetrics(p);
        assertHorizontalLayoutClean(geo, metrics);
        expect(errs).toEqual([]);

        if (vp.label === '390x844' || item.fontId === 'serif') {
          partnerAuditSummary.push(
            `${item.fontId}->${item.expectedPartner}@${vp.label}(line=${Math.round(domEnAudit.lRect.width)}x${Math.round(domEnAudit.lRect.height)},gap=${metrics.minClearanceGapCss}px)`
          );
        }
        await ctx.close();
      }
    }

    expect(consoleErrors).toEqual([]);
    console.log(
      `[METRICS-BLESSINGS] pool=${DEFAULT_BLESSINGS.length}(zh=${ZH_BLESSINGS.length},en=${EN_BLESSINGS.length}) ` +
        `inspireClicks=${clicks}->unique=${uniqueCollected.size} ` +
        `sampled3UniquePosterHash=${sameFontPosterHashes.size}/3 [${sampledReports.join('; ')}] ` +
        `partners=[${partnerAuditSummary.join('; ')}]`
    );
  });

});
