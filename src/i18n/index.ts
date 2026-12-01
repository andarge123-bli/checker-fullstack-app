import { am } from './am.ts';
import { en } from './en.ts';
import type { TranslationDictionary } from './types.ts';

export type LanguageCode = 'am' | 'en';
export type { TranslationDictionary };

export const dictionaries: Record<LanguageCode, TranslationDictionary> = {
  am,
  en,
};

export function getDictionary(lang: LanguageCode): TranslationDictionary {
  return dictionaries[lang] ?? am;
}

export function formatLocalizedNumber(value: number, lang: LanguageCode): string {
  const locale = lang === 'am' ? 'am-ET' : 'en-US';
  return new Intl.NumberFormat(locale).format(value);
}

export function formatLocalizedCredits(
  amount: number,
  lang: LanguageCode,
  creditName?: { en: string; am: string }
): string {
  const formatted = formatLocalizedNumber(amount, lang);
  const label = lang === 'am' ? creditName?.am || 'ክሬዲት' : creditName?.en || 'Credits';
  return `${formatted} ${label}`;
}

export function formatLocalizedDateTime(input: string | Date, lang: LanguageCode): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  const locale = lang === 'am' ? 'am-ET' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}
