// 网页 DOM + SVG 原动画帧和姓名透明层，由 scripts/envelope-assets.mjs 导出。
import { PALETTES, NAMES, HANDWRITE_FONTS } from './card-data.js';

import { getFontStack } from './shared/fonts.js';

const images = new Map();
export function envelopeSheet(id) {
  if (!images.has(id)) {
    const image = new Image();
    image.onerror = () => console.warn('Missing envelope asset', id);
    image.src = 'envelopes/' + id + '.png';
    // 仅保留当前主题图集和姓名层，避免连续换色时常驻全部位图。
    if (id !== 'names') {
      for (const key of images.keys()) if (key !== 'names') images.delete(key);
    }
    images.set(id, image);
  }
  return images.get(id);
}

export function envelopeAssets(selection) {
  const { palette } = selection;
  const distance = p => p.foliageMid.reduce((sum, c, i) => sum + (c - palette.foliageMid[i]) ** 2, 0);
  const match = PALETTES.find(p => p.id === palette.id) ||
    PALETTES.reduce((a, b) => distance(a) <= distance(b) ? a : b);
  return [envelopeSheet(match.id), envelopeSheet('names')];
}

export function showEnvelope(ctx, rect, selection, elapsed = 0, pressed = false) {
  const [sheet, names] = envelopeAssets(selection);
  if (!sheet.width) return;
  const frame = Math.min(8, Math.floor(elapsed / 0.08));
  const scale = Math.min(rect.w / 326, rect.h / 242) * (pressed ? 0.985 : 1);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (0.96 - elapsed) / 0.42));
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(scale, scale);
  ctx.drawImage(sheet, frame % 3 * 422, Math.floor(frame / 3) * 418, 422, 418, -211, -249, 422, 418);
  const col = HANDWRITE_FONTS.indexOf(selection.font);
  const row = NAMES.indexOf(selection.name);
  if (col === -1 || row === -1 || !names.width) {
    ctx.font = '27px ' + getFontStack(selection.font.id);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff8fc';
    ctx.fillText(selection.name.label, 0, 87, 170);
  } else {
    ctx.drawImage(names, col * 422, row * 64, 422, 64, -211, 55, 422, 64);
  }
  ctx.restore();
}
