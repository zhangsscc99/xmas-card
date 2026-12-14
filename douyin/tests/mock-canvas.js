// 轻量纯 JS RGBA 软件光栅化 Mock Canvas 2D，用于 node --test 真实渲染并计算画面像素哈希。
// 不依赖任何第三方 npm 包或原生扩展。

import crypto from 'node:crypto';

function parseColor(str) {
  if (!str || typeof str !== 'string') return [255, 255, 255, 255];
  const s = str.trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        255,
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        255,
      ];
    }
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (m) {
    const a = m[4] !== undefined ? Math.round(Math.max(0, Math.min(1, parseFloat(m[4]))) * 255) : 255;
    return [Math.round(parseFloat(m[1])), Math.round(parseFloat(m[2])), Math.round(parseFloat(m[3])), a];
  }
  return [255, 255, 255, 255];
}

export function createMockCanvas(width, height) {
  const buf = new Uint8ClampedArray(width * height * 4);
  const stack = [];
  let state = {
    a: 1, b: 0, c: 0, d: 1, e: 0, f: 0,
    fillStyle: '#ffffff',
    strokeStyle: '#ffffff',
    lineWidth: 1,
    globalAlpha: 1,
    font: '24px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  let pathPoints = [];
  let subPaths = [];

  function tx(x, y) {
    return [state.a * x + state.c * y + state.e, state.b * x + state.d * y + state.f];
  }

  function blendPixel(x, y, rgba) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return;
    const alpha = (rgba[3] / 255) * state.globalAlpha;
    if (alpha <= 0) return;
    const idx = (iy * width + ix) * 4;
    const inv = 1 - alpha;
    buf[idx] = Math.round(rgba[0] * alpha + buf[idx] * inv);
    buf[idx + 1] = Math.round(rgba[1] * alpha + buf[idx + 1] * inv);
    buf[idx + 2] = Math.round(rgba[2] * alpha + buf[idx + 2] * inv);
    buf[idx + 3] = Math.min(255, Math.round(255 * (alpha + (buf[idx + 3] / 255) * inv)));
  }

  function drawDisc(cx, cy, r, rgba) {
    const rr = Math.max(0.8, r);
    const minX = Math.max(0, Math.floor(cx - rr));
    const maxX = Math.min(width - 1, Math.ceil(cx + rr));
    const minY = Math.max(0, Math.floor(cy - rr));
    const maxY = Math.min(height - 1, Math.ceil(cy + rr));
    const r2 = rr * rr;
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) blendPixel(x, y, rgba);
      }
    }
  }

  function drawLine(x0, y0, x1, y1, lw, rgba) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist));
    const rad = Math.max(0.6, lw * 0.5);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      if (rad <= 1.0) blendPixel(x, y, rgba);
      else drawDisc(x, y, rad, rgba);
    }
  }

  function fillPolygon(pts, rgba) {
    if (pts.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][1] < minY) minY = pts[i][1];
      if (pts[i][1] > maxY) maxY = pts[i][1];
    }
    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(height - 1, Math.ceil(maxY));
    for (let y = yStart; y <= yEnd; y++) {
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y)) {
          xs.push(xj + ((y - yj) / (yi - yj)) * (xi - xj));
        }
      }
      xs.sort((u, v) => u - v);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const xStart = Math.max(0, Math.floor(xs[k]));
        const xEnd = Math.min(width - 1, Math.ceil(xs[k + 1]));
        for (let x = xStart; x <= xEnd; x++) blendPixel(x, y, rgba);
      }
    }
  }

  function commitSubPath() {
    if (pathPoints.length) {
      subPaths.push(pathPoints);
      pathPoints = [];
    }
  }

  const ctx = {
    get fillStyle() { return state.fillStyle; },
    set fillStyle(v) { state.fillStyle = v; },
    get strokeStyle() { return state.strokeStyle; },
    set strokeStyle(v) { state.strokeStyle = v; },
    get lineWidth() { return state.lineWidth; },
    set lineWidth(v) { state.lineWidth = v; },
    get globalAlpha() { return state.globalAlpha; },
    set globalAlpha(v) { state.globalAlpha = v; },
    get font() { return state.font; },
    set font(v) { state.font = v; },
    get textAlign() { return state.textAlign; },
    set textAlign(v) { state.textAlign = v; },
    get textBaseline() { return state.textBaseline; },
    set textBaseline(v) { state.textBaseline = v; },
    lineCap: 'butt',
    lineJoin: 'miter',

    save() {
      stack.push({ ...state });
    },
    restore() {
      if (stack.length) state = stack.pop();
    },
    setTransform(a, b, c, d, e, f) {
      state.a = a; state.b = b; state.c = c; state.d = d; state.e = e; state.f = f;
    },
    translate(txVal, tyVal) {
      state.e += state.a * txVal + state.c * tyVal;
      state.f += state.b * txVal + state.d * tyVal;
    },
    scale(sx, sy) {
      state.a *= sx;
      state.b *= sx;
      state.c *= sy;
      state.d *= sy;
    },
    rotate(rad) {
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const na = state.a * cos + state.c * sin;
      const nb = state.b * cos + state.d * sin;
      const nc = state.c * cos - state.a * sin;
      const nd = state.d * cos - state.b * sin;
      state.a = na; state.b = nb; state.c = nc; state.d = nd;
    },
    fillRect(x, y, w, h) {
      const rgba = parseColor(state.fillStyle);
      const [x0, y0] = tx(x, y);
      const [x1, y1] = tx(x + w, y + h);
      const minX = Math.max(0, Math.floor(Math.min(x0, x1)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1)));
      const minY = Math.max(0, Math.floor(Math.min(y0, y1)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1)));
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          blendPixel(px, py, rgba);
        }
      }
    },
    beginPath() {
      pathPoints = [];
      subPaths = [];
    },
    moveTo(x, y) {
      commitSubPath();
      pathPoints = [tx(x, y)];
    },
    lineTo(x, y) {
      pathPoints.push(tx(x, y));
    },
    arcTo(x1, y1, x2, y2) {
      pathPoints.push(tx(x1, y1));
      pathPoints.push(tx(x2, y2));
    },
    quadraticCurveTo(cpx, cpy, x, y) {
      const prev = pathPoints.length ? pathPoints[pathPoints.length - 1] : tx(cpx, cpy);
      const cp = tx(cpx, cpy);
      const end = tx(x, y);
      for (let i = 1; i <= 4; i++) {
        const t = i / 4;
        const mt = 1 - t;
        pathPoints.push([
          mt * mt * prev[0] + 2 * mt * t * cp[0] + t * t * end[0],
          mt * mt * prev[1] + 2 * mt * t * cp[1] + t * t * end[1],
        ]);
      }
    },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
      const prev = pathPoints.length ? pathPoints[pathPoints.length - 1] : tx(cp1x, cp1y);
      const p1 = tx(cp1x, cp1y);
      const p2 = tx(cp2x, cp2y);
      const p3 = tx(x, y);
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const mt = 1 - t;
        pathPoints.push([
          mt * mt * mt * prev[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
          mt * mt * mt * prev[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
        ]);
      }
    },
    arc(cx, cy, r, startAngle, endAngle) {
      commitSubPath();
      const segs = 12;
      for (let i = 0; i <= segs; i++) {
        const ang = startAngle + ((endAngle - startAngle) * i) / segs;
        pathPoints.push(tx(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r));
      }
    },
    ellipse(cx, cy, rx, ry, rot, startAngle, endAngle) {
      commitSubPath();
      const segs = 14;
      for (let i = 0; i <= segs; i++) {
        const ang = startAngle + ((endAngle - startAngle) * i) / segs;
        pathPoints.push(tx(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry));
      }
    },
    closePath() {
      if (pathPoints.length > 1) pathPoints.push(pathPoints[0]);
      commitSubPath();
    },
    fill() {
      commitSubPath();
      const rgba = parseColor(state.fillStyle);
      for (let i = 0; i < subPaths.length; i++) {
        fillPolygon(subPaths[i], rgba);
      }
    },
    stroke() {
      commitSubPath();
      const rgba = parseColor(state.strokeStyle);
      const lw = Math.max(1, state.lineWidth * Math.abs(state.a));
      for (let s = 0; s < subPaths.length; s++) {
        const pts = subPaths[s];
        for (let i = 1; i < pts.length; i++) {
          drawLine(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], lw, rgba);
        }
      }
    },
    // 将每个字符按确定性点阵印记渲染到像素缓冲，使文案、字族与旋转变化均真实体现在像素哈希中
    fillText(str, x, y) {
      const text = String(str);
      if (!text.length) return;
      const rgba = parseColor(state.fillStyle);
      const [px, py] = tx(x, y);
      const scaleMag = Math.max(0.25, Math.hypot(state.a, state.b));
      const step = Math.max(2, Math.round(4 * scaleMag));
      let fontSalt = 0;
      const fStr = String(state.font || '');
      for (let i = 0; i < fStr.length; i++) {
        fontSalt = ((fontSalt * 31) + fStr.charCodeAt(i)) & 0xfff;
      }
      const totalW = text.length * step;
      const startX = state.textAlign === 'center' ? px - totalW / 2 : px;
      for (let i = 0; i < text.length; i++) {
        const code = (text.charCodeAt(i) ^ fontSalt) >>> 0;
        const gx = startX + i * step;
        for (let bit = 0; bit < 6; bit++) {
          if (((code >> (bit * 2)) & 3) !== 0) {
            blendPixel(gx + (bit % 2), py + Math.floor(bit / 2) - 1, rgba);
          }
        }
      }
    },
    measureText(str) {
      const m = String(state.font || '').match(/(\d+(?:\.\d+)?)px/);
      const fs = m ? parseFloat(m[1]) : 24;
      let w = 0;
      for (const ch of Array.from(String(str || ''))) {
        w += /[\u4e00-\u9fff\u3400-\u4dbf\uff00-\uffef\u3000-\u303f]/.test(ch)
          ? fs * 1.0
          : /\s/.test(ch)
            ? fs * 0.34
            : fs * 0.56;
      }
      return { width: w };
    },
    getImageData(sx, sy, sw, sh) {
      const out = new Uint8ClampedArray(sw * sh * 4);
      for (let y = 0; y < sh; y++) {
        const srcY = sy + y;
        if (srcY < 0 || srcY >= height) continue;
        for (let x = 0; x < sw; x++) {
          const srcX = sx + x;
          if (srcX < 0 || srcX >= width) continue;
          const si = (srcY * width + srcX) * 4;
          const di = (y * sw + x) * 4;
          out[di] = buf[si];
          out[di + 1] = buf[si + 1];
          out[di + 2] = buf[si + 2];
          out[di + 3] = buf[si + 3];
        }
      }
      return { width: sw, height: sh, data: out };
    },
  };

  const canvasObj = {
    width,
    height,
    data: buf,
    getContext() {
      return ctx;
    },
    getPixelHash() {
      return crypto.createHash('sha256').update(buf).digest('hex');
    },
    getStats() {
      let nonBlack = 0;
      const colorSet = new Set();
      const total = width * height;
      for (let i = 0; i < buf.length; i += 4) {
        const r = buf[i];
        const g = buf[i + 1];
        const b = buf[i + 2];
        const a = buf[i + 3];
        if (a > 0 && (r > 12 || g > 12 || b > 12)) nonBlack++;
        colorSet.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      }
      return {
        nonEmptyRatio: nonBlack / total,
        uniqueQuantizedColors: colorSet.size,
      };
    },
  };
  ctx.canvas = canvasObj;
  return canvasObj;
}
