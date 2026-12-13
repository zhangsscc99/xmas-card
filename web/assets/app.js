/**
 * Main application controller for H5 Random Christmas Tree Card.
 * Manages the 3-state flow (compose -> envelope -> tree), URL persistence,
 * smooth envelope-open choreography, deterministic Canvas 2D rendering,
 * 1080x1920 PNG poster download, and link sharing.
 */

import { AmbientSky } from './ambient-fx.js';
import {
  DEFAULT_FONT_ID,
  FONTS,
  ensureFontLoaded,
  getBlessingFontStack,
  getEnglishHandwritePartner,
  getFontById,
  getFontStack,
  isEnglishText,
} from './fonts.js';
import {
  DEFAULT_BLESSINGS,
  DEFAULT_CUSTOM_HEX,
  DEFAULT_PALETTE_ID,
  PALETTES,
  getPaletteById,
  hexToRgb,
  hslToRgb,
  makeCustomPaletteId,
  normalizeCustomHex,
  parseCustomPaletteId,
  rgbToHex,
  rgbToHsl,
} from './palettes.js';
import { buildTreeModel, exportPosterPngBlob, renderTreeCanvas } from './tree-renderer.js';
import {
  MAX_BLESSING_LEN,
  MAX_NAME_LEN,
  buildCardPayload,
  buildShareUrl,
  encodeCardToSearch,
  parseCardFromSearch,
} from './url-state.js';
import {
  COLUMN_ORDERS,
  DEFAULT_COLUMN_ORDER,
  normalizeColumnOrder,
  renderVerticalTextToDom,
} from './vertical-layout.js';

const DRAFT_KEY = 'xmas-card-compose-draft-v1';

// DOM Elements
const body = document.body;
const viewCompose = document.getElementById('view-compose');
const viewEnvelope = document.getElementById('view-envelope');
const viewTree = document.getElementById('view-tree');

const composeForm = document.getElementById('compose-form');
const inputName = document.getElementById('input-name');
const inputBlessing = document.getElementById('input-blessing');
const nameCount = document.getElementById('name-count');
const blessingCount = document.getElementById('blessing-count');
const nameError = document.getElementById('name-error');
const blessingHint = document.getElementById('blessing-hint');
const paletteGrid = document.getElementById('palette-grid');
const paletteCaption = document.getElementById('palette-caption');
const btnCustomColor = document.getElementById('btn-custom-color');
const customColorPanel = document.getElementById('custom-color-panel');
const customToggleHex = document.getElementById('custom-toggle-hex');
const customHexValue = document.getElementById('custom-hex-value');
const customRgbValue = document.getElementById('custom-rgb-value');
const derivedDotBg = document.getElementById('derived-dot-bg');
const derivedDotDeep = document.getElementById('derived-dot-deep');
const derivedDotMid = document.getElementById('derived-dot-mid');
const derivedDotAccent = document.getElementById('derived-dot-accent');
const derivedDotText = document.getElementById('derived-dot-text');
const sliderHue = document.getElementById('slider-hue');
const sliderSat = document.getElementById('slider-sat');
const sliderLight = document.getElementById('slider-light');
const valHue = document.getElementById('val-hue');
const valSat = document.getElementById('val-sat');
const valLight = document.getElementById('val-light');
const fontGrid = document.getElementById('font-grid');
const fontCaption = document.getElementById('font-caption');
const fontPreviewText = document.getElementById('font-preview-text');
const orderGrid = document.getElementById('order-grid');
const orderCaption = document.getElementById('order-caption');
const btnInspire = document.getElementById('btn-inspire');

const envelopeCard = document.getElementById('envelope-card');
const envelopeRecipient = document.getElementById('envelope-recipient');
const btnEnvEdit = document.getElementById('btn-env-edit');
const btnEnvShare = document.getElementById('btn-env-share');

const treeCanvas = document.getElementById('tree-canvas');
const treeVerticalText = document.getElementById('tree-vertical-text');
const treeMeta = document.getElementById('tree-meta');
const btnTreeRemake = document.getElementById('btn-tree-remake');
const btnTreeEnvelope = document.getElementById('btn-tree-envelope');
const btnSavePng = document.getElementById('btn-save-png');
const btnPreviewSave = document.getElementById('btn-preview-save');
const btnShareLink = document.getElementById('btn-share-link');

const shareModal = document.getElementById('share-modal');
const shareModalBackdrop = document.getElementById('share-modal-backdrop');
const shareUrlInput = document.getElementById('share-url-input');
const btnShareClose = document.getElementById('btn-share-close');
const btnCopyUrl = document.getElementById('btn-copy-url');
const btnNativeShare = document.getElementById('btn-native-share');

const savePreviewModal = document.getElementById('save-preview-modal');
const savePreviewBackdrop = document.getElementById('save-preview-backdrop');
const savePreviewImg = document.getElementById('save-preview-img');
const btnSavePreviewClose = document.getElementById('btn-save-preview-close');

const toastEl = document.getElementById('toast');
const ambientCanvas = document.getElementById('ambient-canvas');

