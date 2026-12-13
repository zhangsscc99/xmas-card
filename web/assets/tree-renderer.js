/**
 * Procedural Canvas 2D luminous Christmas Tree renderer + 1080x1920 PNG poster exporter.
 *
 * Design goals:
 * - Ethereal deep-night + neon glow aesthetic inspired by luminous particle trees
 * - 100% deterministic for any (seed, name, blessing, palette) payload
 * - Fast 60fps reveal animation using pre-baked radial glow sprites (zero shadowBlur lag)
 * - Clean transparent tree canvas for UI layering + full 1080x1920 opaque poster export
 */

import {
  ensureFontLoaded,
  getBlessingFontStack,
  getFontById,
  isEnglishText,
} from './fonts.js';
import { getPaletteById } from './palettes.js';
import { createCardPrng, randInt, randRange } from './prng.js';
import {
  computeCardLayout,
  computeTreeGeometry,
  drawVerticalTextOnCanvas,
  measureTreePixelsInBox,
  scanTreeLeftContour,
} from './vertical-layout.js';

const spriteCache = new Map();
let measureCtxCache = null;

function createLatinMeasurer(fontId, blessing = '') {
  if (typeof document === 'undefined') return null;
  if (!measureCtxCache) {
    const c = document.createElement('canvas');
    measureCtxCache = c.getContext('2d');
  }
  const enStack = getBlessingFontStack(fontId, blessing);
  return (text, fontSize, sizeMul = 0.94) => {
    measureCtxCache.font = `400 ${(fontSize * sizeMul).toFixed(2)}px ${enStack}`;
    return measureCtxCache.measureText(text).width;
  };
}

function rgbStr(rgb, alpha = 1) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function makeGlowSprite(innerColor, midColor, outerColor, size = 64) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true });
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, innerColor);
  grad.addColorStop(0.24, midColor);
  grad.addColorStop(0.62, outerColor);
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function getPaletteSprites(palette) {
  if (spriteCache.has(palette.id)) {
    return spriteCache.get(palette.id);
  }
  const sprites = {
    deep: makeGlowSprite(
      rgbStr(palette.foliageDeep, 0.95),
      rgbStr(palette.foliageDeep, 0.45),
      rgbStr(palette.foliageDeep, 0.08)
    ),
    mid: makeGlowSprite(
      rgbStr(palette.foliageTip, 0.95),
      rgbStr(palette.foliageMid, 0.58),
      rgbStr(palette.foliageDeep, 0.08)
    ),
    tip: makeGlowSprite(
      'rgba(255, 255, 255, 0.98)',
      rgbStr(palette.foliageTip, 0.65),
      rgbStr(palette.foliageMid, 0.12)
    ),
    white: makeGlowSprite(
      'rgba(255, 255, 255, 1)',
      'rgba(255, 252, 255, 0.62)',
      rgbStr(palette.foliageMid, 0.1)
    ),
    accent: makeGlowSprite(
      'rgba(255, 255, 255, 0.95)',
      palette.accent,
      rgbStr(palette.foliageMid, 0.05)
    ),
  };
  if (spriteCache.size >= 24) {
    const firstKey = spriteCache.keys().next().value;
    spriteCache.delete(firstKey);
  }
  spriteCache.set(palette.id, sprites);
  return sprites;
}

function coneRadiusAt(v, tierCount, lobeAmp) {
  // Smooth conical profile with slight flare near bottom and sculpted tier scallops
  const base = 0.025 + 0.975 * Math.pow(v, 0.88);
  const tierWave = Math.sin(v * tierCount * Math.PI * 2 - Math.PI * 0.45);
  const scallop = 1 + lobeAmp * (0.55 + 0.45 * tierWave) * (0.28 + 0.72 * v);
  // Subtle flare on bottom skirts
  const skirt = v > 0.86 ? 1 + (v - 0.86) * 0.45 : 1;
  return base * scallop * skirt;
}

/**
 * Deterministically generate the complete geometry & particle model for a card.
 */
