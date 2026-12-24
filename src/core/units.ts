import type { Land, Money, Weight } from './numbers.ts';
import type { Problem, Text } from './types.ts';

export type LengthUnit = 'hath' | 'ft' | 'm';

export interface Laggi {
  length: number;
  unit: LengthUnit;
}

export interface Area {
  sqFt: number;
  sqM: number;
  decimal: number;
  acre: number;
  hectare: number;
  assumption: Text;
}

/** 1 hath = 18 inches = 1.5 feet (Grierson, Bihar Peasant Life, 1885, §1490). */
const FEET_PER_HATH = 1.5;
const METRES_PER_FOOT = 0.3048;
const SQ_FT_PER_ACRE = 43560;
const SQ_FT_PER_DECIMAL = 435.6;
/** Sanity bounds for a laggi in feet: our own range check, documented in LIMITS.md. */
const MIN_LAGGI_FT = 4;
const MAX_LAGGI_FT = 15;
/** 1885 standard maund: 100 lb troy = (100 * 5760 / 7000) lb avoirdupois (BPL §1498). */
const LB_PER_MAUND = (100 * 5760) / 7000;
const KG_PER_LB = 0.45359237;

const UNIT_HI: Record<LengthUnit, string> = { hath: 'हाथ', ft: 'फुट', m: 'मीटर' };
const UNIT_EN: Record<LengthUnit, string> = { hath: 'hath', ft: 'ft', m: 'm' };

function formatLaggi(laggi: Laggi, lang: 'hi' | 'en'): string {
  const ft = laggiToFeet(laggi);
  if (laggi.unit === 'ft') {
    const whole = Math.floor(ft);
    const inches = Math.round((ft - whole) * 12);
    if (inches > 0 && inches < 12 && Math.abs(ft - (whole + inches / 12)) < 1e-6) {
      return lang === 'hi' ? `${whole} फुट ${inches} इंच` : `${whole} ft ${inches} in`;
    }
  }
  const num = String(laggi.length);
  return `${num} ${lang === 'hi' ? UNIT_HI[laggi.unit] : UNIT_EN[laggi.unit]}`;
}

export function laggiToFeet(laggi: Laggi): number {
  if (laggi.unit === 'hath') return laggi.length * FEET_PER_HATH;
  if (laggi.unit === 'm') return laggi.length / METRES_PER_FOOT;
  return laggi.length;
}

/** Total dhurs in a land area: 20 dhur = 1 kattha, 20 kattha = 1 bigha (BPL §1495). */
export function toDhur(value: Land): number {
  return value.bigha * 400 + value.kattha * 20 + value.dhur;
}

/** Total pies in an amount of money: 12 pie = 1 anna, 16 anna = 1 rupee (Plate IV; N3367 p. 7). */
export function toPie(value: Money): number {
  return value.rupee * 192 + value.anna * 12 + value.pie;
}

/**
 * Converts bigha/kattha/dhur into square feet, square metres, decimals, acres and hectares.
 * Refuses to answer without a local laggi length (between 4 and 15 ft).
 */
export function landArea(value: Land, laggi: Laggi): { area: Area } | { problem: Problem } {
  if (
    !laggi ||
    !['ft', 'm', 'hath'].includes(laggi.unit) ||
    !Number.isFinite(laggi.length) ||
    laggi.length <= 0
  ) {
    return {
      problem: {
        code: 'missing-laggi',
        message: {
          hi: 'पहले अपने इलाक़े की लग्गी की लंबाई बताइए। बिना लग्गी के एकड़ नहीं बताया जा सकता।',
          en: 'Give the length of the local laggi first. Acres cannot be computed without it.',
        },
      },
    };
  }
  if (
    !Number.isSafeInteger(value.bigha) ||
    !Number.isSafeInteger(value.kattha) ||
    !Number.isSafeInteger(value.dhur) ||
    !Number.isSafeInteger(toDhur(value)) ||
    value.kattha >= 20 ||
    value.dhur >= 20 ||
    !Number.isFinite(value.kattha) ||
    !Number.isFinite(value.dhur) ||
    value.bigha < 0 ||
    value.kattha < 0 ||
    value.dhur < 0
  ) {
    return {
      problem: {
        code: 'invalid-land',
        message: {
          hi: 'पूरी संख्याएँ लिखिए। कट्ठा और धुर 0 से 19 के बीच रखें।',
          en: 'Use whole numbers. Kattha and dhur must each be between 0 and 19.',
        },
      },
    };
  }
  const ft = laggiToFeet(laggi);
  if (!Number.isFinite(ft) || ft < MIN_LAGGI_FT || ft > MAX_LAGGI_FT) {
    return {
      problem: {
        code: 'laggi-range',
        message: {
          hi: 'लग्गी 4 से 15 फुट के बीच होनी चाहिए। संख्या और इकाई फिर से जाँचिए।',
          en: 'Laggi length must be between 4 and 15 ft. Check the number and unit.',
        },
      },
    };
  }

  const dhur = toDhur(value);
  const sqFt = dhur * ft * ft;
  const sqM = sqFt * METRES_PER_FOOT * METRES_PER_FOOT;
  const decimal = sqFt / SQ_FT_PER_DECIMAL;
  const acre = sqFt / SQ_FT_PER_ACRE;
  const hectare = sqM / 10000;
  const display = acre > 0 && acre < 0.005 ? '<0.01' : acre.toFixed(2);
  const assumption: Text = {
    hi: `${display} एकड़, अगर लग्गी ${formatLaggi(laggi, 'hi')} की हो। ${laggi.unit === 'hath' ? 'यहाँ एक हाथ 18 इंच माना है। ' : ''}आपके गाँव की लग्गी अलग हो सकती है।`,
    en: `${display} acres, if the laggi is ${formatLaggi(laggi, 'en')}. ${laggi.unit === 'hath' ? 'Assuming 18 inches per hath. ' : ''}Your village's laggi may differ.`,
  };
  return { area: { sqFt, sqM, decimal, acre, hectare, assumption } };
}

/** Approximate weight in kilograms using the 1885 standard maund (82.286 lb avoirdupois, BPL §1498). */
export function weightInKg(value: Weight): { kg: number; assumption: Text } {
  const maunds = value.maund + value.ser / 40 + value.chhatank / 640;
  const kg = maunds * LB_PER_MAUND * KG_PER_LB;
  return {
    kg,
    assumption: {
      hi: '1885 के मानक मन (लगभग 37.32 किलोग्राम प्रति मन) के आधार पर लगभग मान।',
      en: 'Approximate weight from the 1885 standard maund (about 37.32 kg per maund).',
    },
  };
}

const MONTH_DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/**
 * Day of the week (0 = Sunday, 1 = Monday, ..., 6 = Saturday) for a Gregorian date from 1800 to 1960.
 * Returns null outside that range or for an impossible calendar date. Does not convert Fasli or Samvat years.
 */
export function weekday(year: number, month: number, day: number): number | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1800 || year > 1960) return null;
  if (month < 1 || month > 12) return null;
  const maxDay = month === 2 && isLeap(year) ? 29 : (MONTH_DAYS[month] ?? 0);
  if (day < 1 || day > maxDay) return null;
  // Sakamoto's algorithm (pure arithmetic, exact for Gregorian dates).
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = month < 3 ? year - 1 : year;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + (t[month - 1] ?? 0) + day) % 7;
}