// App State
const sky = new AmbientSky(ambientCanvas);
let selectedPaletteChoice = DEFAULT_PALETTE_ID;
let isCustomPanelOpen = false;
let customHsl = (() => {
  const rgb = hexToRgb(DEFAULT_CUSTOM_HEX) || [255, 107, 157];
  return rgbToHsl(rgb[0], rgb[1], rgb[2]);
})();
let customHex = DEFAULT_CUSTOM_HEX;
let selectedFontChoice = DEFAULT_FONT_ID;
let selectedOrderChoice = DEFAULT_COLUMN_ORDER;
let currentCard = null;
let currentModel = null;
let inspireIdx = 0;
let openingTimers = [];
let revealRafId = 0;
let toastTimer = 0;
let fontApplySeq = 0;
let activeFontPromise = Promise.resolve();
let saveActionInFlight = false;
let saveOpSeq = 0;
let cachedPoster = null;

// Timeout guard for navigator.share(): keeps click -> export -> share-race -> preview
// strictly within 2.5s when share() hangs (e.g. headless Chrome or silent WebViews).
const SHARE_TIMEOUT_MS = 1500;
const SAVE_BTN_DEFAULT_TEXT = '保存贺卡图';
const PREVIEW_BTN_DEFAULT_TEXT = '预览 / 长按保存';

function applyThemeCss(paletteId) {
  const p = getPaletteById(paletteId);
  const root = document.documentElement.style;
  root.setProperty('--bg-top', p.bgTop);
  root.setProperty('--bg-mid', p.bgMid);
  root.setProperty('--bg-bottom', p.bgBottom);
  root.setProperty('--accent', p.uiAccent);
  root.setProperty('--accent-soft', p.uiAccentSoft);
  root.setProperty('--accent-glow', p.swatchGlow);
  root.setProperty('--seal-bg', p.sealBg);
  root.setProperty('--seal-rim', p.sealRim);
  root.setProperty('--env-bg-1', p.envBg1 || '#1e1129');
  root.setProperty('--env-bg-2', p.envBg2 || '#100818');
  root.setProperty('--env-flap-1', p.envFlap1 || '#2d183e');
  root.setProperty('--env-flap-2', p.envFlap2 || '#180d24');
  root.setProperty('--ribbon-main', p.ribbonMain || p.sealBg);
  root.setProperty('--ribbon-light', p.ribbonLight || p.sealRim);
  root.setProperty('--ribbon-deep', p.ribbonDeep || p.giftDark);
  root.setProperty('--ribbon-sheen', p.ribbonSheen || '#fff6fb');
  root.setProperty('--card-text-main', p.textMain || '#ffffff');
  root.setProperty('--card-text-blessing', p.textBlessing || '#fff9fc');
  root.setProperty('--card-prefix', p.accent || p.uiAccent);
  body.dataset.palette = p.id;
  sky.setPalette(p.id);
}

function applyCardFont(fontId, blessingText = '') {
  const font = getFontById(fontId);
  const includeEnPartner = isEnglishText(blessingText);
  const seq = ++fontApplySeq;
  body.dataset.font = font.id;
  body.dataset.fontReady = 'false';

  const loadPromise = ensureFontLoaded(font.id, { includeEnPartner })
    .then(() => {
      if (seq === fontApplySeq) {
        document.documentElement.style.setProperty('--font-card', getFontStack(font.id));
        body.dataset.fontReady = 'true';
        updateFontPreviewText();
      }
      return font;
    })
    .catch(() => {
      if (seq === fontApplySeq) {
        document.documentElement.style.setProperty('--font-card', getFontStack(font.id));
        body.dataset.fontReady = 'error';
      }
      return font;
    });

  activeFontPromise = loadPromise;
  return loadPromise;
}

function updateFontPreviewText() {
  if (!fontPreviewText) return;
  const previewName = inputName.value.trim() || '林晚';
  const previewBlessing = inputBlessing.value.trim() || DEFAULT_BLESSINGS[0];
  const previewFontId = selectedFontChoice === 'random' ? DEFAULT_FONT_ID : selectedFontChoice;
  fontPreviewText.textContent = `To ${previewName} · ${previewBlessing}`;
  if (isEnglishText(previewBlessing)) {
    fontPreviewText.style.fontFamily = getBlessingFontStack(previewFontId, previewBlessing);
  } else {
    fontPreviewText.style.removeProperty('font-family');
  }
}

function showToast(message, durationMs = 2600) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, durationMs);
}

function clearPendingTransitions() {
  for (const id of openingTimers) clearTimeout(id);
  openingTimers = [];
  if (revealRafId) {
    cancelAnimationFrame(revealRafId);
    revealRafId = 0;
  }
}

function updateCharCounts() {
  const nLen = Array.from(inputName.value).length;
  const bLen = Array.from(inputBlessing.value).length;
  nameCount.textContent = `${nLen}/${MAX_NAME_LEN}`;
  blessingCount.textContent = `${bLen}/${MAX_BLESSING_LEN}`;
  blessingCount.classList.toggle('is-limit', bLen >= MAX_BLESSING_LEN);
}

function showBlessingLimitHint() {
  if (!blessingHint) return;
  blessingHint.textContent = `祝福语上限 ${MAX_BLESSING_LEN} 字，超长部分已自动截断以避让圣诞树`;
  blessingHint.hidden = false;
}

function hideBlessingLimitHint() {
  if (!blessingHint) return;
  blessingHint.hidden = true;
}

function enforceBlessingInputLimit({ showHintOnTrim = true } = {}) {
  const normalized = inputBlessing.value.replace(/[\r\n\t]+/g, ' ');
  const chars = Array.from(normalized);
  if (chars.length > MAX_BLESSING_LEN) {
    inputBlessing.value = chars.slice(0, MAX_BLESSING_LEN).join('');
    if (showHintOnTrim) {
      showBlessingLimitHint();
    }
    return true;
  }
  if (normalized !== inputBlessing.value) {
    inputBlessing.value = normalized;
  }
  if (chars.length < MAX_BLESSING_LEN) {
    hideBlessingLimitHint();
  }
  return false;
}