export function buildTreeModel(card) {
  const palette = getPaletteById(card.palette);
  const prng = createCardPrng(card);

  const aspect = randRange(prng, 0.61, 0.72);
  const tierCount = randInt(prng, 8, 11);
  const lobeAmp = randRange(prng, 0.075, 0.125);
  const spiralTurns = randRange(prng, 4.7, 6.1);
  const spiralDir = prng() < 0.5 ? 1 : -1;
  const spiralPhase = randRange(prng, 0, Math.PI * 2);

  const topperChoices = ['heart', 'heart', 'star8', 'star5', 'snowflake'];
  const topperType = topperChoices[Math.floor(prng() * topperChoices.length)];
  const hasSecondaryThread = prng() > 0.35;

  // 1. Feathery bough needle strokes (gives pine branch volume & directional shimmer)
  const needles = [];
  const needleCount = 1950;
  for (let i = 0; i < needleCount; i++) {
    // Bias slightly toward lower/wider portion of the cone for uniform visual density
    const v = Math.pow(prng(), 0.62);
    const maxR = coneRadiusAt(v, tierCount, lobeAmp);
    const angle = randRange(prng, 0, Math.PI * 2);
    // Concentrate more needles near the outer bough shell
    const radialFrac = Math.pow(prng(), 0.42);
    const r = maxR * radialFrac;
    const xNorm = Math.sin(angle) * r;
    const depth = Math.cos(angle);
    const yDroop = radialFrac * radialFrac * 0.036 * (0.3 + v * 0.9);
    const yNorm = v + depth * r * 0.085 + yDroop;

    const len = randRange(prng, 0.011, 0.034) * (0.45 + 0.75 * v);
    const dirAngle =
      (xNorm >= 0 ? 1 : -1) * randRange(prng, 0.25, 0.95) +
      randRange(prng, -0.22, 0.22);
    const bright = Math.min(1, 0.25 + radialFrac * 0.6 + Math.max(0, depth) * 0.35);

    needles.push({
      x: xNorm,
      y: yNorm,
      len,
      dirX: Math.sin(dirAngle) * (xNorm >= 0 ? 1 : -1) * Math.sign(xNorm || 1),
      dirY: Math.abs(Math.cos(dirAngle)) * 0.65 + 0.35,
      bright,
      width: randRange(prng, 0.55, 1.35),
      alpha: randRange(prng, 0.16, 0.58) * (depth > -0.2 ? 1 : 0.45),
      tone: bright > 0.82 ? 'tip' : bright > 0.48 ? 'mid' : 'deep',
      revealAt: v * 0.85,
    });
  }

  // 2. Dense glowing foliage stardust particles across sculpted boughs
  const foliageDots = [];
  const foliageCount = 2400;
  for (let i = 0; i < foliageCount; i++) {
    // Snap half of dots closer to tier ridges for unmistakable pine-layer silhouetting
    let v;
    if (i < foliageCount * 0.52) {
      const tierIdx = Math.floor(Math.pow(prng(), 0.65) * tierCount);
      const tierCenter = (tierIdx + 0.65) / tierCount;
      v = Math.max(0.01, Math.min(0.995, tierCenter + randRange(prng, -0.045, 0.045)));
    } else {
      v = Math.pow(prng(), 0.58);
    }

    const maxR = coneRadiusAt(v, tierCount, lobeAmp);
    const angle = randRange(prng, 0, Math.PI * 2);
    const shellBias = prng() < 0.62 ? Math.pow(prng(), 0.28) : Math.pow(prng(), 0.7);
    const r = maxR * shellBias;
    const x = Math.sin(angle) * r;
    const depth = Math.cos(angle);
    const y = v + depth * r * 0.095 + shellBias * shellBias * 0.028 * v;

    const rimBoost = shellBias > 0.78 ? 1.25 : 0.85;
    const spriteRoll = prng();
    const sprite =
      spriteRoll > 0.84
        ? 'white'
        : spriteRoll > 0.45
          ? 'tip'
          : spriteRoll > 0.15
            ? 'mid'
            : 'deep';

    foliageDots.push({
      x,
      y,
      depth,
      size: randRange(prng, 0.0032, 0.0115) * rimBoost,
      alpha: randRange(prng, 0.22, 0.82) * (depth > -0.15 ? 1 : 0.42),
      sprite,
      revealAt: v * 0.86,
    });
  }

  // 3. Outer ethereal stardust halo hugging the pine silhouette
  const haloDots = [];
  const haloCount = 380;
  for (let i = 0; i < haloCount; i++) {
    const v = randRange(prng, 0.0, 1.03);
    const clampedV = Math.max(0.02, Math.min(1, v));
    const baseR = coneRadiusAt(clampedV, tierCount, lobeAmp);
    const spread = randRange(prng, 0.88, 1.18);
    const side = prng() < 0.5 ? -1 : 1;
    const x = side * baseR * spread * randRange(prng, 0.32, 1.0);
    haloDots.push({
      x,
      y: v,
      size: randRange(prng, 0.0024, 0.0076),
      alpha: randRange(prng, 0.14, 0.56),
      sprite: prng() > 0.6 ? 'tip' : 'mid',
      revealAt: randRange(prng, 0.35, 0.95),
    });
  }

  // 4. 3D Helical Light Ribbon sample points (fine resolution for silky glow)
  const ribbonSteps = 340;
  const ribbonPoints = [];
  for (let i = 0; i <= ribbonSteps; i++) {
    const t = i / ribbonSteps;
    const v = 0.018 + t * 0.945;
    const r = coneRadiusAt(v, tierCount, lobeAmp) * 1.02;
    const theta = spiralPhase + spiralDir * t * spiralTurns * Math.PI * 2;
    const x = Math.sin(theta) * r;
    const depth = Math.cos(theta);
    const y = v + depth * r * 0.135;
    ribbonPoints.push({ t, x, y, depth, r });
  }

  // Sparkling light beads hugging the main spiral ribbon
  const ribbonBeads = [];
  const beadCount = 290;
  for (let i = 0; i < beadCount; i++) {
    const t = Math.pow(prng(), 0.78);
    const v = 0.02 + t * 0.94;
    const r = coneRadiusAt(v, tierCount, lobeAmp) * 1.02;
    const theta = spiralPhase + spiralDir * t * spiralTurns * Math.PI * 2;
    const depth = Math.cos(theta);
    const jitterX = randRange(prng, -0.024, 0.024) * (0.35 + t * 0.8);
    const jitterY = randRange(prng, -0.014, 0.014);
    ribbonBeads.push({
      t,
      x: Math.sin(theta) * r + jitterX,
      y: v + depth * r * 0.135 + jitterY,
      depth,
      size: randRange(prng, 0.004, 0.0145) * (depth > 0 ? 1.1 : 0.65),
      alpha: randRange(prng, 0.28, 0.85) * (depth > 0 ? 1 : 0.35),
      sprite: prng() > 0.45 ? 'white' : 'tip',
    });
  }

  // Optional delicate counter-spiral stardust thread
  const secondaryThread = [];
  if (hasSecondaryThread) {
    const threadCount = 150;
    for (let i = 0; i < threadCount; i++) {
      const t = i / (threadCount - 1);
      const v = 0.06 + t * 0.88;
      const r = coneRadiusAt(v, tierCount, lobeAmp) * 0.98;
      const theta = spiralPhase + Math.PI - spiralDir * t * (spiralTurns * 0.72) * Math.PI * 2;
      const depth = Math.cos(theta);
      secondaryThread.push({
        t,
        x: Math.sin(theta) * r + randRange(prng, -0.012, 0.012),
        y: v + depth * r * 0.12 + randRange(prng, -0.008, 0.008),
        depth,
        size: randRange(prng, 0.004, 0.013),
        alpha: randRange(prng, 0.25, 0.75) * (depth > 0 ? 1 : 0.35),
      });
    }
  }

  // 5. Hero 4-point diamond flares (✦) & wishing pearls
  const diamondStars = [];
  const starCount = randInt(prng, 16, 23);
  for (let i = 0; i < starCount; i++) {
    const v = randRange(prng, 0.08, 0.94);
    const maxR = coneRadiusAt(v, tierCount, lobeAmp);
    const x = randRange(prng, -0.92, 0.92) * maxR;
    diamondStars.push({
      x,
      y: v,
      radius: randRange(prng, 0.016, 0.044),
      alpha: randRange(prng, 0.72, 1.0),
      tilt: randRange(prng, -0.12, 0.12),
      revealAt: randRange(prng, 0.45, 0.92),
    });
  }

  const wishOrbs = [];
  const orbCount = randInt(prng, 12, 18);
  for (let i = 0; i < orbCount; i++) {
    const v = randRange(prng, 0.14, 0.92);
    const maxR = coneRadiusAt(v, tierCount, lobeAmp) * 0.84;
    const x = randRange(prng, -1, 1) * maxR;
    wishOrbs.push({
      x,
      y: v,
      size: randRange(prng, 0.018, 0.036),
      alpha: randRange(prng, 0.55, 0.9),
      revealAt: randRange(prng, 0.4, 0.9),
    });
  }

  // 6. Topper particle cloud (heart / star8 / star5 / snowflake)
  const topperDots = [];
  if (topperType === 'heart') {
    // Parametric particle heart inspired by glowing crystal toppers
    const count = 210;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + randRange(prng, -0.05, 0.05);
      const fillScale = prng() < 0.65 ? randRange(prng, 0.84, 1.08) : randRange(prng, 0.35, 0.88);
      const hx = 16 * Math.pow(Math.sin(a), 3);
      const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      topperDots.push({
        x: (hx / 18) * fillScale + randRange(prng, -0.05, 0.05),
        y: (hy / 18) * fillScale + randRange(prng, -0.05, 0.05),
        size: randRange(prng, 0.09, 0.24),
        alpha: randRange(prng, 0.45, 0.98),
        sprite: prng() > 0.45 ? 'tip' : prng() > 0.2 ? 'mid' : 'white',
      });
    }
  } else if (topperType === 'star8' || topperType === 'star5') {
    const points = topperType === 'star8' ? 8 : 5;
    const innerR = topperType === 'star8' ? 0.34 : 0.44;
    const count = 190;
    for (let i = 0; i < count; i++) {
      const seg = Math.floor(prng() * points * 2);
      const t = prng();
      const a0 = (seg / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((seg + 1) / (points * 2)) * Math.PI * 2 - Math.PI / 2;
      const r0 = seg % 2 === 0 ? 1.0 : innerR;
      const r1 = (seg + 1) % 2 === 0 ? 1.0 : innerR;
      const fill = prng() < 0.7 ? randRange(prng, 0.88, 1.05) : randRange(prng, 0.15, 0.88);
      const px = (Math.cos(a0) * r0 * (1 - t) + Math.cos(a1) * r1 * t) * fill;
      const py = (Math.sin(a0) * r0 * (1 - t) + Math.sin(a1) * r1 * t) * fill;
      topperDots.push({
        x: px + randRange(prng, -0.04, 0.04),
        y: py + randRange(prng, -0.04, 0.04),
        size: randRange(prng, 0.09, 0.24),
        alpha: randRange(prng, 0.5, 1),
        sprite: prng() > 0.45 ? 'white' : 'tip',
      });
    }
  } else {
    // Snowflake crown: 6 crystalline arms + side twigs
    for (let arm = 0; arm < 6; arm++) {
      const baseAngle = (arm / 6) * Math.PI * 2 - Math.PI / 2;
      for (let step = 0; step < 18; step++) {
        const dist = (step / 17) * 1.05;
        topperDots.push({
          x: Math.cos(baseAngle) * dist,
          y: Math.sin(baseAngle) * dist,
          size: randRange(prng, 0.1, 0.22),
          alpha: randRange(prng, 0.65, 1),
          sprite: step % 3 === 0 ? 'white' : 'tip',
        });
        if (step === 8 || step === 13) {
          for (const side of [-1, 1]) {
            const ba = baseAngle + side * 0.65;
            for (let k = 1; k <= 4; k++) {
              const bd = k * 0.085;
              topperDots.push({
                x: Math.cos(baseAngle) * dist + Math.cos(ba) * bd,
                y: Math.sin(baseAngle) * dist + Math.sin(ba) * bd,
                size: randRange(prng, 0.08, 0.17),
                alpha: randRange(prng, 0.5, 0.9),
                sprite: 'tip',
              });
            }
          }
        }
      }
    }
  }

  // 7. Swirling luminous base stardust rings around the glowing gift box
  const baseRings = [];
  const ringCount = 520;
  for (let i = 0; i < ringCount; i++) {
    const ringIdx = i % 3;
    const baseRadius = 0.28 + ringIdx * 0.26 + randRange(prng, -0.07, 0.08);
    const angle = randRange(prng, 0, Math.PI * 2);
    const spiralOffset = (angle / (Math.PI * 2)) * 0.08;
    const rx = (baseRadius + spiralOffset) * 1.02;
    baseRings.push({
      x: Math.cos(angle) * rx,
      y: Math.sin(angle) * rx * 0.24,
      size: randRange(prng, 0.005, 0.018),
      alpha: randRange(prng, 0.18, 0.78) * (1 - ringIdx * 0.18),
      sprite: prng() > 0.55 ? 'tip' : 'mid',
    });
  }

  return {
    card,
    palette,
    aspect,
    tierCount,
    lobeAmp,
    spiralTurns,
    spiralDir,
    spiralPhase,
    topperType,
    needles,
    foliageDots,
    haloDots,
    ribbonPoints,
    ribbonBeads,
    secondaryThread,
    diamondStars,
    wishOrbs,
    topperDots,
    baseRings,
    giftScale: randRange(prng, 0.94, 1.08),
  };
}

