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

// Feed 与详情页共用的物理中轴居中规则：
// 绝不向安全区较宽一侧偏移中轴，而是以 canvasWidth / 2 为固定对称轴，
// 通过对称留边/缩宽避让左右不对称的宿主安全区与右侧互动控件。
export function centerSafeBox(box, canvasWidth) {
  const fullW = Number.isFinite(canvasWidth) && canvasWidth > 0
    ? canvasWidth
    : Number.isFinite(box?.canvasWidth) && box.canvasWidth > 0
      ? box.canvasWidth
      : null;

  if (fullW) {
    const screenCx = fullW / 2;
    const halfW = Math.min(screenCx - box.left, box.right - screenCx);
    if (halfW > 0) {
      const left = screenCx - halfW;
      const right = screenCx + halfW;
      return {
        left,
        top: box.top,
        right,
        bottom: box.bottom,
        width: right - left,
        height: box.bottom - box.top,
        cx: screenCx,
        canvasWidth: fullW,
      };
    }
  }

  const cx = (box.left + box.right) / 2;
  return {
    left: box.left,
    top: box.top,
    right: box.right,
    bottom: box.bottom,
    width: box.right - box.left,
    height: box.bottom - box.top,
    cx,
    canvasWidth: fullW || box.right - box.left,
  };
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