function saveDraftSafe() {
  // Draft only (never used for restoring shared links)
  try {
    localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        name: inputName.value,
        blessing: inputBlessing.value,
        paletteChoice: selectedPaletteChoice,
        customHex,
        fontChoice: selectedFontChoice,
        orderChoice: selectedOrderChoice,
      })
    );
  } catch {
    // Ignore storage errors in private mode
  }
}

function loadDraftSafe() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed.name === 'string') {
      inputName.value = Array.from(parsed.name).slice(0, MAX_NAME_LEN).join('');
    }
    if (typeof parsed.blessing === 'string') {
      inputBlessing.value = Array.from(parsed.blessing).slice(0, MAX_BLESSING_LEN).join('');
    }
    if (typeof parsed.customHex === 'string') {
      setCustomColorFromHex(parsed.customHex, { applyTheme: false });
    }
    if (typeof parsed.paletteChoice === 'string') {
      selectPaletteChoice(parsed.paletteChoice);
    }
    if (typeof parsed.fontChoice === 'string') {
      selectFontChoice(parsed.fontChoice);
    }
    if (typeof parsed.orderChoice === 'string') {
      selectOrderChoice(parsed.orderChoice);
    }
  } catch {
    // Ignore malformed draft
  }
}

function buildPaletteButtons() {
  paletteGrid.innerHTML = '';
  const options = [
    ...PALETTES.map((p) => ({
      id: p.id,
      label: p.name,
      swatch: p.swatch,
      glow: p.swatchGlow,
      isRandom: false,
    })),
    {
      id: 'random',
      label: '随机星光',
      swatch: '#ffffff',
      glow: 'rgba(255, 255, 255, 0.45)',
      isRandom: true,
    },
  ];

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-btn';
    btn.dataset.paletteChoice = opt.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.style.setProperty('--swatch-color', opt.swatch);
    btn.style.setProperty('--swatch-bg', opt.swatch);
    btn.style.setProperty('--swatch-glow', opt.glow);

    const orb = document.createElement('span');
    orb.className = opt.isRandom ? 'palette-orb is-random' : 'palette-orb';
    orb.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = opt.label;

    btn.append(orb, text);
    btn.addEventListener('click', () => {
      selectPaletteChoice(opt.id);
      saveDraftSafe();
    });
    paletteGrid.appendChild(btn);
  }
}

function syncCustomPickerUi({ applyTheme = true } = {}) {
  const rgb = hslToRgb(customHsl.h, customHsl.s, customHsl.l);
  customHex = rgbToHex(rgb[0], rgb[1], rgb[2]);
  const upperHex = customHex.toUpperCase();
  const customId = makeCustomPaletteId(customHex);
  const derived = getPaletteById(customId);

  if (sliderHue) sliderHue.value = String(customHsl.h);
  if (sliderSat) sliderSat.value = String(customHsl.s);
  if (sliderLight) sliderLight.value = String(customHsl.l);
  if (valHue) valHue.textContent = `${customHsl.h}°`;
  if (valSat) valSat.textContent = `${customHsl.s}%`;
  if (valLight) valLight.textContent = `${customHsl.l}%`;
  if (customToggleHex) customToggleHex.textContent = upperHex;
  if (customHexValue) customHexValue.textContent = upperHex;
  if (customRgbValue) customRgbValue.textContent = `RGB(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;

  const satLow = rgbToHex(...hslToRgb(customHsl.h, 0, customHsl.l));
  const satHigh = rgbToHex(...hslToRgb(customHsl.h, 100, customHsl.l));
  const lightMid = rgbToHex(...hslToRgb(customHsl.h, customHsl.s, 50));

  const root = document.documentElement.style;
  root.setProperty('--custom-swatch', customHex);
  root.setProperty('--custom-swatch-glow', derived.swatchGlow);
  root.setProperty('--sat-track-bg', `linear-gradient(90deg, ${satLow} 0%, ${satHigh} 100%)`);
  root.setProperty(
    '--light-track-bg',
    `linear-gradient(90deg, #000000 0%, ${lightMid} 50%, #ffffff 100%)`
  );

  if (derivedDotBg) derivedDotBg.style.background = derived.bgMid;
  if (derivedDotDeep) derivedDotDeep.style.background = rgbToHex(...derived.foliageDeep);
  if (derivedDotMid) derivedDotMid.style.background = rgbToHex(...derived.foliageMid);
  if (derivedDotAccent) derivedDotAccent.style.background = derived.ribbonLight;
  if (derivedDotText) derivedDotText.style.background = derived.textMain;

  if (btnCustomColor) {
    btnCustomColor.style.setProperty('--swatch-color', derived.uiAccent);
    btnCustomColor.style.setProperty('--swatch-glow', derived.swatchGlow);
  }

  if (applyTheme && selectedPaletteChoice === 'custom') {
    paletteCaption.textContent = `定制星色 ${upperHex}`;
    applyThemeCss(customId);
  }
}

function setCustomColorFromHex(rawHex, { applyTheme = true } = {}) {
  const norm = normalizeCustomHex(rawHex);
  if (!norm) return;
  const rgb = hexToRgb(norm);
  customHsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  customHex = norm;
  syncCustomPickerUi({ applyTheme });
}

