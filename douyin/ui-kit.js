// Canvas 2D 共用绘制与安全区布局几何工具（无外链、无 DOM 依赖）

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function inside(p, rect) {
  return Boolean(
    p && rect &&
    p.x >= rect.x && p.x <= rect.x + rect.w &&
    p.y >= rect.y && p.y <= rect.y + rect.h
  );
}

export function rectsOverlap(a, b) {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}

export function rectInsideBox(rect, box) {
  const eps = 0.5;
  return (
    rect.x >= box.left - eps &&
    rect.y >= box.top - eps &&
    rect.x + rect.w <= box.right + eps &&
    rect.y + rect.h <= box.bottom + eps
  );
}

export function drawStar4(ctx, cx, cy, size, color, alpha) {
  const s = size;
  const inner = s * 0.22;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.quadraticCurveTo(cx + inner, cy - inner, cx + s, cy);
  ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + s);
  ctx.quadraticCurveTo(cx - inner, cy + inner, cx - s, cy);
  ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHeartPath(ctx, cx, cy, size) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.72);
  ctx.bezierCurveTo(cx - s * 1.15, cy + s * 0.05, cx - s * 1.1, cy - s * 0.85, cx, cy - s * 0.26);
  ctx.bezierCurveTo(cx + s * 1.1, cy - s * 0.85, cx + s * 1.15, cy + s * 0.05, cx, cy + s * 0.72);
  ctx.closePath();
}

export function drawStar5Path(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function drawPillButton(ctx, font, rect, label, opts) {
  const options = opts || {};
  const radius = options.radius !== undefined ? options.radius : Math.min(26, rect.h / 2);
  const pad = options.pressed ? 3 : 0;
  const x = rect.x + pad;
  const y = rect.y + pad;
  const w = rect.w - pad * 2;
  const h = rect.h - pad * 2;

  ctx.save();
  if (options.glowColor) {
    ctx.fillStyle = options.glowColor;
    roundRect(ctx, x - 4, y - 4, w + 8, h + 8, radius + 4);
    ctx.fill();
  }
  ctx.fillStyle = options.fill || 'rgba(255,255,255,0.12)';
  roundRect(ctx, x, y, w, h, radius);
  ctx.fill();

  if (options.stroke) {
    ctx.strokeStyle = options.stroke;
    ctx.lineWidth = options.lineWidth || 2.5;
    roundRect(ctx, x, y, w, h, radius);
    ctx.stroke();
  }

  ctx.fillStyle = options.textColor || '#ffffff';
  const fontSize = options.fontSize || 34;
  ctx.font = (options.bold ? '600 ' : '') + fontSize + 'px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2, w - 24);
  ctx.restore();
}

export function drawMultilineText(ctx, font, lines, cx, cy, lineHeight, fontSize, color, maxWidth) {
  ctx.save();
  ctx.fillStyle = color || '#ffffff';
  ctx.font = fontSize + 'px ' + font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const totalH = (lines.length - 1) * lineHeight;
  const startY = cy - totalH / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], cx, startY + i * lineHeight, maxWidth);
  }
  ctx.restore();
}

export function splitGreetingLines(text, maxCharsPerLine) {
  const limit = maxCharsPerLine || 13;
  if (text.length <= limit) return [text];
  // 优先按中文逗号断行
  const commaIdx = text.indexOf('，');
  if (commaIdx > 0 && commaIdx < text.length - 1) {
    const first = text.slice(0, commaIdx + 1);
    const second = text.slice(commaIdx + 1);
    if (first.length <= limit + 2 && second.length <= limit + 2) {
      return [first, second];
    }
  }
  const mid = Math.ceil(text.length / 2);
  return [text.slice(0, mid), text.slice(mid)];
}
