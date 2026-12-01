import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dictionaries,
  formatLocalizedCredits,
  formatLocalizedDateTime,
  formatLocalizedNumber,
} from '../src/i18n/index.ts';

function collectKeys(obj: Record<string, any>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') {
      keys.push(...collectKeys(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

function getValueAt(obj: Record<string, any>, path: string): string {
  return path.split('.').reduce<any>((acc, part) => acc?.[part], obj);
}

test('Amharic and English translation dictionaries have 100% key parity and non-empty strings', () => {
  const enKeys = collectKeys(dictionaries.en);
  const amKeys = collectKeys(dictionaries.am);

  assert.deepEqual(amKeys.sort(), enKeys.sort());

  for (const key of enKeys) {
    const enVal = getValueAt(dictionaries.en, key);
    const amVal = getValueAt(dictionaries.am, key);
    assert.equal(typeof enVal, 'string');
    assert.equal(typeof amVal, 'string');
    assert.ok(enVal.trim().length > 0, `Empty EN string at ${key}`);
    assert.ok(amVal.trim().length > 0, `Empty AM string at ${key}`);
  }
});

test('Amharic dictionary renders authentic Ethiopic Unicode script', () => {
  const ethiopicRegex = /[\u1200-\u137F]/;
  assert.ok(ethiopicRegex.test(dictionaries.am.brandName));
  assert.ok(ethiopicRegex.test(dictionaries.am.wallet.title));
  assert.ok(ethiopicRegex.test(dictionaries.am.landing.heroTitle));
});

test('Localization formatters format numbers, credits, and dates for am and en', () => {
  assert.ok(formatLocalizedNumber(1250, 'en').includes('1,250'));
  assert.ok(formatLocalizedCredits(500, 'am').includes('ክሬዲት'));
  assert.ok(formatLocalizedCredits(500, 'en').includes('Credits'));
  assert.ok(formatLocalizedDateTime('2026-12-01T10:00:00Z', 'am').length > 0);
  assert.ok(formatLocalizedDateTime('2026-12-01T10:00:00Z', 'en').length > 0);
});