function getEffectivePaletteChoice() {
  if (selectedPaletteChoice === 'custom') {
    return makeCustomPaletteId(customHex) || DEFAULT_PALETTE_ID;
  }
  return selectedPaletteChoice;
}

function selectPaletteChoice(choice, { openCustomPanel = false } = {}) {
  const parsedCustomHex = parseCustomPaletteId(choice);
  if (parsedCustomHex) {
    setCustomColorFromHex(parsedCustomHex, { applyTheme: false });
    selectedPaletteChoice = 'custom';
  } else {
    const valid =
      choice === 'random' || choice === 'custom' || PALETTES.some((p) => p.id === choice);
    selectedPaletteChoice = valid ? choice : DEFAULT_PALETTE_ID;
  }

  const buttons = paletteGrid.querySelectorAll('.palette-btn');
  for (const btn of buttons) {
    const active = btn.dataset.paletteChoice === selectedPaletteChoice;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  }

  const isCustom = selectedPaletteChoice === 'custom';
  isCustomPanelOpen = isCustom && Boolean(openCustomPanel);
  if (btnCustomColor) {
    btnCustomColor.classList.toggle('is-active', isCustom);
    btnCustomColor.setAttribute('aria-checked', isCustom ? 'true' : 'false');
    btnCustomColor.setAttribute('aria-expanded', isCustomPanelOpen ? 'true' : 'false');
  }
  if (customColorPanel) {
    customColorPanel.hidden = !isCustomPanelOpen;
  }

  if (selectedPaletteChoice === 'random') {
    paletteCaption.textContent = '生成时随机揭晓';
    applyThemeCss(DEFAULT_PALETTE_ID);
  } else if (isCustom) {
    syncCustomPickerUi({ applyTheme: true });
  } else {
    const p = getPaletteById(selectedPaletteChoice);
    paletteCaption.textContent = p.name;
    applyThemeCss(p.id);
  }
}

function buildFontButtons() {
  fontGrid.innerHTML = '';
  const options = [
    ...FONTS.map((f) => ({
      id: f.id,
      name: f.name,
      tag: f.tag,
      isHandwrite: Boolean(f.isHandwrite),
      isRandom: false,
    })),
    {
      id: 'random',
      name: '✦ 随机字体',
      tag: '生成时随机揭晓',
      isHandwrite: false,
      isRandom: true,
    },
  ];

  for (const opt of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opt.isRandom
      ? 'font-btn is-random'
      : opt.isHandwrite
        ? 'font-btn is-handwrite'
        : 'font-btn';
    btn.dataset.fontChoice = opt.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'font-btn-name';
    nameSpan.textContent = opt.name;

    const tagSpan = document.createElement('span');
    tagSpan.className = 'font-btn-tag';
    tagSpan.textContent = opt.tag;

    btn.append(nameSpan, tagSpan);
    btn.addEventListener('click', () => {
      selectFontChoice(opt.id);
      saveDraftSafe();
    });
    fontGrid.appendChild(btn);
  }
}

function selectFontChoice(choice, { loadFont = true } = {}) {
  const valid = choice === 'random' || FONTS.some((f) => f.id === choice);
  selectedFontChoice = valid ? choice : DEFAULT_FONT_ID;

  const buttons = fontGrid.querySelectorAll('.font-btn');
  for (const btn of buttons) {
    const active = btn.dataset.fontChoice === selectedFontChoice;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  }

  if (selectedFontChoice === 'random') {
    fontCaption.textContent = '生成时随机揭晓';
    if (loadFont) {
      applyCardFont(DEFAULT_FONT_ID, inputBlessing.value);
    }
  } else {
    const font = getFontById(selectedFontChoice);
    fontCaption.textContent = `${font.name} · ${font.tag}`;
    if (loadFont) {
      applyCardFont(font.id, inputBlessing.value);
    }
  }
  updateFontPreviewText();
}

function buildOrderButtons() {
  if (!orderGrid) return;
  orderGrid.innerHTML = '';
  const subLabels = {
    rtl: 'To 名靠树 · 祝福向左',
    ltr: 'To 名居左 · 祝福靠树',
  };

  for (const opt of COLUMN_ORDERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'order-btn';
    btn.dataset.orderChoice = opt.id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');

    const nameSpan = document.createElement('span');
    nameSpan.className = 'order-btn-name';
    nameSpan.textContent = opt.name;

    const subSpan = document.createElement('span');
    subSpan.className = 'order-btn-sub';
    subSpan.textContent = subLabels[opt.id] || opt.shortName;

    btn.append(nameSpan, subSpan);
    btn.addEventListener('click', () => {
      selectOrderChoice(opt.id);
      saveDraftSafe();
    });
    orderGrid.appendChild(btn);
  }
}

function selectOrderChoice(choice) {
  selectedOrderChoice = normalizeColumnOrder(choice);
  body.dataset.order = selectedOrderChoice;

  if (orderGrid) {
    const buttons = orderGrid.querySelectorAll('.order-btn');
    for (const btn of buttons) {
      const active = btn.dataset.orderChoice === selectedOrderChoice;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    }
  }

  if (orderCaption) {
    const info = COLUMN_ORDERS.find((o) => o.id === selectedOrderChoice) || COLUMN_ORDERS[0];
    orderCaption.textContent = info.name;
  }
}

function renderCurrentTree(progress = 1) {
  if (!currentModel || !currentCard) return null;
  const layout = renderTreeCanvas(treeCanvas, currentModel, progress);
  renderVerticalTextToDom(treeVerticalText, layout, currentCard);
  return layout;
}

