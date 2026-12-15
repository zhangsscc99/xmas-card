// 详情三态共用 CSS 像素区域。只在输入边界与宿主的 2 倍设计单位互转。
import {
  NAME_CHARS,
  NAMES,
  SEPARATOR,
  BLESSING_GROUPS,
  GREETING_PAGE_SIZE,
  CARD_FONTS,
  cardState,
  getGreetingsByGroup,
} from './card-data.js';

export function detailArea(box) {
  const left = Math.ceil(box.left / 2),
    y = Math.ceil(box.top / 2);
  const width = Math.floor(box.right / 2) - left,
    h = Math.floor(box.bottom / 2) - y;
  // 与 shared/card-layout 的宽屏舞台一致。
  const w = width / h > 0.65 ? Math.round(h * 0.54) : width;
  return { x: left + Math.round((width - w) / 2), y, w, h };
}

export function computeDetailLayout(box, phase, opts = {}) {
  const area = detailArea(box);
  const controls = [],
    hitRects = [];
  const { w, h } = area;
  const cx = w / 2;
  function control(id, x, y, w, h, value) {
    const item = { id, x, y, w, h, value };
    controls.push(item);
    return item;
  }
  let contentHeight = h;
  const sections = {};
  const result = { area, controls, hitRects, sections, cx };
  if (phase !== 'select') {
    const pad = Math.min(16, w * 0.04);
    const btnW = Math.min(104, cx - pad - 2);
    if (phase === 'tree') {
      const cleanMode = Boolean(opts.cleanMode);
      result.cleanMode = cleanMode;
      const hintY = h - 42;
      result.cleanHint = {
        text: '截屏保存到相册 · 右上角可分享给好友',
        x: pad,
        y: hintY - 12,
        w: w - pad * 2,
        h: 24,
        cx,
        cy: hintY,
      };
      if (!cleanMode) {
        result.editBtn = control('edit', pad, 12, btnW, 44);
        result.closeEnvBtn = control('close', w - pad - btnW, 12, btnW, 44);
        const saveW = Math.min(200, w - pad * 2);
        const saveH = 46;
        result.saveBtn = control('save', cx - saveW / 2, h - 98, saveW, saveH);
        const shareY = h - 24;
        result.shareHint = {
          text: '右上角 ··· 可把作品分享给好友',
          x: pad,
          y: shareY - 11,
          w: w - pad * 2,
          h: 22,
          cx,
          cy: shareY,
        };
      }
    } else {
      result.editBtn = control('edit', pad, 12, btnW, 44);
      const ew = Math.min(326, w - Math.min(44, w * 0.12), ((h - 195) * 326) / 242);
      const eh = (ew * 242) / 326;
      result.envelope = control('open', cx - ew / 2, h / 2 + 22 - eh / 2, ew, eh);
    }
  } else {
    const pad = Math.min(16, Math.max(6, (w - 310) / 5));
    const panel = Math.min(w - 2 * pad, 420);
    const width = panel - 2 * Math.min(19, Math.max(7, (w - 285) / 4));
    const x = cx - width / 2;
    let y = 18;
    const row = (id, height = 46) => control(id, x, y, width, height);
    function grid(id, items, cols, height = 46, gap = 8) {
      const count = Math.max(1, Math.min(cols, Math.floor((width + gap) / (44 + gap))));
      const cell = (width - (count - 1) * gap) / count;
      items.forEach((item, i) =>
        control(
          id,
          x + (i % count) * (cell + gap),
          y + Math.floor(i / count) * (height + gap),
          cell,
          height,
          item,
        ),
      );
      y += Math.ceil(items.length / count) * (height + gap);
    }
    function section(id, start) {
      sections[id] = { x, y: start, w: width, h: y - start };
    }
    sections.header = { x: cx - panel / 2, y, w: panel, h: 197.625 };
    y += sections.header.h + 18;
    result.panel = { x: cx - panel / 2, y, w: panel };
    y += 21;
    let start = y;
    y += 32;
    row('name', 47.1875);
    y += 47.1875;
    y += 6;
    const railH = 44;
    const chipGap = 4;
    const groupGap = 12;
    const chips = [];
    const dividers = [];
    let cursorX = 0;
    for (let i = 0; i < NAMES.length; i++) {
      const entry = NAMES[i];
      if (i > 0) {
        if (entry.group !== NAMES[i - 1].group) {
          dividers.push({
            x: cursorX + groupGap / 2,
            y: y + 13,
            h: 14,
            beforeGroup: entry.group,
          });
          cursorX += groupGap;
        } else {
          cursorX += chipGap;
        }
      }
      const charCount = Array.from(entry.label).length;
      const chipW = entry.id === 'ta' ? 32 : charCount >= 3 ? 43 : 33;
      chips.push({
        index: i,
        id: entry.id,
        label: entry.label,
        group: entry.group,
        x: cursorX,
        y: y + 3,
        w: chipW,
        h: 34,
      });
      cursorX += chipW;
    }
    const contentW = cursorX;
    const maxChipScroll = Math.max(0, contentW - width);
    const chipScroll = Math.min(maxChipScroll, Math.max(0, opts.chipScroll || 0));
    const rail = control('titleRail', x, y, width, railH);
    result.titleRail = {
      x,
      y,
      w: width,
      h: railH,
      scroll: chipScroll,
      maxScroll: maxChipScroll,
      contentW,
      chips: chips.map((c) => {
        const screenX = x + c.x - chipScroll;
        const visLeft = Math.max(x, screenX);
        const visRight = Math.min(x + width, screenX + c.w);
        return {
          ...c,
          screenX,
          visibleW: Math.max(0, visRight - visLeft),
          visible: visRight > visLeft + 2,
          fullyVisible: screenX >= x - 0.5 && screenX + c.w <= x + width + 0.5,
        };
      }),
      dividers,
      control: rail,
    };
    y += railH;
    if (opts.nameOpen) {
      y += 6;
      grid('letter', [...NAME_CHARS, SEPARATOR], 6, 44, 5);
      grid('nameAction', ['删一字', '清空', '完成'], 3, 44, 5);
      y -= 5;
    }
    section('name', start);

    start = y += 16;
    y += 32;
    grid('palette', [0, 1, 2, 3, 4, 'random'], 3);
    result.customColorBtn = row('custom');
    y += 46;
    result.sliders = null;
    if (opts.customColorOpen) {
      y += 44;
      row('cyan', 44);
      y += 52;
      result.sliders = ['H', 'S', 'L'].map((channel) => {
        const slider = control('slider', x, y, width, 56, channel);
        slider.track = { x: x + 10, y: y + 33, w: width - 20, h: 10 };
        y += 56;
        return slider;
      });
    }
    section('palette', start);

    start = y += 16;
    y += 32;
    grid(
      'font',
      CARD_FONTS.map((_, i) => i),
      3,
      48,
    );
    row('randomFont', 44);
    y += 52;
    result.preview = { x, y, w: width, h: 44 };
    y += 44;
    section('font', start);

    start = y += 16;
    control('inspire', x + width - 66, y, 66, 44);
    y += 52;
    row('blessing', 74);
    y += 74;
    if (opts.blessingOpen) {
      const group = opts.greetingGroup || cardState.greetingGroup;
      const offset = (opts.greetingPage ?? cardState.greetingPage) * GREETING_PAGE_SIZE;
      y += 8;
      grid(
        'group',
        BLESSING_GROUPS.map((g) => g.id),
        5,
        44,
        4,
      );
      grid(
        'wish',
        getGreetingsByGroup(group)
          .slice(offset, offset + GREETING_PAGE_SIZE)
          .map((item) => item.globalIndex),
        1,
        44,
        4,
      );
      grid('pager', ['上一页', '收起', '下一页'], 3, 44, 4);
      y -= 4;
    }
    section('blessing', start);
    y += 18;
    result.generateBtn = row('generate', 52);
    sections.generate = result.generateBtn;
    result.panel.h = y + 52 + 21 - result.panel.y;
    contentHeight = result.panel.y + result.panel.h + 28;
  }
  result.maxScroll = Math.max(0, contentHeight - h);
  result.scroll = Math.min(result.maxScroll, Math.max(0, opts.scroll || 0));
  for (const item of controls) {
    const top = Math.max(0, item.y - result.scroll);
    const bottom = Math.min(h, item.y + item.h - result.scroll);
    if (bottom - top < 44) continue;
    hitRects.push({
      id: item.id,
      item,
      rect: {
        x: 2 * (area.x + item.x),
        y: 2 * (area.y + top),
        w: item.w * 2,
        h: (bottom - top) * 2,
      },
    });
  }
  return result;
}

export function findTitleChipAt(titleRail, areaX) {
  if (!titleRail) return null;
  if (areaX < titleRail.x || areaX > titleRail.x + titleRail.w) return null;
  const localX = areaX - titleRail.x + titleRail.scroll;
  for (const chip of titleRail.chips) {
    if (localX >= chip.x && localX <= chip.x + chip.w) return chip;
  }
  for (const chip of titleRail.chips) {
    if (localX >= chip.x - 2 && localX <= chip.x + chip.w + 2) return chip;
  }
  return null;
}
