/**
 * Stateless URL query encoder/decoder.
 * Encodes recipient name, blessing, color palette (preset or custom HEX), font,
 * vertical column order, and random seed directly in URL search params.
 * Zero backend and zero localStorage dependency for restoring shared cards.
 */

import { DEFAULT_FONT_ID, FONT_MAP, resolveFontId } from './fonts.js';
import {
  DEFAULT_PALETTE_ID,
  PALETTE_MAP,
  makeCustomPaletteId,
  parseCustomPaletteId,
  pickDefaultBlessing,
  resolvePaletteId,
} from './palettes.js';
import { createPrngFromString, generateRandomSeed } from './prng.js';
import { DEFAULT_COLUMN_ORDER, normalizeColumnOrder } from './vertical-layout.js';

export const MAX_NAME_LEN = 16;
export const MAX_BLESSING_LEN = 16;

export function clampText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  // Use Array.from so surrogate pairs / emoji count cleanly as single characters
  return Array.from(cleaned).slice(0, maxLen).join('');
}

function sanitizeSeed(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
  return cleaned;
}

function canonicalPaletteParam(paletteId) {
  if (typeof paletteId === 'string') {
    const clean = paletteId.trim().toLowerCase();
    if (PALETTE_MAP[clean]) return clean;
    const customHex = parseCustomPaletteId(clean);
    if (customHex) return makeCustomPaletteId(customHex);
  }
  return DEFAULT_PALETTE_ID;
}

/**
 * Normalize raw form input into a fully deterministic card payload.
 */
export function buildCardPayload({
  name,
  blessing = '',
  paletteChoice = DEFAULT_PALETTE_ID,
  fontChoice = DEFAULT_FONT_ID,
  orderChoice = DEFAULT_COLUMN_ORDER,
  seed = '',
}) {
  const safeName = clampText(name, MAX_NAME_LEN);
  const safeSeed = sanitizeSeed(seed) || generateRandomSeed();

  // Derive helper PRNG from seed + name for resolving 'random' palette & empty default blessing
  const helperPrng = createPrngFromString(`resolve|${safeSeed}|${safeName}|${paletteChoice}`);
  const palette = resolvePaletteId(paletteChoice, helperPrng);

  const fontPrng = createPrngFromString(`resolve-font|${safeSeed}|${safeName}|${paletteChoice}|${fontChoice}`);
  const font = resolveFontId(fontChoice, fontPrng);

  const order = normalizeColumnOrder(orderChoice);

  const safeBlessingRaw = clampText(blessing, MAX_BLESSING_LEN);
  const safeBlessing = safeBlessingRaw || pickDefaultBlessing(helperPrng);

  return {
    name: safeName,
    blessing: safeBlessing,
    palette,
    font,
    order,
    seed: safeSeed,
  };
}

/**
 * Encode card payload to a relative query string: ?n=...&m=...&c=...&f=...&d=...&s=...
 * Supports both preset palette IDs (rose/emerald/...) and custom color IDs (custom-rrggbb).
 */
export function encodeCardToSearch(card) {
  const params = new URLSearchParams();
  params.set('n', clampText(card.name, MAX_NAME_LEN));
  params.set('m', clampText(card.blessing, MAX_BLESSING_LEN));
  params.set('c', canonicalPaletteParam(card.palette));
  params.set('f', FONT_MAP[card.font] ? card.font : DEFAULT_FONT_ID);
  params.set('d', normalizeColumnOrder(card.order));
  params.set('s', sanitizeSeed(card.seed) || 'xmas2026');
  return `?${params.toString()}`;
}

/**
 * Build full shareable URL preserving the current origin and subpath (e.g. /xmas/).
 */
export function buildShareUrl(card, loc = window.location) {
  const base = `${loc.origin}${loc.pathname}`;
  return `${base}${encodeCardToSearch(card)}`;
}

/**
 * Parse card payload from URL search string.
 * Returns null if no shared card is encoded in the URL.
 * Invalid / out-of-range palette values safely fall back to the default preset without errors.
 */
export function parseCardFromSearch(search = window.location.search) {
  const params = new URLSearchParams(search);
  const rawName = params.get('n');
  if (!rawName || !clampText(rawName, MAX_NAME_LEN)) {
    return null;
  }

  const name = clampText(rawName, MAX_NAME_LEN);
  const rawSeed = sanitizeSeed(params.get('s') || '');
  // Deterministic fallback seed if someone crafts a minimal URL with only ?n=...
  const seed = rawSeed || `u_${name}`;

  let rawPalette = (params.get('c') || 'random').trim().toLowerCase();
  // Also tolerate ?c=custom&hex=ff6b9d crafted links cleanly
  if (rawPalette === 'custom') {
    const rawHex = params.get('hex') || params.get('h') || '';
    const customHex = parseCustomPaletteId(`custom-${rawHex.replace(/^#/, '')}`);
    rawPalette = customHex ? makeCustomPaletteId(customHex) : 'invalid-custom';
  }

  const rawFont = (params.get('f') || DEFAULT_FONT_ID).trim().toLowerCase();
  const rawOrder = (params.get('d') || DEFAULT_COLUMN_ORDER).trim().toLowerCase();
  const rawBlessing = params.get('m') || '';

  return buildCardPayload({
    name,
    blessing: rawBlessing,
    paletteChoice: rawPalette,
    fontChoice: rawFont,
    orderChoice: rawOrder,
    seed,
  });
}