function setViewState(nextState) {
  body.dataset.state = nextState;
  if (nextState !== 'tree') {
    delete body.dataset.treeReady;
  }

  viewCompose.hidden = nextState !== 'compose';
  viewEnvelope.hidden = nextState !== 'envelope' && nextState !== 'opening';
  viewTree.hidden = nextState !== 'tree' && nextState !== 'opening';
}

function enterComposeState({ resetUrl = true, prefillFromCurrent = false } = {}) {
  clearPendingTransitions();
  invalidatePosterCache();
  closeShareModal();
  closeSavePreviewModal();

  if (prefillFromCurrent && currentCard) {
    inputName.value = currentCard.name;
    inputBlessing.value = currentCard.blessing;
    selectPaletteChoice(currentCard.palette);
    selectFontChoice(currentCard.font);
    selectOrderChoice(currentCard.order);
    updateCharCounts();
    updateFontPreviewText();
  }

  if (resetUrl && window.location.search) {
    window.history.replaceState(null, '', window.location.pathname);
  }

  viewTree.classList.remove('is-visible');
  envelopeCard.classList.remove('is-opening', 'is-leaving');
  setViewState('compose');
}

function enterEnvelopeState(card, { syncUrl = true } = {}) {
  clearPendingTransitions();
  invalidatePosterCache();
  closeShareModal();
  closeSavePreviewModal();

  currentCard = card;
  currentModel = buildTreeModel(card);
  body.dataset.order = normalizeColumnOrder(card.order);
  applyThemeCss(card.palette);
  applyCardFont(card.font, card.blessing);

  envelopeRecipient.textContent = card.name;
  envelopeCard.classList.remove('is-opening', 'is-leaving');
  envelopeCard.disabled = false;
  viewTree.classList.remove('is-visible');

  if (syncUrl) {
    const search = encodeCardToSearch(card);
    if (window.location.search !== search) {
      window.history.replaceState(null, '', `${window.location.pathname}${search}`);
    }
  }

  setViewState('envelope');
}

function openEnvelopeToTree() {
  if (!currentCard || !currentModel) return;
  if (body.dataset.state !== 'envelope') return;

  clearPendingTransitions();
  body.dataset.state = 'opening';
  envelopeCard.disabled = true;
  envelopeCard.classList.add('is-opening');

  // Populate tree screen metadata before reveal
  const palette = getPaletteById(currentCard.palette);
  const font = getFontById(currentCard.font);
  const orderLabel = currentCard.order === 'ltr' ? '竖排左→右' : '竖排右→左';
  const enPartner =
    font.enPartner || (isEnglishText(currentCard.blessing) ? getEnglishHandwritePartner(font.id) : null);
  const fontLabel = enPartner ? `${font.name} + ${enPartner.name}` : font.name;
  treeMeta.textContent = `✦ ${palette.name} · ${fontLabel} · ${orderLabel} ✦`;

  // Ensure the card font is loaded before marking tree ready
  const fontReadyPromise = activeFontPromise;

  // Trigger radial stardust celebration burst from envelope seal center
  const rect = envelopeCard.getBoundingClientRect();
  sky.triggerBurst(rect.left + rect.width / 2, rect.top + rect.height * 0.48);

  // Stage 1 (540ms): satin bow unties, seal dissolves, flap hinges open, envelope slides down;
  // tree view mounts and spirals smoothly to progress = 1 over 680ms (total ~1.25s <= 2.5s)
  const t1 = window.setTimeout(() => {
    envelopeCard.classList.add('is-leaving');
    viewTree.hidden = false;
    viewTree.classList.add('is-visible');

    // Mount vertical handwritten columns aligned to the centered tree canvas
    renderCurrentTree(0.02);

    // Run smooth 60fps reveal animation (0 -> 1 over 680ms) settling on exact progress = 1
    const start = performance.now();
    const duration = 680;
    const step = (now) => {
      const elapsed = now - start;
      const raw = Math.min(1, elapsed / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - raw, 3);
      renderTreeCanvas(treeCanvas, currentModel, eased);
      if (raw < 1) {
        revealRafId = requestAnimationFrame(step);
      } else {
        revealRafId = 0;
        // Exact canonical final render at progress = 1.0
        renderCurrentTree(1);
        viewEnvelope.hidden = true;
        body.dataset.state = 'tree';
        fontReadyPromise.finally(() => {
          if (body.dataset.state === 'tree') {
            renderCurrentTree(1);
            body.dataset.treeReady = 'true';
          }
        });
      }
    };
    revealRafId = requestAnimationFrame(step);
  }, 540);

  openingTimers.push(t1);
}

async function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    shareUrlInput.value = text;
    shareUrlInput.select();
    shareUrlInput.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

function openShareModal() {
  if (!currentCard) return;
  const url = buildShareUrl(currentCard);
  shareUrlInput.value = url;
  btnNativeShare.hidden = typeof navigator.share !== 'function';
  shareModal.hidden = false;
}

function closeShareModal() {
  shareModal.hidden = true;
}

function closeSavePreviewModal() {
  if (!savePreviewModal) return;
  savePreviewModal.hidden = true;
  if (savePreviewImg) {
    savePreviewImg.removeAttribute('src');
  }
}

