#!/usr/bin/env node
/**
 * Machine-verifies the bilingual blessing pool in web/assets/palettes.js:
 *   1. Chinese count >= 30 (covering warm / concise / poetic / playful), all <= 16 chars
 *   2. English count >= 8, all <= 16 chars (and <= 34 chars), pure printable ASCII Latin
 *   3. Zero duplicates across DEFAULT_BLESSINGS
 *   4. pickDefaultBlessing() draws strictly from DEFAULT_BLESSINGS and covers both ZH & EN
 *
 * Run:
 *   node scripts/verify-blessings.mjs
 */

import assert from 'node:assert/strict';
import {
  BLESSING_ENTRIES,
  DEFAULT_BLESSINGS,
  EN_BLESSINGS,
  ZH_BLESSINGS,
  isEnglishBlessing,
  pickDefaultBlessing,
} from '../web/assets/palettes.js';
import { createPrngFromString } from '../web/assets/prng.js';
import { MAX_BLESSING_LEN } from '../web/assets/url-state.js';

const charLen = (s) => Array.from(s).length;

assert.equal(DEFAULT_BLESSINGS.length, BLESSING_ENTRIES.length, 'DEFAULT_BLESSINGS matches BLESSING_ENTRIES');
assert.equal(new Set(DEFAULT_BLESSINGS).size, DEFAULT_BLESSINGS.length, 'No duplicate blessings allowed');
assert.ok(ZH_BLESSINGS.length >= 30, `Expected >= 30 Chinese blessings, got ${ZH_BLESSINGS.length}`);
assert.ok(EN_BLESSINGS.length >= 8, `Expected >= 8 English blessings, got ${EN_BLESSINGS.length}`);

// Check every sentence length & language classification
for (const entry of BLESSING_ENTRIES) {
  const len = charLen(entry.text);
  assert.ok(len > 0, 'Empty blessing found');
  assert.ok(
    len <= MAX_BLESSING_LEN,
    `Blessing "${entry.text}" length ${len} exceeds MAX_BLESSING_LEN (${MAX_BLESSING_LEN})`
  );
  if (entry.lang === 'en') {
    assert.ok(len <= 34, `English blessing "${entry.text}" exceeds 34 chars`);
    assert.ok(isEnglishBlessing(entry.text), `English entry not detected as English: ${entry.text}`);
    assert.match(entry.text, /^[\x20-\x7E]+$/, `English entry has non-ASCII chars: ${entry.text}`);
  } else {
    assert.equal(entry.lang, 'zh');
    assert.ok(!isEnglishBlessing(entry.text), `Chinese entry misdetected as English: ${entry.text}`);
  }
}

// Style coverage check for Chinese
const zhStyles = {};
for (const e of BLESSING_ENTRIES) {
  if (e.lang === 'zh') {
    zhStyles[e.style] = (zhStyles[e.style] || 0) + 1;
  }
}
for (const reqStyle of ['warm', 'concise', 'poetic', 'playful']) {
  assert.ok((zhStyles[reqStyle] || 0) >= 6, `Chinese style "${reqStyle}" count too low: ${zhStyles[reqStyle]}`);
}

// Check default blessing picker draws from the full pool (both ZH and EN reachable)
const pickedSet = new Set();
for (let i = 0; i < 600; i++) {
  const prng = createPrngFromString(`default-blessing-audit-${i}`);
  const picked = pickDefaultBlessing(prng);
  assert.ok(DEFAULT_BLESSINGS.includes(picked), `pickDefaultBlessing returned non-pool item: ${picked}`);
  pickedSet.add(picked);
}
assert.equal(pickedSet.size, DEFAULT_BLESSINGS.length, 'pickDefaultBlessing should reach entire pool');

const longestZh = ZH_BLESSINGS.reduce((a, b) => (charLen(b) > charLen(a) ? b : a), ZH_BLESSINGS[0]);
const longestEn = EN_BLESSINGS.reduce((a, b) => (charLen(b) > charLen(a) ? b : a), EN_BLESSINGS[0]);
const longestAll = DEFAULT_BLESSINGS.reduce(
  (a, b) => (charLen(b) > charLen(a) ? b : a),
  DEFAULT_BLESSINGS[0]
);

console.log('=== BLESSING POOL AUDIT PASS ===');
console.log(`Total blessings : ${DEFAULT_BLESSINGS.length} (unique=${new Set(DEFAULT_BLESSINGS).size})`);
console.log(
  `Chinese count   : ${ZH_BLESSINGS.length} (>= 30) | styles=${JSON.stringify(zhStyles)}`
);
console.log(`English count   : ${EN_BLESSINGS.length} (>= 8)`);
console.log(`Longest Chinese : ${charLen(longestZh)} chars (<= ${MAX_BLESSING_LEN}) -> "${longestZh}"`);
console.log(`Longest English : ${charLen(longestEn)} chars (<= ${MAX_BLESSING_LEN} & <= 34) -> "${longestEn}"`);
console.log(`Longest Overall : ${charLen(longestAll)} chars (<= ${MAX_BLESSING_LEN}) -> "${longestAll}"`);
console.log(`Default picker  : ${pickedSet.size}/${DEFAULT_BLESSINGS.length} pool entries reachable`);