function drawDiamondFlare(ctx, x, y, radius, color, alpha, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.globalAlpha = alpha;

  // Soft circular halo
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.9);
  halo.addColorStop(0, 'rgba(255,255,255,0.95)');
  halo.addColorStop(0.32, color);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Sharp 4-point cross star
  const drawRay = (len, thick) => {
    const grad = ctx.createLinearGradient(-len, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, color);
    grad.addColorStop(0.5, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -thick, len, 0);
    ctx.quadraticCurveTo(0, thick, -len, 0);
    ctx.closePath();
    ctx.fill();
  };

  drawRay(radius, radius * 0.12);
  ctx.rotate(Math.PI / 2);
  drawRay(radius * 1.15, radius * 0.12);
  ctx.restore();
}

function drawRibbonSegments(ctx, points, cx, apexY, maxW, treeH, palette, frontOnly, progress) {
  const maxIndex = Math.floor((points.length - 1) * progress);
  if (maxIndex < 2) return;

  const passes = frontOnly
    ? [
        { width: Math.max(6.5, maxW * 0.056), color: palette.ribbonOuter, alpha: 0.22 },
        { width: Math.max(3.0, maxW * 0.024), color: palette.ribbonMid, alpha: 0.56 },
        { width: Math.max(1.2, maxW * 0.0085), color: palette.ribbonCore, alpha: 0.94 },
      ]
    : [
        { width: Math.max(4.5, maxW * 0.04), color: palette.ribbonOuter, alpha: 0.11 },
        { width: Math.max(1.8, maxW * 0.014), color: palette.ribbonMid, alpha: 0.22 },
      ];

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const pass of passes) {
    ctx.strokeStyle = pass.color;
    for (let i = 1; i <= maxIndex; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const avgDepth = (p0.depth + p1.depth) * 0.5;
      if (frontOnly && avgDepth < 0) continue;
      if (!frontOnly && avgDepth >= 0) continue;

      // Smooth fade at silhouette edges (depth near 0) so the spiral wraps silkily with zero blobs
      const edgeFade = frontOnly
        ? Math.min(1, Math.pow(Math.max(0, avgDepth), 0.45))
        : Math.min(1, Math.pow(Math.max(0, -avgDepth), 0.35));
      // Slight natural taper near the apex
      const taper = 0.52 + 0.48 * p1.t;

      ctx.lineWidth = pass.width * taper;
      ctx.globalAlpha = pass.alpha * edgeFade;
      ctx.beginPath();
      ctx.moveTo(cx + p0.x * maxW, apexY + p0.y * treeH);
      ctx.lineTo(cx + p1.x * maxW, apexY + p1.y * treeH);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawGiftBox(ctx, cx, baseY, unit, palette, alpha) {
  if (alpha <= 0.01) return;
  const w = unit * 0.082;
  const h = unit * 0.064;
  const x = cx - w / 2;
  const y = baseY - h * 0.28;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Crisp luminous focal pool behind the miniature gift box (matches ref_1 aesthetic)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(cx, y + h * 0.15, 0, cx, y + h * 0.15, w * 1.45);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  glow.addColorStop(0.28, palette.ribbonMid);
  glow.addColorStop(0.62, rgbStr(palette.foliageDeep, 0.28));
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, y + h * 0.15, w * 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Subtle grounded shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath();
  ctx.ellipse(cx, y + h + h * 0.08, w * 0.62, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main box body with subtle 3D facet shading
  const bodyGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  bodyGrad.addColorStop(0, palette.giftBody);
  bodyGrad.addColorStop(0.52, palette.giftBody);
  bodyGrad.addColorStop(1, palette.giftDark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(x, y + h * 0.2, w, h * 0.8, Math.max(1.5, w * 0.06));
  ctx.fill();

  // Top specular rim on lid
  const lidGrad = ctx.createLinearGradient(x, y, x + w, y + h * 0.25);
  lidGrad.addColorStop(0, palette.ribbonCore);
  lidGrad.addColorStop(0.4, palette.ribbonMid);
  lidGrad.addColorStop(1, palette.giftBody);
  ctx.fillStyle = lidGrad;
  ctx.beginPath();
  ctx.roundRect(x - w * 0.05, y, w * 1.1, h * 0.26, Math.max(1.5, w * 0.05));
  ctx.fill();

  // Delicate metallic satin ribbons
  ctx.fillStyle = palette.giftRibbon;
  ctx.fillRect(cx - w * 0.07, y, w * 0.14, h);
  ctx.fillRect(x, y + h * 0.5, w, h * 0.1);

  // Delicate bow loops on top
  ctx.strokeStyle = palette.giftRibbon;
  ctx.lineWidth = Math.max(1.2, w * 0.055);
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.16, y - h * 0.08, w * 0.14, h * 0.1, -0.35, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.16, y - h * 0.08, w * 0.14, h * 0.1, 0.35, 0, Math.PI * 2);
  ctx.stroke();

  // Starlight glint on the bow knot
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawDiamondFlare(ctx, cx, y - h * 0.04, w * 0.34, palette.sparkle, 0.9, 0);
  ctx.restore();

  ctx.restore();
}

/**
 * Render the procedural luminous Christmas tree into `ctx` within the given layout box.
 * When `progress === 1`, output is 100% deterministic.
 */
export function renderTreeToContext(ctx, model, layout, progress = 1) {
  const { palette } = model;
  const sprites = getPaletteSprites(palette);
  const p = Math.max(0, Math.min(1, progress));

  const { cx, apexY, treeH } = layout;
  const maxW = typeof layout.maxW === 'number' ? layout.maxW : treeH * model.aspect * 0.5;
  const maxHalfW = typeof layout.maxHalfW === 'number' ? layout.maxHalfW : maxW * 1.65;
  const baseY = apexY + treeH;

  // 1. Conical atmospheric aura tightly hugging the Christmas tree silhouette
  // (keeps upper-left night sky crisp & dark for zero-overlap vertical calligraphy)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const auraTiers = [
    { v: 0.28, ryFrac: 0.15, rxScale: 1.06, alpha0: 0.24, alpha1: 0.08 },
    { v: 0.50, ryFrac: 0.19, rxScale: 1.10, alpha0: 0.26, alpha1: 0.09 },
    { v: 0.72, ryFrac: 0.22, rxScale: 1.13, alpha0: 0.28, alpha1: 0.10 },
    { v: 0.90, ryFrac: 0.21, rxScale: 1.15, alpha0: 0.25, alpha1: 0.09 },
  ];
  for (const tier of auraTiers) {
    const coneR = coneRadiusAt(tier.v, model.tierCount, model.lobeAmp);
    const rx = Math.min(maxW * 1.18, maxHalfW * 0.96, Math.max(maxW * 0.24, coneR * maxW * tier.rxScale));
    const ry = treeH * tier.ryFrac;
    ctx.save();
    ctx.translate(cx, apexY + treeH * tier.v);
    ctx.scale(rx, ry);
    const auraGrad = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
    auraGrad.addColorStop(0, rgbStr(palette.foliageDeep, tier.alpha0 * p));
    auraGrad.addColorStop(0.52, rgbStr(palette.foliageDeep, tier.alpha1 * p));
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 2. Swirling elliptical glowing stardust rings on the ground plane
  const baseProgress = Math.min(1, p * 1.45);
  if (baseProgress > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ringCenterY = baseY + treeH * 0.045;
    // Soft glowing elliptical rings
    for (let r = 0; r < 3; r++) {
      const rx = maxW * (0.45 + r * 0.28) * baseProgress;
      const ry = rx * 0.23;
      ctx.strokeStyle = r === 0 ? palette.ribbonMid : palette.ribbonOuter;
      ctx.lineWidth = Math.max(1, treeH * (0.0045 - r * 0.001));
      ctx.globalAlpha = (0.38 - r * 0.1) * baseProgress;
      ctx.beginPath();
      ctx.ellipse(cx, ringCenterY, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Stardust vortex dots
    for (const d of model.baseRings) {
      const px = cx + d.x * maxW * 1.12 * baseProgress;
      const py = ringCenterY + d.y * maxW * 1.12;
      const sz = d.size * treeH * 1.25;
      ctx.globalAlpha = d.alpha * baseProgress;
      ctx.drawImage(sprites[d.sprite], px - sz, py - sz, sz * 2, sz * 2);
    }
    ctx.restore();
  }

  // 3. Back-side spiral ribbon (behind the tree core for genuine 3D wrap)
  const ribbonProgress = Math.min(1, Math.max(0, (p - 0.06) / 0.84));
  drawRibbonSegments(ctx, model.ribbonPoints, cx, apexY, maxW, treeH, palette, false, ribbonProgress);

  // 4. Subtle dark translucent inner foliage core (creates rich 3D depth against glowing tips)
  if (p > 0.05) {
    ctx.save();
    const coreGrad = ctx.createLinearGradient(cx, apexY, cx, baseY);
    coreGrad.addColorStop(0, rgbStr(palette.coreDark, 0.25 * p));
    coreGrad.addColorStop(0.55, rgbStr(palette.coreDark, 0.58 * p));
    coreGrad.addColorStop(1, rgbStr(palette.coreDark, 0.42 * p));
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    const steps = 40;
    for (let i = 1; i <= steps; i++) {
      const v = i / steps;
      const r = coneRadiusAt(v, model.tierCount, model.lobeAmp) * maxW * 0.9;
      ctx.lineTo(cx + r, apexY + v * treeH);
    }
    for (let i = steps; i >= 1; i--) {
      const v = i / steps;
      const r = coneRadiusAt(v, model.tierCount, model.lobeAmp) * maxW * 0.9;
      ctx.lineTo(cx - r, apexY + v * treeH);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. Feathery luminous pine bough needles
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const strokeColors = {
    deep: rgbStr(palette.foliageDeep, 1),
    mid: rgbStr(palette.foliageMid, 1),
    tip: rgbStr(palette.foliageTip, 1),
  };
  for (const n of model.needles) {
    const localP = Math.min(1, Math.max(0, (p - n.revealAt * 0.55) / 0.45));
    if (localP <= 0.01) continue;
    const x1 = cx + n.x * maxW;
    const y1 = apexY + n.y * treeH;
    const lenPx = n.len * treeH * localP;
    const x2 = x1 + n.dirX * lenPx;
    const y2 = y1 + n.dirY * lenPx;
    ctx.strokeStyle = strokeColors[n.tone];
    ctx.lineWidth = Math.max(0.65, n.width * (treeH / 480));
    ctx.globalAlpha = n.alpha * localP;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // 6. Dense luminous stardust foliage particles
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const d of model.foliageDots) {
    const localP = Math.min(1, Math.max(0, (p - d.revealAt * 0.55) / 0.45));
    if (localP <= 0.01) continue;
    const px = cx + d.x * maxW;
    const py = apexY + d.y * treeH;
    const sz = d.size * treeH * (0.65 + 0.35 * localP);
    ctx.globalAlpha = d.alpha * localP;
    ctx.drawImage(sprites[d.sprite], px - sz, py - sz, sz * 2, sz * 2);
  }
  ctx.restore();

  // 7. Delicate secondary counter-thread stardust
  if (model.secondaryThread.length > 0 && ribbonProgress > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of model.secondaryThread) {
      if (pt.t > ribbonProgress) continue;
      const px = cx + pt.x * maxW;
      const py = apexY + pt.y * treeH;
      const sz = pt.size * treeH;
      ctx.globalAlpha = pt.alpha;
      ctx.drawImage(sprites.accent, px - sz, py - sz, sz * 2, sz * 2);
    }
    ctx.restore();
  }

  // 8. Front-side luminous neon helical garland + fairy-light beads
  drawRibbonSegments(ctx, model.ribbonPoints, cx, apexY, maxW, treeH, palette, true, ribbonProgress);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of model.ribbonBeads) {
    if (b.t > ribbonProgress) continue;
    const px = cx + b.x * maxW;
    const py = apexY + b.y * treeH;
    const sz = b.size * treeH;
    ctx.globalAlpha = b.alpha;
    ctx.drawImage(sprites[b.sprite], px - sz, py - sz, sz * 2, sz * 2);
  }
  ctx.restore();

  // 9. Ethereal outer stardust halo + wishing orbs + crisp 4-point diamond flares
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const maxHaloX = Math.min(maxW * 1.22, maxHalfW * 0.98);
  for (const d of model.haloDots) {
    const localP = Math.min(1, Math.max(0, (p - d.revealAt * 0.45) / 0.5));
    if (localP <= 0.01) continue;
    const rawOffsetX = d.x * maxW;
    const clampedOffsetX = Math.max(-maxHaloX, Math.min(maxHaloX, rawOffsetX));
    const px = cx + clampedOffsetX;
    const py = apexY + d.y * treeH;
    const sz = d.size * treeH;
    ctx.globalAlpha = d.alpha * localP;
    ctx.drawImage(sprites[d.sprite], px - sz, py - sz, sz * 2, sz * 2);
  }

  for (const orb of model.wishOrbs) {
    const localP = Math.min(1, Math.max(0, (p - orb.revealAt * 0.45) / 0.5));
    if (localP <= 0.01) continue;
    const px = cx + orb.x * maxW;
    const py = apexY + orb.y * treeH;
    const sz = orb.size * treeH * localP;
    ctx.globalAlpha = orb.alpha * localP;
    ctx.drawImage(sprites.accent, px - sz, py - sz, sz * 2, sz * 2);
  }

  for (const st of model.diamondStars) {
    const localP = Math.min(1, Math.max(0, (p - st.revealAt * 0.5) / 0.45));
    if (localP <= 0.01) continue;
    const px = cx + st.x * maxW;
    const py = apexY + st.y * treeH;
    drawDiamondFlare(
      ctx,
      px,
      py,
      st.radius * treeH * localP,
      palette.sparkle,
      st.alpha * localP,
      st.tilt
    );
  }
  ctx.restore();

  // 10. Luminous particle topper at the apex (heart / star8 / star5 / snowflake)
  const topperP = Math.min(1, Math.max(0, (p - 0.48) / 0.52));
  if (topperP > 0.01) {
    const topperRadius = treeH * 0.056 * (0.4 + 0.6 * topperP);
    const topperY = apexY - topperRadius * 0.92;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Soft topper glow halo
    const tGlow = ctx.createRadialGradient(cx, topperY, 0, cx, topperY, topperRadius * 2.1);
    tGlow.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
    tGlow.addColorStop(0.35, rgbStr(palette.foliageMid, 0.34 * topperP));
    tGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = tGlow;
    ctx.beginPath();
    ctx.arc(cx, topperY, topperRadius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Topper micro-particles
    for (const td of model.topperDots) {
      const px = cx + td.x * topperRadius;
      const py = topperY + td.y * topperRadius;
      const sz = td.size * topperRadius * 0.72;
      ctx.globalAlpha = td.alpha * topperP * 0.88;
      ctx.drawImage(sprites[td.sprite], px - sz, py - sz, sz * 2, sz * 2);
    }

    // Apex contact sparkle where topper crowns the tree
    drawDiamondFlare(ctx, cx, apexY + treeH * 0.004, topperRadius * 0.52, palette.sparkle, 0.85 * topperP, 0);
    ctx.restore();
  }

  // 11. Glowing gift box nestled at the tree base
  const giftP = Math.min(1, Math.max(0, (p - 0.22) / 0.55));
  drawGiftBox(ctx, cx, baseY + treeH * 0.02, treeH * model.giftScale, palette, giftP);
}

/**
 * Draw a sculpted satin ribbon bow (double loops + two swallowtail tails + cushioned knot
 * + silky specular sheen) in the card's active palette color onto a Canvas 2D context.
 * Returns the exact bounding box of the rendered bow emblem.
 */
export function drawSatinBowOnCanvas(ctx, cx, cy, scale, palette) {
  const main = palette.ribbonMain || palette.sealBg || '#e8569c';
  const light = palette.ribbonLight || palette.sealRim || '#ffb3da';
  const deep = palette.ribbonDeep || palette.giftDark || '#7a2252';
  const sheen = palette.ribbonSheen || '#fff6fb';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Soft ambient halo behind bow
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 96);
  halo.addColorStop(0, palette.swatchGlow || 'rgba(255,255,255,0.45)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Horizontal silk trim band extending smoothly along the frame
  const bandGrad = ctx.createLinearGradient(-220, 0, 220, 0);
  bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
  bandGrad.addColorStop(0.18, deep);
  bandGrad.addColorStop(0.5, main);
  bandGrad.addColorStop(0.82, deep);
  bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(-220, -5, 440, 10);

  // Specular top thread on horizontal band
  const bandSheen = ctx.createLinearGradient(-190, 0, 190, 0);
  bandSheen.addColorStop(0, 'rgba(255,255,255,0)');
  bandSheen.addColorStop(0.5, sheen);
  bandSheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = bandSheen;
  ctx.fillRect(-190, -3, 380, 2.2);
  ctx.globalAlpha = 1;

  // Two flowing swallowtail ribbon tails
  const drawTail = (dir) => {
    ctx.save();
    ctx.scale(dir, 1);
    const tailGrad = ctx.createLinearGradient(0, 4, 52, 62);
    tailGrad.addColorStop(0, deep);
    tailGrad.addColorStop(0.32, main);
    tailGrad.addColorStop(0.72, light);
    tailGrad.addColorStop(1, main);
    ctx.fillStyle = tailGrad;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.bezierCurveTo(22, 16, 40, 34, 58, 56);
    ctx.lineTo(41, 51);
    ctx.lineTo(35, 66);
    ctx.bezierCurveTo(22, 46, 12, 28, -2, 10);
    ctx.closePath();
    ctx.fill();

    // Satin highlight ribbon stripe along tail
    ctx.shadowBlur = 0;
    ctx.strokeStyle = sheen;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(7, 10);
    ctx.bezierCurveTo(22, 24, 34, 38, 45, 51);
    ctx.stroke();
    ctx.restore();
  };

  drawTail(-1);
  drawTail(1);

  // Double sculpted satin loops (outer petal + inner pleated fold + silk highlight)
  const drawLoop = (dir) => {
    ctx.save();
    ctx.scale(dir, 1);

    // Outer loop body
    const loopGrad = ctx.createLinearGradient(0, -30, 74, 24);
    loopGrad.addColorStop(0, deep);
    loopGrad.addColorStop(0.28, main);
    loopGrad.addColorStop(0.58, light);
    loopGrad.addColorStop(0.84, main);
    loopGrad.addColorStop(1, deep);
    ctx.fillStyle = loopGrad;
    ctx.shadowColor = 'rgba(0,0,0,0.48)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.bezierCurveTo(28, -36, 78, -32, 74, -2);
    ctx.bezierCurveTo(72, 24, 30, 26, 4, 6);
    ctx.closePath();
    ctx.fill();

    // Inner shadowed silk fold
    ctx.shadowBlur = 0;
    const innerGrad = ctx.createLinearGradient(12, -10, 56, 8);
    innerGrad.addColorStop(0, deep);
    innerGrad.addColorStop(0.65, main);
    innerGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = innerGrad;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.bezierCurveTo(26, -15, 55, -12, 54, 1);
    ctx.bezierCurveTo(52, 11, 26, 11, 10, 3);
    ctx.closePath();
    ctx.fill();

    // Silk specular sheen curve on top ridge of loop
    ctx.globalAlpha = 0.78;
    ctx.strokeStyle = sheen;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(14, -10);
    ctx.bezierCurveTo(32, -25, 58, -22, 65, -8);
    ctx.stroke();

    // Rim catch-light
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = light;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.bezierCurveTo(28, -36, 78, -32, 74, -2);
    ctx.bezierCurveTo(72, 24, 30, 26, 4, 6);
    ctx.stroke();

    ctx.restore();
  };

  drawLoop(-1);
  drawLoop(1);

  // Cushioned center silk knot
  const knotGrad = ctx.createLinearGradient(-15, -14, 15, 16);
  knotGrad.addColorStop(0, light);
  knotGrad.addColorStop(0.45, main);
  knotGrad.addColorStop(1, deep);
  ctx.fillStyle = knotGrad;
  ctx.shadowColor = 'rgba(0,0,0,0.52)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.roundRect(-15, -13, 30, 26, 10);
  ctx.fill();

  // Knot silk highlight
  ctx.shadowBlur = 0;
  ctx.fillStyle = sheen;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.ellipse(-2, -6, 9, 3.2, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Tiny starlight glint on knot
  ctx.globalCompositeOperation = 'lighter';
  drawDiamondFlare(ctx, 0, -2, 16, sheen, 0.85, 0);

  ctx.restore();

  return {
    left: cx - 78 * scale,
    right: cx + 78 * scale,
    top: cy - 34 * scale,
    bottom: cy + 66 * scale,
    width: 156 * scale,
    height: 100 * scale,
  };
}

/**
 * Obtain the exact per-row leftmost pixel contour of the full (progress = 1) tree
 * for a given (cssW, cssH, dpr), caching per model so reveal animations never jump.
 */
function getFullTreeLeftContour(model, geo, cssW, cssH, dpr, liveFullCtx = null) {
  const key = `${geo.mode}:${cssW}x${cssH}@${dpr}`;
  if (!model._contourCache) {
    model._contourCache = new Map();
  }
  if (model._contourCache.has(key)) {
    return model._contourCache.get(key);
  }

  let contour;
  if (liveFullCtx) {
    contour = scanTreeLeftContour(liveFullCtx, cssW, cssH);
  } else {
    const off = document.createElement('canvas');
    off.width = Math.round(cssW * dpr);
    off.height = Math.round(cssH * dpr);
    const offCtx = off.getContext('2d', { willReadFrequently: true });
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderTreeToContext(offCtx, model, geo.treeLayout, 1);
    contour = scanTreeLeftContour(offCtx, cssW, cssH);
  }
  model._contourCache.set(key, contour);
  return contour;
}

/**
 * Render the tree onto the live viewport canvas (transparent sky so the nocturnal backdrop
 * shines through and non-empty canvas pixel ratio directly reflects the glowing tree).
 * Uses ZERO dimming scrim: instead scans the tree's true per-row luminous pixel contour and
 * positions the vertical text box strictly outside the tree silhouette (0 luminous overlap).
 */
export function renderTreeCanvas(canvas, model, progress = 1) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = Math.max(300, Math.round(rect.width || window.innerWidth));
  const cssH = Math.max(500, Math.round(rect.height || window.innerHeight));

  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const geo = computeTreeGeometry({
    width: cssW,
    height: cssH,
    modelAspect: model.aspect,
    mode: 'live',
  });

  renderTreeToContext(ctx, model, geo.treeLayout, progress);

  const treeLeftContour = getFullTreeLeftContour(
    model,
    geo,
    cssW,
    cssH,
    dpr,
    progress >= 0.999 ? ctx : null
  );

  const layout = computeCardLayout({
    width: cssW,
    height: cssH,
    card: model.card,
    modelAspect: model.aspect,
    mode: 'live',
    measureLatinWidth: createLatinMeasurer(model.card.font, model.card.blessing),
    treeLeftContour,
  });

  if (progress >= 0.999) {
    layout.treePixelAudit = measureTreePixelsInBox(ctx, layout.textBox, cssW, cssH, treeLeftContour);
  }

  if (typeof window !== 'undefined') {
    window.__XMAS_LAYOUT__ = layout;
  }
  return layout;
}

/**
 * Export a full 1080x1920 high-resolution PNG poster (full-width centered tree + satin bow crest
 * + left vertical handwritten To <name> & blessing strictly outside the scanned tree pixel contour,
 * with ZERO dimming scrim over the tree) ready for saving to Photos or sharing to WeChat Moments.
 */
export async function exportPosterPngBlob(model) {
  const { palette, card } = model;
  const cardFont = getFontById(card.font);
  await ensureFontLoaded(cardFont.id, { includeEnPartner: isEnglishText(card.blessing) });

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const geo = computeTreeGeometry({
    width: W,
    height: H,
    modelAspect: model.aspect,
    mode: 'poster',
  });

  // Render tree on a transparent 1080x1920 offscreen layer first to scan its exact pixel contour
  const treeOnlyCanvas = document.createElement('canvas');
  treeOnlyCanvas.width = W;
  treeOnlyCanvas.height = H;
  const treeOnlyCtx = treeOnlyCanvas.getContext('2d', { willReadFrequently: true });
  renderTreeToContext(treeOnlyCtx, model, geo.treeLayout, 1);
  const treeLeftContour = scanTreeLeftContour(treeOnlyCtx, W, H);

  const layout = computeCardLayout({
    width: W,
    height: H,
    card,
    modelAspect: model.aspect,
    mode: 'poster',
    measureLatinWidth: createLatinMeasurer(cardFont.id, card.blessing),
    treeLeftContour,
  });
  layout.treePixelAudit = measureTreePixelsInBox(treeOnlyCtx, layout.textBox, W, H, treeLeftContour);

  const bgPrng = createCardPrng({ ...card, seed: `${card.seed}|poster-sky` });

  // 1. Deep nocturnal gradient backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, palette.bgTop);
  sky.addColorStop(0.52, palette.bgMid);
  sky.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient nebula wash centered softly behind the centered tree
  const neb = ctx.createRadialGradient(
    layout.treeLayout.cx,
    H * 0.48,
    40,
    layout.treeLayout.cx,
    H * 0.48,
    660
  );
  neb.addColorStop(0, rgbStr(palette.foliageDeep, 0.28));
  neb.addColorStop(0.6, rgbStr(palette.foliageDeep, 0.08));
  neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, W, H);

  // 2. Deterministic starry night sky (bokeh + fine stars; keep bright bokeh clear of text glyphs)
  const sprites = getPaletteSprites(palette);
  const tb = layout.textBox;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 420; i++) {
    const sx = bgPrng() * W;
    const sy = bgPrng() * H;
    const sr = randRange(bgPrng, 1.2, 6.2);
    const sa = randRange(bgPrng, 0.12, 0.62);
    const inTextZone =
      sx >= tb.left - 8 && sx <= tb.right + 8 && sy >= tb.top - 24 && sy <= tb.bottom + 8;
    if (inTextZone && sr > 2.2) continue;
    ctx.globalAlpha = inTextZone ? sa * 0.35 : sa;
    const sp = i % 5 === 0 ? sprites.tip : sprites.white;
    ctx.drawImage(sp, sx - sr, sy - sr, sr * 2, sr * 2);
  }
  // One delicate shooting star in upper-right sky
  const ssX = randRange(bgPrng, W * 0.74, W * 0.91);
  const ssY = randRange(bgPrng, H * 0.13, H * 0.21);
  const ssGrad = ctx.createLinearGradient(ssX, ssY, ssX - 140, ssY + 70);
  ssGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
  ssGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = ssGrad;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(ssX, ssY);
  ctx.lineTo(ssX - 140, ssY + 70);
  ctx.stroke();
  ctx.restore();

  // 3. Delicate editorial hairline border frame
  ctx.save();
  ctx.strokeStyle = rgbStr(palette.foliageTip, 0.24);
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = rgbStr(palette.foliageMid, 0.13);
  ctx.lineWidth = 1;
  ctx.strokeRect(60, 60, W - 120, H - 120);
  ctx.restore();

  // 4. Sculpted satin bow ribbon crowning the top frame (matches envelope ribbon palette)
  const posterRibbonBox = drawSatinBowOnCanvas(ctx, W / 2, 74, 1.15, palette);
  layout.posterRibbonBox = posterRibbonBox;

  // 5. Top subtle holiday eyebrow beneath the satin bow
  const sansFont = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = rgbStr(palette.foliageTip, 0.76);
  ctx.font = `500 22px ${sansFont}`;
  ctx.fillText('M E R R Y   C H R I S T M A S', W / 2, 184);
  ctx.restore();

  // 6. Render the full-width centered procedural Christmas tree untouched (zero scrim!)
  renderTreeToContext(ctx, model, layout.treeLayout, 1);

  // 7. Render the left-side vertical handwritten columns strictly outside tree luminous contour
  drawVerticalTextOnCanvas(ctx, layout, card, palette);

  // 9. Subtle editorial footer metadata
  const orderLabel = layout.order === 'ltr' ? '竖排左→右' : '竖排右→左';
  const fontLabel = cardFont.enPartner
    ? `${cardFont.name} + ${cardFont.enPartner.name}`
    : cardFont.name;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = rgbStr(palette.foliageTip, 0.58);
  ctx.font = `400 21px ${sansFont}`;
  ctx.fillText(`✦  ${palette.name}  ·  ${fontLabel}  ·  ${orderLabel}  ✦`, W / 2, 1814);
  ctx.restore();

  if (typeof window !== 'undefined') {
    window.__XMAS_POSTER_LAYOUT__ = layout;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to export PNG blob'));
      },
      'image/png'
    );
  });
}