function openSavePreviewModal(dataUrl) {
  return new Promise((resolve, reject) => {
    if (!savePreviewModal || !savePreviewImg) {
      reject(new Error('Save preview modal missing'));
      return;
    }
    const cleanup = () => {
      savePreviewImg.removeEventListener('load', onLoad);
      savePreviewImg.removeEventListener('error', onError);
    };
    const onLoad = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed to load preview image'));
    };
    savePreviewImg.addEventListener('load', onLoad, { once: true });
    savePreviewImg.addEventListener('error', onError, { once: true });
    savePreviewImg.src = dataUrl;
    savePreviewModal.hidden = false;
    if (savePreviewImg.complete && savePreviewImg.naturalWidth > 0) {
      cleanup();
      resolve();
    }
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read PNG blob'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Capability probe (no UA sniffing):
 * True when primary input is fine hover pointer (mouse/trackpad) with zero touch points.
 */
function isDesktopFinePointer() {
  if (typeof window.matchMedia !== 'function') {
    return (navigator.maxTouchPoints || 0) === 0;
  }
  const hasFineHover =
    window.matchMedia('(hover: hover)').matches &&
    window.matchMedia('(pointer: fine)').matches;
  const hasCoarse = window.matchMedia('(pointer: coarse)').matches;
  return hasFineHover && !hasCoarse && (navigator.maxTouchPoints || 0) === 0;
}

function supportsAnchorDownload() {
  return 'download' in document.createElement('a');
}

function canSharePngFile(pngFile) {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    return Boolean(navigator.canShare({ files: [pngFile] }));
  } catch {
    return false;
  }
}

function triggerDirectDownload(blob, fileName) {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
}

function invalidatePosterCache() {
  saveOpSeq += 1;
  cachedPoster = null;
}

function setSaveButtonsBusy(activeBtn, busyText) {
  saveActionInFlight = true;
  if (btnSavePng) btnSavePng.disabled = true;
  if (btnPreviewSave) btnPreviewSave.disabled = true;
  const label = activeBtn ? activeBtn.querySelector('span') : null;
  if (label && busyText) {
    label.textContent = busyText;
  }
}

function restoreSaveButtons() {
  saveActionInFlight = false;
  const saveLabel = btnSavePng ? btnSavePng.querySelector('span') : null;
  if (saveLabel) saveLabel.textContent = SAVE_BTN_DEFAULT_TEXT;
  if (btnSavePng) btnSavePng.disabled = false;

  const previewLabel = btnPreviewSave ? btnPreviewSave.querySelector('span') : null;
  if (previewLabel) previewLabel.textContent = PREVIEW_BTN_DEFAULT_TEXT;
  if (btnPreviewSave) btnPreviewSave.disabled = false;
}

async function getOrExportPosterBlob(model) {
  if (cachedPoster && cachedPoster.model === model && cachedPoster.blob) {
    return cachedPoster.blob;
  }
  const blob = await exportPosterPngBlob(model);
  if (currentModel === model) {
    cachedPoster = { model, blob, dataUrl: null };
  }
  return blob;
}

async function getOrCreatePosterDataUrl(model, blob) {
  if (cachedPoster && cachedPoster.model === model && cachedPoster.dataUrl) {
    return cachedPoster.dataUrl;
  }
  const dataUrl = await blobToDataUrl(blob);
  if (cachedPoster && cachedPoster.model === model) {
    cachedPoster.dataUrl = dataUrl;
  } else if (currentModel === model) {
    cachedPoster = { model, blob, dataUrl };
  }
  return dataUrl;
}

function invokeShareWithTimeout(shareData, timeoutMs = SHARE_TIMEOUT_MS) {
  let sharePromise;
  try {
    sharePromise = Promise.resolve(navigator.share(shareData));
  } catch (syncErr) {
    return Promise.reject(syncErr);
  }
  // Prevent late unhandledrejection if sharePromise rejects after timeout wins
  sharePromise.catch(() => {});

  let timerId = 0;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = window.setTimeout(() => {
      const err = new Error(`Web Share timed out after ${timeoutMs}ms`);
      err.name = 'ShareTimeoutError';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([sharePromise, timeoutPromise]).finally(() => {
    if (timerId) {
      clearTimeout(timerId);
      timerId = 0;
    }
  });
}

async function handleSavePng() {
  if (!currentModel || !currentCard || saveActionInFlight) return;
  const opModel = currentModel;
  const opCard = currentCard;
  const opSeq = ++saveOpSeq;
  setSaveButtonsBusy(btnSavePng, '生成中…');

  try {
    const blob = await getOrExportPosterBlob(opModel);
    if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;

    const safeFileName = opCard.name.replace(/[\\/:*?"<>|\s]+/g, '_') || 'xmas';
    const fileName = `xmas-tree-${safeFileName}.png`;
    const pngFile = new File([blob], fileName, { type: 'image/png' });

    // Tier 3 (Desktop fast path): fine hover pointer + native <a download> capability
    if (isDesktopFinePointer() && supportsAnchorDownload()) {
      triggerDirectDownload(blob, fileName);
      showToast('已保存 1080×1920 圣诞贺卡图');
      return;
    }

    // Tier 1 (Mobile / Touch priority): Web Share Level 2 with PNG file + timeout race
    // On iOS Safari, tapping "存储图像" in the system share sheet saves directly into Photos.
    // Timeout race ensures hung share() (headless Chrome / silent WebView) degrades cleanly.
    let shareTimedOut = false;
    if (canSharePngFile(pngFile)) {
      try {
        await invokeShareWithTimeout(
          {
            files: [pngFile],
            title: `给 ${opCard.name} 的圣诞树贺卡`,
            text: opCard.blessing,
          },
          SHARE_TIMEOUT_MS
        );
        if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;
        showToast('已调用分享，点「存储图像」即可进相册', 3200);
        return;
      } catch (err) {
        if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;
        if (err && err.name === 'AbortError') {
          showToast('已取消分享，可再次点击保存', 2800);
          return;
        }
        shareTimedOut = Boolean(err && err.name === 'ShareTimeoutError');
        // Non-AbortError (timeout, NotAllowedError, or WebView file-share rejection):
        // degrade cleanly to Tier 2 full-screen preview + long-press save.
      }
    }

    // Tier 2 (Fallback for iOS HTTP / WeChat / Douyin / hung or unsupported file share):
    // Full-screen <img> preview overlay with "长按图片 → 存储到照片" guidance.
    const dataUrl = await getOrCreatePosterDataUrl(opModel, blob);
    if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;
    await openSavePreviewModal(dataUrl);
    showToast(
      shareTimedOut ? '系统分享无响应，请长按图片保存' : '请长按图片保存',
      3200
    );
  } catch {
    if (opSeq === saveOpSeq) {
      showToast('保存图片失败，请重试');
    }
  } finally {
    restoreSaveButtons();
  }
}

async function handlePreviewSave() {
  if (!currentModel || !currentCard || saveActionInFlight) return;
  const opModel = currentModel;
  const opSeq = ++saveOpSeq;
  setSaveButtonsBusy(btnPreviewSave, '生成预览中…');

  try {
    const blob = await getOrExportPosterBlob(opModel);
    if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;
    const dataUrl = await getOrCreatePosterDataUrl(opModel, blob);
    if (opSeq !== saveOpSeq || body.dataset.state !== 'tree') return;
    await openSavePreviewModal(dataUrl);
    showToast('请长按图片保存', 3200);
  } catch {
    if (opSeq === saveOpSeq) {
      showToast('生成预览图失败，请重试');
    }
  } finally {
    restoreSaveButtons();
  }
}

// ==================== EVENT BINDINGS ====================

function bindEvents() {
  inputName.addEventListener('input', () => {
    nameError.hidden = true;
    updateCharCounts();
    updateFontPreviewText();
    saveDraftSafe();
  });

  inputBlessing.addEventListener('beforeinput', (e) => {
    if (!e.inputType || !e.inputType.startsWith('insert')) return;
    if (typeof e.data !== 'string' || !e.data.length) return;
    const start = inputBlessing.selectionStart ?? inputBlessing.value.length;
    const end = inputBlessing.selectionEnd ?? inputBlessing.value.length;
    const nextVal =
      inputBlessing.value.slice(0, start) +
      e.data.replace(/[\r\n\t]+/g, ' ') +
      inputBlessing.value.slice(end);
    if (Array.from(nextVal).length > MAX_BLESSING_LEN) {
      showBlessingLimitHint();
    }
  });

  inputBlessing.addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text');
    if (typeof pasted !== 'string' || !pasted.length) return;
    const start = inputBlessing.selectionStart ?? inputBlessing.value.length;
    const end = inputBlessing.selectionEnd ?? inputBlessing.value.length;
    const nextVal =
      inputBlessing.value.slice(0, start) +
      pasted.replace(/[\r\n\t]+/g, ' ') +
      inputBlessing.value.slice(end);
    const chars = Array.from(nextVal);
    if (chars.length > MAX_BLESSING_LEN) {
      e.preventDefault();
      inputBlessing.value = chars.slice(0, MAX_BLESSING_LEN).join('');
      showBlessingLimitHint();
      updateCharCounts();
      updateFontPreviewText();
      saveDraftSafe();
    }
  });

  inputBlessing.addEventListener('input', () => {
    enforceBlessingInputLimit({ showHintOnTrim: true });
    updateCharCounts();
    updateFontPreviewText();
    if (isEnglishText(inputBlessing.value)) {
      const previewFontId = selectedFontChoice === 'random' ? DEFAULT_FONT_ID : selectedFontChoice;
      ensureFontLoaded(previewFontId, { includeEnPartner: true })
        .then(() => updateFontPreviewText())
        .catch(() => {});
    }
    saveDraftSafe();
  });

  // Mobile keyboard ergonomics: keep focused field cleanly visible
  for (const el of [inputName, inputBlessing]) {
    el.addEventListener('focus', () => {
      window.setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 220);
    });
  }

  btnInspire.addEventListener('click', () => {
    const total = DEFAULT_BLESSINGS.length;
    const current = inputBlessing.value.trim();
    let candidate = DEFAULT_BLESSINGS[inspireIdx % total];
    inspireIdx = (inspireIdx + 1) % total;
    if (candidate === current && total > 1) {
      candidate = DEFAULT_BLESSINGS[inspireIdx % total];
      inspireIdx = (inspireIdx + 1) % total;
    }
    inputBlessing.value = candidate;
    hideBlessingLimitHint();
    updateCharCounts();
    updateFontPreviewText();
    if (isEnglishText(candidate)) {
      const previewFontId = selectedFontChoice === 'random' ? DEFAULT_FONT_ID : selectedFontChoice;
      ensureFontLoaded(previewFontId, { includeEnPartner: true })
        .then(() => updateFontPreviewText())
        .catch(() => {});
    }
    saveDraftSafe();
  });

  if (btnCustomColor) {
    btnCustomColor.addEventListener('click', () => {
      if (selectedPaletteChoice === 'custom' && isCustomPanelOpen) {
        isCustomPanelOpen = false;
        if (customColorPanel) {
          customColorPanel.hidden = true;
        }
        btnCustomColor.setAttribute('aria-expanded', 'false');
        btnCustomColor.setAttribute('aria-checked', 'true');
        btnCustomColor.classList.add('is-active');
      } else {
        selectPaletteChoice('custom', { openCustomPanel: true });
      }
      saveDraftSafe();
    });
  }

  const handleSliderInput = () => {
    customHsl = {
      h: Math.max(0, Math.min(360, Math.round(Number(sliderHue.value) || 0))),
      s: Math.max(0, Math.min(100, Math.round(Number(sliderSat.value) || 0))),
      l: Math.max(0, Math.min(100, Math.round(Number(sliderLight.value) || 0))),
    };
    if (selectedPaletteChoice !== 'custom') {
      selectPaletteChoice('custom', { openCustomPanel: true });
    } else {
      syncCustomPickerUi({ applyTheme: true });
    }
    saveDraftSafe();
  };

  for (const slider of [sliderHue, sliderSat, sliderLight]) {
    if (slider) {
      slider.addEventListener('input', handleSliderInput);
      slider.addEventListener('change', handleSliderInput);
    }
  }

  composeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const trimmedName = inputName.value.trim();
    if (!trimmedName) {
      nameError.textContent = '请先输入想祝福的人的名字（1–16 字）';
      nameError.hidden = false;
      inputName.focus();
      return;
    }

    const card = buildCardPayload({
      name: trimmedName,
      blessing: inputBlessing.value,
      paletteChoice: getEffectivePaletteChoice(),
      fontChoice: selectedFontChoice,
      orderChoice: selectedOrderChoice,
    });
    enterEnvelopeState(card, { syncUrl: true });
  });

  envelopeCard.addEventListener('click', () => {
    openEnvelopeToTree();
  });

  btnEnvEdit.addEventListener('click', () => {
    enterComposeState({ resetUrl: true, prefillFromCurrent: true });
  });

  btnEnvShare.addEventListener('click', async () => {
    if (!currentCard) return;
    const url = buildShareUrl(currentCard);
    const copied = await copyText(url);
    showToast(copied ? '信封分享链接已复制' : '请复制下方分享链接');
    openShareModal();
  });

  btnTreeRemake.addEventListener('click', () => {
    enterComposeState({ resetUrl: true, prefillFromCurrent: true });
  });

  btnTreeEnvelope.addEventListener('click', () => {
    if (!currentCard) return;
    enterEnvelopeState(currentCard, { syncUrl: false });
  });

  btnSavePng.addEventListener('click', handleSavePng);
  if (btnPreviewSave) {
    btnPreviewSave.addEventListener('click', handlePreviewSave);
  }

  btnShareLink.addEventListener('click', async () => {
    if (!currentCard) return;
    const url = buildShareUrl(currentCard);
    const copied = await copyText(url);
    showToast(copied ? '分享链接已复制，发给朋友拆信封吧' : '请复制下方分享链接');
    openShareModal();
  });

  btnCopyUrl.addEventListener('click', async () => {
    const ok = await copyText(shareUrlInput.value);
    showToast(ok ? '链接已复制到剪贴板' : '请手动长按输入框复制');
  });

  btnNativeShare.addEventListener('click', async () => {
    if (!currentCard || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: `给 ${currentCard.name} 的圣诞树信封`,
        text: currentCard.blessing,
        url: buildShareUrl(currentCard),
      });
    } catch {
      // User cancelled system share sheet; ignore cleanly
    }
  });

  btnShareClose.addEventListener('click', closeShareModal);
  shareModalBackdrop.addEventListener('click', closeShareModal);

  if (btnSavePreviewClose) {
    btnSavePreviewClose.addEventListener('click', closeSavePreviewModal);
  }
  if (savePreviewBackdrop) {
    savePreviewBackdrop.addEventListener('click', closeSavePreviewModal);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!shareModal.hidden) closeShareModal();
      if (savePreviewModal && !savePreviewModal.hidden) closeSavePreviewModal();
    }
  });

  // Re-render deterministic tree & vertical calligraphy cleanly on viewport resize
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    if (body.dataset.state === 'tree' && currentModel) {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        renderCurrentTree(1);
      }, 80);
    }
  });
}

// ==================== INITIALIZATION ====================

function init() {
  buildPaletteButtons();
  buildFontButtons();
  buildOrderButtons();
  syncCustomPickerUi({ applyTheme: false });
  selectPaletteChoice(DEFAULT_PALETTE_ID);
  selectFontChoice(DEFAULT_FONT_ID, { loadFont: false });
  selectOrderChoice(DEFAULT_COLUMN_ORDER);
  bindEvents();
  sky.start();

  // If URL carries a shared card (?n=...), jump directly to the Envelope state
  // and lazy-load ONLY the font referenced by that shared card!
  const sharedCard = parseCardFromSearch(window.location.search);
  if (sharedCard) {
    enterEnvelopeState(sharedCard, { syncUrl: false });
  } else {
    loadDraftSafe();
    updateCharCounts();
    updateFontPreviewText();
    // Load only the selected font (default 'serif' on fresh visit; never preload the other 8)
    applyCardFont(
      selectedFontChoice === 'random' ? DEFAULT_FONT_ID : selectedFontChoice,
      inputBlessing.value
    );
    setViewState('compose');
  }
}

init();
